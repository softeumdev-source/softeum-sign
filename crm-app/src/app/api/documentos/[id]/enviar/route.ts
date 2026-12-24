import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { infoDaRequisicao, origemDoApp, registrarEvento } from "@/lib/assinatura/servidor";
import { convidarLiberados, liberarVez, participa } from "@/lib/assinatura/fluxo";

export const maxDuration = 120;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento, ctx } = r;

  if (documento.status !== "rascunho") return erro("Este envelope já foi enviado.", 409);
  if (!documento.paginas || !documento.hash_original) return erro("O PDF ainda não foi processado.", 422);
  if (documento.expira_em && new Date(documento.expira_em) <= new Date()) {
    return erro("A data de expiração já passou. Ajuste antes de enviar.", 422);
  }

  const { data: destinatarios } = await admin.from("assin_destinatarios").select("*").eq("documento_id", id);
  const lista = destinatarios || [];
  if (!lista.some(participa)) return erro("Inclua pelo menos uma pessoa que precise assinar ou aprovar.", 422);

  const { data: campos } = await admin.from("assin_campos").select("destinatario_id, tipo").eq("documento_id", id);
  const semCampo = lista.filter((d) => d.papel === "copia" && (campos || []).some((c) => c.destinatario_id === d.id));
  if (semCampo.length) return erro(`${semCampo[0].nome} só recebe cópia e não pode ter campos.`, 422);

  // A trava vem ANTES dos tokens: dois cliques em "Enviar" geravam links duas
  // vezes, e o primeiro e-mail chegava com um link que já não valia.
  const agora = new Date().toISOString();
  const { data: travado } = await admin
    .from("assin_documentos")
    .update({ status: "enviado", enviado_em: agora })
    .eq("id", id)
    .eq("status", "rascunho")
    .select("id");
  if (!travado?.length) return erro("Este envelope já foi enviado.", 409);

  // Tokens novos no envio: nenhum link gerado durante o rascunho vale.
  for (const d of lista) {
    const { error } = await admin
      .from("assin_destinatarios")
      .update({ token: randomBytes(24).toString("hex"), status: "aguardando", enviado_em: null })
      .eq("id", d.id);
    if (error) {
      await admin.from("assin_documentos").update({ status: "rascunho", enviado_em: null }).eq("id", id);
      return erro("Não foi possível enviar agora. Tente de novo.", 500);
    }
  }
  const { ip, userAgent } = infoDaRequisicao(request);
  await registrarEvento(admin, {
    documento_id: id,
    usuario_id: ctx.usuario.id,
    tipo: "enviado",
    descricao: `${ctx.usuario.nome} enviou o envelope para ${lista.filter(participa).length} pessoa(s)`,
    ip,
    user_agent: userAgent,
  });

  const liberados = await liberarVez(admin, id);
  const falhas = await convidarLiberados(admin, liberados, origemDoApp(request), ctx.usuario.id);
  return NextResponse.json({ ok: true, liberados: liberados?.pessoas.length || 0, falhas });
}
