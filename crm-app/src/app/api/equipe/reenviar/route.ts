import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { enviarEmail, temResendConfigurado } from "@/lib/resend";
import { emailAviso } from "@/lib/assinatura/email";

export async function POST(request: Request) {
  const { conviteId } = await request.json().catch(() => ({}));
  if (!conviteId) return NextResponse.json({ error: "conviteId obrigatório." }, { status: 422 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { data: convite, error } = await supabase.from("convites").select("*").eq("id", conviteId).single();
  if (error || !convite) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404 });

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const link = `${origin}/aceitar-convite/${convite.token}`;
  const resultado = await enviarEmail({
    to: convite.email,
    subject: "Lembrete: seu convite para o Softeum Sign",
    html: emailAviso({
      nome: convite.email,
      titulo: "Acesso à equipe",
      texto: "Seu convite para o Softeum Sign ainda está esperando. Crie sua senha pelo botão abaixo.",
      link,
      rotuloLink: "Aceitar convite",
    }),
  });
  return NextResponse.json({ link, emailEnviado: resultado.sent, resendConfigurado: temResendConfigurado(), emailErro: resultado.error || null });
}
