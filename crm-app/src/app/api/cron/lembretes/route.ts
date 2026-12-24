import { NextResponse } from "next/server";
import { createAdminClient, temServiceRole } from "@/lib/supabase/admin";
import { origemDoApp, type Admin } from "@/lib/assinatura/servidor";
import { avisarConclusao, avisarExpiracao, convidar, expirar, gerarViaAssinada } from "@/lib/assinatura/fluxo";
import type { Documento } from "@/lib/types";

export const maxDuration = 300;

const DIA = 24 * 60 * 60 * 1000;
const HORA = 60 * 60 * 1000;
const LOTE = 200;

/**
 * Rotina diária (Vercel Cron): expira o que passou do prazo, lembra quem está
 * com a vez há mais de `lembrete_dias` dias e retoma conclusões que falharam.
 */
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!temServiceRole()) return NextResponse.json({ error: "Sem service role." }, { status: 500 });

  const admin = createAdminClient();
  const origem = origemDoApp(request);
  const agora = new Date();
  const total = { expirados: 0, lembretes: 0, retomados: 0, erros: 0 };

  // Um envelope com problema não pode deixar os outros sem lembrete.
  const cuidar = async (doc: Documento, f: () => Promise<void>) => {
    try {
      await f();
    } catch (e) {
      total.erros++;
      console.error("[cron] envelope", doc.id, e);
    }
  };

  for await (const doc of emLotes(admin, "enviado")) {
    await cuidar(doc, async () => {
      if (doc.expira_em && new Date(doc.expira_em) < agora) {
        if (await expirar(admin, doc.id)) {
          total.expirados++;
          await avisarExpiracao(admin, doc, origem);
        }
        return;
      }
      if (!doc.lembrete_dias) return;
      const { data: alvos } = await admin
        .from("assin_destinatarios")
        .select("*")
        .eq("documento_id", doc.id)
        .in("status", ["pendente", "visualizado"]);
      for (const d of alvos || []) {
        // Conta de quando a PESSOA foi convidada: o segundo da fila não pode
        // ser cobrado um dia depois só porque o envelope é antigo.
        const referencia = new Date(d.ultimo_lembrete_em || d.enviado_em || doc.enviado_em || doc.criado_em).getTime();
        if (agora.getTime() - referencia < doc.lembrete_dias * DIA - HORA) continue;
        const r = await convidar(admin, doc, d, origem, { lembrete: true });
        if (r.enviado) total.lembretes++;
      }
    });
  }

  for await (const doc of emLotes(admin, "concluido", true)) {
    await cuidar(doc, async () => {
      if ((await gerarViaAssinada(admin, doc.id)) !== "pronto") return;
      await avisarConclusao(admin, doc.id, origem);
      total.retomados++;
    });
  }
  return NextResponse.json({ ok: true, ...total });
}

/** Todos os envelopes da situação, em páginas por id (que não muda enquanto se percorre). */
async function* emLotes(admin: Admin, status: string, semAviso = false): AsyncGenerator<Documento> {
  let ultimo: string | null = null;
  for (;;) {
    let q = admin.from("assin_documentos").select("*").eq("status", status).order("id").limit(LOTE);
    if (semAviso) q = q.is("conclusao_avisada_em", null);
    if (ultimo) q = q.gt("id", ultimo);
    const { data, error }: { data: Documento[] | null; error: { message: string } | null } = await q;
    if (error) throw new Error(error.message);
    yield* data || [];
    if (!data || data.length < LOTE) return;
    ultimo = data[data.length - 1].id;
  }
}
