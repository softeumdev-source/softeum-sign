import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { Pasta } from "@/lib/types";

export type DestinatarioResumo = {
  id: string;
  nome: string;
  email: string;
  papel: string;
  status: string;
  ordem: number;
  cor: number;
  assinado_em: string | null;
  visualizado_em: string | null;
  token: string;
};

export type DocumentoResumo = {
  id: string;
  titulo: string;
  status: string;
  arquivo_nome: string;
  paginas: number | null;
  criado_em: string;
  atualizado_em: string;
  enviado_em: string | null;
  concluido_em: string | null;
  expira_em: string | null;
  ordem_sequencial: boolean;
  criado_por: string | null;
  destinatarios: DestinatarioResumo[];
};

const PAGINA = 500;

export async function listarDocumentos(supabase: SupabaseClient<Database>, limite = 5000): Promise<DocumentoResumo[]> {
  // O Supabase devolve no máximo 1000 linhas por consulta: busca em páginas.
  const lista: DocumentoResumo[] = [];
  while (lista.length < limite) {
    const { data, error } = await supabase
      .from("assin_documentos")
      .select(
        "id, titulo, status, arquivo_nome, paginas, criado_em, atualizado_em, enviado_em, concluido_em, expira_em, ordem_sequencial, criado_por, " +
          "destinatarios:assin_destinatarios(id, nome, email, papel, status, ordem, cor, assinado_em, visualizado_em, token)",
      )
      .order("atualizado_em", { ascending: false })
      .order("id")
      .range(lista.length, lista.length + PAGINA - 1);
    if (error) {
      console.error("[consultas] listarDocumentos", error.message);
      break;
    }
    lista.push(...((data || []) as unknown as DocumentoResumo[]));
    if ((data || []).length < PAGINA) break;
  }
  return lista.map((d) => ({
    ...d,
    destinatarios: [...(d.destinatarios || [])].sort((a, b) => a.ordem - b.ordem),
  }));
}

const SETE_DIAS = 7 * 24 * 60 * 60 * 1000;

export function minhaVez(d: DocumentoResumo, meuEmail: string): DestinatarioResumo | null {
  if (d.status !== "enviado") return null;
  return (
    d.destinatarios.find(
      (x) =>
        x.email.toLowerCase() === meuEmail.toLowerCase() &&
        x.papel !== "copia" &&
        (x.status === "pendente" || x.status === "visualizado"),
    ) || null
  );
}

export function naPasta(d: DocumentoResumo, pasta: Pasta, meuEmail: string): boolean {
  switch (pasta) {
    case "todos":
      return true;
    case "acao":
      return !!minhaVez(d, meuEmail);
    case "aguardando":
      return d.status === "enviado" && !minhaVez(d, meuEmail);
    case "expirando":
      return d.status === "enviado" && !!d.expira_em && new Date(d.expira_em).getTime() - Date.now() < SETE_DIAS;
    case "concluidos":
      return d.status === "concluido";
    case "rascunhos":
      return d.status === "rascunho";
    case "recusados":
      return d.status === "recusado" || d.status === "cancelado" || d.status === "expirado";
  }
}

export function progresso(d: DocumentoResumo) {
  const participantes = d.destinatarios.filter((x) => x.papel !== "copia");
  return { feitos: participantes.filter((x) => x.status === "assinado").length, total: participantes.length };
}

export function tempoRelativo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  if (dias < 7) return `há ${dias} dia${dias > 1 ? "s" : ""}`;
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
