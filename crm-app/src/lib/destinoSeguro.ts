/**
 * Para onde ir depois do login. Só caminhos DESTE site: `?next=https://…` ou
 * `?next=//…` levaria a pessoa, recém-autenticada, para uma cópia falsa.
 */
export function destinoSeguro(next: string | null | undefined, padrao = "/inicio"): string {
  if (!next || !next.startsWith("/")) return padrao;
  try {
    const base = "https://interno.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return padrao;
    const caminho = url.pathname + url.search + url.hash;
    // "/.//evil.com" normaliza para "//evil.com", que o navegador lê como outro site.
    return caminho.startsWith("//") ? padrao : caminho;
  } catch {
    return padrao;
  }
}
