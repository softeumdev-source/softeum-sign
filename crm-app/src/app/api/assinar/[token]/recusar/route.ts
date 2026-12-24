import { NextResponse, after } from "next/server";
import { MENSAGEM_DO_CODIGO, carregarPorToken, conferirCodigo } from "@/lib/assinatura/publico";
import { infoDaRequisicao, origemDoApp, registrarEvento } from "@/lib/assinatura/servidor";
import { avisarRemetente } from "@/lib/assinatura/fluxo";

/** Recusar encerra o envelope inteiro, como no DocuSign. */
export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const r = await carregarPorToken(token, request);
  if (!r.ok) return NextResponse.json({ error: r.mensagem }, { status: r.status });
  const { admin, destinatario: eu, documento } = r;

  const body = await request.json().catch(() => ({}));
  const conferencia = await conferirCodigo(admin, eu, body.codigo);
  if (conferencia !== "ok") return NextResponse.json({ error: MENSAGEM_DO_CODIGO[conferencia] }, { status: 403 });
  if (documento.status !== "enviado") return NextResponse.json({ error: "Este envelope já foi encerrado." }, { status: 409 });
  if (eu.papel === "copia" || eu.status === "assinado" || eu.status === "aguardando") {
    return NextResponse.json({ error: "Não é possível recusar agora." }, { status: 409 });
  }
  const motivo = String(body.motivo || "").trim().slice(0, 1000);
  if (!motivo) return NextResponse.json({ error: "Conte o motivo da recusa." }, { status: 422 });

  const agora = new Date().toISOString();
  const { ip, userAgent } = infoDaRequisicao(request);
  const { data: mudou } = await admin
    .from("assin_destinatarios")
    .update({ status: "recusado", recusado_em: agora, motivo_recusa: motivo, ip, user_agent: userAgent })
    .eq("id", eu.id)
    .in("status", ["pendente", "visualizado"])
    .select("id");
  if (!mudou?.length) return NextResponse.json({ error: "Não é possível recusar agora." }, { status: 409 });
  await admin.from("assin_documentos").update({ status: "recusado" }).eq("id", documento.id).eq("status", "enviado");
  await registrarEvento(admin, {
    documento_id: documento.id,
    destinatario_id: eu.id,
    tipo: "recusado",
    descricao: `${eu.nome} <${eu.email}> recusou assinar. Motivo: ${motivo}`,
    ip,
    user_agent: userAgent,
  });
  const origem = origemDoApp(request);
  after(() => avisarRemetente(
    admin,
    documento,
    origem,
    `Recusado: "${documento.titulo}"`,
    `${eu.nome} (${eu.email}) recusou assinar o documento. Motivo: ${motivo}`,
  ));
  return NextResponse.json({ ok: true });
}
