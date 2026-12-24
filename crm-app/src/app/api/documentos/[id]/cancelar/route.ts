import { NextResponse, after } from "next/server";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { infoDaRequisicao, registrarEvento } from "@/lib/assinatura/servidor";
import { emailAviso, enviarMensagem } from "@/lib/assinatura/email";
import { escaparHtml } from "@/lib/gmail/corpo";
import { remetenteDo } from "@/lib/assinatura/fluxo";

/** Anula o envelope: os links param de funcionar e quem já recebeu é avisado. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento, ctx } = r;
  if (documento.status !== "enviado") return erro("Só envelopes em andamento podem ser cancelados.", 409);

  const body = await request.json().catch(() => ({}));
  const motivo = String(body.motivo || "").trim().slice(0, 500);
  if (!motivo) return erro("Informe o motivo do cancelamento.");

  const { data: mudou } = await admin
    .from("assin_documentos")
    .update({ status: "cancelado", cancelado_em: new Date().toISOString(), motivo_cancelamento: motivo })
    .eq("id", id)
    .eq("status", "enviado")
    .select("id");
  if (!mudou?.length) return erro("Este envelope acabou de ser encerrado. Atualize a página.", 409);

  const { ip, userAgent } = infoDaRequisicao(request);
  await registrarEvento(admin, {
    documento_id: id,
    usuario_id: ctx.usuario.id,
    tipo: "cancelado",
    descricao: `${ctx.usuario.nome} cancelou o envelope. Motivo: ${motivo}`,
    ip,
    user_agent: userAgent,
  });

  const { data: avisar } = await admin
    .from("assin_destinatarios")
    .select("nome, email, status")
    .eq("documento_id", id)
    .neq("status", "aguardando");
  const remetente = await remetenteDo(admin, documento);
  after(async () => {
    for (const d of avisar || []) await enviarMensagem(admin, documento.tenant_id, {
      para: d.email,
      assunto: `Cancelado: "${documento.titulo}"`,
      nomeDoRemetente: ctx.usuario.nome,
      responderPara: remetente.email,
      html: emailAviso({
        nome: d.nome,
        titulo: documento.titulo,
        texto: `${escaparHtml(ctx.usuario.nome)} cancelou este envelope. Não é mais necessário assinar.<br/><br/><strong>Motivo:</strong> ${escaparHtml(motivo)}`,
      }),
    });
  });
  return NextResponse.json({ ok: true });
}
