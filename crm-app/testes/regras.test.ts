import assert from "node:assert/strict";
import test from "node:test";
import { destinoSeguro } from "@/lib/destinoSeguro";
import { diaDoPrazo, prazoDoDia } from "@/lib/assinatura/prazo";

test("login só redireciona para dentro do site", () => {
  assert.equal(destinoSeguro("/documentos/1?pasta=todos"), "/documentos/1?pasta=todos");
  for (const ruim of [null, "", "https://x.com", "//x.com", "/\\x.com", "/.//x.com", "/\t/x.com", "javascript:alert(1)"]) {
    const r = destinoSeguro(ruim);
    assert.ok(r.startsWith("/") && !r.startsWith("//"), String(ruim));
    assert.equal(new URL(r, "https://app.test").origin, "https://app.test", String(ruim));
  }
});

test("reabrir e salvar o rascunho não empurra o prazo", () => {
  let dia = "2026-12-24";
  for (let i = 0; i < 3; i++) dia = diaDoPrazo(prazoDoDia(dia).toISOString());
  assert.equal(dia, "2026-12-24");
  assert.equal(diaDoPrazo(null), "");
});
