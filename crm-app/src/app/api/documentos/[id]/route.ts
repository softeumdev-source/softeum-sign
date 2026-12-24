import { NextResponse } from "next/server";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { BUCKET, emailValido, sha256 } from "@/lib/assinatura/servidor";
import type { TipoCampo } from "@/lib/types";

const TIPOS: TipoCampo[] = ["assinatura", "rubrica", "data", "nome", "email", "texto", "caixa"];
const PAPEIS = ["assinar", "aprovar", "copia"];

type DestinatarioEntrada = {
  chave: string;
  nome: string;
  email: string;
  papel: string;
  ordem: number;
  cor: number;
  codigo_acesso?: string | null;
  manter_codigo?: boolean;
};

type CampoEntrada = {
  destinatario: string;
  tipo: string;
  pagina: number;
  x: number;
  y: number;
  largura: number;
  altura: number;
  obrigatorio?: boolean;
  rotulo?: string | null;
};

const entre = (n: unknown, min: number, max: number) => Math.min(max, Math.max(min, Number(n) || 0));

/**
 * Salva o RASCUNHO inteiro de uma vez (título, mensagem, opções, destinatários
 * e campos). Enquanto é rascunho ninguém tem link, então refazer as linhas é
 * seguro — os tokens nascem de novo no envio.
 */
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento } = r;
  if (documento.status !== "rascunho") return erro("Só é possível editar um rascunho.", 409);

  const body = await request.json().catch(() => null);
  if (!body) return erro("Corpo inválido.");

  const destinatarios: DestinatarioEntrada[] = Array.isArray(body.destinatarios) ? body.destinatarios : [];
  const campos: CampoEntrada[] = Array.isArray(body.campos) ? body.campos : [];

  for (const d of destinatarios) {
    if (!String(d.nome || "").trim()) return erro("Todo destinatário precisa de um nome.");
    if (!emailValido(String(d.email || ""))) return erro(`E-mail inválido: ${d.email || "(vazio)"}`);
    if (!PAPEIS.includes(d.papel)) return erro("Papel de destinatário inválido.");
  }
  const emails = destinatarios.filter((d) => d.papel !== "copia").map((d) => String(d.email).trim().toLowerCase());
  if (new Set(emails).size !== emails.length) return erro("A mesma pessoa aparece duas vezes como signatária.");
  if (destinatarios.length > 50) return erro("Máximo de 50 destinatários por envelope.");

  const expiraEm = body.expira_em ? new Date(body.expira_em) : null;
  if (expiraEm && Number.isNaN(expiraEm.getTime())) return erro("Data de expiração inválida.");

  const { data: salvo, error: erroDoc } = await admin
    .from("assin_documentos")
    .update({
      titulo: String(body.titulo || documento.titulo).trim().slice(0, 200) || documento.titulo,
      mensagem: body.mensagem ? String(body.mensagem).slice(0, 4000) : null,
      ordem_sequencial: !!body.ordem_sequencial,
      expira_em: expiraEm ? expiraEm.toISOString() : null,
      lembrete_dias: Math.round(entre(body.lembrete_dias ?? 3, 0, 30)),
    })
    .eq("id", id)
    .eq("status", "rascunho")
    .select("id");
  if (erroDoc) return erro(erroDoc.message, 500);
  if (!salvo?.length) return erro("Só é possível editar um rascunho.", 409);

  // Códigos de acesso já salvos sobrevivem quando a tela não mandou um novo.
  const { data: antigos } = await admin
    .from("assin_destinatarios")
    .select("email, codigo_acesso_hash")
    .eq("documento_id", id);
  const codigoAntigo = new Map((antigos || []).map((a) => [a.email.toLowerCase(), a.codigo_acesso_hash]));

  await admin.from("assin_destinatarios").delete().eq("documento_id", id);

  const idPorChave = new Map<string, string>();
  if (destinatarios.length) {
    const { data: inseridos, error } = await admin
      .from("assin_destinatarios")
      .insert(
        destinatarios.map((d) => {
          const codigo = String(d.codigo_acesso || "").trim();
          return {
            documento_id: id,
            nome: String(d.nome).trim().slice(0, 120),
            email: String(d.email).trim().toLowerCase().slice(0, 200),
            papel: d.papel,
            ordem: Math.round(entre(d.ordem, 1, 99)),
            cor: Math.round(entre(d.cor, 0, 99)),
            codigo_acesso_hash: codigo
              ? sha256(codigo.toLowerCase())
              : d.manter_codigo
                ? codigoAntigo.get(String(d.email).trim().toLowerCase()) ?? null
                : null,
          };
        }),
      )
      .select("id");
    if (error || !inseridos) return erro(error?.message || "Falha ao salvar destinatários.", 500);
    destinatarios.forEach((d, i) => idPorChave.set(d.chave, inseridos[i].id));
  }

  const linhas = campos
    .filter((c) => idPorChave.has(c.destinatario) && TIPOS.includes(c.tipo as TipoCampo))
    .map((c) => ({
      documento_id: id,
      destinatario_id: idPorChave.get(c.destinatario)!,
      tipo: c.tipo,
      pagina: Math.round(entre(c.pagina, 1, documento.paginas || 9999)),
      x: entre(c.x, 0, 0.99),
      y: entre(c.y, 0, 0.99),
      largura: entre(c.largura, 0.01, 1),
      altura: entre(c.altura, 0.01, 1),
      obrigatorio: c.obrigatorio !== false,
      rotulo: c.rotulo ? String(c.rotulo).slice(0, 80) : null,
    }));
  if (linhas.length) {
    const { error } = await admin.from("assin_campos").insert(linhas);
    if (error) return erro(error.message, 500);
  }

  const mapa = Object.fromEntries(idPorChave);
  return NextResponse.json({ ok: true, destinatarios: mapa });
}

/** Rascunho, cancelado, recusado ou expirado podem ser apagados de vez. */
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento } = r;
  if (documento.status === "enviado" || documento.status === "concluido") {
    return erro("Envelopes enviados ou concluídos não podem ser apagados (são prova). Cancele em vez disso.", 409);
  }
  const caminhos = [documento.arquivo_path, documento.assinado_path].filter(Boolean) as string[];
  if (caminhos.length) await admin.storage.from(BUCKET).remove(caminhos);
  await admin.from("assin_documentos").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
