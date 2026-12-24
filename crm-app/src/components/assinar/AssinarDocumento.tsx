"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  Download,
  KeyRound,
  Loader2,
  Lock,
  MoreVertical,
  PenLine,
  ShieldCheck,
  XCircle,
  Clock,
  Ban,
  Hourglass,
  Check,
} from "lucide-react";
import type { EnvelopePublico } from "@/lib/types";
import { ROTULO_TIPO_CAMPO, corDoDestinatario, type TipoCampo } from "@/lib/types";
import { DocumentoPdf } from "@/components/pdf/DocumentoPdf";
import { Logo } from "@/components/app/Cabecalho";
import { AdotarAssinatura, type AssinaturaAdotada } from "@/components/assinar/AdotarAssinatura";
import { Avatar, SeloDoDestinatario } from "@/components/documentos/Status";
import { Alerta, AreaTexto, Botao, Campo, Entrada, Modal } from "@/components/ui";

type Campo = EnvelopePublico["campos"][number];

function hoje() {
  return new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

function Tela({ icone: Icone, tom = "acento", titulo, children }: { icone: React.ComponentType<{ className?: string }>; tom?: "acento" | "ok" | "risco" | "alerta"; titulo: string; children?: React.ReactNode }) {
  const cor = { acento: "bg-recuo text-tinta", ok: "bg-ok-fraco text-ok", risco: "bg-risco-fraco text-risco", alerta: "bg-alerta-fraco text-alerta" }[tom];
  return (
    <div className="surge mx-auto mt-10 max-w-xl rounded-3xl bg-superficie p-10 text-center shadow-cartao">
      <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${cor}`}>
        <Icone className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="mt-5 text-4xl font-light leading-tight tracking-tight">{titulo}</h1>
      <div className="mt-3 text-corpo text-tinta-suave">{children}</div>
    </div>
  );
}

/** Cores dos MEUS campos sobre o PDF (papel sempre branco): o rosa da Softeum. */
const ROSA = { fundo: "#fbd3e0", fundoClaro: "#fde8ef", borda: "#e0789c", tinta: "#3b0e22", texto: "#0f1f6b" };

export function AssinarDocumento({ token }: { token: string }) {
  const [dados, setDados] = useState<EnvelopePublico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [codigo, setCodigo] = useState("");
  const [codigoUsado, setCodigoUsado] = useState("");
  const [consentiu, setConsentiu] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [adotada, setAdotada] = useState<AssinaturaAdotada | null>(null);
  const [carimbados, setCarimbados] = useState<Set<string>>(new Set());
  const [folhaAssinada, setFolhaAssinada] = useState(false);
  const [valores, setValores] = useState<Record<string, string | boolean>>({});
  const [adotarPara, setAdotarPara] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ concluido: boolean; pdfPronto: boolean } | null>(null);
  const [recusar, setRecusar] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [recusado, setRecusado] = useState(false);
  const [menu, setMenu] = useState(false);

  const carregar = useCallback(
    async (cod: string) => {
      setCarregando(true);
      try {
        const r = await fetch(`/api/assinar/${token}`, { headers: cod ? { "x-codigo": cod } : {}, cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Link inválido.");
        setDados(j);
        setErro(null);
        if (j.avisoDoCodigo) setErro(j.avisoDoCodigo);
        if (!j.precisaCodigo) setCodigoUsado(cod);
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Falha ao carregar.");
      } finally {
        setCarregando(false);
      }
    },
    [token],
  );

  useEffect(() => {
    // Carga inicial; os setState acontecem depois do fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar("");
  }, [carregar]);

  const meus = useMemo(() => (dados ? dados.campos.filter((c) => c.destinatario_id === dados.eu.id) : []), [dados]);
  const precisaAssinarNaFolha = !!dados && dados.eu.papel === "assinar" && !meus.some((c) => c.tipo === "assinatura");

  const pendentes = useMemo(() => {
    const lista: string[] = [];
    for (const c of [...meus].sort((a, b) => a.pagina - b.pagina || a.y - b.y || a.x - b.x)) {
      if ((c.tipo === "assinatura" || (c.tipo === "rubrica" && c.obrigatorio)) && !carimbados.has(c.id)) lista.push(c.id);
      else if (c.tipo === "texto" && c.obrigatorio && !String(valores[c.id] || "").trim()) lista.push(c.id);
      else if (c.tipo === "caixa" && c.obrigatorio && valores[c.id] !== true) lista.push(c.id);
    }
    if (precisaAssinarNaFolha && !folhaAssinada) lista.push("folha");
    return lista;
  }, [meus, carimbados, valores, precisaAssinarNaFolha, folhaAssinada]);

  // Quantos itens a pessoa precisa preencher no total (para a barra de pontos).
  const totalObrigatorios = useMemo(
    () =>
      meus.filter((c) => c.tipo === "assinatura" || ((c.tipo === "rubrica" || c.tipo === "texto" || c.tipo === "caixa") && c.obrigatorio)).length +
      (precisaAssinarNaFolha ? 1 : 0),
    [meus, precisaAssinarNaFolha],
  );

  const irParaProximo = () => {
    const alvo = pendentes[0];
    if (!alvo) return;
    const el = document.getElementById(`campo-${alvo}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => (el?.querySelector("input,button") as HTMLElement | null)?.focus({ preventScroll: true }), 400);
  };

  const carimbar = (campoId: string) => {
    if (campoId === "folha") setFolhaAssinada(true);
    else setCarimbados((s) => new Set(s).add(campoId));
  };

  const clicarAssinatura = (campoId: string) => {
    if (!consentiu) return;
    if (carimbados.has(campoId)) {
      setCarimbados((s) => {
        const n = new Set(s);
        n.delete(campoId);
        return n;
      });
      return;
    }
    if (adotada) carimbar(campoId);
    else setAdotarPara(campoId);
  };

  const concluir = async () => {
    if (!dados) return;
    setEnviando(true);
    setErroEnvio(null);
    try {
      const r = await fetch(`/api/assinar/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo: codigoUsado,
          consentimento: consentiu,
          assinatura_imagem: adotada?.assinatura,
          rubrica_imagem: adotada?.rubrica,
          assinatura_tipo: adotada?.tipo,
          valores,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Falha ao concluir.");
      setFeito({ concluido: !!j.concluido, pdfPronto: !!j.pdf_pronto });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErroEnvio(e instanceof Error ? e.message : "Falha.");
    } finally {
      setEnviando(false);
    }
  };

  const urlPdf = (assinado = false, baixar = false) =>
    `/api/assinar/${token}/pdf?${assinado ? "tipo=assinado&" : ""}${baixar ? "baixar=1&" : ""}${codigoUsado ? `c=${encodeURIComponent(codigoUsado)}` : ""}`;

  /* ----------------------------------------------------------------------- */

  // Topo claro como o do app: logo à esquerda, título do documento numa pílula, ações à direita.
  const cabecalho = (acoes?: React.ReactNode) => (
    <header className="sticky top-0 z-40 bg-fundo/80 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-pagina items-center gap-4 px-4 sm:px-6">
        <Logo />
        {dados && !dados.precisaCodigo && (
          <p className="mx-auto hidden min-w-0 max-w-md truncate rounded-full bg-superficie px-4 py-2 text-rotulo text-tinta-suave shadow-cartao md:block">
            {dados.documento.titulo}
          </p>
        )}
        <div className="ml-auto flex items-center gap-2 md:ml-0">{acoes}</div>
      </div>
    </header>
  );

  if (carregando && !dados) {
    return (
      <div className="min-h-screen bg-fundo">
        {cabecalho()}
        <div className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-tinta-suave" aria-label="Carregando" /></div>
      </div>
    );
  }

  if (!dados) {
    return (
      <div className="min-h-screen bg-fundo px-4">
        {cabecalho()}
        <Tela icone={XCircle} tom="risco" titulo="Link indisponível">{erro}</Tela>
      </div>
    );
  }

  const { documento, eu } = dados;

  if (dados.precisaCodigo) {
    return (
      <div className="min-h-screen bg-fundo px-4">
        {cabecalho()}
        <form
          className="surge mx-auto mt-10 max-w-md rounded-3xl bg-superficie p-8 shadow-cartao"
          onSubmit={(e) => {
            e.preventDefault();
            carregar(codigo.trim());
          }}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-recuo text-tinta"><KeyRound className="h-6 w-6" aria-hidden /></span>
          <h1 className="mt-5 text-4xl font-light leading-tight tracking-tight">Código de acesso</h1>
          <p className="mt-2 text-corpo text-tinta-suave">
            {documento.remetente} ({documento.empresa}) protegeu este documento com um código. Ele foi combinado com você fora deste e-mail.
          </p>
          <Campo rotulo="Código" className="mt-6" erro={erro}>
            {(p) => <Entrada {...p} autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="one-time-code" />}
          </Campo>
          <Botao type="submit" variante="primario" larguraTotal tamanho="lg" className="mt-4" carregando={carregando}>Validar</Botao>
        </form>
      </div>
    );
  }

  const baixar = (assinado: boolean, rotulo: string) => (
    <a href={urlPdf(assinado, true)} className="foco inline-flex items-center gap-2 rounded-full bg-acento-solido px-6 py-3 text-corpo font-semibold text-acento-tinta hover:bg-acento-solido-hover">
      <Download className="h-4 w-4" aria-hidden /> {rotulo}
    </a>
  );

  // O documento sobre a faixa preta, como no resto do app.
  const visualizacao = (
    <div className="mx-auto mt-8 max-w-pagina rounded-3xl bg-noite p-4 text-white ring-1 ring-noite-fio sm:p-8">
      <DocumentoPdf url={documento.pdf_pronto ? urlPdf(true) : urlPdf()} larguraMaxima={860} />
    </div>
  );

  if (feito || recusado || eu.status === "assinado" || eu.status === "recusado" || documento.status !== "enviado" || eu.papel === "copia" || dados.foraDaVez) {
    let tela: React.ReactNode;
    if (recusado || eu.status === "recusado") {
      tela = <Tela icone={XCircle} tom="risco" titulo="Você recusou este documento">{documento.remetente} foi avisado do motivo.</Tela>;
    } else if (feito || eu.status === "assinado") {
      const concluido = feito?.concluido || documento.status === "concluido";
      const pdfPronto = feito?.pdfPronto || documento.pdf_pronto;
      tela = (
        <Tela icone={CheckCircle2} tom="ok" titulo={eu.papel === "aprovar" ? "Aprovação registrada" : "Documento assinado"}>
          <p>
            {concluido
              ? pdfPronto
                ? "Todos concluíram. A via assinada, com certificado, também vai para o seu e-mail."
                : "Todos concluíram. A via assinada está sendo preparada e chega no seu e-mail."
              : "Assim que todos assinarem, você recebe a via final por e-mail."}
          </p>
          <div className="mt-6 flex justify-center">{concluido && pdfPronto ? baixar(true, "Baixar documento assinado") : null}</div>
        </Tela>
      );
    } else if (documento.status === "concluido") {
      tela = (
        <Tela icone={ShieldCheck} tom="ok" titulo="Documento concluído">
          <p>Todas as partes assinaram.{documento.pdf_pronto ? "" : " A via assinada está sendo preparada e chega no seu e-mail."}</p>
          {documento.pdf_pronto && <div className="mt-6 flex justify-center">{baixar(true, "Baixar documento assinado")}</div>}
        </Tela>
      );
    } else if (documento.status === "cancelado") {
      tela = <Tela icone={Ban} tom="alerta" titulo="Envelope cancelado">{documento.remetente} cancelou o envio. Não é preciso assinar.</Tela>;
    } else if (documento.status === "expirado") {
      tela = <Tela icone={Hourglass} tom="alerta" titulo="O prazo terminou">Peça a {documento.remetente} um novo envio.</Tela>;
    } else if (documento.status === "recusado") {
      tela = <Tela icone={XCircle} tom="risco" titulo="Envelope recusado">Uma das partes recusou assinar e o envelope foi encerrado.</Tela>;
    } else if (eu.papel === "copia") {
      tela = <Tela icone={CheckCircle2} titulo="Você recebeu uma cópia">Não é preciso assinar. Quando todos concluírem, você recebe a via final por e-mail.</Tela>;
    } else {
      tela = (
        <Tela icone={Clock} tom="alerta" titulo="Ainda não é a sua vez">
          <p>Este documento é assinado em ordem. Você recebe um e-mail assim que chegar a sua vez.</p>
          <ol className="mx-auto mt-6 flex max-w-sm flex-col gap-2 text-left">
            {dados.destinatarios.filter((d) => d.papel !== "copia").map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-full bg-recuo py-1.5 pl-1.5 pr-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-superficie text-corpo font-light tabular">{d.ordem}</span>
                <span className="min-w-0 flex-1 truncate text-corpo text-tinta">{d.id === eu.id ? `${d.nome} (você)` : d.nome}</span>
                <SeloDoDestinatario status={d.status} papel={d.papel} />
              </li>
            ))}
          </ol>
        </Tela>
      );
    }
    return (
      <div className="min-h-screen bg-fundo px-4 pb-10">
        {cabecalho()}
        {tela}
        {((eu.papel === "copia" && documento.status === "enviado") || documento.status === "concluido" || eu.status === "assinado" || feito) && !recusado && visualizacao}
      </div>
    );
  }

  /* ----------------------------- Assinando ----------------------------- */
  const cor = corDoDestinatario(eu.cor);
  const pronto = consentiu && pendentes.length === 0 && (eu.papel !== "assinar" || !!adotada);
  const totalItens = totalObrigatorios;
  const feitosItens = Math.max(0, totalItens - pendentes.length);
  const verbo = eu.papel === "aprovar" ? "aprovar" : "assinar";

  const camada = (pagina: number) =>
    dados.campos
      .filter((c) => c.pagina === pagina)
      .map((c) => {
        const meu = c.destinatario_id === eu.id;
        const estilo: React.CSSProperties = {
          left: `${c.x * 100}%`,
          top: `${c.y * 100}%`,
          width: `${c.largura * 100}%`,
          height: `${c.altura * 100}%`,
        };
        if (!meu) {
          const dono = dados.destinatarios.find((d) => d.id === c.destinatario_id);
          const ok = dono?.status === "assinado";
          return (
            <div key={c.id} className="pointer-events-none absolute flex items-center justify-center rounded-[3px] border border-dashed px-1" style={{ ...estilo, borderColor: ok ? "#047857" : "#b9b9c2", background: ok ? "rgba(4,120,87,0.08)" : "rgba(185,185,194,0.14)" }}>
              <span className="truncate text-[10px] font-medium" style={{ color: ok ? "#065f46" : "#5d5d67" }}>
                {ok ? `✓ ${dono?.nome.split(" ")[0]}` : dono?.nome.split(" ")[0]}
              </span>
            </div>
          );
        }
        return campoMeu(c, estilo);
      });

  function campoMeu(c: Campo, estilo: React.CSSProperties) {
    const bloqueado = !consentiu;
    const fonteCq = `${Math.max(1.2, c.altura * 100 * 0.6)}cqh`;
    if (c.tipo === "assinatura" || c.tipo === "rubrica") {
      const img = c.tipo === "assinatura" ? adotada?.assinatura : adotada?.rubrica;
      const ok = carimbados.has(c.id) && img;
      return (
        <div key={c.id} id={`campo-${c.id}`} className="absolute" style={estilo}>
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => clicarAssinatura(c.id)}
            aria-label={ok ? `${ROTULO_TIPO_CAMPO[c.tipo]} aplicada. Clique para remover.` : `${c.tipo === "assinatura" ? "Assinar" : "Rubricar"} aqui`}
            className="foco flex h-full w-full items-center justify-center rounded-[4px] transition-[background-color,box-shadow] duration-150 ease-out disabled:cursor-not-allowed"
            style={
              ok
                ? { background: "transparent", boxShadow: "inset 0 0 0 1px rgba(11,11,13,0.18)" }
                : { background: ROSA.fundo, boxShadow: `inset 0 0 0 1.5px ${ROSA.borda}` }
            }
          >
            {ok ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL da assinatura adotada
              <img src={img!} alt="" className="h-full w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center leading-none" style={{ color: ROSA.tinta }}>
                <span className="font-semibold" style={{ fontSize: `min(${fonteCq}, 13px)` }}>{c.tipo === "assinatura" ? "Assinar" : "Rubrica"}</span>
                <ArrowDown className="h-3 w-3" aria-hidden />
              </span>
            )}
          </button>
        </div>
      );
    }
    if (c.tipo === "texto") {
      return (
        <div key={c.id} id={`campo-${c.id}`} className="absolute" style={estilo}>
          <input
            disabled={bloqueado}
            value={String(valores[c.id] ?? "")}
            onChange={(e) => setValores((v) => ({ ...v, [c.id]: e.target.value }))}
            placeholder={c.rotulo || "Texto"}
            aria-label={c.rotulo || "Campo de texto"}
            maxLength={500}
            className="foco h-full w-full rounded-[3px] px-1 placeholder:text-[#a0476a] disabled:cursor-not-allowed"
            style={{ fontSize: fonteCq, color: ROSA.texto, background: valores[c.id] ? "rgba(251,211,224,0.3)" : ROSA.fundoClaro, boxShadow: `inset 0 0 0 1px ${c.obrigatorio && !valores[c.id] ? ROSA.borda : cor.borda}` }}
          />
        </div>
      );
    }
    if (c.tipo === "caixa") {
      const marcado = valores[c.id] === true;
      return (
        <div key={c.id} id={`campo-${c.id}`} className="absolute" style={estilo}>
          <button
            type="button"
            role="checkbox"
            aria-checked={marcado}
            aria-label={c.rotulo || "Caixa de seleção"}
            title={c.rotulo || undefined}
            disabled={bloqueado}
            onClick={() => setValores((v) => ({ ...v, [c.id]: !marcado }))}
            className="foco flex h-full w-full items-center justify-center rounded-[2px] disabled:cursor-not-allowed"
            style={{ background: marcado ? "#ffffff" : ROSA.fundoClaro, boxShadow: `inset 0 0 0 1.5px ${marcado ? ROSA.texto : ROSA.borda}` }}
          >
            {marcado && <Check className="h-[80%] w-[80%]" style={{ color: ROSA.texto }} aria-hidden />}
          </button>
        </div>
      );
    }
    const texto = c.tipo === "data" ? hoje() : c.tipo === "nome" ? eu.nome : eu.email;
    return (
      <div key={c.id} id={`campo-${c.id}`} className="absolute flex items-center overflow-hidden rounded-[2px] px-0.5" style={{ ...estilo, background: "rgba(251,211,224,0.35)" }} title={`${ROTULO_TIPO_CAMPO[c.tipo as TipoCampo]} (automático)`}>
        <span className="truncate" style={{ fontSize: fonteCq, color: ROSA.texto }}>{texto}</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-fundo pb-24">
      {cabecalho(
        <>
          <button
            type="button"
            onClick={concluir}
            disabled={!pronto || enviando}
            className="foco hidden items-center gap-2 rounded-full bg-destaque px-5 py-2.5 text-corpo font-semibold text-destaque-tinta transition-[background-color,opacity] duration-150 ease-out hover:bg-destaque-hover disabled:cursor-not-allowed disabled:opacity-50 lg:inline-flex"
          >
            {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {eu.papel === "aprovar" ? "Aprovar" : "Concluir"}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              aria-expanded={menu}
              className="foco inline-flex h-10 items-center gap-1 rounded-full bg-superficie px-4 text-corpo font-medium text-tinta shadow-cartao hover:bg-recuo"
            >
              <span className="hidden sm:inline">Outras ações</span>
              <MoreVertical className="h-4 w-4 sm:hidden" aria-hidden />
              <ChevronDown className="hidden h-4 w-4 sm:block" aria-hidden />
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 top-12 w-56 rounded-3xl bg-superficie p-1.5 text-tinta shadow-flutuante">
                <a role="menuitem" href={urlPdf(false, true)} className="foco flex items-center gap-2 rounded-full px-3 py-2 text-corpo hover:bg-recuo">
                  <Download className="h-4 w-4 text-tinta-suave" aria-hidden /> Baixar PDF
                </a>
                <button role="menuitem" type="button" onClick={() => { setMenu(false); setRecusar(true); }} className="foco flex w-full items-center gap-2 rounded-full px-3 py-2 text-corpo text-risco hover:bg-risco-fraco">
                  <XCircle className="h-4 w-4" aria-hidden /> Recusar assinar
                </button>
              </div>
            )}
          </div>
        </>,
      )}

      {/* ===== Área clara: quem enviou, o título grande e o consentimento / progresso ===== */}
      <section className="mx-auto grid max-w-pagina gap-6 px-4 pb-8 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-end">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-rotulo text-tinta-suave">
            <Avatar nome={documento.remetente} cor={0} tamanho="sm" ponto={false} />
            {documento.remetente} · {documento.empresa}
          </p>
          <h1 className="mt-3 text-5xl font-light leading-[1.05] tracking-tight">{documento.titulo}</h1>
          <p className="mt-3 text-corpo text-tinta-suave">
            Enviado para você {verbo}. <span className="inline-flex items-center gap-1 text-tinta-fraca"><Lock className="h-3.5 w-3.5" aria-hidden /> Conexão segura · ID {documento.id.slice(0, 8).toUpperCase()}</span>
          </p>
        </div>

        {/* Consentimento, como no DocuSign: nada é clicável antes. */}
        {!consentiu ? (
          <div className="surge rounded-3xl bg-superficie p-6 shadow-cartao">
            <p className="text-corpo font-medium">Antes de começar</p>
            <button
              type="button"
              role="switch"
              aria-checked={aceite}
              onClick={() => setAceite((a) => !a)}
              className="foco mt-3 flex w-full items-start gap-3 rounded-2xl text-left text-rotulo text-tinta-suave"
            >
              <span className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-[background-color] duration-150 ease-out ${aceite ? "bg-tinta" : "bg-fio-forte"}`} aria-hidden>
                <span className={`absolute top-1 h-4 w-4 rounded-full bg-superficie transition-[left] duration-150 ease-out ${aceite ? "left-5" : "left-1"}`} />
              </span>
              <span>
                Li e concordo em usar <strong className="text-tinta">registros e assinaturas eletrônicos</strong> para este documento, com a mesma
                validade de uma assinatura à mão (MP 2.200-2/2001 e Lei 14.063/2020).
              </span>
            </button>
            <button
              type="button"
              disabled={!aceite}
              onClick={() => {
                setConsentiu(true);
                setTimeout(irParaProximo, 250);
              }}
              className="foco mt-5 w-full rounded-full bg-acento-solido py-3 text-corpo font-semibold text-acento-tinta transition-[background-color,opacity] duration-150 ease-out hover:bg-acento-solido-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              Começar a {verbo}
            </button>
          </div>
        ) : (
          <div className="surge rounded-3xl bg-superficie p-6 shadow-cartao">
            <div className="flex items-end justify-between gap-4">
              <span className="text-rotulo text-tinta-suave">{pendentes.length ? "Itens preenchidos" : "Tudo pronto"}</span>
              <span className="text-5xl font-light leading-none tracking-tight tabular">
                {feitosItens}
                <span className="ml-1 text-rotulo font-normal tracking-normal text-tinta-fraca">/ {totalItens}</span>
              </span>
            </div>
            {/* Um ponto por item, como a faixa de dias do Luma. */}
            <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden>
              {Array.from({ length: totalItens }, (_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i < feitosItens ? "bg-tinta" : "bg-fio"}`} style={{ minWidth: 12 }} />
              ))}
            </div>
            <p className="mt-4 text-rotulo text-tinta-suave">
              {pendentes.length
                ? <>Use <strong className="text-tinta">Próximo</strong> para ir direto a cada item.</>
                : <>Clique em <strong className="text-tinta">{eu.papel === "aprovar" ? "Aprovar" : "Concluir"}</strong> para finalizar.</>}
            </p>
            {!pendentes.length && (
              <button
                type="button"
                onClick={concluir}
                disabled={!pronto || enviando}
                className="foco mt-4 hidden w-full items-center justify-center gap-2 rounded-full bg-destaque py-3 text-corpo font-semibold text-destaque-tinta hover:bg-destaque-hover disabled:opacity-50 lg:flex"
              >
                {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {eu.papel === "aprovar" ? "Aprovar" : "Concluir"}
              </button>
            )}
          </div>
        )}
      </section>

      {erroEnvio && (
        <div className="mx-auto mb-4 max-w-pagina px-4 sm:px-6">
          <Alerta tom="risco" urgente>{erroEnvio}</Alerta>
        </div>
      )}

      {/* ===== Documento na faixa preta + painel ===== */}
      <div className="mx-auto grid max-w-pagina gap-6 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative min-w-0 rounded-3xl bg-noite p-4 text-white ring-1 ring-noite-fio sm:p-8">
          {/* A etiqueta rosa "Próximo" que guia campo a campo. */}
          {consentiu && pendentes.length > 0 && (
            <button
              type="button"
              onClick={irParaProximo}
              className="foco seta-direita sticky top-24 z-20 -ml-4 mb-[-40px] flex h-10 items-center gap-1.5 bg-destaque pl-4 pr-6 text-corpo font-semibold text-destaque-tinta shadow-flutuante sm:-ml-8"
            >
              <PenLine className="h-4 w-4" aria-hidden /> Próximo
            </button>
          )}
          <DocumentoPdf url={urlPdf()} larguraMaxima={860} sobreposicao={camada} />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-22 lg:h-fit">
          {precisaAssinarNaFolha && (
            <div id="campo-folha" className="cartao-destaque flex min-h-56 flex-col rounded-3xl p-5">
              <span className="flex items-center justify-between text-rotulo font-medium">
                Sua assinatura <PenLine className="h-4 w-4" aria-hidden />
              </span>
              <span className="mt-1 text-rotulo">Vai na folha de assinaturas, ao final do documento.</span>
              {folhaAssinada && adotada ? (
                <button type="button" onClick={() => setFolhaAssinada(false)} className="foco mt-auto w-full rounded-2xl bg-white p-2" aria-label="Assinatura aplicada. Clique para remover.">
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
                  <img src={adotada.assinatura} alt="" className="mx-auto h-12" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!consentiu}
                  onClick={() => (adotada ? setFolhaAssinada(true) : setAdotarPara("folha"))}
                  className="foco mt-auto flex w-full items-center justify-center gap-2 rounded-full bg-white/80 px-4 py-3 text-corpo font-semibold backdrop-blur hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <PenLine className="h-4 w-4" aria-hidden /> Assinar
                </button>
              )}
            </div>
          )}

          {documento.mensagem && (
            <div className="rounded-3xl bg-superficie p-5 shadow-cartao">
              <p className="text-rotulo text-tinta-suave">Mensagem de {documento.remetente.split(" ")[0]}</p>
              <p className="mt-2 whitespace-pre-line border-l-2 border-tinta pl-3 text-corpo">{documento.mensagem}</p>
            </div>
          )}

          <div className="rounded-3xl bg-superficie p-5 shadow-cartao">
            <p className="text-rotulo text-tinta-suave">Quem participa</p>
            <ol className="mt-3 flex flex-col gap-1">
              {dados.destinatarios.filter((d) => d.papel !== "copia").map((d) => (
                <li key={d.id} className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-2 ${d.id === eu.id ? "bg-recuo" : ""}`}>
                  <Avatar nome={d.nome} cor={d.cor} tamanho="sm" />
                  <span className="min-w-0 flex-1 truncate text-corpo">{d.id === eu.id ? `${d.nome} (você)` : d.nome}</span>
                  <SeloDoDestinatario status={d.status} papel={d.papel} />
                </li>
              ))}
            </ol>
          </div>

          {adotada && (
            <div className="rounded-3xl bg-superficie p-5 shadow-cartao">
              <p className="text-rotulo text-tinta-suave">Assinatura adotada</p>
              <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-fio">
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
                <img src={adotada.assinatura} alt="Sua assinatura" className="h-10 max-w-[70%] object-contain" />
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
                <img src={adotada.rubrica} alt="Sua rubrica" className="h-8" />
              </div>
              <button
                type="button"
                onClick={() => { setAdotada(null); setCarimbados(new Set()); setFolhaAssinada(false); }}
                className="foco mt-3 inline-flex items-center rounded-full border border-fio px-3.5 py-1.5 text-rotulo font-medium hover:border-fio-forte"
              >
                Trocar assinatura
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Barra fixa no celular */}
      <div className="fixed inset-x-0 bottom-0 z-30 bg-fundo/85 p-3 backdrop-blur-md lg:hidden">
        {consentiu && pendentes.length > 0 ? (
          <button type="button" onClick={irParaProximo} className="foco w-full rounded-full bg-destaque py-3 text-corpo font-semibold text-destaque-tinta">
            Próximo item ({pendentes.length})
          </button>
        ) : (
          <button type="button" onClick={concluir} disabled={!pronto || enviando} className="foco w-full rounded-full bg-destaque py-3 text-corpo font-semibold text-destaque-tinta disabled:opacity-50">
            {eu.papel === "aprovar" ? "Aprovar" : "Concluir"}
          </button>
        )}
      </div>

      <AdotarAssinatura
        aberto={adotarPara !== null}
        aoFechar={() => setAdotarPara(null)}
        nomeInicial={eu.nome}
        aoAdotar={(a) => {
          setAdotada(a);
          if (adotarPara) carimbar(adotarPara);
          setAdotarPara(null);
          setTimeout(irParaProximo, 300);
        }}
      />

      <Modal
        aberto={recusar}
        aoFechar={() => setRecusar(false)}
        titulo="Recusar assinar"
        rodape={
          <>
            <Botao variante="sutil" onClick={() => setRecusar(false)}>Voltar</Botao>
            <Botao variante="perigo" carregando={enviando} onClick={async () => {
              setEnviando(true);
              setErroEnvio(null);
              try {
                const r = await fetch(`/api/assinar/${token}/recusar`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ motivo, codigo: codigoUsado }),
                });
                const j = await r.json();
                if (!r.ok) throw new Error(j.error || "Falha.");
                setRecusar(false);
                setRecusado(true);
              } catch (e) {
                setErroEnvio(e instanceof Error ? e.message : "Falha.");
                setRecusar(false);
              } finally {
                setEnviando(false);
              }
            }}>Recusar</Botao>
          </>
        }
      >
        <p className="mb-3 text-corpo text-tinta-suave">
          Ao recusar, o envelope é encerrado para todos e {documento.remetente} é avisado. Conte o motivo:
        </p>
        <Campo rotulo="Motivo" obrigatorio>
          {(p) => <AreaTexto {...p} rows={4} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
        </Campo>
      </Modal>
    </div>
  );
}
