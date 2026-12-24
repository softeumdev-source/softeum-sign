import { NextResponse } from "next/server";
import { MENSAGEM_DO_CODIGO, carregarPorToken, conferirCodigo, podeVerPdf } from "@/lib/assinatura/publico";
import { BUCKET } from "@/lib/assinatura/servidor";

/**
 * O PDF para o signatário. Original enquanto está em andamento; a via
 * assinada (com certificado) depois de concluído. `?baixar=1` faz download.
 */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const r = await carregarPorToken(token, request);
  if (!r.ok) return NextResponse.json({ error: r.mensagem }, { status: r.status });
  const { admin, destinatario, documento } = r;
  const url = new URL(request.url);
  const conferencia = await conferirCodigo(admin, destinatario, request.headers.get("x-codigo") || url.searchParams.get("c"));
  if (conferencia !== "ok") return NextResponse.json({ error: MENSAGEM_DO_CODIGO[conferencia] }, { status: 403 });
  if (!podeVerPdf(destinatario, documento)) {
    return NextResponse.json({ error: "Este documento não está disponível para você agora." }, { status: 403 });
  }

  const querAssinado = url.searchParams.get("tipo") === "assinado";
  const caminho = querAssinado && documento.status === "concluido" ? documento.assinado_path : documento.arquivo_path;
  if (!caminho) return NextResponse.json({ error: "Arquivo indisponível." }, { status: 404 });
  const { data } = await admin.storage.from(BUCKET).download(caminho);
  if (!data) return NextResponse.json({ error: "Arquivo indisponível." }, { status: 404 });

  const base = documento.titulo.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "documento";
  const nome = `${base}${querAssinado ? " - assinado" : ""}.pdf`;
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${url.searchParams.get("baixar") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
