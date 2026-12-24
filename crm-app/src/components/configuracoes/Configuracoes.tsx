"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Mail, Send, User, UserPlus, Users, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";
import { Alerta, Botao, Campo, Entrada } from "@/components/ui";
import { ROTULO_PAPEL_USUARIO } from "@/lib/types";
import { iniciais } from "@/components/documentos/Status";

type Props = {
  abaInicial: string;
  erroGoogle: string | null;
  googleConectado: boolean;
  eu: { nome: string; email: string; admin: boolean };
  empresa: string;
  equipe: { id: string; nome: string; email: string; role: string; ativo: boolean | null }[];
  convites: { id: string; email: string; role: string; status: string; criado_em: string | null }[];
  email: {
    caixa: { email: string; nome: string | null } | null;
    minhaConexao: { email: string; podeEnviar: boolean } | null;
    googleDisponivel: boolean;
    resend: boolean;
  };
};

const ABAS = [
  { id: "perfil", rotulo: "Meu perfil", icone: User },
  { id: "empresa", rotulo: "Empresa", icone: Building2 },
  { id: "equipe", rotulo: "Equipe", icone: Users },
  { id: "email", rotulo: "Envio de e-mails", icone: Mail },
];

const ERROS_DO_GOOGLE: Record<string, string> = {
  access_denied: "a permissão não foi concedida.",
  state_invalido: "o pedido venceu. Tente conectar de novo.",
  sem_sessao: "sua sessão expirou. Entre e tente de novo.",
  sem_service_role: "o servidor não está configurado para guardar a conexão.",
  sem_refresh_token: "o Google não liberou o acesso contínuo. Remova o app em myaccount.google.com/permissions e conecte de novo.",
};

/** Círculo preto com as iniciais (pessoas da equipe). */
function Bolinha({ nome: n, tamanho = "md" }: { nome: string; tamanho?: "sm" | "md" }) {
  return (
    <span
      title={n}
      className={`flex shrink-0 items-center justify-center rounded-full bg-tinta font-semibold text-fundo ring-2 ring-superficie ${tamanho === "sm" ? "h-7 w-7 text-[10px]" : "h-10 w-10 text-rotulo"}`}
    >
      {iniciais(n)}
    </span>
  );
}

async function patch(corpo: unknown) {
  const r = await fetch("/api/configuracoes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Falha ao salvar.");
}

