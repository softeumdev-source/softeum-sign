"use client";

import { useState } from "react";
import { FileSearch, Loader2, ShieldAlert, ShieldCheck, Upload } from "lucide-react";
import { SeloDoDestinatario, SeloDoDocumento } from "@/components/documentos/Status";

type Resultado =
  | { encontrado: false }
  | {
      encontrado: true;
      versao: "original";
    }
  | {
      encontrado: true;
      versao: "assinado";
      documento: { id: string; titulo: string; status: string; enviado_em: string | null; concluido_em: string | null; paginas: number | null; empresa: string };
      destinatarios: { nome: string; email: string; status: string; assinado_em: string | null }[];
    };

async function sha256(arquivo: File) {
  const buf = await arquivo.arrayBuffer();
  const h = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—");

/**
 * Verificação pública no desenho do Luma: título grande e os três passos à
 * esquerda, a área de soltar o PDF como um cartão preto com brilho à direita,
 * e o resultado em cartões de métrica + a lista de assinaturas na faixa preta.
 */
export function Verificador() {
  const [ocupado, setOcupado] = useState(false);
  const [hash, setHash] = useState<string | null>(null);
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [sobre, setSobre] = useState(false);

  const verificar = async (f: File) => {
    setOcupado(true);
    setErro(null);
    setRes(null);
    setNome(f.name);
    try {
      const h = await sha256(f);
      setHash(h);
      const r = await fetch("/api/verificar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hash: h }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Falha.");
      setRes(j);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha.");
    } finally {
      setOcupado(false);
    }
  };

  const assinantes = res && res.encontrado && res.versao === "assinado" ? res.destinatarios : [];
  const assinaram = assinantes.filter((d) => d.status === "assinado").length;

  return (
    <>
      {/* ===== Área clara: explicação + área de soltar ===== */}
      <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
        <div className="flex flex-col">
          <p className="text-rotulo text-tinta-suave">Verificação pública</p>
          <h1 className="mt-1 text-5xl font-light leading-[1.05] tracking-tight">Verificar um documento</h1>
          <p className="mt-4 max-w-[52ch] text-corpo text-tinta-suave">
            Confira se um PDF foi assinado pelo Softeum Sign e se não foi alterado depois.
          </p>
          <ol className="mt-auto grid gap-3 pt-8 sm:grid-cols-3">
            {[
              ["1", "Solte o PDF", "O arquivo fica no seu computador."],
              ["2", "Impressão digital", "Calculamos o SHA-256 no seu navegador."],
              ["3", "Comparação", "Conferimos com o registro do envelope."],
            ].map(([n, t, d]) => (
              <li key={n} className="flex flex-col rounded-3xl bg-superficie p-4 shadow-cartao">
                <span className="text-3xl font-light leading-none tabular">{n}</span>
                <span className="mt-3 text-corpo font-medium">{t}</span>
                <span className="mt-0.5 text-rotulo text-tinta-suave">{d}</span>
              </li>
            ))}
          </ol>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setSobre(true);
          }}
          onDragLeave={() => setSobre(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSobre(false);
            const f = e.dataTransfer.files?.[0];
            if (f && !ocupado) verificar(f);
          }}
          className={`cartao-brilho forma-2 brilho-baixo group flex min-h-80 cursor-pointer flex-col justify-between rounded-3xl p-6 text-white transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tinta ${sobre ? "scale-[1.01]" : ""}`}
        >
          <span className="flex items-center justify-between text-rotulo text-white/70">
            Nada é enviado para o servidor, só a impressão digital
            <FileSearch className="h-4 w-4" aria-hidden />
          </span>
          <span className="flex flex-col items-center gap-4 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 backdrop-blur transition-[transform] duration-200 ease-out group-hover:scale-105">
              {ocupado ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden /> : <Upload className="h-7 w-7" aria-hidden />}
            </span>
            <span className="text-3xl font-light tracking-tight">{ocupado ? "Conferindo…" : sobre ? "Pode soltar" : "Solte o PDF aqui"}</span>
            <span className="rounded-full bg-white px-5 py-2 text-rotulo font-semibold text-noite">ou escolha um arquivo</span>
          </span>
          <span className="truncate text-center text-[11px] text-white/60">{nome || "PDF assinado pelo Softeum Sign"}</span>
          <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && verificar(e.target.files[0])} />
        </label>
      </section>

      {erro && <p className="mt-6 rounded-full bg-risco-fraco px-5 py-3 text-corpo text-risco">{erro}</p>}

      {/* ===== Não encontrado ===== */}
      {res && !res.encontrado && (
        <section className="surge mt-8 rounded-3xl bg-superficie p-8 shadow-cartao">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-alerta-fraco text-alerta">
            <ShieldAlert className="h-7 w-7" aria-hidden />
          </span>
          <h2 className="mt-5 text-4xl font-light leading-tight tracking-tight">Nenhum envelope corresponde a este arquivo</h2>
          <p className="mt-3 max-w-[70ch] text-corpo text-tinta-suave">
            <strong className="text-tinta">{nome}</strong> não é uma via emitida pelo Softeum Sign, ou foi modificado depois da assinatura (qualquer alteração muda a impressão digital).
          </p>
          <p className="mt-5 w-fit max-w-full break-all rounded-2xl bg-recuo px-4 py-2 font-mono text-rotulo text-tinta-suave">SHA-256 {hash}</p>
        </section>
      )}

      {/* ===== É o original, ainda sem assinaturas ===== */}
      {res && res.encontrado && res.versao === "original" && (
        <section className="surge mt-8 rounded-3xl bg-superficie p-8 shadow-cartao">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-info-fraco text-info">
            <ShieldCheck className="h-7 w-7" aria-hidden />
          </span>
          <h2 className="mt-5 text-4xl font-light leading-tight tracking-tight">Este é o arquivo original de um envelope</h2>
          <p className="mt-3 max-w-[70ch] text-corpo text-tinta-suave">
            <strong className="text-tinta">{nome}</strong> bate com um PDF enviado para assinatura, mas não contém as assinaturas. Para conferir quem assinou, use a via assinada.
          </p>
          <p className="mt-5 w-fit max-w-full break-all rounded-2xl bg-recuo px-4 py-2 font-mono text-rotulo text-tinta-suave">SHA-256 {hash}</p>
        </section>
      )}

      {/* ===== Encontrado ===== */}
      {res && res.encontrado && res.versao === "assinado" && (
        <section className="surge mt-8">
          <div className="flex flex-wrap items-end gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ok-fraco text-ok">
              <ShieldCheck className="h-7 w-7" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-4xl font-light leading-tight tracking-tight">
                Documento autêntico e íntegro
              </h2>
              <p className="mt-1 text-corpo text-tinta-suave">
                Esta é exatamente a via assinada emitida pela plataforma, sem nenhuma alteração.
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="flex min-h-32 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
              <span className="text-rotulo text-tinta-suave">Situação</span>
              <span className="mt-auto"><SeloDoDocumento status={res.documento.status} /></span>
            </div>
            <div className="flex min-h-32 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
              <span className="text-rotulo text-tinta-suave">Assinaturas</span>
              <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">
                {assinaram}
                <span className="ml-1 text-rotulo font-normal tracking-normal text-tinta-fraca">/ {assinantes.length}</span>
              </span>
            </div>
            <div className="flex min-h-32 flex-col rounded-3xl bg-superficie p-5 shadow-cartao">
              <span className="text-rotulo text-tinta-suave">Páginas</span>
              <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{res.documento.paginas ?? "—"}</span>
            </div>
            <div className={`flex min-h-32 flex-col rounded-3xl p-5 ${res.documento.concluido_em ? "cartao-destaque" : "bg-superficie shadow-cartao"}`}>
              <span className={`text-rotulo ${res.documento.concluido_em ? "font-medium" : "text-tinta-suave"}`}>Concluído em</span>
              <span className="mt-auto text-5xl font-light leading-none tracking-tight tabular">{dia(res.documento.concluido_em)}</span>
            </div>
          </div>

          {/* Faixa preta: o documento e as assinaturas */}
          <div className="mt-4 grid gap-4 rounded-3xl bg-noite p-6 text-white ring-1 ring-noite-fio lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:p-8">
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-rotulo text-noite-tinta">Documento</p>
                <p className="mt-1 text-2xl font-light tracking-tight">{res.documento.titulo}</p>
              </div>
              <div>
                <p className="text-rotulo text-noite-tinta">Empresa</p>
                <p className="mt-1 text-corpo">{res.documento.empresa || "—"}</p>
              </div>
              <div>
                <p className="text-rotulo text-noite-tinta">ID do envelope</p>
                <p className="mt-1 break-all font-mono text-rotulo">{res.documento.id}</p>
              </div>
              <div>
                <p className="text-rotulo text-noite-tinta">Impressão digital (SHA-256)</p>
                <p className="mt-1 break-all font-mono text-[11px] text-white/80">{hash}</p>
              </div>
            </div>

            <div className="rounded-3xl bg-noite-2 p-5">
              <h3 className="text-2xl font-light tracking-tight">Assinaturas</h3>
              <ol className="mt-4 flex flex-col">
                {assinantes.map((d, i) => (
                  <li key={i} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < assinantes.length - 1 && <span className="absolute left-5 top-11 h-[calc(100%-2.75rem)] w-px bg-noite-fio" aria-hidden />}
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-noite-fio text-xl font-light tabular">{i + 1}</span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="truncate text-corpo font-medium">
                        {d.nome} <span className="font-normal text-noite-tinta">· {d.email}</span>
                      </p>
                      <p className="text-rotulo text-noite-tinta tabular">{d.assinado_em ? `Assinou em ${dataHora(d.assinado_em)}` : "Sem assinatura registrada"}</p>
                    </div>
                    <span className="shrink-0 pt-1"><SeloDoDestinatario status={d.status} /></span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
