import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument, degrees } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { gerarPdfFinal } from "@/lib/assinatura/pdfFinal";
import { folhaVisivel } from "@/lib/assinatura/geometria";
import type { Campo, Destinatario, Documento } from "@/lib/types";

async function abrir(bytes: Uint8Array) {
  return pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
}

async function original(preparar: (p: import("pdf-lib").PDFPage) => void) {
  const d = await PDFDocument.create();
  preparar(d.addPage([595, 842]));
  return d.save();
}

const pessoa = { id: "p1", nome: "Ana Sá", email: "ana@x.com", papel: "assinar", status: "assinado", ordem: 1 } as Destinatario;
const envelope = { id: "e1", titulo: "Contrato", arquivo_nome: "c.pdf", paginas: 1 } as Documento;
const campo = (p: Partial<Campo>) =>
  ({ id: "c1", destinatario_id: "p1", tipo: "texto", pagina: 1, x: 0.5, y: 0.8, largura: 0.24, altura: 0.03, rotulo: "Obs", ...p }) as Campo;

const gerar = async (pdf: Uint8Array, campos: Campo[]) =>
  abrir(await gerarPdfFinal({ original: pdf, documento: envelope, destinatarios: [pessoa], campos, eventos: [], remetente: { nome: "R", email: "r@x.com" }, empresa: "E" }));

type Item = { str: string; transform: number[] };
const itens = async (pdf: Awaited<ReturnType<typeof abrir>>, n: number) =>
  (await (await pdf.getPage(n)).getTextContent()).items as Item[];

const FOLHAS: [string, (p: import("pdf-lib").PDFPage) => void][] = [
  ["normal", () => {}],
  ...[90, 180, 270].map((g): [string, (p: import("pdf-lib").PDFPage) => void] => [`girada ${g}`, (p) => p.setRotation(degrees(g))]),
  ["recortada", (p) => p.setCropBox(50, 100, 400, 600)],
  ["recortada e girada", (p) => { p.setCropBox(50, 100, 400, 600); p.setRotation(degrees(90)); }],
];

for (const [nome, preparar] of FOLHAS) {
  test(`o campo cai onde foi marcado e em pé: folha ${nome}`, async () => {
    const pdf = await gerar(await original(preparar), [campo({ valor: "MARCA" })]);
    const pagina = await pdf.getPage(1);
    const vp = pagina.getViewport({ scale: 1 });
    const item = (await itens(pdf, 1)).find((i) => i.str === "MARCA")!;
    const m = pdfjs.Util.transform(vp.transform, item.transform);
    // Na tela: em pé (sem componente de giro) e dentro do retângulo do campo.
    assert.ok(m[0] > 0 && Math.abs(m[1]) < 0.01, `inclinado: ${m}`);
    assert.ok(Math.abs(m[4] / vp.width - 0.5) < 0.01, `x ${m[4] / vp.width}`);
    assert.ok(m[5] / vp.height > 0.8 && m[5] / vp.height < 0.83, `y ${m[5] / vp.height}`);
  });
}

test("geometria usa a folha inteira quando o recorte é inválido", () => {
  const media = { x: 0, y: 0, width: 100, height: 200 };
  const f = folhaVisivel(media, { x: 500, y: 500, width: 10, height: 10 }, 0);
  assert.deepEqual([f.largura, f.altura], [100, 200]);
});

test("nenhuma palavra digitada some do PDF final", async () => {
  const medio = "Concordo com o pagamento em 12 parcelas de R$ 1.500,00 desde que haja carencia";
  const longo = Array.from({ length: 70 }, (_, i) => `palavra${i}`).join(" ").slice(0, 500);
  for (const valor of [medio, longo]) {
    const pdf = await gerar(await original(() => {}), [campo({ valor })]);
    let tudo = "";
    for (let n = 1; n <= pdf.numPages; n++) tudo += " " + (await itens(pdf, n)).map((i) => i.str).join(" ");
    const texto = tudo.replace(/\s+/g, " ");
    for (const palavra of valor.split(" ")) assert.ok(texto.includes(palavra), `sumiu: ${palavra}`);
  }
});
