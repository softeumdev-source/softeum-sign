import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { Campo, Destinatario, Documento, Evento } from "@/lib/types";
import { dataHoraBR } from "@/lib/assinatura/datas";
import { folhaVisivel } from "@/lib/assinatura/geometria";

const TINTA = rgb(0.09, 0.07, 0.18);
const TINTA_SUAVE = rgb(0.33, 0.31, 0.43);
const VIOLETA = rgb(0.3, 0.17, 0.85);
const AZUL_CANETA = rgb(0.06, 0.12, 0.42);
const FIO = rgb(0.86, 0.85, 0.91);

/** Helvetica padrão só codifica WinAnsi: troca o que não cabe por "?". */
function limpo(texto: string, fonte: PDFFont): string {
  let saida = "";
  for (const ch of String(texto ?? "").replace(/[\r\n\t]+/g, " ")) {
    try {
      fonte.encodeText(ch);
      saida += ch;
    } catch {
      saida += "?";
    }
  }
  return saida;
}

function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const palavras = limpo(texto, fonte).split(" ");
  const linhas: string[] = [];
  let atual = "";
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (fonte.widthOfTextAtSize(tentativa, tamanho) <= largura) {
      atual = tentativa;
    } else {
      if (atual) linhas.push(atual);
      // Palavra maior que a linha (um user-agent, um hash): corta no caractere.
      let resto = p;
      while (fonte.widthOfTextAtSize(resto, tamanho) > largura && resto.length > 1) {
        let n = resto.length;
        while (n > 1 && fonte.widthOfTextAtSize(resto.slice(0, n), tamanho) > largura) n--;
        linhas.push(resto.slice(0, n));
        resto = resto.slice(n);
      }
      atual = resto;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [""];
}

async function imagemDeDataUrl(doc: PDFDocument, dataUrl: string | null | undefined): Promise<PDFImage | null> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const base64 = dataUrl.split(",")[1] || "";
    const bytes = Buffer.from(base64, "base64");
    return dataUrl.startsWith("data:image/png") ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch (e) {
    console.error("[pdfFinal] imagem inválida", e);
    return null;
  }
}

const ENTRELINHA = 1.18;

/**
 * O maior tamanho em que o texto INTEIRO cabe no campo, quebrando em linhas se
 * preciso. Nulo quando não cabe nem no menor tamanho: aí o campo recebe o
 * começo e a íntegra vai para a folha de assinaturas. Nada some em silêncio.
 */
function encaixar(texto: string, fonte: PDFFont, w: number, h: number) {
  const maximo = Math.max(6, Math.min(h * 0.62, 11));
  for (let tamanho = maximo; tamanho >= 5; tamanho -= 0.5) {
    const linhas = quebrar(texto, fonte, tamanho, w);
    if (linhas.length === 1 || linhas.length * tamanho * ENTRELINHA <= h) return { tamanho, linhas };
  }
  return null;
}

/** Escreve linhas de texto e pula de página quando acaba o espaço. */
class Escritor {
  pagina!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    private fonte: PDFFont,
    private negrito: PDFFont,
    private rodape: string,
  ) {
    this.novaPagina();
  }
  novaPagina() {
    this.pagina = this.doc.addPage([595.28, 841.89]);
    this.y = 841.89 - 56;
    this.pagina.drawText(limpo(this.rodape, this.fonte), { x: 48, y: 28, size: 7, font: this.fonte, color: TINTA_SUAVE });
  }
  garantir(altura: number) {
    if (this.y - altura < 56) this.novaPagina();
  }
  texto(t: string, o: { tamanho?: number; negrito?: boolean; cor?: ReturnType<typeof rgb>; x?: number; largura?: number; espaco?: number } = {}) {
    const tamanho = o.tamanho ?? 9;
    const fonte = o.negrito ? this.negrito : this.fonte;
    const x = o.x ?? 48;
    const linhas = quebrar(t, fonte, tamanho, o.largura ?? 595.28 - x - 48);
    for (const l of linhas) {
      this.garantir(tamanho + 4);
      this.pagina.drawText(l, { x, y: this.y - tamanho, size: tamanho, font: fonte, color: o.cor ?? TINTA });
      this.y -= tamanho + (o.espaco ?? 4);
    }
  }
  fio() {
    this.garantir(12);
    this.y -= 6;
    this.pagina.drawLine({ start: { x: 48, y: this.y }, end: { x: 547, y: this.y }, thickness: 0.6, color: FIO });
    this.y -= 10;
  }
  par(rotulo: string, valor: string, x = 48, largura = 499) {
    this.garantir(14);
    const yAntes = this.y;
    this.texto(rotulo, { tamanho: 8, cor: TINTA_SUAVE, x, largura: 120 });
    const yRotulo = this.y;
    this.y = yAntes;
    this.texto(valor || "—", { tamanho: 9, x: x + 125, largura: largura - 125 });
    this.y = Math.min(this.y, yRotulo);
  }
}

