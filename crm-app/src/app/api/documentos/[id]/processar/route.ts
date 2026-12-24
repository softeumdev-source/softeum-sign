import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { documentoDoUsuario, erro } from "@/lib/assinatura/acesso";
import { BUCKET, sha256 } from "@/lib/assinatura/servidor";

/** Passo 2 do upload: confere que é PDF de verdade, conta páginas e tira o hash. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const r = await documentoDoUsuario(id);
  if (!r.ok) return r.resposta;
  const { admin, documento } = r;
  // Depois do envio o hash original é prova: não se recalcula.
  if (documento.status !== "rascunho") return erro("Este envelope já foi enviado.", 409);

  const descartar = async () => {
    await admin.storage.from(BUCKET).remove([documento.arquivo_path]);
    await admin.from("assin_documentos").delete().eq("id", id).eq("status", "rascunho");
  };

  const { data: arquivo, error } = await admin.storage.from(BUCKET).download(documento.arquivo_path);
  if (error || !arquivo) return erro("O arquivo não chegou ao armazenamento. Tente enviar de novo.", 422);

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  let paginas = 0;
  try {
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (pdf.isEncrypted) {
      await descartar();
      return erro("Este PDF está protegido por senha. Remova a proteção e envie de novo.", 422);
    }
    paginas = pdf.getPageCount();
  } catch {
    await descartar();
    return erro("O arquivo não é um PDF válido.", 422);
  }

  await admin
    .from("assin_documentos")
    .update({ paginas, hash_original: sha256(bytes), arquivo_tamanho: bytes.byteLength })
    .eq("id", id);

  return NextResponse.json({ id, paginas });
}
