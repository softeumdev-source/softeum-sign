import type { Destinatario, Documento } from "@/lib/types";
import {
  BUCKET,
  linkDeAssinatura,
  registrarEvento,
  sha256,
  type Admin,
} from "@/lib/assinatura/servidor";
import { emailAviso, emailConcluido, emailConvite, enviarMensagem } from "@/lib/assinatura/email";
import { gerarPdfFinal } from "@/lib/assinatura/pdfFinal";
import { escaparHtml } from "@/lib/gmail/corpo";
import { caixasDeSaida } from "@/lib/gmail/caixa";
import { mensagemDoErro } from "@/lib/erros";

/**
 * Quem aparece como REMETENTE (certificado, resposta, cópia final). Com a
 * caixa Gmail da empresa conectada, o endereço é o dela (ex.: comercial@) e
 * não o e-mail de login de quem criou o envelope.
 */
export async function remetenteDo(admin: Admin, documento: Documento) {
  const [{ data: usuario }, { data: tenant }, caixas] = await Promise.all([
    documento.criado_por
      ? admin.from("usuarios").select("nome, email").eq("id", documento.criado_por).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from("tenants").select("nome").eq("id", documento.tenant_id).maybeSingle(),
    caixasDeSaida(admin, [documento.tenant_id]).catch(() => null),
  ]);
  const caixa = caixas?.get(documento.tenant_id);
  return {
    nome: usuario?.nome || tenant?.nome || "Softeum",
    email: caixa?.email || usuario?.email || "",
    empresa: tenant?.nome || "Softeum",
  };
}

export const participa = (d: Pick<Destinatario, "papel">) => d.papel === "assinar" || d.papel === "aprovar";

/** Envia o convite (ou o lembrete) a um destinatário e deixa o rastro. */
export async function convidar(
  admin: Admin,
  documento: Documento,
  d: Destinatario,
  origem: string,
  o: { lembrete?: boolean; usuarioId?: string | null } = {},
) {
  const rem = await remetenteDo(admin, documento);
  const { assunto, html } = emailConvite({
    nome: d.nome,
    remetente: rem.nome,
    empresa: rem.empresa,
    titulo: documento.titulo,
    mensagem: documento.mensagem,
    link: linkDeAssinatura(origem, d.token),
    papel: d.papel as "assinar" | "aprovar" | "copia",
    expiraEm: documento.expira_em,
    lembrete: o.lembrete,
  });
  const r = await enviarMensagem(admin, documento.tenant_id, {
    para: d.email,
    assunto,
    html,
    nomeDoRemetente: rem.nome,
    responderPara: rem.email,
  });
  await registrarEvento(admin, {
    documento_id: documento.id,
    destinatario_id: d.id,
    usuario_id: o.usuarioId ?? null,
    tipo: o.lembrete ? "lembrete" : "email",
    descricao: r.enviado
      ? `${o.lembrete ? "Lembrete enviado" : "Convite enviado"} para ${d.nome} <${d.email}>`
      : `Falha ao enviar e-mail para ${d.email}: ${r.erro}`,
  });
  if (r.enviado && o.lembrete) {
    await admin.from("assin_destinatarios").update({ ultimo_lembrete_em: new Date().toISOString() }).eq("id", d.id);
  }
  return r;
}

/**
 * Libera quem é a vez (sem mandar e-mail: isso é `convidarLiberados`). Paralelo: todos os participantes de uma vez.
 * Sequencial: o menor número de ordem ainda não assinado (pessoas com o MESMO
 * número assinam juntas, como no DocuSign).
 */
