import { NextResponse, after } from "next/server";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { origemDoApp } from "@/lib/assinatura/servidor";
import { avisarConclusao, gerarViaAssinada } from "@/lib/assinatura/fluxo";

export const maxDuration = 120;

/** Tenta de novo gerar a via assinada de um envelope concluído que ficou sem PDF. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento } = r;
  if (documento.status !== "concluido") return erro("Só envelopes concluídos têm via assinada.", 409);

  const resultado = await gerarViaAssinada(admin, id);
  if (resultado === "ocupado") return erro("O PDF já está sendo gerado. Aguarde alguns minutos.", 409);
  if (resultado === "falhou") return erro("Não foi possível gerar o PDF assinado. O motivo está no histórico.", 500);
  const origem = origemDoApp(request);
  after(() => avisarConclusao(admin, id, origem));
  return NextResponse.json({ ok: true });
}
