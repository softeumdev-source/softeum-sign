import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { emailValido, origemDoApp, registrarEvento, sha256 } from "@/lib/assinatura/servidor";
import { convidar, convidarLiberados, liberarVez } from "@/lib/assinatura/fluxo";

/**
 * Com o envelope JÁ ENVIADO:
 *  - POST  inclui mais uma pessoa (assina ao final da fila, ou junto se paralelo)
 *  - PATCH corrige nome/e-mail de quem ainda não assinou (o link antigo morre)
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento, ctx } = r;
  if (documento.status !== "enviado") return erro("Só é possível incluir pessoas num envelope em andamento.", 409);

  const body = await request.json().catch(() => ({}));
  const nome = String(body.nome || "").trim().slice(0, 120);
  const email = String(body.email || "").trim().toLowerCase();
  const papel = ["assinar", "aprovar", "copia"].includes(body.papel) ? body.papel : "assinar";
  if (!nome) return erro("Informe o nome.");
  if (!emailValido(email)) return erro("E-mail inválido.");

  const { data: atuais } = await admin.from("assin_destinatarios").select("ordem, cor, email").eq("documento_id", id);
  if ((atuais || []).some((a) => a.email === email && papel !== "copia")) return erro("Esta pessoa já está no envelope.", 409);
  const ordem = documento.ordem_sequencial ? Math.max(0, ...(atuais || []).map((a) => a.ordem)) + 1 : 1;
  const cor = Math.max(-1, ...(atuais || []).map((a) => a.cor)) + 1;
  const codigo = String(body.codigo_acesso || "").trim();

  const { data: novo, error } = await admin
    .from("assin_destinatarios")
    .insert({
      documento_id: id,
      nome,
      email,
      papel,
      ordem,
      cor,
      codigo_acesso_hash: codigo ? sha256(codigo.toLowerCase()) : null,
    })
    .select("*")
    .single();
  if (error || !novo) return erro(error?.message || "Falha ao incluir.", 500);

  await registrarEvento(admin, {
    documento_id: id,
    usuario_id: ctx.usuario.id,
    destinatario_id: novo.id,
    tipo: "adicionado",
    descricao: `${ctx.usuario.nome} incluiu ${nome} <${email}> no envelope`,
  });
  const falhas =
    papel === "copia" ? [] : await convidarLiberados(admin, await liberarVez(admin, id), origemDoApp(request), ctx.usuario.id);
  return NextResponse.json({ ok: true, id: novo.id, falhas });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento, ctx } = r;
  if (documento.status !== "enviado") return erro("Só é possível corrigir um envelope em andamento.", 409);

  const body = await request.json().catch(() => ({}));
  const { data: d } = await admin
    .from("assin_destinatarios")
    .select("*")
    .eq("id", String(body.destinatario_id || ""))
    .eq("documento_id", id)
    .maybeSingle();
  if (!d) return erro("Destinatário não encontrado.", 404);
  if (d.status === "assinado" || d.status === "recusado") return erro("Quem já concluiu não pode ser alterado.", 409);

  const nome = String(body.nome || d.nome).trim().slice(0, 120);
  const email = String(body.email || d.email).trim().toLowerCase();
  if (!emailValido(email)) return erro("E-mail inválido.");

  const trocouEmail = email !== d.email.toLowerCase();
  if (trocouEmail && d.papel !== "copia") {
    const { data: iguais } = await admin
      .from("assin_destinatarios")
      .select("id")
      .eq("documento_id", id)
      .eq("email", email)
      .neq("papel", "copia")
      .neq("id", d.id);
    if (iguais?.length) return erro("Esta pessoa já está no envelope.", 409);
  }

  // E-mail novo é outra pessoa: a visualização de quem recebeu por engano não
  // pode aparecer no certificado como se fosse dela.
  const { data: atualizado } = await admin
    .from("assin_destinatarios")
    .update({
      nome,
      email,
      token: randomBytes(24).toString("hex"),
      codigo_tentativas: 0,
      ...(trocouEmail
        ? {
            visualizado_em: null,
            ultimo_lembrete_em: null,
            ...(d.status === "visualizado" ? { status: "pendente" } : {}),
            ...(d.enviado_em ? { enviado_em: new Date().toISOString() } : {}),
          }
        : {}),
    })
    .eq("id", d.id)
    .eq("status", d.status)
    .select("*")
    .maybeSingle();
  if (!atualizado) return erro("A situação desta pessoa acabou de mudar. Atualize a página.", 409);

  await registrarEvento(admin, {
    documento_id: id,
    usuario_id: ctx.usuario.id,
    destinatario_id: d.id,
    tipo: "corrigido",
    descricao: `${ctx.usuario.nome} corrigiu o destinatário: ${d.nome} <${d.email}> → ${nome} <${email}>`,
  });
  let falhas: { nome: string; email: string; erro: string }[] = [];
  if ((atualizado.status === "pendente" || atualizado.status === "visualizado")) {
    const r = await convidar(admin, documento, atualizado, origemDoApp(request), { usuarioId: ctx.usuario.id });
    if (!r.enviado) falhas = [{ nome, email, erro: r.erro || "Falha ao enviar." }];
  }
  return NextResponse.json({ ok: true, falhas });
}
