"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BellRing,
  Ban,
  Copy,
  Download,
  FileCheck2,
  Link2,
  PenLine,
  Pencil,
  UserPlus,
  CheckCircle2,
  History,
  Users,
  Eye,
  Send,
  XCircle,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import type { Campo as CampoT, Destinatario, Documento, Evento } from "@/lib/types";
import { ROTULO_PAPEL_DESTINATARIO, ROTULO_TIPO_CAMPO, corDoDestinatario, type PapelDestinatario, type TipoCampo } from "@/lib/types";
import { Avatar, SeloDoDestinatario, SeloDoDocumento } from "@/components/documentos/Status";
import { DocumentoPdf } from "@/components/pdf/DocumentoPdf";
import { ICONE_CAMPO } from "@/components/preparar/icones";
import { Abas, Alerta, AreaTexto, Botao, Campo, Entrada, Modal, PainelDaAba, Selecao } from "@/components/ui";
import { useSincronizacao } from "@/lib/supabase/realtime";

function dataHora(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

async function chamar(url: string, corpo?: unknown, metodo = "POST") {
  const r = await fetch(url, { method: metodo, headers: { "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Falha na operação.");
  return j;
}

const ICONE_EVENTO: Record<string, React.ComponentType<{ className?: string }>> = {
  criado: FileCheck2,
  enviado: Send,
  email: Send,
  lembrete: BellRing,
  visualizado: Eye,
  assinado: PenLine,
  aprovado: CheckCircle2,
  concluido: CheckCircle2,
  recusado: XCircle,
  cancelado: Ban,
  corrigido: Pencil,
  adicionado: UserPlus,
  expirado: History,
  baixado: Download,
  codigo: KeyRound,
  consentimento: ShieldCheck,
  erro: XCircle,
};

export function DetalheDoDocumento({
  documento: d,
  destinatarios,
  campos,
  eventos,
  meuEmail,
  remetente,
}: {
  documento: Documento;
  destinatarios: Destinatario[];
  campos: CampoT[];
  eventos: Evento[];
  meuEmail: string;
  remetente: string;
}) {
  const router = useRouter();
  const parametros = useSearchParams();
  const recemEnviado = parametros.get("enviado") === "1";
  const falhasNoEnvio = Number(parametros.get("falhas")) || 0;
  const [aba, setAba] = useState("pessoas");
  const [aviso, setAviso] = useState<{ tom: "ok" | "risco"; texto: string } | null>(
    !recemEnviado
      ? null
      : falhasNoEnvio
        ? { tom: "risco", texto: `Envelope enviado, mas o e-mail não saiu para ${falhasNoEnvio} pessoa(s). O motivo está no Histórico. Use "Lembrar" para tentar de novo ou "Copiar link" para mandar à mão.` }
        : { tom: "ok", texto: "Envelope enviado! Os convites foram mandados por e-mail." },
  );
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [incluir, setIncluir] = useState(false);
  const [novo, setNovo] = useState({ nome: "", email: "", papel: "assinar" as PapelDestinatario, codigo_acesso: "" });
  const [corrigir, setCorrigir] = useState<Destinatario | null>(null);
  const [correcao, setCorrecao] = useState({ nome: "", email: "" });
  const [erroModal, setErroModal] = useState<string | null>(null);

  useSincronizacao(() => router.refresh(), {
    canal: `envelope-${d.id}`,
    tabelas: [
      { tabela: "assin_documentos", filtro: `id=eq.${d.id}` },
      { tabela: "assin_destinatarios", filtro: `documento_id=eq.${d.id}` },
    ],
  });

  const emAndamento = d.status === "enviado";
  const participantes = destinatarios.filter((x) => x.papel !== "copia");
  const feitos = participantes.filter((x) => x.status === "assinado").length;
  const minha = destinatarios.find((x) => x.email.toLowerCase() === meuEmail.toLowerCase() && x.papel !== "copia" && (x.status === "pendente" || x.status === "visualizado"));

  const acao = async (chave: string, f: () => Promise<string>) => {
    setOcupado(chave);
    try {
      const texto = await f();
      setAviso({ tom: "ok", texto });
      router.refresh();
    } catch (e) {
      setAviso({ tom: "risco", texto: e instanceof Error ? e.message : "Falha." });
    } finally {
      setOcupado(null);
    }
  };

  const copiarLink = async (x: Destinatario) => {
    await navigator.clipboard.writeText(`${window.location.origin}/assinar/${x.token}`);
    setAviso({ tom: "ok", texto: `Link de ${x.nome} copiado. Ele é pessoal: envie só para essa pessoa.` });
  };

  const urlPdf = d.status === "concluido" && d.assinado_path ? `/api/documentos/${d.id}/arquivo?tipo=assinado` : `/api/documentos/${d.id}/arquivo`;
  const visualizaram = participantes.filter((x) => x.visualizado_em).length;
  const pct = participantes.length ? Math.round((feitos / participantes.length) * 100) : 0;
  const diaCurto = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—";
  const horaCurta = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <div className="mx-auto max-w-pagina px-4 pb-12 pt-4 sm:px-6">
      {/* ===== Cabeçalho: título grande e fino, ações em pílula ===== */}
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <Link
              href="/documentos"
              className="foco flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-superficie text-tinta-suave shadow-cartao hover:text-tinta"
              aria-label="Voltar aos envelopes"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
            </Link>
            <SeloDoDocumento status={d.status} />
            <span className="truncate text-rotulo text-tinta-fraca tabular">ID {d.id.slice(0, 8).toUpperCase()}</span>
          </div>
          <h1 className="mt-4 text-5xl font-light leading-[1.05] tracking-tight">{d.titulo}</h1>
          <p className="mt-3 text-rotulo text-tinta-suave">
            De {remetente} · Enviado em {dataHora(d.enviado_em)}
            {d.expira_em && emAndamento ? ` · Expira em ${new Date(d.expira_em).toLocaleDateString("pt-BR")}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {minha && (
            <Link href={`/assinar/${minha.token}`} className="foco inline-flex items-center gap-2 rounded-full bg-destaque px-5 py-2.5 text-rotulo font-semibold text-destaque-tinta hover:bg-destaque-hover">
              <PenLine className="h-4 w-4" aria-hidden /> Assinar agora
            </Link>
          )}
          {d.status === "concluido" && !d.assinado_path && (
            <Botao variante="primario" icone={FileCheck2} carregando={ocupado === "finalizar"} onClick={() => acao("finalizar", async () => {
              await chamar(`/api/documentos/${d.id}/finalizar`);
              return "Via assinada gerada e enviada por e-mail.";
            })}>
              Gerar PDF assinado
            </Botao>
          )}
          {d.status === "concluido" && d.assinado_path && (
            <a href={`/api/documentos/${d.id}/arquivo?tipo=assinado&baixar=1`} className="foco inline-flex items-center gap-2 rounded-full bg-acento-solido px-5 py-2.5 text-rotulo font-semibold text-acento-tinta hover:bg-acento-solido-hover">
              <Download className="h-4 w-4" aria-hidden /> Baixar assinado
            </a>
          )}
          {emAndamento && (
            <>
              <Botao icone={BellRing} carregando={ocupado === "lembrar"} onClick={() => acao("lembrar", async () => {
                const r = await chamar(`/api/documentos/${d.id}/lembrete`);
                return `Lembrete enviado para ${r.enviados} pessoa(s).${r.falhas?.length ? ` Falhas: ${r.falhas.join("; ")}` : ""}`;
              })}>
                Lembrar
              </Botao>
              <Botao icone={UserPlus} onClick={() => { setErroModal(null); setIncluir(true); }}>Adicionar pessoa</Botao>
            </>
          )}
          <a href={`/api/documentos/${d.id}/arquivo?baixar=1`} className="foco inline-flex items-center gap-2 rounded-full bg-recuo px-4.5 py-2.5 text-rotulo font-medium text-tinta hover:bg-fio">
            <Download className="h-4 w-4" aria-hidden /> Original
          </a>
          <Botao icone={Copy} carregando={ocupado === "duplicar"} onClick={() => acao("duplicar", async () => {
            const r = await chamar(`/api/documentos/${d.id}/duplicar`);
            router.push(`/documentos/${r.id}/preparar`);
            return "Cópia criada.";
          })}>
            Usar novamente
          </Botao>
          {emAndamento && (
            <Botao variante="perigo" icone={Ban} onClick={() => { setErroModal(null); setCancelar(true); }}>Cancelar</Botao>
          )}
        </div>
      </header>

      {aviso && (
        <Alerta tom={aviso.tom} className="mt-5" urgente={aviso.tom === "risco"}>
          {aviso.texto}
        </Alerta>
      )}
      {d.status === "concluido" && !d.assinado_path && (
        <Alerta tom="risco" titulo="A via assinada ainda não foi gerada" className="mt-4">
          Todos assinaram, mas a geração do PDF falhou. Use “Gerar PDF assinado” para tentar de novo; a rotina diária também tenta.
        </Alerta>
      )}
      {d.status === "cancelado" && d.motivo_cancelamento && (
        <Alerta tom="neutro" titulo="Envelope cancelado" className="mt-4">{d.motivo_cancelamento}</Alerta>
      )}
      {destinatarios.filter((x) => x.status === "recusado").map((x) => (
        <Alerta key={x.id} tom="risco" titulo={`${x.nome} recusou assinar`} className="mt-4">{x.motivo_recusa}</Alerta>
      ))}

      {/* ===== Métricas, como os cartões do Luma ===== */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="flex min-h-36 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
          <span className="text-rotulo text-tinta-suave">{d.status === "concluido" ? "Concluído" : "Assinaturas"}</span>
          <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">
            {feitos}
            <span className="ml-1 text-rotulo font-normal tracking-normal text-tinta-fraca">/ {participantes.length}</span>
          </span>
          <span className="mt-3 h-1 overflow-hidden rounded-full bg-fio" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso das assinaturas">
            <span className="block h-full rounded-full bg-tinta" style={{ width: `${pct}%` }} />
          </span>
        </div>
        <div className="flex min-h-36 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
          <span className="text-rotulo text-tinta-suave">Visualizaram</span>
          <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">
            {visualizaram}
            <span className="ml-1 text-rotulo font-normal tracking-normal text-tinta-fraca">/ {participantes.length}</span>
          </span>
        </div>
        <div className="flex min-h-36 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
          <span className="text-rotulo text-tinta-suave">Enviado em</span>
          <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{diaCurto(d.enviado_em)}</span>
          <span className="mt-2 text-rotulo text-tinta-fraca tabular">{horaCurta(d.enviado_em)}</span>
        </div>
        {d.status === "concluido" ? (
          <div className="cartao-destaque flex min-h-36 flex-col rounded-3xl p-5">
            <span className="flex items-center justify-between text-rotulo font-medium">
              Certificado <ShieldCheck className="h-4 w-4" aria-hidden />
            </span>
            <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{diaCurto(d.concluido_em)}</span>
            <span className="mt-2 text-rotulo tabular">concluído às {horaCurta(d.concluido_em)}</span>
          </div>
        ) : (
          <div className="flex min-h-36 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
            <span className="text-rotulo text-tinta-suave">{d.expira_em ? "Expira em" : "Prazo"}</span>
            <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{d.expira_em ? diaCurto(d.expira_em) : "—"}</span>
            <span className="mt-2 text-rotulo text-tinta-fraca">{d.expira_em ? "último dia para assinar" : "sem data de expiração"}</span>
          </div>
        )}
      </div>

      {/* ===== Documento na faixa preta + painel de pessoas e histórico ===== */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="min-w-0 rounded-3xl bg-noite p-4 text-white ring-1 ring-noite-fio sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-3 text-rotulo text-noite-tinta">
            <span className="truncate">{d.arquivo_nome}</span>
            <span className="shrink-0 tabular">
              {d.paginas} pág.{d.status === "concluido" ? " · via assinada" : ` · ${campos.length} ${campos.length === 1 ? "campo" : "campos"}`}
            </span>
          </div>
          <DocumentoPdf
            url={urlPdf}
            larguraMaxima={820}
            sobreposicao={
              d.status === "concluido"
                ? undefined
                : (pagina) =>
                    campos
                      .filter((c) => c.pagina === pagina)
                      .map((c) => {
                        const dono = destinatarios.find((x) => x.id === c.destinatario_id);
                        const cor = corDoDestinatario(dono?.cor ?? 0);
                        const Icone = ICONE_CAMPO[c.tipo as TipoCampo];
                        const feito = dono?.status === "assinado";
                        return (
                          <div
                            key={c.id}
                            title={`${ROTULO_TIPO_CAMPO[c.tipo as TipoCampo]} · ${dono?.nome || ""}`}
                            className="absolute flex items-center gap-1 overflow-hidden rounded-[4px] px-1"
                            style={{
                              left: `${c.x * 100}%`,
                              top: `${c.y * 100}%`,
                              width: `${c.largura * 100}%`,
                              height: `${c.altura * 100}%`,
                              background: feito ? "rgba(4,120,87,0.12)" : cor.fundo,
                              border: `1.5px ${feito ? "solid" : "dashed"} ${feito ? "#047857" : cor.borda}`,
                              color: feito ? "#065f46" : cor.tinta,
                            }}
                          >
                            {feito && c.tipo === "assinatura" && dono?.assinatura_imagem ? (
                              // eslint-disable-next-line @next/next/no-img-element -- data URL
                              <img src={dono.assinatura_imagem} alt="" className="h-full w-full object-contain" />
                            ) : (
                              <>
                                <Icone className="h-3 w-3 shrink-0" aria-hidden />
                                <span className="truncate text-[10px] font-semibold">{c.valor && c.tipo !== "caixa" ? c.valor : dono?.nome.split(" ")[0]}</span>
                              </>
                            )}
                          </div>
                        );
                      })
            }
          />
        </section>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:h-fit">
          <div className="rounded-3xl bg-superficie p-2 shadow-cartao">
            <div className="px-2 pt-2">
              <Abas
                abas={[
                  { chave: "pessoas", rotulo: "Destinatários", icone: Users, contagem: destinatarios.length },
                  { chave: "historico", rotulo: "Histórico", icone: History, contagem: eventos.length },
                ]}
                valor={aba}
                aoTrocar={setAba}
                idBase="detalhe"
              />
            </div>

            <PainelDaAba idBase="detalhe" chave="pessoas" ativa={aba === "pessoas"}>
              <ol className="mt-2 flex flex-col gap-1">
                {destinatarios.map((x) => {
                  const podeMexer = emAndamento && x.status !== "assinado" && x.status !== "recusado";
                  const etapas = [
                    { rotulo: "Enviado", quando: x.enviado_em },
                    { rotulo: "Viu", quando: x.visualizado_em },
                    { rotulo: x.papel === "aprovar" ? "Aprovou" : "Assinou", quando: x.assinado_em },
                  ];
                  return (
                    <li key={x.id} className="rounded-2xl px-3 py-3.5 transition-[background-color] duration-150 ease-out hover:bg-recuo">
                      <div className="flex items-start gap-3">
                        {d.ordem_sequencial && x.papel !== "copia" ? (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-fio text-xl font-light tabular" title={`${x.ordem}º na ordem`}>
                            {x.ordem}
                          </span>
                        ) : (
                          <Avatar nome={x.nome} cor={x.cor} />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-corpo font-medium">{x.nome}</p>
                          <p className="truncate text-rotulo text-tinta-suave">{x.email}</p>
                          <p className="mt-0.5 text-rotulo text-tinta-fraca">
                            {ROTULO_PAPEL_DESTINATARIO[x.papel as PapelDestinatario]}
                            {x.codigo_acesso_hash ? " · código de acesso" : ""}
                          </p>
                        </div>
                        {x.papel === "copia" ? (
                          <span className="rounded-full bg-recuo px-2.5 py-1 text-rotulo text-tinta-suave">Cópia</span>
                        ) : (
                          <SeloDoDestinatario status={x.status} papel={x.papel} />
                        )}
                      </div>

                      {/* Linha de três pontos: enviado → viu → assinou (a faixa de dias do Luma). */}
                      {x.papel !== "copia" && (
                        <ol className="mt-3 grid grid-cols-3 pl-12" aria-label={`Andamento de ${x.nome}`}>
                          {etapas.map((t, i) => (
                            <li key={t.rotulo} className="relative" title={t.quando ? `${t.rotulo}: ${dataHora(t.quando)}` : `${t.rotulo}: ainda não`}>
                              {i < etapas.length - 1 && (
                                <span className={`absolute left-2 right-0 top-1 h-px ${etapas[i + 1].quando ? "bg-tinta" : "bg-fio-forte"}`} aria-hidden />
                              )}
                              <span className={`relative block h-2 w-2 rounded-full ${t.quando ? "bg-tinta" : "border border-fio-forte bg-superficie"}`} aria-hidden />
                              <span className="mt-1.5 block text-[11px] text-tinta-fraca">{t.rotulo}</span>
                              <span className={`block text-[11px] tabular ${t.quando ? "text-tinta" : "text-tinta-fraca"}`}>
                                {t.quando ? `${diaCurto(t.quando)} ${horaCurta(t.quando)}` : "—"}
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}

                      {x.assinatura_imagem && (
                        <div className="ml-12 mt-3 w-fit rounded-full border border-fio bg-white px-4 py-1">
                          {/* eslint-disable-next-line @next/next/no-img-element -- data URL da assinatura */}
                          <img src={x.assinatura_imagem} alt={`Assinatura de ${x.nome}`} className="h-9" />
                        </div>
                      )}
                      {podeMexer && (
                        <div className="mt-3 flex flex-wrap gap-1 pl-12">
                          {(x.status === "pendente" || x.status === "visualizado") && (
                            <>
                              <Botao tamanho="sm" icone={BellRing} carregando={ocupado === `l-${x.id}`} onClick={() => acao(`l-${x.id}`, async () => {
                                const r = await chamar(`/api/documentos/${d.id}/lembrete`, { destinatario_id: x.id });
                                if (r.falhas?.length) throw new Error(`O lembrete não saiu. ${r.falhas.join("; ")}`);
                                return `Lembrete enviado para ${x.nome}.`;
                              })}>Lembrar</Botao>
                              <Botao tamanho="sm" icone={Link2} onClick={() => copiarLink(x)}>Copiar link</Botao>
                            </>
                          )}
                          <Botao tamanho="sm" variante="sutil" icone={Pencil} onClick={() => { setErroModal(null); setCorrecao({ nome: x.nome, email: x.email }); setCorrigir(x); }}>Corrigir</Botao>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </PainelDaAba>

            <PainelDaAba idBase="detalhe" chave="historico" ativa={aba === "historico"}>
              <ol className="mt-2 px-3 py-2">
                {eventos.map((e, i) => {
                  const Icone = ICONE_EVENTO[e.tipo] || History;
                  return (
                    <li key={e.id} className="relative flex gap-3 pb-5 last:pb-2">
                      {i < eventos.length - 1 && <span className="absolute bottom-0 left-4 top-9 w-px bg-fio" aria-hidden />}
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-recuo text-tinta-suave">
                        <Icone className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      <div className="min-w-0 pt-1">
                        <p className="text-corpo">{e.descricao}</p>
                        <p className="text-rotulo text-tinta-fraca">
                          {dataHora(e.criado_em)}
                          {e.ip ? ` · IP ${e.ip}` : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </PainelDaAba>
          </div>

          {d.status === "concluido" && (
            <p className="flex items-start gap-2 rounded-3xl bg-recuo p-4 text-rotulo text-tinta-suave">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                A via assinada tem o <strong className="text-tinta">certificado de conclusão</strong> e a trilha de auditoria no final. Qualquer pessoa confere a autenticidade em{" "}
                <Link href="/verificar" className="foco rounded font-medium text-tinta underline">Verificar</Link>.
              </span>
            </p>
          )}
        </aside>
      </div>

      <Modal
        aberto={cancelar}
        aoFechar={() => setCancelar(false)}
        titulo="Cancelar envelope"
        rodape={
          <>
            <Botao variante="sutil" onClick={() => setCancelar(false)}>Voltar</Botao>
            <Botao variante="perigo" carregando={ocupado === "cancelar"} onClick={async () => {
              setOcupado("cancelar");
              try {
                await chamar(`/api/documentos/${d.id}/cancelar`, { motivo });
                setCancelar(false);
                setAviso({ tom: "ok", texto: "Envelope cancelado. Quem já tinha recebido foi avisado." });
                router.refresh();
              } catch (e) {
                setErroModal(e instanceof Error ? e.message : "Falha.");
              } finally {
                setOcupado(null);
              }
            }}>Cancelar envelope</Botao>
          </>
        }
      >
        <p className="mb-3 text-corpo text-tinta-suave">Os links param de funcionar e ninguém mais consegue assinar. Esta ação não pode ser desfeita.</p>
        <Campo rotulo="Motivo" obrigatorio erro={erroModal}>
          {(p) => <AreaTexto {...p} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: valores mudaram, vou enviar uma nova versão." />}
        </Campo>
      </Modal>

      <Modal
        aberto={incluir}
        aoFechar={() => setIncluir(false)}
        titulo="Adicionar pessoa ao envelope"
        rodape={
          <>
            <Botao variante="sutil" onClick={() => setIncluir(false)}>Voltar</Botao>
            <Botao variante="primario" icone={UserPlus} carregando={ocupado === "incluir"} onClick={async () => {
              setOcupado("incluir");
              setErroModal(null);
              try {
                const r = await chamar(`/api/documentos/${d.id}/destinatarios`, novo);
                setIncluir(false);
                setNovo({ nome: "", email: "", papel: "assinar", codigo_acesso: "" });
                setAviso(
                  r.falhas?.length
                    ? { tom: "risco", texto: `${novo.nome} entrou no envelope, mas o e-mail não saiu: ${r.falhas[0].erro}` }
                    : { tom: "ok", texto: `${novo.nome} entrou no envelope${novo.papel === "copia" ? " e recebe a via final" : d.ordem_sequencial ? ", no fim da fila" : " e o convite foi enviado"}.` },
                );
                router.refresh();
              } catch (e) {
                setErroModal(e instanceof Error ? e.message : "Falha.");
              } finally {
                setOcupado(null);
              }
            }}>Incluir</Botao>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-corpo text-tinta-suave">
            {d.ordem_sequencial ? "A pessoa entra no fim da fila de assinatura." : "A pessoa recebe o e-mail na hora."} Ela assina na folha de assinaturas ao final do PDF.
          </p>
          <Campo rotulo="Nome" obrigatorio>{(p) => <Entrada {...p} value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />}</Campo>
          <Campo rotulo="E-mail" obrigatorio>{(p) => <Entrada {...p} type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} />}</Campo>
          <Campo rotulo="Ação">
            {(p) => (
              <Selecao {...p} value={novo.papel} onChange={(e) => setNovo({ ...novo, papel: e.target.value as PapelDestinatario })}>
                {(Object.keys(ROTULO_PAPEL_DESTINATARIO) as PapelDestinatario[]).map((k) => <option key={k} value={k}>{ROTULO_PAPEL_DESTINATARIO[k]}</option>)}
              </Selecao>
            )}
          </Campo>
          <Campo rotulo="Código de acesso (opcional)">{(p) => <Entrada {...p} value={novo.codigo_acesso} onChange={(e) => setNovo({ ...novo, codigo_acesso: e.target.value })} />}</Campo>
          {erroModal && <Alerta tom="risco" urgente>{erroModal}</Alerta>}
        </div>
      </Modal>

      <Modal
        aberto={!!corrigir}
        aoFechar={() => setCorrigir(null)}
        titulo="Corrigir destinatário"
        rodape={
          <>
            <Botao variante="sutil" onClick={() => setCorrigir(null)}>Voltar</Botao>
            <Botao variante="primario" carregando={ocupado === "corrigir"} onClick={async () => {
              if (!corrigir) return;
              setOcupado("corrigir");
              setErroModal(null);
              try {
                const r = await chamar(`/api/documentos/${d.id}/destinatarios`, { destinatario_id: corrigir.id, ...correcao }, "PATCH");
                setCorrigir(null);
                setAviso(
                  r.falhas?.length
                    ? { tom: "risco", texto: `Destinatário corrigido, mas o e-mail não saiu: ${r.falhas[0].erro}` }
                    : { tom: "ok", texto: "Destinatário corrigido. O link antigo deixou de valer." },
                );
                router.refresh();
              } catch (e) {
                setErroModal(e instanceof Error ? e.message : "Falha.");
              } finally {
                setOcupado(null);
              }
            }}>Salvar e reenviar</Botao>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-corpo text-tinta-suave">Útil quando o e-mail foi digitado errado ou a pessoa mudou. Um novo link é gerado.</p>
          <Campo rotulo="Nome">{(p) => <Entrada {...p} value={correcao.nome} onChange={(e) => setCorrecao({ ...correcao, nome: e.target.value })} />}</Campo>
          <Campo rotulo="E-mail">{(p) => <Entrada {...p} type="email" value={correcao.email} onChange={(e) => setCorrecao({ ...correcao, email: e.target.value })} />}</Campo>
          {erroModal && <Alerta tom="risco" urgente>{erroModal}</Alerta>}
        </div>
      </Modal>
    </div>
  );
}
