import { NextResponse } from "next/server";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { origemDoApp } from "@/lib/assinatura/servidor";
import { convidar } from "@/lib/assinatura/fluxo";

/** Reenvia o link para quem está com a vez (ou só para um destinatário). */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento, ctx } = r;
  if (documento.status !== "enviado") return erro("Só envelopes aguardando assinatura recebem lembrete.", 409);

  const body = await request.json().catch(() => ({}));
  let q = admin.from("assin_destinatarios").select("*").eq("documento_id", id).in("status", ["pendente", "visualizado"]);
  if (body.destinatario_id) q = q.eq("id", String(body.destinatario_id));
  const { data: alvos } = await q;
  if (!alvos?.length) return erro("Ninguém está com a vez agora.", 422);

  // Lembrar também destrava quem errou o código de acesso 5 vezes.
  await admin.from("assin_destinatarios").update({ codigo_tentativas: 0 }).in("id", alvos.map((d) => d.id)).gt("codigo_tentativas", 0);

  let enviados = 0;
  const falhas: string[] = [];
  for (const d of alvos) {
    const res = await convidar(admin, documento, d, origemDoApp(request), { lembrete: true, usuarioId: ctx.usuario.id });
    if (res.enviado) enviados++;
    else falhas.push(`${d.email}: ${res.erro}`);
  }
  await admin.from("assin_documentos").update({ ultimo_lembrete_em: new Date().toISOString() }).eq("id", id);
  return NextResponse.json({ ok: true, enviados, falhas });
}
