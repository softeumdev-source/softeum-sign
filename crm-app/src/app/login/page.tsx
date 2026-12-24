"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { destinoSeguro } from "@/lib/destinoSeguro";
import { traduzirErroDeAcesso } from "@/lib/erros";
import { Loader2, Lock, Mail } from "lucide-react";
import { CAMPO_DE_ACESSO, MolduraDeAcesso } from "@/components/acesso/Moldura";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [modoRecuperar, setModoRecuperar] = useState(false);
  const [recuperado, setRecuperado] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setLoading(true);
    const supabase = createClient();

    if (modoRecuperar) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      });
      setLoading(false);
      if (error) {
        // A frase do Supabase vem em ingles ("For security purposes, you can
        // only request this after 51 seconds.") e caia inteira dentro de um
        // aviso em portugues, na PRIMEIRA tela que qualquer pessoa ve.
        setErro(traduzirErroDeAcesso(error.message));
        return;
      }
      setRecuperado(true);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setLoading(false);
    if (error) {
      setErro("E-mail ou senha inválidos.");
      return;
    }
    router.push(destinoSeguro(searchParams.get("next")));
    router.refresh();
  };

  const campo = CAMPO_DE_ACESSO;

  return (
    <MolduraDeAcesso
      sobretitulo="Assinatura eletrônica"
      titulo={["Softeum", "Sign"]}
      texto="Envie qualquer PDF, marque onde cada pessoa assina e acompanhe tudo em tempo real."
    >
      <h1 className="text-4xl font-light tracking-tight text-tinta">{modoRecuperar ? "Recuperar senha" : "Entrar"}</h1>
      <p className="mt-1 text-rotulo text-tinta-suave">
        {modoRecuperar ? "Enviamos um link para você criar uma senha nova." : "Envie e acompanhe documentos para assinatura."}
      </p>

      {recuperado ? (
        <div className="mt-6 space-y-4">
          <p className="rounded-3xl bg-ok-fraco p-4 text-corpo text-ok">
            Enviamos um link de redefinição de senha para <strong>{email}</strong>.
          </p>
          <button
            onClick={() => {
              setRecuperado(false);
              setModoRecuperar(false);
            }}
            className="foco w-full rounded-full bg-acento-solido py-3 text-corpo font-semibold text-acento-tinta hover:bg-acento-solido-hover"
          >
            Voltar ao login
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1 block pl-4 text-rotulo font-medium text-tinta-suave">
              E-mail
            </label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-fraca" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="você@softeum.com.br"
                className={campo}
              />
            </div>
          </div>

          {!modoRecuperar && (
            <div>
              <label htmlFor="login-senha" className="mb-1 block pl-4 text-rotulo font-medium text-tinta-suave">
                Senha
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-fraca" />
                <input
                  id="login-senha"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className={campo}
                />
              </div>
            </div>
          )}

          {erro && <p className="rounded-full bg-risco-fraco px-4 py-2.5 text-rotulo font-medium text-risco">{erro}</p>}

          <button
            type="submit"
            disabled={loading}
            className="foco flex w-full items-center justify-center gap-2 rounded-full bg-acento-solido py-3 text-corpo font-semibold text-acento-tinta transition-[background-color,transform] duration-150 ease-out hover:bg-acento-solido-hover active:scale-98 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {modoRecuperar ? "Enviar link de redefinição" : "Entrar"}
          </button>

          {/* Recuperar a senha é a saída de emergência: link discreto, não
              um segundo botão disputando atenção com o "Entrar". */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setModoRecuperar((v) => !v)}
              className="foco rounded-full px-3 py-1 text-rotulo font-medium text-tinta-suave hover:text-tinta hover:underline"
            >
              {modoRecuperar ? "Voltar ao login" : "Esqueci minha senha"}
            </button>
          </div>
        </form>
      )}
    </MolduraDeAcesso>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
