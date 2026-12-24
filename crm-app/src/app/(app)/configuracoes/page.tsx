import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, temServiceRole } from "@/lib/supabase/admin";
import { caixasDeSaida } from "@/lib/gmail/caixa";
import { ESCOPO_GMAIL_ENVIO } from "@/lib/google/escopos";
import { temGoogleConfigurado } from "@/lib/google/config";
import { temResendConfigurado } from "@/lib/resend";
import { Configuracoes } from "@/components/configuracoes/Configuracoes";

export const metadata: Metadata = { title: "Configurações" };

export default async function PaginaConfiguracoes({ searchParams }: { searchParams: Promise<{ aba?: string; google?: string; google_erro?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: eu } = await supabase
    .from("usuarios")
    .select("id, nome, email, role, tenant_id, tenant:tenants!usuarios_tenant_id_fkey(nome)")
    .eq("id", user!.id)
    .single();

  const [{ data: equipe }, { data: convites }] = await Promise.all([
    supabase.from("usuarios").select("id, nome, email, role, ativo").order("nome"),
    supabase.from("convites").select("id, email, role, status, criado_em").eq("status", "pendente").order("criado_em", { ascending: false }),
  ]);

  let caixa: { email: string; nome: string | null } | null = null;
  let minhaConexao: { email: string; podeEnviar: boolean } | null = null;
  if (temServiceRole() && eu?.tenant_id) {
    const admin = createAdminClient();
    const c = (await caixasDeSaida(admin, [eu.tenant_id]).catch(() => null))?.get(eu.tenant_id);
    if (c) caixa = { email: c.email, nome: c.nome };
    const { data: g } = await admin.from("integracoes_google").select("email_google, escopos, refresh_token_id").eq("usuario_id", eu.id).maybeSingle();
    if (g?.refresh_token_id) minhaConexao = { email: g.email_google, podeEnviar: (g.escopos || []).includes(ESCOPO_GMAIL_ENVIO) };
  }

  return (
    <Configuracoes
      abaInicial={sp.aba || "perfil"}
      erroGoogle={sp.google_erro || null}
      googleConectado={sp.google === "conectado"}
      eu={{ nome: eu?.nome || "", email: eu?.email || "", admin: eu?.role === "admin" }}
      empresa={(eu?.tenant as unknown as { nome?: string } | null)?.nome || ""}
      equipe={equipe || []}
      convites={convites || []}
      email={{ caixa, minhaConexao, googleDisponivel: temGoogleConfigurado(), resend: temResendConfigurado() }}
    />
  );
}
