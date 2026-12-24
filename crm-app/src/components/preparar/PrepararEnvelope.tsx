"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Undo2,
  Copy,
  KeyRound,
  Loader2,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
  Info,
  GripVertical,
} from "lucide-react";
import { mensagemDeFalha } from "@/lib/erros";
import { DocumentoPdf } from "@/components/pdf/DocumentoPdf";
import { diaDoPrazo, prazoDoDia } from "@/lib/assinatura/prazo";
import { Avatar } from "@/components/documentos/Status";
import { ICONE_CAMPO } from "@/components/preparar/icones";
import { Alerta, Botao, Campo, Entrada, AreaTexto, Selecao } from "@/components/ui";
import {
  ROTULO_PAPEL_DESTINATARIO,
  ROTULO_TIPO_CAMPO,
  TAMANHO_CAMPO,
  corDoDestinatario,
  type PapelDestinatario,
  type TipoCampo,
} from "@/lib/types";

export type DestEdit = {
  chave: string;
  nome: string;
  email: string;
  papel: PapelDestinatario;
  ordem: number;
  cor: number;
  codigo_acesso: string;
  tem_codigo: boolean;
};

export type CampoEdit = {
  chave: string;
  destinatario: string;
  tipo: TipoCampo;
  pagina: number;
  x: number;
  y: number;
  largura: number;
  altura: number;
  obrigatorio: boolean;
  rotulo: string | null;
};

type DocEdit = {
  id: string;
  titulo: string;
  mensagem: string;
  ordem_sequencial: boolean;
  expira_em: string | null;
  lembrete_dias: number;
  arquivo_nome: string;
  paginas: number;
};

const TIPOS: TipoCampo[] = ["assinatura", "rubrica", "data", "nome", "email", "texto", "caixa"];
const novaChave = () => `n-${Math.random().toString(36).slice(2, 10)}`;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const PASSOS = [
  { id: 1, rotulo: "Destinatários" },
  { id: 2, rotulo: "Campos" },
  { id: 3, rotulo: "Revisar e enviar" },
] as const;

/* ------------------------------------------------------------------------- */
/* Passo 1 — Destinatários                                                    */
/* ------------------------------------------------------------------------- */

