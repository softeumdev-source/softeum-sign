import type { Database } from "@/lib/supabase/types";

type Tabelas = Database["public"]["Tables"];

export type Documento = Tabelas["assin_documentos"]["Row"];
export type Destinatario = Tabelas["assin_destinatarios"]["Row"];
export type Campo = Tabelas["assin_campos"]["Row"];
export type Evento = Tabelas["assin_eventos"]["Row"];

export type StatusDocumento = "rascunho" | "enviado" | "concluido" | "recusado" | "cancelado" | "expirado";
export type StatusDestinatario = "aguardando" | "pendente" | "visualizado" | "assinado" | "recusado";
export type PapelDestinatario = "assinar" | "aprovar" | "copia";
export type TipoCampo = "assinatura" | "rubrica" | "data" | "nome" | "email" | "texto" | "caixa";

export const ROTULO_STATUS_DOCUMENTO: Record<StatusDocumento, string> = {
  rascunho: "Rascunho",
  enviado: "Aguardando assinaturas",
  concluido: "Concluído",
  recusado: "Recusado",
  cancelado: "Cancelado",
  expirado: "Expirado",
};

export const TOM_STATUS_DOCUMENTO: Record<StatusDocumento, "neutro" | "info" | "ok" | "risco" | "alerta"> = {
  rascunho: "neutro",
  enviado: "info",
  concluido: "ok",
  recusado: "risco",
  cancelado: "neutro",
  expirado: "alerta",
};

export const ROTULO_STATUS_DESTINATARIO: Record<StatusDestinatario, string> = {
  aguardando: "Na fila",
  pendente: "Enviado",
  visualizado: "Visualizou",
  assinado: "Assinou",
  recusado: "Recusou",
};

export const ROTULO_PAPEL_DESTINATARIO: Record<PapelDestinatario, string> = {
  assinar: "Precisa assinar",
  aprovar: "Precisa aprovar",
  copia: "Recebe uma cópia",
};

export const ROTULO_TIPO_CAMPO: Record<TipoCampo, string> = {
  assinatura: "Assinatura",
  rubrica: "Rubrica",
  data: "Data da assinatura",
  nome: "Nome",
  email: "E-mail",
  texto: "Texto",
  caixa: "Caixa de seleção",
};

/** Tamanho padrão de cada campo, em fração de uma página A4 retrato. */
export const TAMANHO_CAMPO: Record<TipoCampo, { largura: number; altura: number }> = {
  assinatura: { largura: 0.26, altura: 0.055 },
  rubrica: { largura: 0.1, altura: 0.045 },
  data: { largura: 0.17, altura: 0.03 },
  nome: { largura: 0.24, altura: 0.03 },
  email: { largura: 0.28, altura: 0.03 },
  texto: { largura: 0.24, altura: 0.03 },
  caixa: { largura: 0.03, altura: 0.021 },
};

/**
 * A cor de cada destinatário. Desenhada SOBRE o PDF (que é sempre branco),
 * por isso hex fixo e não token de tema.
 */
export const CORES_DESTINATARIO = [
  { borda: "#d4a106", fundo: "rgba(255, 201, 40, 0.28)", tinta: "#6b4f00", nome: "Amarelo" },
  { borda: "#2f8fd8", fundo: "rgba(47, 143, 216, 0.18)", tinta: "#11507f", nome: "Azul" },
  { borda: "#2ba36c", fundo: "rgba(43, 163, 108, 0.18)", tinta: "#145c3b", nome: "Verde" },
  { borda: "#d0508a", fundo: "rgba(208, 80, 138, 0.16)", tinta: "#7d1c49", nome: "Rosa" },
  { borda: "#8a5cf6", fundo: "rgba(138, 92, 246, 0.16)", tinta: "#4a24a8", nome: "Lilás" },
  { borda: "#e07b2f", fundo: "rgba(224, 123, 47, 0.18)", tinta: "#7a3b0a", nome: "Laranja" },
] as const;

export function corDoDestinatario(indice: number) {
  return CORES_DESTINATARIO[((indice % CORES_DESTINATARIO.length) + CORES_DESTINATARIO.length) % CORES_DESTINATARIO.length];
}

export const PAPEIS_USUARIO = ["admin", "vendedor"] as const;
export type PapelUsuario = (typeof PAPEIS_USUARIO)[number];

export const ROTULO_PAPEL_USUARIO: Record<string, string> = {
  admin: "Administrador",
  vendedor: "Membro",
  sdr: "Membro",
};

export function ehPapelValido(p: unknown): p is PapelUsuario {
  return typeof p === "string" && (PAPEIS_USUARIO as readonly string[]).includes(p);
}

/** As "pastas" da lista de documentos, no espírito do DocuSign. */
export const PASTAS = [
  { id: "todos", rotulo: "Todos" },
  { id: "acao", rotulo: "Precisa da minha ação" },
  { id: "aguardando", rotulo: "Aguardando outros" },
  { id: "expirando", rotulo: "Expirando em breve" },
  { id: "concluidos", rotulo: "Concluídos" },
  { id: "rascunhos", rotulo: "Rascunhos" },
  { id: "recusados", rotulo: "Recusados e cancelados" },
] as const;
export type Pasta = (typeof PASTAS)[number]["id"];

/** O que a página pública de assinatura recebe do servidor. */
export interface EnvelopePublico {
  documento: {
    id: string;
    titulo: string;
    mensagem: string | null;
    status: StatusDocumento;
    paginas: number | null;
    remetente: string;
    empresa: string;
    expira_em: string | null;
    concluido_em: string | null;
    /** false num envelope concluído cuja via assinada ainda não foi gerada. */
    pdf_pronto: boolean;
  };
  eu: {
    id: string;
    nome: string;
    email: string;
    papel: PapelDestinatario;
    status: StatusDestinatario;
    cor: number;
    assinatura_imagem: string | null;
    rubrica_imagem: string | null;
  };
  /** true quando há código de acesso e ele ainda não foi informado. */
  precisaCodigo: boolean;
  /** Por que o código informado não abriu (errado ou link bloqueado). */
  avisoDoCodigo: string | null;
  /** true quando a ordem é sequencial e ainda não é a vez desta pessoa. */
  foraDaVez: boolean;
  destinatarios: { id: string; nome: string; papel: PapelDestinatario; status: StatusDestinatario; ordem: number; cor: number; assinado_em: string | null }[];
  campos: Pick<Campo, "id" | "destinatario_id" | "tipo" | "pagina" | "x" | "y" | "largura" | "altura" | "obrigatorio" | "rotulo" | "valor">[];
}