const ROTULO_EVENTO: Record<string, string> = {
  criado: "Criado",
  enviado: "Enviado",
  email: "E-mail enviado",
  visualizado: "Visualizado",
  assinado: "Assinado",
  aprovado: "Aprovado",
  recusado: "Recusado",
  concluido: "Concluído",
  cancelado: "Cancelado",
  lembrete: "Lembrete",
  corrigido: "Corrigido",
  adicionado: "Destinatário incluído",
  expirado: "Expirado",
  baixado: "Baixado",
  codigo: "Código de acesso",
  consentimento: "Aceite eletrônico",
  erro: "Falha técnica",
};

export async function gerarPdfFinal(p: {
  original: Uint8Array | ArrayBuffer;
  documento: Documento;
  destinatarios: Destinatario[];
  campos: Campo[];
  eventos: Evento[];
  remetente: { nome: string; email: string };
  empresa: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.load(p.original, { ignoreEncryption: true });
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const idEnvelope = p.documento.id.toUpperCase();

  const imagens = new Map<string, { assinatura: PDFImage | null; rubrica: PDFImage | null }>();
  for (const d of p.destinatarios) {
    imagens.set(d.id, {
      assinatura: await imagemDeDataUrl(doc, d.assinatura_imagem),
      rubrica: await imagemDeDataUrl(doc, d.rubrica_imagem || d.assinatura_imagem),
    });
  }

  // 1) Carimbo do envelope no topo de cada página original.
  const paginasOriginais = doc.getPages();
  for (const pagina of paginasOriginais) {
    const folha = folhaVisivel(pagina.getMediaBox(), pagina.getCropBox(), pagina.getRotation().angle);
    pagina.drawText(`Softeum Sign · ID do envelope: ${idEnvelope}`, {
      ...folha.ponto(14, 11),
      rotate: degrees(folha.rotacao),
      size: 6.5,
      font: fonte,
      color: TINTA_SUAVE,
    });
  }

  // 2) Os campos, cada um no lugar marcado.
  const naoCouberam: { campo: Campo; texto: string }[] = [];
  for (const c of p.campos) {
    const pagina = paginasOriginais[c.pagina - 1];
    if (!pagina) continue;
    const folha = folhaVisivel(pagina.getMediaBox(), pagina.getCropBox(), pagina.getRotation().angle);
    const rotate = degrees(folha.rotacao);
    const w = c.largura * folha.largura;
    const h = c.altura * folha.altura;
    const esquerda = c.x * folha.largura;
    const base = c.y * folha.altura + h;
    /** Ponto a `dx` da esquerda e `dy` acima da base do campo, como se vê na tela. */
    const em = (dx: number, dy: number) => folha.ponto(esquerda + dx, base - dy);
    const img = imagens.get(c.destinatario_id);

    if (c.tipo === "assinatura" || c.tipo === "rubrica") {
      const imagem = c.tipo === "assinatura" ? img?.assinatura : img?.rubrica;
      if (!imagem) continue;
      const escala = imagem.scaleToFit(w, h * 0.92);
      pagina.drawImage(imagem, {
        ...em((w - escala.width) / 2, (h - escala.height) / 2),
        width: escala.width,
        height: escala.height,
        rotate,
      });
      continue;
    }
    if (c.tipo === "caixa") {
      if (c.valor === "true") {
        const t = Math.min(w, h);
        pagina.drawRectangle({ ...em(0, 0), width: t, height: t, borderColor: AZUL_CANETA, borderWidth: 0.8, rotate });
        pagina.drawLine({ start: em(t * 0.2, t * 0.5), end: em(t * 0.42, t * 0.22), thickness: 1.4, color: AZUL_CANETA });
        pagina.drawLine({ start: em(t * 0.42, t * 0.22), end: em(t * 0.82, t * 0.8), thickness: 1.4, color: AZUL_CANETA });
      }
      continue;
    }
    if (!c.valor) continue;
    const texto = limpo(c.valor, fonte);
    let encaixe = encaixar(texto, fonte, w - 1, h);
    if (!encaixe) {
      naoCouberam.push({ campo: c, texto });
      const tamanho = 5;
      const aviso = "… (íntegra na folha de assinaturas)";
      const linhas = quebrar(texto, fonte, tamanho, w - 1).slice(0, Math.max(0, Math.floor(h / (tamanho * ENTRELINHA)) - 1));
      encaixe = { tamanho, linhas: [...linhas, aviso] };
    }
    const { tamanho, linhas } = encaixe;
    const passo = tamanho * ENTRELINHA;
    const primeira = (h + passo * (linhas.length - 1) - tamanho) / 2 + tamanho * 0.18;
    linhas.forEach((linha, i) => {
      pagina.drawText(limpo(linha, fonte), { ...em(1, primeira - i * passo), size: tamanho, font: fonte, color: AZUL_CANETA, rotate });
    });
  }

  const rodape = `Softeum Sign · Envelope ${idEnvelope} · ${p.documento.titulo}`;

  // 3) Folha de assinaturas: todo mundo que assinou/aprovou, com a imagem da
  //    assinatura. É o que torna o posicionamento de campos opcional.
  const participantes = p.destinatarios
    .filter((d) => d.papel !== "copia" && (d.status === "assinado"))
    .sort((a, b) => a.ordem - b.ordem);

  const e = new Escritor(doc, fonte, negrito, rodape);
  e.texto("Folha de assinaturas", { tamanho: 18, negrito: true, espaco: 6 });
  e.texto(p.documento.titulo, { tamanho: 11, cor: TINTA_SUAVE, espaco: 10 });
  e.fio();
  for (const d of participantes) {
    e.garantir(96);
    const topo = e.y;
    const img = imagens.get(d.id)?.assinatura;
    if (img) {
      const escala = img.scaleToFit(200, 56);
      e.pagina.drawImage(img, { x: 48, y: topo - 60 + (56 - escala.height) / 2, width: escala.width, height: escala.height });
    }
    e.pagina.drawLine({ start: { x: 48, y: topo - 64 }, end: { x: 268, y: topo - 64 }, thickness: 0.8, color: TINTA });
    e.y = topo;
    e.texto(d.nome, { negrito: true, tamanho: 10, x: 300, largura: 247 });
    e.texto(d.email, { tamanho: 8.5, x: 300, largura: 247, cor: TINTA_SUAVE });
    e.texto(`${d.papel === "aprovar" ? "Aprovou" : "Assinou"} em ${dataHoraBR(d.assinado_em)}`, { tamanho: 8.5, x: 300, largura: 247, cor: TINTA_SUAVE });
    e.texto(`IP ${d.ip || "—"}`, { tamanho: 8.5, x: 300, largura: 247, cor: TINTA_SUAVE });
    e.y = Math.min(e.y, topo - 72);
    e.fio();
  }

  if (naoCouberam.length) {
    e.texto("Textos preenchidos (íntegra)", { tamanho: 11, negrito: true, espaco: 8 });
    for (const { campo, texto } of naoCouberam) {
      const dono = p.destinatarios.find((d) => d.id === campo.destinatario_id);
      e.garantir(40);
      e.texto(`${campo.rotulo || "Texto"} · página ${campo.pagina} · ${dono?.nome || ""}`, { tamanho: 8.5, cor: TINTA_SUAVE });
      e.texto(texto, { tamanho: 9 });
      e.y -= 8;
    }
    e.fio();
  }

  // 4) Certificado de conclusão com a trilha de auditoria.
  e.novaPagina();
  e.texto("Certificado de conclusão", { tamanho: 18, negrito: true, espaco: 6, cor: VIOLETA });
  e.texto("Assinatura eletrônica · Softeum Sign", { tamanho: 9, cor: TINTA_SUAVE, espaco: 10 });
  e.fio();
  e.texto("Resumo do envelope", { tamanho: 11, negrito: true, espaco: 8 });
  e.par("ID do envelope", idEnvelope);
  e.par("Documento", p.documento.titulo);
  e.par("Arquivo original", `${p.documento.arquivo_nome} · ${p.documento.paginas ?? "?"} página(s)`);
  e.par("Hash SHA-256 do original", p.documento.hash_original || "—");
  e.par("Remetente", `${p.remetente.nome} <${p.remetente.email}> · ${p.empresa}`);
  e.par("Enviado em", dataHoraBR(p.documento.enviado_em));
  e.par("Concluído em", dataHoraBR(p.documento.concluido_em || new Date().toISOString()));
  e.par("Ordem de assinatura", p.documento.ordem_sequencial ? "Sequencial" : "Paralela");
  e.par("Fuso horário", "Horário de Brasília (America/Sao_Paulo)");
  e.fio();

  e.texto("Destinatários", { tamanho: 11, negrito: true, espaco: 8 });
  for (const d of [...p.destinatarios].sort((a, b) => a.ordem - b.ordem)) {
    e.garantir(90);
    e.texto(`${d.ordem}. ${d.nome} <${d.email}>`, { negrito: true, tamanho: 9.5 });
    const papel = d.papel === "assinar" ? "Signatário" : d.papel === "aprovar" ? "Aprovador" : "Recebeu cópia";
    e.par("Papel", papel, 60, 487);
    if (d.papel !== "copia") {
      e.par("Enviado", dataHoraBR(d.enviado_em), 60, 487);
      e.par("Visualizado", dataHoraBR(d.visualizado_em), 60, 487);
      e.par(d.papel === "aprovar" ? "Aprovado" : "Assinado", dataHoraBR(d.assinado_em), 60, 487);
      e.par("Endereço IP", d.ip || "—", 60, 487);
      e.par("Dispositivo", d.user_agent || "—", 60, 487);
      if (d.consentimento_em) e.par("Aceite eletrônico", dataHoraBR(d.consentimento_em), 60, 487);
      if (d.papel === "assinar") e.par(
        "Tipo de assinatura",
        d.assinatura_tipo === "desenhada" ? "Desenhada à mão" : d.assinatura_tipo === "imagem" ? "Imagem enviada" : "Adotada (digitada)",
        60,
        487,
      );
      e.par("Autenticação", d.codigo_acesso_hash ? "Link por e-mail + código de acesso" : "Link pessoal enviado por e-mail", 60, 487);
    }
    e.y -= 6;
  }
  e.fio();

  e.texto("Trilha de auditoria", { tamanho: 11, negrito: true, espaco: 8 });
  for (const ev of p.eventos) {
    e.garantir(28);
    const yAntes = e.y;
    e.texto(dataHoraBR(ev.criado_em), { tamanho: 8, cor: TINTA_SUAVE, largura: 110 });
    const y1 = e.y;
    e.y = yAntes;
    e.texto(ROTULO_EVENTO[ev.tipo] || ev.tipo, { tamanho: 8, negrito: true, x: 165, largura: 90 });
    const y2 = e.y;
    e.y = yAntes;
    e.texto(`${ev.descricao}${ev.ip ? ` · IP ${ev.ip}` : ""}`, { tamanho: 8, x: 262, largura: 285 });
    e.y = Math.min(e.y, y1, y2) - 3;
  }
  e.fio();
  e.texto(
    "Este documento foi assinado eletronicamente por meio da plataforma Softeum Sign. As assinaturas eletrônicas " +
      "aqui registradas têm validade jurídica nos termos do art. 10, § 2º, da Medida Provisória nº 2.200-2/2001 e " +
      "da Lei nº 14.063/2020. A integridade deste arquivo pode ser conferida em /verificar, comparando o hash SHA-256.",
    { tamanho: 7.5, cor: TINTA_SUAVE },
  );

  doc.setTitle(p.documento.titulo);
  doc.setProducer("Softeum Sign");
  doc.setSubject(`Envelope ${idEnvelope}`);
  return doc.save();
}
