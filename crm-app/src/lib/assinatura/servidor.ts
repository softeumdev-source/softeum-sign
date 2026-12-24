import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";

export type Admin = SupabaseClient<Database>;

export const BUCKET = "assinaturas";

export function sha256(bytes: Uint8Array | ArrayBuffer | string): string {
  const h = createHash("sha256");
  h.update(typeof bytes === "string" ? bytes : Buffer.from(bytes as ArrayBuffer));
  return h.digest("hex");
}

export function infoDaRequisicao(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "desconhecido";
  const userAgent = (request.headers.get("user-agent") || "desconhecido").slice(0, 400);
  return { ip, userAgent };
}

export function origemDoApp(request: Request): string {
  return (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/+$/, "");
}

export function linkDeAssinatura(origem: string, token: string) {
  return `${origem}/assinar/${token}`;
}

/** Quem está logado, com o tenant. Nulo quando não há sessão válida. */
export async function contextoDoUsuario() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: usuario } = await supabase
    .from("usuarios")
    .select("id, tenant_id, nome, email, role, tenant:tenants!usuarios_tenant_id_fkey(id, nome)")
    .eq("id", user.id)
    .single();
  if (!usuario?.tenant_id) return null;
  const tenant = usuario.tenant as unknown as { id: string; nome: string } | null;
  return {
    supabase,
    usuario: {
      id: usuario.id,
      tenant_id: usuario.tenant_id,
      nome: usuario.nome,
      email: usuario.email,
      role: usuario.role,
    },
    empresa: tenant?.nome || "Softeum",
  };
}

export async function registrarEvento(
  admin: Admin,
  e: {
    documento_id: string;
    tipo: string;
    descricao: string;
    destinatario_id?: string | null;
    usuario_id?: string | null;
    ip?: string | null;
    user_agent?: string | null;
  },
) {
  const { error } = await admin.from("assin_eventos").insert({
    documento_id: e.documento_id,
    tipo: e.tipo,
    descricao: e.descricao,
    destinatario_id: e.destinatario_id ?? null,
    usuario_id: e.usuario_id ?? null,
    ip: e.ip ?? null,
    user_agent: e.user_agent ?? null,
  });
  if (error) console.error("[assinatura] falha ao registrar evento", error.message);
}

export { dataBR, dataHoraBR } from "@/lib/assinatura/datas";

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
