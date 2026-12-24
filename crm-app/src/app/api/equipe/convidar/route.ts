import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { enviarEmail, temResendConfigurado } from "@/lib/resend";
import { emailAviso } from "@/lib/assinatura/email";
import { emailValido } from "@/lib/assinatura/servidor";
import { ehPapelValido } from "@/lib/types";

export async function POST(request: Request) {
  const corpo = await request.json().catch(() => ({}));
  const nome = String(corpo.nome || "").trim().slice(0, 120);
  // Minúsculas: o login do Supabase baixa a caixa, e um convite para
  // "Ana@x.com" criava uma conta em que ninguém conseguia entrar.
  const email = String(corpo.email || "").trim().toLowerCase();
  const role = corpo.role;
  if (!nome || !email) {
    return NextResponse.json({ error: "Nome e e-mail são obrigatórios." }, { status: 422 });
  }
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido." }, { status: 422 });
  const papel = role ?? "vendedor";
  if (!ehPapelValido(papel)) {
    return NextResponse.json({ error: `Papel inválido: ${String(role)}.` }, { status: 422 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { data, error } = await supabase.rpc("convidar_usuario", {
    p_email: email,
    p_nome: nome,
    p_role: papel,
  });
  if (error || !data || data.length === 0) {
    return NextResponse.json({ error: error?.message || "Erro ao convidar usuário." }, { status: 500 });
  }

  const { convite_id, token } = data[0];
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const link = `${origin}/aceitar-convite/${token}`;

  const resultado = await enviarEmail({
    to: email,
    subject: "Você foi convidado para o Softeum Sign",
    html: emailAviso({
      nome,
      titulo: "Acesso à equipe",
      texto: "Você foi convidado para enviar e acompanhar documentos para assinatura no Softeum Sign. Crie sua senha pelo botão abaixo.",
      link,
      rotuloLink: "Aceitar convite",
    }),
  });

  return NextResponse.json({
    convite_id,
    link,
    emailEnviado: resultado.sent,
    resendConfigurado: temResendConfigurado(),
    emailErro: resultado.error || null,
  });
}