function CartaoDestinatario({
  d,
  sequencial,
  aoMudar,
  aoRemover,
  indice,
}: {
  d: DestEdit;
  sequencial: boolean;
  aoMudar: (p: Partial<DestEdit>) => void;
  aoRemover: () => void;
  indice: number;
}) {
  const [codigoAberto, setCodigoAberto] = useState(d.tem_codigo || !!d.codigo_acesso);
  return (
    <div className="surge flex gap-4 rounded-3xl bg-superficie p-5 shadow-cartao" style={{ ["--atraso" as string]: `${indice * 40}ms` }}>
      {/* Coluna da esquerda: a ordem em número grande (com ordem) ou o avatar. */}
      <div className="flex w-14 shrink-0 flex-col items-center gap-2 pt-1">
        {sequencial ? (
          <>
            <label className="sr-only" htmlFor={`ordem-${d.chave}`}>Ordem</label>
            <input
              id={`ordem-${d.chave}`}
              type="number"
              min={1}
              max={99}
              value={d.ordem}
              onChange={(e) => aoMudar({ ordem: limitar(Number(e.target.value) || 1, 1, 99) })}
              className="foco h-14 w-14 rounded-2xl bg-recuo text-center text-3xl font-light tabular"
              title="Ordem de assinatura (números iguais assinam juntos)"
            />
            <GripVertical className="h-4 w-4 text-tinta-fraca" aria-hidden />
          </>
        ) : (
          <Avatar nome={d.nome || "?"} cor={d.cor} />
        )}
      </div>

      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome" obrigatorio>
          {(p) => <Entrada {...p} value={d.nome} placeholder="Nome completo" onChange={(e) => aoMudar({ nome: e.target.value })} />}
        </Campo>
        <Campo rotulo="E-mail" obrigatorio erro={d.email && !emailOk(d.email) ? "E-mail inválido" : null}>
          {(p) => (
            <Entrada {...p} type="email" value={d.email} placeholder="pessoa@empresa.com" onChange={(e) => aoMudar({ email: e.target.value })} />
          )}
        </Campo>

        {/* Ação em pílulas, no lugar do <select>. */}
        <div className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-rotulo font-medium text-tinta-suave">Ação</span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-full bg-recuo p-1" role="radiogroup" aria-label="Ação">
              {(Object.keys(ROTULO_PAPEL_DESTINATARIO) as PapelDestinatario[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={d.papel === k}
                  onClick={() => aoMudar({ papel: k })}
                  className={`foco rounded-full px-3.5 py-1.5 text-rotulo font-medium transition-[background-color,color] duration-150 ease-out ${
                    d.papel === k ? "bg-acento-solido text-acento-tinta" : "text-tinta-suave hover:text-tinta"
                  }`}
                >
                  {ROTULO_PAPEL_DESTINATARIO[k]}
                </button>
              ))}
            </div>
            {codigoAberto ? (
              <div className="min-w-48 flex-1">
                <Campo rotulo="Código de acesso" dica={d.tem_codigo && !d.codigo_acesso ? "Já definido. Digite para trocar." : "Combine com a pessoa por telefone/WhatsApp."}>
                  {(p) => (
                    <Entrada {...p} value={d.codigo_acesso} placeholder={d.tem_codigo ? "••••••" : "Ex.: 4821"} onChange={(e) => aoMudar({ codigo_acesso: e.target.value })} />
                  )}
                </Campo>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCodigoAberto(true)}
                className="foco inline-flex items-center gap-1.5 rounded-full border border-fio px-3.5 py-1.5 text-rotulo font-medium text-tinta-suave hover:border-fio-forte hover:text-tinta"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden /> Exigir código de acesso
              </button>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={aoRemover}
        aria-label={`Remover ${d.nome || "destinatário"}`}
        className="foco flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-tinta-fraca hover:bg-risco-fraco hover:text-risco"
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Passo 2 — Um campo no papel                                                */
/* ------------------------------------------------------------------------- */

function CampoNoPapel({
  c,
  dest,
  selecionado,
  aoSelecionar,
  aoMudar,
}: {
  c: CampoEdit;
  dest: DestEdit | undefined;
  selecionado: boolean;
  aoSelecionar: () => void;
  aoMudar: (p: Partial<CampoEdit>) => void;
}) {
  const cor = corDoDestinatario(dest?.cor ?? 0);
  const Icone = ICONE_CAMPO[c.tipo];
  const ref = useRef<HTMLDivElement>(null);

  const arrastar = (e: React.PointerEvent, modo: "mover" | "redimensionar") => {
    e.stopPropagation();
    e.preventDefault();
    aoSelecionar();
    const pagina = ref.current?.parentElement;
    if (!pagina) return;
    const r = pagina.getBoundingClientRect();
    const inicio = { px: e.clientX, py: e.clientY, x: c.x, y: c.y, l: c.largura, a: c.altura };
    const mover = (ev: PointerEvent) => {
      const dx = (ev.clientX - inicio.px) / r.width;
      const dy = (ev.clientY - inicio.py) / r.height;
      if (modo === "mover") {
        aoMudar({ x: limitar(inicio.x + dx, 0, 1 - c.largura), y: limitar(inicio.y + dy, 0, 1 - c.altura) });
      } else {
        aoMudar({ largura: limitar(inicio.l + dx, 0.02, 1 - c.x), altura: limitar(inicio.a + dy, 0.012, 1 - c.y) });
      }
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`${ROTULO_TIPO_CAMPO[c.tipo]} de ${dest?.nome || "destinatário"}`}
      onPointerDown={(e) => arrastar(e, "mover")}
      onClick={(e) => e.stopPropagation()}
      onFocus={aoSelecionar}
      className={`absolute flex cursor-move items-center gap-1 overflow-hidden rounded-[4px] px-1 touch-none ${selecionado ? "z-10 ring-2 ring-offset-1" : ""}`}
      style={{
        left: `${c.x * 100}%`,
        top: `${c.y * 100}%`,
        width: `${c.largura * 100}%`,
        height: `${c.altura * 100}%`,
        background: cor.fundo,
        border: `1.5px solid ${cor.borda}`,
        color: cor.tinta,
        ["--tw-ring-color" as string]: cor.borda,
      }}
    >
      <Icone className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {c.tipo !== "caixa" && (
        <span className="truncate text-[11px] font-semibold leading-none">
          {c.rotulo || ROTULO_TIPO_CAMPO[c.tipo]}
          {c.obrigatorio ? "" : " (opcional)"}
        </span>
      )}
      {selecionado && (
        <span
          onPointerDown={(e) => arrastar(e, "redimensionar")}
          className="absolute bottom-0 right-0 h-2.5 w-2.5 cursor-se-resize rounded-tl-sm"
          style={{ background: cor.borda }}
          aria-hidden
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* O assistente                                                               */
/* ------------------------------------------------------------------------- */

export function PrepararEnvelope({
  documento,
  destinatariosIniciais,
  camposIniciais,
  eu,
}: {
  documento: DocEdit;
  destinatariosIniciais: DestEdit[];
  camposIniciais: CampoEdit[];
  eu: { nome: string; email: string };
}) {
  const router = useRouter();
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [titulo, setTitulo] = useState(documento.titulo);
  const [mensagem, setMensagem] = useState(documento.mensagem);
  const [sequencial, setSequencial] = useState(documento.ordem_sequencial);
  const [expira, setExpira] = useState(diaDoPrazo(documento.expira_em));
  const [lembrete, setLembrete] = useState(documento.lembrete_dias);
  const [dests, setDests] = useState<DestEdit[]>(
    destinatariosIniciais.length
      ? destinatariosIniciais
      : [{ chave: novaChave(), nome: "", email: "", papel: "assinar", ordem: 1, cor: 0, codigo_acesso: "", tem_codigo: false }],
  );
  const [campos, setCampos] = useState<CampoEdit[]>(camposIniciais);
  const [ativo, setAtivo] = useState<string>(destinatariosIniciais.find((d) => d.papel !== "copia")?.chave || dests[0]?.chave);
  const [armado, setArmado] = useState<TipoCampo | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const [menuDest, setMenuDest] = useState(false);
  const [historico, setHistorico] = useState<CampoEdit[][]>([]);

  const participantes = dests.filter((d) => d.papel !== "copia");
  const destAtivo = participantes.find((d) => d.chave === ativo) || participantes[0];

  /* ---------- persistência ---------- */
  const salvar = useCallback(async () => {
    setSalvando(true);
    setErro(null);
    try {
      const r = await fetch(`/api/documentos/${documento.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo,
          mensagem,
          ordem_sequencial: sequencial,
          expira_em: expira ? prazoDoDia(expira).toISOString() : null,
          lembrete_dias: lembrete,
          destinatarios: dests.map((d) => ({ ...d, manter_codigo: d.tem_codigo && !d.codigo_acesso })),
          campos: campos.filter((c) => dests.some((d) => d.chave === c.destinatario && d.papel !== "copia")),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Falha ao salvar.");
      // As chaves locais viram os ids do banco: o próximo salvamento casa certo.
      const mapa: Record<string, string> = j.destinatarios || {};
      setDests((ds) => ds.map((d) => ({ ...d, chave: mapa[d.chave] || d.chave, tem_codigo: d.tem_codigo || !!d.codigo_acesso, codigo_acesso: "" })));
      setCampos((cs) => cs.map((c) => ({ ...c, destinatario: mapa[c.destinatario] || c.destinatario })));
      setAtivo((a) => mapa[a] || a);
      setSalvoEm(new Date());
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar.");
      return false;
    } finally {
      setSalvando(false);
    }
  }, [documento.id, titulo, mensagem, sequencial, expira, lembrete, dests, campos]);

  /* ---------- destinatários ---------- */
  const proximaCor = () => {
    const usadas = new Set(dests.map((d) => d.cor));
    let c = 0;
    while (usadas.has(c)) c++;
    return c;
  };
  const adicionar = (base?: Partial<DestEdit>) => {
    const ordem = sequencial ? Math.max(0, ...dests.map((d) => d.ordem)) + 1 : 1;
    const novo: DestEdit = { chave: novaChave(), nome: "", email: "", papel: "assinar", ordem, cor: proximaCor(), codigo_acesso: "", tem_codigo: false, ...base };
    setDests((ds) => [...ds, novo]);
  };
  const jaSouDestinatario = dests.some((d) => d.email.trim().toLowerCase() === eu.email.toLowerCase());

  const validarPasso1 = (): string | null => {
    if (!titulo.trim()) return "Dê um assunto ao envelope.";
    if (dests.length === 0) return "Inclua pelo menos um destinatário.";
    for (const d of dests) {
      if (!d.nome.trim()) return "Preencha o nome de todos os destinatários.";
      if (!emailOk(d.email)) return `E-mail inválido: ${d.email || "(vazio)"}`;
    }
    if (!dests.some((d) => d.papel !== "copia")) return "Pelo menos uma pessoa precisa assinar ou aprovar.";
    const vistos = new Set<string>();
    for (const d of dests.filter((x) => x.papel !== "copia")) {
      const k = d.email.trim().toLowerCase();
      if (vistos.has(k)) return `${d.email} aparece duas vezes como signatário.`;
      vistos.add(k);
    }
    if (expira && prazoDoDia(expira) <= new Date()) return "A data de expiração precisa ser no futuro.";
    return null;
  };

  const irPara = async (alvo: 1 | 2 | 3) => {
    if (alvo > 1) {
      const problema = validarPasso1();
      if (problema) {
        setErro(problema);
        setPasso(1);
        return;
      }
    }
    if (await salvar()) {
      setPasso(alvo);
      setSelecionado(null);
      setArmado(null);
      if (alvo === 2 && !participantes.some((d) => d.chave === ativo)) setAtivo(participantes[0]?.chave);
      window.scrollTo({ top: 0 });
    }
  };

  /* ---------- campos ---------- */
  const lembrar = () => setHistorico((h) => [...h.slice(-30), campos]);
  const desfazer = () => {
    setHistorico((h) => {
      if (!h.length) return h;
      setCampos(h[h.length - 1]);
      return h.slice(0, -1);
    });
  };
  const colocar = (tipo: TipoCampo, pagina: number, x: number, y: number) => {
    if (!destAtivo) return;
    const t = TAMANHO_CAMPO[tipo];
    const c: CampoEdit = {
      chave: novaChave(),
      destinatario: destAtivo.chave,
      tipo,
      pagina,
      x: limitar(x - t.largura / 2, 0, 1 - t.largura),
      y: limitar(y - t.altura / 2, 0, 1 - t.altura),
      largura: t.largura,
      altura: t.altura,
      obrigatorio: tipo !== "texto" && tipo !== "caixa" ? true : tipo === "texto",
      rotulo: null,
    };
    lembrar();
    setCampos((cs) => [...cs, c]);
    setSelecionado(c.chave);
  };
  const mudarCampo = (chave: string, p: Partial<CampoEdit>) => setCampos((cs) => cs.map((c) => (c.chave === chave ? { ...c, ...p } : c)));
  const removerCampo = useCallback((chave: string) => {
    setHistorico((h) => [...h.slice(-30), campos]);
    setCampos((cs) => cs.filter((c) => c.chave !== chave));
    setSelecionado(null);
  }, [campos]);
  const duplicarCampo = (c: CampoEdit) => {
    lembrar();
    const n = { ...c, chave: novaChave(), y: limitar(c.y + c.altura + 0.01, 0, 1 - c.altura) };
    setCampos((cs) => [...cs, n]);
    setSelecionado(n.chave);
  };

  useEffect(() => {
    if (passo !== 2) return;
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT") return;
      if ((e.key === "Delete" || e.key === "Backspace") && selecionado) {
        e.preventDefault();
        removerCampo(selecionado);
      }
      if (e.key === "Escape") {
        setArmado(null);
        setSelecionado(null);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [passo, selecionado, removerCampo]);

  const campoSel = campos.find((c) => c.chave === selecionado);
  const contagemPorDest = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of campos) m.set(c.destinatario, (m.get(c.destinatario) || 0) + 1);
    return m;
  }, [campos]);

  const enviar = async () => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    if (!(await salvar())) {
      setEnviando(false);
      return;
    }
    try {
      const r = await fetch(`/api/documentos/${documento.id}/enviar`, { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Falha ao enviar.");
      const falhas = Array.isArray(j.falhas) ? j.falhas.length : 0;
      router.push(`/documentos/${documento.id}?enviado=1${falhas ? `&falhas=${falhas}` : ""}`);
    } catch (e) {
      setErro(mensagemDeFalha(e, "Sem conexão com o servidor. Confira em Documentos se o envelope já saiu antes de tentar de novo."));
      setEnviando(false);
    }
  };

  const urlPdf = `/api/documentos/${documento.id}/arquivo`;
  const ordenados = [...dests].sort((a, b) => (sequencial ? a.ordem - b.ordem : 0));

  /* ---------- tela ---------- */
  const totalCampos = campos.length;
  const assinantes = participantes.length;

  return (
    <div className="flex min-h-[calc(100vh-4.5rem)] flex-col">
      {/* Barra do assistente: passos numa pílula branca, como a navegação do Luma. */}
      <div className="sticky top-18 z-30 bg-fundo/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-pagina flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/documentos?pasta=rascunhos"
            className="foco flex h-10 w-10 items-center justify-center rounded-full bg-superficie text-tinta-suave shadow-cartao hover:text-tinta"
            aria-label="Voltar aos rascunhos"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
          <ol className="flex items-center gap-1 rounded-full bg-superficie p-1 shadow-cartao" aria-label="Passos">
            {PASSOS.map((p) => {
              const feito = passo > p.id;
              const atual = passo === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => irPara(p.id)}
                    aria-current={atual ? "step" : undefined}
                    className={`foco flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-rotulo font-medium transition-[background-color,color] duration-150 ease-out ${
                      atual ? "bg-acento-solido text-acento-tinta" : feito ? "text-tinta hover:bg-recuo" : "text-tinta-fraca hover:bg-recuo"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] tabular ${
                        atual ? "bg-white/15" : feito ? "bg-tinta text-fundo" : "bg-recuo"
                      }`}
                    >
                      {feito ? <Check className="h-3.5 w-3.5" aria-hidden /> : p.id}
                    </span>
                    <span className="hidden sm:inline">{p.rotulo}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-rotulo text-tinta-fraca lg:inline" aria-live="polite">
              {salvando ? "Salvando…" : salvoEm ? `Salvo às ${salvoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}
            </span>
            <Botao
              variante="sutil"
              onClick={async () => {
                if (await salvar()) router.push("/documentos?pasta=rascunhos");
              }}
            >
              Salvar e sair
            </Botao>
            {passo < 3 ? (
              <Botao variante="primario" icone={ArrowRight} carregando={salvando} onClick={() => irPara((passo + 1) as 2 | 3)}>
                Avançar
              </Botao>
            ) : (
              <Botao variante="primario" icone={Send} carregando={enviando} onClick={enviar}>
                Enviar
              </Botao>
            )}
          </div>
        </div>
        {erro && (
          <div className="mx-auto max-w-pagina px-4 pb-3 sm:px-6">
            <Alerta tom="risco" urgente>{erro}</Alerta>
          </div>
        )}
      </div>

      {/* ============ PASSO 1 — destinatários ============ */}
      {passo === 1 && (
        <div className="mx-auto grid w-full max-w-pagina gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <p className="text-rotulo text-tinta-suave">Passo 1 de 3</p>
            <h1 className="mt-1 text-5xl font-light leading-none tracking-tight">Destinatários</h1>
            <p className="mt-3 max-w-[60ch] text-corpo text-tinta-suave">Inclua quem assina, quem aprova e quem só recebe a via final.</p>

            {/* Ordem de assinatura como um interruptor. */}
            <button
              type="button"
              role="switch"
              aria-checked={sequencial}
              onClick={() => {
                const v = !sequencial;
                setSequencial(v);
                if (v) setDests((ds) => ds.map((d, i) => ({ ...d, ordem: i + 1 })));
              }}
              className="foco mt-6 flex w-full max-w-xl items-center gap-4 rounded-3xl bg-superficie p-4 text-left shadow-cartao"
            >
              <span className={`relative h-7 w-12 shrink-0 rounded-full transition-[background-color] duration-150 ease-out ${sequencial ? "bg-tinta" : "bg-fio-forte"}`} aria-hidden>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-superficie shadow-cartao transition-[left] duration-150 ease-out ${sequencial ? "left-6" : "left-1"}`} />
              </span>
              <span>
                <span className="block text-corpo font-medium">Definir ordem de assinatura</span>
                <span className="block text-rotulo text-tinta-suave">Cada pessoa só recebe o e-mail depois que a anterior assinar.</span>
              </span>
            </button>

            <div className="mt-5 flex flex-col gap-3">
              {ordenados.map((d, i) => (
                <CartaoDestinatario
                  key={d.chave}
                  d={d}
                  indice={i}
                  sequencial={sequencial}
                  aoMudar={(p) => setDests((ds) => ds.map((x) => (x.chave === d.chave ? { ...x, ...p } : x)))}
                  aoRemover={() => {
                    setDests((ds) => ds.filter((x) => x.chave !== d.chave));
                    setCampos((cs) => cs.filter((c) => c.destinatario !== d.chave));
                  }}
                />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Botao variante="primario" icone={UserPlus} onClick={() => adicionar()}>Adicionar destinatário</Botao>
              {!jaSouDestinatario && (
                <Botao icone={Users} onClick={() => adicionar({ nome: eu.nome, email: eu.email })}>
                  Eu também assino
                </Botao>
              )}
            </div>
          </div>

          <aside className="flex flex-col gap-4">
            {/* O documento como um cartão com brilho (os cartões da faixa preta do Luma). */}
            <div className="cartao-brilho flex aspect-[16/10] flex-col justify-between rounded-3xl p-5 text-white">
              <span className="flex items-center justify-between text-rotulo text-white/70">
                Documento
                <FileText className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <span className="line-clamp-2 text-corpo-lg font-medium leading-snug">{documento.arquivo_nome}</span>
                <span className="mt-1 block text-rotulo text-white/70 tabular">
                  {documento.paginas} {documento.paginas === 1 ? "página" : "páginas"}
                </span>
              </span>
            </div>

            <div className="rounded-3xl bg-superficie p-6 shadow-cartao">
              <h2 className="text-2xl font-light tracking-tight">Mensagem</h2>
              <div className="mt-4 flex flex-col gap-4">
                <Campo rotulo="Assunto do e-mail" obrigatorio>
                  {(p) => <Entrada {...p} value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} />}
                </Campo>
                <Campo rotulo="Mensagem para os destinatários" dica="Opcional. Aparece no e-mail e na tela de assinatura.">
                  {(p) => <AreaTexto {...p} rows={5} value={mensagem} maxLength={4000} placeholder="Olá! Segue o documento para sua assinatura." onChange={(e) => setMensagem(e.target.value)} />}
                </Campo>
              </div>
            </div>
            <div className="rounded-3xl bg-superficie p-6 shadow-cartao">
              <h2 className="text-2xl font-light tracking-tight">Prazos e lembretes</h2>
              <div className="mt-4 flex flex-col gap-4">
                <Campo rotulo="Expira em" dica="Depois desta data ninguém mais consegue assinar.">
                  {(p) => <Entrada {...p} type="date" value={expira} onChange={(e) => setExpira(e.target.value)} />}
                </Campo>
                <div className="flex flex-col gap-1">
                  <span className="text-rotulo font-medium text-tinta-suave">Lembrete automático</span>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Lembrete automático">
                    {[
                      [0, "Não lembrar"],
                      [1, "Todo dia"],
                      [2, "2 dias"],
                      [3, "3 dias"],
                      [7, "Semanal"],
                    ].map(([v, r]) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={lembrete === v}
                        onClick={() => setLembrete(v as number)}
                        className={`foco rounded-full px-3.5 py-1.5 text-rotulo font-medium transition-[background-color,color] duration-150 ease-out ${
                          lembrete === v ? "bg-acento-solido text-acento-tinta" : "bg-recuo text-tinta-suave hover:text-tinta"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ============ PASSO 2 — campos no documento ============ */}
      {passo === 2 && (
        <div className="mx-auto grid w-full max-w-pagina gap-6 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
          {/* Paleta */}
          <aside className="lg:sticky lg:top-40 lg:h-fit">
            <p className="text-rotulo text-tinta-suave">Passo 2 de 3</p>
            <h1 className="mt-1 text-4xl font-light leading-none tracking-tight">Campos</h1>

            <p className="mb-2 mt-6 text-rotulo text-tinta-suave">Campos de</p>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuDest((m) => !m)}
                aria-expanded={menuDest}
                className="foco flex w-full items-center gap-2 rounded-full bg-superficie py-1.5 pl-1.5 pr-4 text-left shadow-cartao"
              >
                {destAtivo && <Avatar nome={destAtivo.nome} cor={destAtivo.cor} />}
                <span className="min-w-0 flex-1 truncate text-corpo font-medium">{destAtivo?.nome || "—"}</span>
                <ChevronDown className="h-4 w-4 text-tinta-suave" aria-hidden />
              </button>
              {menuDest && (
                <ul className="absolute z-30 mt-2 w-full rounded-3xl bg-superficie p-1.5 shadow-flutuante">
                  {participantes.map((d) => (
                    <li key={d.chave}>
                      <button
                        type="button"
                        onClick={() => {
                          setAtivo(d.chave);
                          setMenuDest(false);
                        }}
                        className={`foco flex w-full items-center gap-2 rounded-full px-2 py-1.5 text-left hover:bg-recuo ${d.chave === destAtivo?.chave ? "bg-recuo" : ""}`}
                      >
                        <Avatar nome={d.nome} cor={d.cor} tamanho="sm" />
                        <span className="min-w-0 flex-1 truncate text-corpo">{d.nome}</span>
                        <span className="text-rotulo text-tinta-fraca tabular">{contagemPorDest.get(d.chave) || 0}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="mb-2 mt-6 text-rotulo text-tinta-suave">Arraste para o documento</p>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {TIPOS.map((t) => {
                const Icone = ICONE_CAMPO[t];
                const on = armado === t;
                return (
                  <button
                    key={t}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/campo", t);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => setArmado(on ? null : t)}
                    aria-pressed={on}
                    className={`foco flex cursor-grab items-center gap-3 rounded-full py-1.5 pl-1.5 pr-4 text-left text-corpo font-medium transition-[background-color,color] duration-150 ease-out active:cursor-grabbing ${
                      on ? "bg-acento-solido text-acento-tinta" : "bg-superficie shadow-cartao hover:bg-recuo"
                    }`}
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full ${on ? "bg-white/15" : "bg-recuo"}`}>
                      <Icone className="h-4 w-4" aria-hidden />
                    </span>
                    {ROTULO_TIPO_CAMPO[t]}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-rotulo text-tinta-suave">
              {armado ? `Clique no documento para colocar “${ROTULO_TIPO_CAMPO[armado]}”. Esc cancela.` : "Arraste um campo, ou clique nele e depois no documento."}
            </p>
          </aside>

          {/* Documento sobre a faixa preta */}
          <div className={`min-w-0 rounded-3xl bg-noite p-4 text-white ring-1 ring-noite-fio sm:p-8 ${armado ? "cursor-crosshair" : ""}`}>
            <div className="mb-4 flex items-center justify-between text-rotulo text-noite-tinta">
              <span className="truncate">{documento.arquivo_nome}</span>
              <span className="shrink-0 tabular">
                {documento.paginas} pág. · {totalCampos} {totalCampos === 1 ? "campo" : "campos"}
              </span>
            </div>
            <DocumentoPdf
              url={urlPdf}
              larguraMaxima={820}
              aoClicarPagina={(pagina, x, y) => {
                if (armado) {
                  colocar(armado, pagina, x, y);
                } else setSelecionado(null);
              }}
              aoSoltarNaPagina={(pagina, e, x, y) => {
                const t = e.dataTransfer.getData("text/campo") as TipoCampo;
                if (TIPOS.includes(t)) colocar(t, pagina, x, y);
              }}
              sobreposicao={(pagina) =>
                campos
                  .filter((c) => c.pagina === pagina)
                  .map((c) => (
                    <CampoNoPapel
                      key={c.chave}
                      c={c}
                      dest={dests.find((d) => d.chave === c.destinatario)}
                      selecionado={selecionado === c.chave}
                      aoSelecionar={() => {
                        if (selecionado !== c.chave) lembrar();
                        setSelecionado(c.chave);
                      }}
                      aoMudar={(p) => mudarCampo(c.chave, p)}
                    />
                  ))
              }
            />
          </div>

          {/* Propriedades / resumo */}
          <aside className="flex flex-col gap-4 lg:sticky lg:top-40 lg:h-fit">
            {campoSel ? (
              <div className="rounded-3xl bg-superficie p-5 shadow-cartao">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-light tracking-tight">{ROTULO_TIPO_CAMPO[campoSel.tipo]}</h2>
                  <button type="button" aria-label="Fechar" onClick={() => setSelecionado(null)} className="foco flex h-8 w-8 items-center justify-center rounded-full text-tinta-fraca hover:bg-recuo">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <div className="mt-4 flex flex-col gap-3">
                  <Campo rotulo="Destinatário">
                    {(p) => (
                      <Selecao {...p} value={campoSel.destinatario} onChange={(e) => mudarCampo(campoSel.chave, { destinatario: e.target.value })}>
                        {participantes.map((d) => (
                          <option key={d.chave} value={d.chave}>{d.nome}</option>
                        ))}
                      </Selecao>
                    )}
                  </Campo>
                  {(campoSel.tipo === "texto" || campoSel.tipo === "caixa") && (
                    <Campo rotulo="Rótulo" dica="O que a pessoa deve preencher/marcar.">
                      {(p) => <Entrada {...p} value={campoSel.rotulo || ""} maxLength={80} placeholder={campoSel.tipo === "texto" ? "Ex.: CPF" : "Ex.: Li e concordo"} onChange={(e) => mudarCampo(campoSel.chave, { rotulo: e.target.value })} />}
                    </Campo>
                  )}
                  {campoSel.tipo !== "data" && campoSel.tipo !== "nome" && campoSel.tipo !== "email" && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={campoSel.obrigatorio}
                      onClick={() => mudarCampo(campoSel.chave, { obrigatorio: !campoSel.obrigatorio })}
                      className="foco flex items-center gap-3 rounded-full text-left text-corpo"
                    >
                      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-[background-color] duration-150 ease-out ${campoSel.obrigatorio ? "bg-tinta" : "bg-fio-forte"}`} aria-hidden>
                        <span className={`absolute top-1 h-4 w-4 rounded-full bg-superficie transition-[left] duration-150 ease-out ${campoSel.obrigatorio ? "left-5" : "left-1"}`} />
                      </span>
                      Obrigatório
                    </button>
                  )}
                  <p className="text-rotulo text-tinta-suave">
                    {campoSel.tipo === "data" || campoSel.tipo === "nome" || campoSel.tipo === "email"
                      ? "Preenchido automaticamente no momento da assinatura."
                      : "Arraste para mover; puxe o canto para redimensionar."}
                  </p>
                  <div className="flex gap-2">
                    <Botao tamanho="sm" icone={Copy} onClick={() => duplicarCampo(campoSel)}>Duplicar</Botao>
                    <Botao tamanho="sm" variante="perigo" icone={Trash2} onClick={() => removerCampo(campoSel.chave)}>Remover</Botao>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-superficie p-5 shadow-cartao">
                <div className="flex items-end justify-between">
                  <h2 className="text-2xl font-light tracking-tight">Resumo</h2>
                  <span className="text-4xl font-light leading-none tracking-tight tabular">
                    {totalCampos}
                    <span className="ml-1 text-rotulo font-normal tracking-normal text-tinta-fraca">campos</span>
                  </span>
                </div>
                <ul className="mt-4 flex flex-col gap-1">
                  {participantes.map((d) => (
                    <li key={d.chave}>
                      <button
                        type="button"
                        onClick={() => setAtivo(d.chave)}
                        className={`foco flex w-full items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left hover:bg-recuo ${d.chave === destAtivo?.chave ? "bg-recuo" : ""}`}
                      >
                        <Avatar nome={d.nome} cor={d.cor} tamanho="sm" />
                        <span className="min-w-0 flex-1 truncate text-corpo">{d.nome}</span>
                        <span className="text-rotulo text-tinta-suave tabular">{contagemPorDest.get(d.chave) || 0}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {historico.length > 0 && (
                  <button type="button" onClick={desfazer} className="foco mt-4 inline-flex items-center gap-1.5 rounded-full border border-fio px-3.5 py-1.5 text-rotulo font-medium hover:border-fio-forte">
                    <Undo2 className="h-3.5 w-3.5" aria-hidden /> Desfazer
                  </button>
                )}
              </div>
            )}
            <p className="flex items-start gap-2 rounded-3xl bg-recuo p-4 text-rotulo text-tinta-suave">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                Quem não tiver campo de assinatura assina na <strong className="text-tinta">folha de assinaturas</strong> que vai ao final do PDF. Posicionar campos é opcional.
              </span>
            </p>
          </aside>
        </div>
      )}

      {/* ============ PASSO 3 — revisar e enviar ============ */}
      {passo === 3 && (
        <>
          <div className="mx-auto w-full max-w-pagina px-4 pb-10 pt-4 sm:px-6">
            <p className="text-rotulo text-tinta-suave">Passo 3 de 3</p>
            <h1 className="mt-1 text-5xl font-light leading-none tracking-tight">Revise e envie</h1>
            <p className="mt-3 text-corpo text-tinta-suave">Confira quem recebe, em que ordem, e a mensagem do e-mail.</p>

            {/* Números do envelope, como os cartões de métrica do Luma. */}
            <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                [String(assinantes), assinantes === 1 ? "pessoa assina ou aprova" : "pessoas assinam ou aprovam"],
                [String(totalCampos), totalCampos === 1 ? "campo posicionado" : "campos posicionados"],
                [String(documento.paginas), documento.paginas === 1 ? "página" : "páginas"],
                [expira ? new Date(`${expira}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—", expira ? "expira em" : "sem expiração"],
              ].map(([v, r]) => (
                <div key={r} className="flex min-h-32 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
                  <span className="text-rotulo text-tinta-suave">{r}</span>
                  <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Faixa preta: a mensagem e o fluxo. */}
          <section className="relative flex-1 rounded-t-3xl bg-noite text-white">
            <span className="absolute -top-3 left-1/2 flex h-6 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-noite text-noite-tinta" aria-hidden>
              <ChevronUp className="h-3.5 w-3.5" />
            </span>
            <div className="mx-auto grid w-full max-w-pagina gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div className="rounded-3xl bg-noite-2 p-6">
                <p className="text-rotulo text-noite-tinta">Assunto</p>
                <p className="mt-1 text-2xl font-light tracking-tight">{titulo}</p>
                {mensagem && <p className="mt-4 whitespace-pre-line border-l-2 border-marca-lilas pl-4 text-corpo text-white/80">{mensagem}</p>}
                <div className="mt-6 flex flex-wrap gap-2 text-[11px]">
                  {[
                    `${documento.arquivo_nome}`,
                    sequencial ? "Ordem sequencial" : "Todos ao mesmo tempo",
                    lembrete ? `Lembrete a cada ${lembrete} dia(s)` : "Sem lembrete automático",
                  ].map((t) => (
                    <span key={t} className="max-w-full truncate rounded-full border border-noite-fio px-3 py-1 text-noite-tinta">{t}</span>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl bg-noite-2 p-6">
                <h2 className="text-2xl font-light tracking-tight">Fluxo de assinatura</h2>
                <ol className="mt-5 flex flex-col">
                  {ordenados.map((d, i) => {
                    const n = contagemPorDest.get(d.chave) || 0;
                    return (
                      <li key={d.chave} className="relative flex gap-4 pb-5 last:pb-0">
                        {i < ordenados.length - 1 && <span className="absolute left-5 top-11 h-[calc(100%-2.75rem)] w-px bg-noite-fio" aria-hidden />}
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-noite-fio text-xl font-light tabular">
                          {sequencial && d.papel !== "copia" ? d.ordem : i + 1}
                        </span>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <p className="truncate text-corpo font-medium">
                            {d.nome} <span className="font-normal text-noite-tinta">· {d.email}</span>
                          </p>
                          <p className="text-rotulo text-noite-tinta">
                            {ROTULO_PAPEL_DESTINATARIO[d.papel]}
                            {d.papel !== "copia" && (n ? ` · ${n} campo(s) posicionado(s)` : " · assina na folha de assinaturas")}
                            {(d.tem_codigo || d.codigo_acesso) && " · com código de acesso"}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
            <div className="mx-auto flex w-full max-w-pagina flex-wrap justify-end gap-2 px-4 pb-12 sm:px-6">
              <button type="button" onClick={() => irPara(2)} className="foco inline-flex items-center gap-2 rounded-full border border-noite-fio px-5 py-3 text-corpo text-white hover:bg-noite-2">
                <ArrowLeft className="h-4 w-4" aria-hidden /> Voltar aos campos
              </button>
              <button
                type="button"
                onClick={enviar}
                disabled={enviando}
                className="foco inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-corpo font-semibold text-noite transition-[transform] duration-150 ease-out hover:scale-[1.02] active:scale-98 disabled:opacity-60"
              >
                {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                Enviar para assinatura
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