export async function liberarVez(admin: Admin, documentoId: string): Promise<Liberados | null> {
  const { data: documento } = await admin.from("assin_documentos").select("*").eq("id", documentoId).single();
  if (!documento || documento.status !== "enviado") return null;
  const { data: todos } = await admin
    .from("assin_destinatarios")
    .select("*")
    .eq("documento_id", documentoId)
    .order("ordem");
  const participantes = (todos || []).filter(participa);
  const faltando = participantes.filter((d) => d.status !== "assinado");
  if (faltando.length === 0) return { documento, pessoas: [] };

  const vez = documento.ordem_sequencial
    ? faltando.filter((d) => d.ordem === Math.min(...faltando.map((f) => f.ordem)))
    : faltando;
  const ids = vez.filter((d) => d.status === "aguardando").map((d) => d.id);
  if (!ids.length) return { documento, pessoas: [] };

  // O `eq status aguardando` é a trava: duas assinaturas simultâneas não
  // convidam a mesma pessoa duas vezes.
  const { data: pessoas, error } = await admin
    .from("assin_destinatarios")
    .update({ status: "pendente", enviado_em: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "aguardando")
    .select("*");
  if (error) throw new Error(`Falha ao liberar a vez: ${error.message}`);
  return { documento, pessoas: pessoas || [] };
}

export type Liberados = { documento: Documento; pessoas: Destinatario[] };

/** Manda o convite para quem acabou de ser liberado. Devolve quem NÃO recebeu. */
export async function convidarLiberados(
  admin: Admin,
  l: Liberados | null,
  origem: string,
  usuarioId?: string | null,
): Promise<{ nome: string; email: string; erro: string }[]> {
  const falhas: { nome: string; email: string; erro: string }[] = [];
  for (const d of l?.pessoas || []) {
    const r = await convidar(admin, l!.documento, d, origem, { usuarioId });
    if (!r.enviado) falhas.push({ nome: d.nome, email: d.email, erro: r.erro || "Falha ao enviar." });
  }
  return falhas;
}

/** Se todo participante assinou, encerra o envelope. O PDF vem em `gerarViaAssinada`. */
export async function concluirSeTerminou(admin: Admin, documentoId: string): Promise<boolean> {
  const { data: documento } = await admin.from("assin_documentos").select("id, status").eq("id", documentoId).single();
  if (!documento || documento.status !== "enviado") return false;
  const { data: destinatarios } = await admin.from("assin_destinatarios").select("papel, status").eq("documento_id", documentoId);
  const participantes = (destinatarios || []).filter(participa);
  if (participantes.length === 0 || participantes.some((d) => d.status !== "assinado")) return false;

  const { data: travado } = await admin
    .from("assin_documentos")
    .update({ status: "concluido", concluido_em: new Date().toISOString() })
    .eq("id", documentoId)
    .eq("status", "enviado")
    .select("id");
  if (!travado?.length) return false;

  await registrarEvento(admin, {
    documento_id: documentoId,
    tipo: "concluido",
    descricao: "Todos os destinatários concluíram. Envelope finalizado.",
  });
  return true;
}

const TRAVA_DO_PDF = 5 * 60 * 1000;

/**
 * Gera e grava a via assinada de um envelope concluído. Pode ser chamada de
 * novo quando falha (botão da equipe e rotina diária): quem já tem PDF não é
 * refeito, e `pdf_tentativa_em` impede duas gerações ao mesmo tempo.
 */
export async function gerarViaAssinada(admin: Admin, documentoId: string): Promise<"pronto" | "ocupado" | "falhou"> {
  const { data: atual } = await admin.from("assin_documentos").select("*").eq("id", documentoId).single();
  if (!atual || atual.status !== "concluido") return "falhou";
  if (atual.assinado_path) return "pronto";

  // Duas consultas em vez de um `.or()`: num update, o PostgREST grava mas não
  // devolve a linha quando o `or` filtra a mesma coluna que está mudando.
  const agora = Date.now();
  const travar = () =>
    admin.from("assin_documentos").update({ pdf_tentativa_em: new Date(agora).toISOString() }).eq("id", documentoId).is("assinado_path", null);
  const { data: livre } = await travar().is("pdf_tentativa_em", null).select("*");
  const { data: vencida } = livre?.length
    ? { data: null }
    : await travar().lt("pdf_tentativa_em", new Date(agora - TRAVA_DO_PDF).toISOString()).select("*");
  const documento = livre?.[0] || vencida?.[0];
  if (!documento) return "ocupado";

  try {
    const [rem, arquivo, destinatarios, campos, eventos] = await Promise.all([
      remetenteDo(admin, documento),
      admin.storage.from(BUCKET).download(documento.arquivo_path),
      admin.from("assin_destinatarios").select("*").eq("documento_id", documentoId).order("ordem"),
      admin.from("assin_campos").select("*").eq("documento_id", documentoId),
      admin.from("assin_eventos").select("*").eq("documento_id", documentoId).neq("tipo", "erro").order("criado_em"),
    ]);
    if (!arquivo.data) throw new Error("PDF original não encontrado no armazenamento.");
    const erroDeLeitura = destinatarios.error || campos.error || eventos.error;
    if (erroDeLeitura) throw erroDeLeitura;
    const original = new Uint8Array(await arquivo.data.arrayBuffer());
    if (documento.hash_original && sha256(original) !== documento.hash_original) {
      throw new Error("O PDF guardado não é o mesmo que foi enviado para assinatura.");
    }
    const pdf = await gerarPdfFinal({
      original,
      documento,
      destinatarios: destinatarios.data || [],
      campos: campos.data || [],
      eventos: eventos.data || [],
      remetente: { nome: rem.nome, email: rem.email },
      empresa: rem.empresa,
    });
    const caminho = documento.arquivo_path.replace(/original\.pdf$/, "assinado.pdf");
    if (caminho === documento.arquivo_path) throw new Error("Caminho do arquivo inesperado.");
    const { error: erroUpload } = await admin.storage
      .from(BUCKET)
      .upload(caminho, pdf, { contentType: "application/pdf", upsert: true });
    if (erroUpload) throw erroUpload;
    const { error: erroGravar } = await admin
      .from("assin_documentos")
      .update({ assinado_path: caminho, hash_final: sha256(pdf) })
      .eq("id", documentoId);
    if (erroGravar) throw erroGravar;
    return "pronto";
  } catch (e) {
    console.error("[assinatura] falha ao gerar o PDF final", e);
    await registrarEvento(admin, {
      documento_id: documentoId,
      tipo: "erro",
      descricao: `Falha ao gerar o PDF assinado: ${mensagemDoErro(e)}`,
    });
    // Solta a trava: a próxima tentativa não precisa esperar.
    await admin.from("assin_documentos").update({ pdf_tentativa_em: null }).eq("id", documentoId);
    return "falhou";
  }
}

/** Manda a via assinada para participantes, cópias e remetente. Uma vez só, e só com o PDF pronto. */
export async function avisarConclusao(admin: Admin, documentoId: string, origem: string) {
  const { data: travado } = await admin
    .from("assin_documentos")
    .update({ conclusao_avisada_em: new Date().toISOString() })
    .eq("id", documentoId)
    .eq("status", "concluido")
    .not("assinado_path", "is", null)
    .is("conclusao_avisada_em", null)
    .select("*");
  const documento = travado?.[0];
  if (!documento?.assinado_path) return;

  const { data: arquivo } = await admin.storage.from(BUCKET).download(documento.assinado_path);
  if (!arquivo) {
    await admin.from("assin_documentos").update({ conclusao_avisada_em: null }).eq("id", documentoId);
    return;
  }
  const [rem, { data: destinatarios }] = await Promise.all([
    remetenteDo(admin, documento),
    admin.from("assin_destinatarios").select("*").eq("documento_id", documentoId).order("ordem"),
  ]);
  const lista = destinatarios || [];
  const nomeArquivo = `${documento.titulo.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "documento"} - assinado.pdf`;
  const anexos = [{ nome: nomeArquivo, conteudo: Buffer.from(await arquivo.arrayBuffer()) }];

  const enviados = new Set<string>();
  const mandar = async (para: string, nome: string, link: string, comoRemetente: boolean) => {
    const chave = para.toLowerCase();
    if (enviados.has(chave)) return;
    enviados.add(chave);
    const { assunto, html } = emailConcluido({ nome, titulo: documento.titulo, link });
    const r = await enviarMensagem(admin, documento.tenant_id, {
      para,
      assunto,
      html,
      anexos,
      ...(comoRemetente ? {} : { nomeDoRemetente: rem.nome, responderPara: rem.email }),
    });
    if (!r.enviado) {
      await registrarEvento(admin, {
        documento_id: documentoId,
        tipo: "erro",
        descricao: `Falha ao enviar a via assinada para ${para}: ${r.erro}`,
      });
    }
  };
  for (const d of lista) await mandar(d.email, d.nome, linkDeAssinatura(origem, d.token), false);
  if (rem.email) await mandar(rem.email, rem.nome, `${origem}/documentos/${documento.id}`, true);
}

/** Passa o envelope para "expirado". Devolve true só para quem de fato mudou (e deve avisar). */
export async function expirar(admin: Admin, documentoId: string): Promise<boolean> {
  const { data: mudou } = await admin
    .from("assin_documentos")
    .update({ status: "expirado" })
    .eq("id", documentoId)
    .eq("status", "enviado")
    .select("id");
  if (!mudou?.length) return false;
  await registrarEvento(admin, { documento_id: documentoId, tipo: "expirado", descricao: "O prazo para assinar terminou." });
  return true;
}

export function avisarExpiracao(admin: Admin, documento: Documento, origem: string) {
  return avisarRemetente(
    admin,
    documento,
    origem,
    `Expirado: "${documento.titulo}"`,
    "O prazo para assinar terminou antes de todos concluírem. Você pode usar o envelope novamente para reenviar.",
  );
}

/** Avisa o remetente de algo que aconteceu no envelope (recusa, expiração). */
export async function avisarRemetente(admin: Admin, documento: Documento, origem: string, assunto: string, texto: string) {
  const rem = await remetenteDo(admin, documento);
  if (!rem.email) return;
  await enviarMensagem(admin, documento.tenant_id, {
    para: rem.email,
    assunto,
    html: emailAviso({
      nome: rem.nome,
      titulo: documento.titulo,
      texto: escaparHtml(texto),
      link: `${origem}/documentos/${documento.id}`,
      rotuloLink: "Ver o envelope",
    }),
  });
}