export function Configuracoes(p: Props) {
  const router = useRouter();
  const [aba, setAba] = useState(ABAS.some((a) => a.id === p.abaInicial) ? p.abaInicial : "perfil");
  const [nome, setNome] = useState(p.eu.nome);
  const [empresa, setEmpresa] = useState(p.empresa);
  const [convite, setConvite] = useState({ nome: "", email: "", role: "vendedor" });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tom: "ok" | "risco"; texto: string } | null>(
    p.erroGoogle
      ? { tom: "risco", texto: `A conexão com o Google falhou: ${ERROS_DO_GOOGLE[p.erroGoogle] || p.erroGoogle}` }
      : p.googleConectado
        ? { tom: "ok", texto: "Conta Google conectada." }
        : null,
  );

  const rodar = async (f: () => Promise<string>) => {
    setOcupado(true);
    setAviso(null);
    try {
      setAviso({ tom: "ok", texto: await f() });
      router.refresh();
    } catch (e) {
      setAviso({ tom: "risco", texto: e instanceof Error ? e.message : "Falha." });
    } finally {
      setOcupado(false);
    }
  };

  const papelEu = p.eu.admin ? "Administrador" : "Membro";
  const statusEmail = p.email.caixa ? "Gmail" : p.email.resend ? "Sistema" : "Manual";
  const trocar = (id: string) => {
    setAba(id);
    setAviso(null);
  };


  return (
    <div className="mx-auto max-w-pagina px-4 pb-12 pt-4 sm:px-6">
      {/* ===== Cabeçalho ===== */}
      <p className="text-rotulo text-tinta-suave">{p.empresa || "Sua empresa"} · {papelEu}</p>
      <h1 className="mt-1 text-5xl font-light leading-none tracking-tight">Configurações</h1>

      {/* ===== Resumo em cartões (também levam à seção) ===== */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button type="button" onClick={() => trocar("perfil")} className="foco flex min-h-36 flex-col rounded-3xl bg-superficie p-5 text-left shadow-cartao transition-[transform] duration-150 ease-out hover:-translate-y-0.5">
          <span className="text-rotulo text-tinta-suave">Você</span>
          <span className="mt-auto flex items-center gap-3">
            <Bolinha nome={nome || p.eu.email} />
            <span className="min-w-0">
              <span className="block truncate text-corpo-lg font-light">{nome || "Sem nome"}</span>
              <span className="block text-rotulo text-tinta-fraca">{papelEu}</span>
            </span>
          </span>
        </button>
        <button type="button" onClick={() => trocar("equipe")} className="foco flex min-h-36 flex-col rounded-3xl bg-superficie p-5 text-left shadow-cartao transition-[transform] duration-150 ease-out hover:-translate-y-0.5">
          <span className="text-rotulo text-tinta-suave">Equipe</span>
          <span className="mt-auto flex items-end justify-between gap-3">
            <span className="text-5xl font-light leading-none tracking-tight tabular">
              {p.equipe.length}
              <span className="ml-1 text-rotulo font-normal tracking-normal text-tinta-fraca">{p.equipe.length === 1 ? "pessoa" : "pessoas"}</span>
            </span>
            <span className="flex -space-x-2">
              {p.equipe.slice(0, 4).map((u) => <Bolinha key={u.id} nome={u.nome} tamanho="sm" />)}
            </span>
          </span>
        </button>
        <button type="button" onClick={() => trocar("equipe")} className="foco flex min-h-36 flex-col rounded-3xl bg-superficie p-5 text-left shadow-cartao transition-[transform] duration-150 ease-out hover:-translate-y-0.5">
          <span className="text-rotulo text-tinta-suave">Convites pendentes</span>
          <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{p.convites.length}</span>
        </button>
        <button type="button" onClick={() => trocar("email")} className="foco flex min-h-36 flex-col rounded-3xl bg-superficie p-5 text-left shadow-cartao transition-[transform] duration-150 ease-out hover:-translate-y-0.5">
          <span className="flex items-center justify-between text-rotulo text-tinta-suave">
            Envio de e-mails
            <span className={`h-2 w-2 rounded-full ${p.email.caixa ? "bg-ok" : p.email.resend ? "bg-tinta" : "bg-alerta"}`} aria-hidden />
          </span>
          <span className="mt-auto text-5xl font-light leading-none tracking-tight">{statusEmail}</span>
          <span className="mt-2 truncate text-rotulo text-tinta-fraca">{p.email.caixa ? p.email.caixa.email : p.email.resend ? "serviço de e-mail do sistema" : "copie o link no envelope"}</span>
        </button>
      </div>

      {/* ===== Seções em pílula ===== */}
      <nav aria-label="Seções" className="mt-6 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-superficie p-1 shadow-cartao">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => trocar(a.id)}
            aria-current={aba === a.id ? "true" : undefined}
            className={`foco flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-rotulo font-medium transition-[background-color,color] duration-150 ease-out ${
              aba === a.id ? "bg-acento-solido text-acento-tinta" : "text-tinta-suave hover:bg-recuo hover:text-tinta"
            }`}
          >
            <a.icone className="h-3.5 w-3.5" aria-hidden /> {a.rotulo}
          </button>
        ))}
      </nav>

      {aviso && <Alerta tom={aviso.tom} className="mt-4" urgente={aviso.tom === "risco"}>{aviso.texto}</Alerta>}

      <section className="mt-4">
        {/* ----- Perfil: formulário + prévia de como o nome aparece no e-mail ----- */}
        {aba === "perfil" && (
          <div className="entra-aba grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="rounded-3xl bg-superficie p-7 shadow-cartao">
              <h2 className="text-2xl font-light tracking-tight">Meu perfil</h2>
              <p className="mt-1 text-corpo text-tinta-suave">Seu nome aparece nos e-mails como remetente.</p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Nome">{(x) => <Entrada {...x} value={nome} onChange={(e) => setNome(e.target.value)} />}</Campo>
                <Campo rotulo="E-mail" dica="É o e-mail de acesso; não muda por aqui.">{(x) => <Entrada {...x} value={p.eu.email} disabled />}</Campo>
              </div>
              <Botao className="mt-6" variante="primario" carregando={ocupado} onClick={() => rodar(async () => { await patch({ nome }); return "Perfil salvo."; })}>Salvar</Botao>
            </div>
            <div className="flex flex-col rounded-3xl bg-noite p-6 text-white ring-1 ring-noite-fio">
              <p className="text-rotulo text-noite-tinta">Como aparece na caixa de entrada</p>
              <div className="mt-5 rounded-2xl bg-noite-2 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-rotulo font-semibold text-noite">{iniciais(nome || "?")}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-corpo font-medium">{nome || "Você"} via Softeum Sign</span>
                    <span className="block truncate text-[11px] text-noite-tinta">{p.email.caixa?.email || "assina@softeum.com.br"}</span>
                  </span>
                </div>
                <p className="mt-3 truncate text-rotulo">{nome || "Você"} enviou “Contrato” para você assinar</p>
                <p className="truncate text-[11px] text-noite-tinta">Olá! Você tem um documento para assinar…</p>
              </div>
              <div className="cartao-brilho mt-auto h-24 rounded-2xl" aria-hidden />
            </div>
          </div>
        )}

        {/* ----- Empresa: formulário + prévia do certificado ----- */}
        {aba === "empresa" && (
          <div className="entra-aba grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="rounded-3xl bg-superficie p-7 shadow-cartao">
              <h2 className="text-2xl font-light tracking-tight">Empresa</h2>
              <p className="mt-1 text-corpo text-tinta-suave">O nome da empresa aparece para quem assina e no certificado de conclusão.</p>
              <Campo rotulo="Nome da empresa" className="mt-6 max-w-md">
                {(x) => <Entrada {...x} value={empresa} disabled={!p.eu.admin} onChange={(e) => setEmpresa(e.target.value)} />}
              </Campo>
              {p.eu.admin ? (
                <Botao className="mt-6" variante="primario" carregando={ocupado} onClick={() => rodar(async () => { await patch({ empresa }); return "Empresa salva."; })}>Salvar</Botao>
              ) : (
                <p className="mt-4 rounded-full bg-recuo px-4 py-2 text-rotulo text-tinta-suave">Só administradores alteram estes dados.</p>
              )}
            </div>
            <div className="flex flex-col rounded-3xl bg-noite p-6 text-white ring-1 ring-noite-fio">
              <p className="flex items-center justify-between text-rotulo text-noite-tinta">
                No certificado de conclusão <ShieldCheck className="h-4 w-4" aria-hidden />
              </p>
              <p className="mt-6 text-[11px] uppercase tracking-widest text-noite-tinta">Enviado por</p>
              <p className="mt-1 break-words text-4xl font-light leading-tight tracking-tight">{empresa || "Sua empresa"}</p>
              <div className="mt-auto flex gap-2 pt-6" aria-hidden>
                <span className="cartao-brilho h-16 flex-1 rounded-2xl" />
                <span className="cartao-brilho forma-2 h-16 flex-1 rounded-2xl" />
                <span className="cartao-brilho forma-3 h-16 flex-1 rounded-2xl" />
              </div>
            </div>
          </div>
        )}

        {/* ----- Equipe ----- */}
        {aba === "equipe" && (
          <div className="entra-aba grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="rounded-3xl bg-superficie p-3 shadow-cartao">
              <div className="flex items-end justify-between px-4 pb-2 pt-4">
                <div>
                  <h2 className="text-2xl font-light tracking-tight">Equipe</h2>
                  <p className="text-rotulo text-tinta-suave">Todos da equipe veem e acompanham os envelopes da empresa.</p>
                </div>
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {p.equipe.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-4 hover:bg-recuo">
                    <Bolinha nome={u.nome} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-corpo font-medium">{u.nome}</p>
                      <p className="truncate text-rotulo text-tinta-suave">{u.email}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-rotulo ${u.role === "admin" ? "bg-tinta text-fundo" : "bg-recuo text-tinta-suave"}`}>
                      {ROTULO_PAPEL_USUARIO[u.role] || u.role}
                    </span>
                  </li>
                ))}
                {p.convites.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-2 hover:bg-recuo">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-fio-forte text-tinta-fraca"><Send className="h-4 w-4" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-corpo">{c.email}</p>
                      <p className="text-rotulo text-alerta">Convite pendente</p>
                    </div>
                    <Botao tamanho="sm" onClick={() => rodar(async () => {
                      const r = await fetch("/api/equipe/reenviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conviteId: c.id }) });
                      const j = await r.json();
                      if (!r.ok) throw new Error(j.error || "Falha.");
                      return j.emailEnviado ? "Convite reenviado." : `Não foi possível enviar o e-mail. Link: ${j.link}`;
                    })}>Reenviar</Botao>
                  </li>
                ))}
              </ul>
            </div>

            {p.eu.admin ? (
              <div className="rounded-3xl bg-noite p-6 text-white ring-1 ring-noite-fio">
                <h2 className="text-2xl font-light tracking-tight">Convidar pessoa</h2>
                <p className="mt-1 text-rotulo text-noite-tinta">A pessoa recebe um e-mail com o link para criar a senha.</p>
                <div className="mt-5 flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-rotulo text-noite-tinta">Nome</span>
                    <input
                      value={convite.nome}
                      onChange={(e) => setConvite({ ...convite, nome: e.target.value })}
                      className="foco h-11 rounded-full bg-noite-2 px-4 text-corpo text-white ring-1 ring-noite-fio placeholder:text-noite-tinta"
                      placeholder="Nome completo"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-rotulo text-noite-tinta">E-mail</span>
                    <input
                      type="email"
                      value={convite.email}
                      onChange={(e) => setConvite({ ...convite, email: e.target.value })}
                      className="foco h-11 rounded-full bg-noite-2 px-4 text-corpo text-white ring-1 ring-noite-fio placeholder:text-noite-tinta"
                      placeholder="pessoa@empresa.com"
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="text-rotulo text-noite-tinta">Papel</span>
                    <div className="flex w-fit gap-1 rounded-full bg-noite-2 p-1" role="radiogroup" aria-label="Papel">
                      {[["vendedor", "Membro"], ["admin", "Administrador"]].map(([v, r]) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={convite.role === v}
                          onClick={() => setConvite({ ...convite, role: v })}
                          className={`foco rounded-full px-4 py-1.5 text-rotulo font-medium transition-[background-color,color] duration-150 ease-out ${convite.role === v ? "bg-white text-noite" : "text-noite-tinta hover:text-white"}`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => rodar(async () => {
                    const r = await fetch("/api/equipe/convidar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(convite) });
                    const j = await r.json();
                    if (!r.ok) throw new Error(j.error || "Falha.");
                    setConvite({ nome: "", email: "", role: "vendedor" });
                    return j.emailEnviado ? "Convite enviado por e-mail." : `Convite criado, mas o e-mail não saiu. Envie este link: ${j.link}`;
                  })}
                  className="foco mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-corpo font-semibold text-noite transition-[transform] duration-150 ease-out hover:scale-[1.01] active:scale-98 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" aria-hidden /> Enviar convite
                </button>
              </div>
            ) : (
              <p className="h-fit rounded-3xl bg-recuo p-5 text-rotulo text-tinta-suave">Só administradores convidam pessoas para a equipe.</p>
            )}
          </div>
        )}

        {/* ----- E-mail ----- */}
        {aba === "email" && (
          <div className="entra-aba grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="rounded-3xl bg-superficie p-7 shadow-cartao">
              <h2 className="text-2xl font-light tracking-tight">Envio de e-mails</h2>
              <p className="mt-1 text-corpo text-tinta-suave">
                Convites de assinatura, lembretes e a via final saem pela caixa Gmail conectada da empresa. Sem ela, saem pelo serviço de e-mail do sistema.
              </p>

              {p.email.googleDisponivel ? (
                <div className="mt-6 rounded-3xl bg-recuo p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-superficie text-tinta shadow-cartao"><Mail className="h-4 w-4" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-corpo font-medium">Sua conta Google</p>
                      <p className="truncate text-rotulo text-tinta-suave">
                        {p.email.minhaConexao ? `${p.email.minhaConexao.email}${p.email.minhaConexao.podeEnviar ? " · pode enviar e-mails" : " · sem permissão de envio"}` : "Não conectada"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a href="/api/google/conectar?escopo=gmail" className="foco inline-flex items-center rounded-full bg-superficie px-4.5 py-2.5 text-rotulo font-medium text-tinta shadow-cartao hover:bg-fundo">
                      {p.email.minhaConexao ? "Reconectar" : "Conectar Gmail"}
                    </a>
                    {p.eu.admin && p.email.minhaConexao?.podeEnviar && (
                      <Botao variante="primario" carregando={ocupado} onClick={() => rodar(async () => { await patch({ usar_minha_caixa: true }); return "Sua caixa passou a enviar os e-mails da empresa."; })}>
                        Usar minha caixa para enviar
                      </Botao>
                    )}
                    {p.eu.admin && p.email.caixa && (
                      <Botao variante="sutil" carregando={ocupado} onClick={() => rodar(async () => { await patch({ usar_minha_caixa: false }); return "Caixa desconectada do envio."; })}>
                        Parar de usar Gmail
                      </Botao>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-6 rounded-3xl bg-recuo p-5 text-rotulo text-tinta-suave">A conexão com o Google não está configurada neste ambiente.</p>
              )}
            </div>

            {/* Situação atual, como um cartão grande na faixa preta */}
            <div className="flex flex-col rounded-3xl bg-noite p-6 text-white ring-1 ring-noite-fio">
              <p className="flex items-center justify-between text-rotulo text-noite-tinta">
                Situação agora
                {p.email.caixa ? <CheckCircle2 className="h-4 w-4 text-ok" aria-hidden /> : <AlertTriangle className="h-4 w-4 text-alerta" aria-hidden />}
              </p>
              <p className="mt-6 text-4xl font-light leading-tight tracking-tight">
                {p.email.caixa ? "Enviando pelo Gmail" : p.email.resend ? "Enviando pelo sistema" : "Sem envio automático"}
              </p>
              <p className="mt-3 break-words text-rotulo text-noite-tinta">
                {p.email.caixa
                  ? `${p.email.caixa.email} · os destinatários veem “${p.email.caixa.nome || "Softeum"}” como remetente.`
                  : p.email.resend
                    ? "Os e-mails saem pelo serviço do sistema (Resend). Conecte um Gmail para sair pela caixa da empresa."
                    : "Nenhum serviço de e-mail configurado. Use “Copiar link” no envelope para enviar à mão."}
              </p>
              <div className={`mt-auto h-20 rounded-2xl ${p.email.caixa ? "cartao-brilho" : "cartao-apagado"}`} aria-hidden />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
