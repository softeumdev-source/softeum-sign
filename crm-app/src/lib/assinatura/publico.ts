import { after } from "next/server";
import { createAdminClient, temServiceRole } from "@/lib/supabase/admin";
import { origemDoApp, sha256, type Admin } from "@/lib/assinatura/servidor";
import { avisarExpiracao, expirar, participa } from "@/lib/assinatura/fluxo";
import type { Destinatario, Documento } from "@/lib/types";

/**
 * O acesso do SIGNATÁRIO: sem login, a credencial é o token do link (192 bits)
 * e, quando o remetente pediu, um código de acesso combinado fora do e-mail.
 */
export async function carregarPorToken(token: string, request: Request): Promise<
  | { ok: true; admin: Admin; destinatario: Destinatario; documento: Documento; todos: Destinatario[] }
  | { ok: false; status: number; mensagem: string }
> {
  if (!temServiceRole()) return { ok: false, status: 500, mensagem: "Servidor sem SUPABASE_SERVICE_ROLE_KEY." };
  if (!/^[a-f0-9]{48}$/.test(token)) return { ok: false, status: 404, mensagem: "Link inválido." };
  const admin = createAdminClient();
  const { data: destinatario } = await admin.from("assin_destinatarios").select("*").eq("token", token).maybeSingle();
  if (!destinatario) return { ok: false, status: 404, mensagem: "Este link não é válido ou foi substituído por um mais novo." };
  const [{ data: documento }, { data: todos }] = await Promise.all([
    admin.from("assin_documentos").select("*").eq("id", destinatario.documento_id).single(),
    admin.from("assin_destinatarios").select("*").eq("documento_id", destinatario.documento_id).order("ordem"),
  ]);
  if (!documento || documento.status === "rascunho") return { ok: false, status: 404, mensagem: "Documento indisponível." };

  // Expiração preguiçosa: quem abre depois do prazo encontra o envelope expirado.
  if (documento.status === "enviado" && documento.expira_em && new Date(documento.expira_em) < new Date()) {
    if (await expirar(admin, documento.id)) {
      const origem = origemDoApp(request);
      after(() => avisarExpiracao(admin, documento, origem));
    }
    documento.status = "expirado";
  }
  return { ok: true, admin, destinatario, documento, todos: todos || [] };
}

export type ConferenciaDoCodigo = "ok" | "falta" | "errado" | "bloqueado";

export const MENSAGEM_DO_CODIGO: Record<Exclude<ConferenciaDoCodigo, "ok">, string> = {
  falta: "Informe o código de acesso.",
  errado: "Código de acesso incorreto. Confira com quem enviou o documento.",
  bloqueado: "Muitas tentativas erradas. Por segurança, este link foi bloqueado: peça a quem enviou para mandar um lembrete, que libera o acesso de novo.",
};

/**
 * Confere o código no banco, que conta os erros com a linha travada: depois de
 * 5 seguidos o link para de aceitar até o remetente mandar um lembrete.
 */
export async function conferirCodigo(admin: Admin, destinatario: Destinatario, codigo: string | null | undefined): Promise<ConferenciaDoCodigo> {
  if (!destinatario.codigo_acesso_hash) return "ok";
  const informado = String(codigo || "").trim().toLowerCase();
  if (!informado) return "falta";
  const { data, error } = await admin.rpc("assin_conferir_codigo", { p_destinatario: destinatario.id, p_hash: sha256(informado) });
  if (error) {
    console.error("[assinatura] falha ao conferir o código", error.message);
    return "errado";
  }
  return data === "ok" || data === "bloqueado" ? data : "errado";
}

/**
 * Quem pode ver o PDF: na sua vez, quem já assinou, quem só recebe cópia e
 * todos depois de concluído. Cancelado, recusado ou expirado, o link se fecha.
 */
export function podeVerPdf(destinatario: Pick<Destinatario, "papel" | "status">, documento: Pick<Documento, "status">): boolean {
  if (documento.status === "concluido" || destinatario.status === "assinado") return true;
  if (documento.status !== "enviado") return false;
  return destinatario.papel === "copia" || destinatario.status === "pendente" || destinatario.status === "visualizado";
}

/** Quem ainda não foi liberado (ordem sequencial) não pode assinar. */
export function estaForaDaVez(destinatario: Destinatario): boolean {
  return participa(destinatario) && destinatario.status === "aguardando";
}
