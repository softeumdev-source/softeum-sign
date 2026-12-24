/**
 * Da tela para o PDF. Os campos são frações da página COMO ELA APARECE, com
 * origem no canto superior esquerdo. O PDF desenha em outro sistema: origem
 * embaixo, sem considerar a rotação (`/Rotate`, comum em digitalizações) nem o
 * recorte (`/CropBox`). Ignorar os dois carimbava a assinatura fora do lugar.
 */
export type Caixa = { x: number; y: number; width: number; height: number };
export type Folha = {
  largura: number;
  altura: number;
  /** Quanto girar o conteúdo para ele aparecer em pé. */
  rotacao: 0 | 90 | 180 | 270;
  /** (u, v) em pontos, a partir do canto superior esquerdo da página vista. */
  ponto: (u: number, v: number) => { x: number; y: number };
};

export function folhaVisivel(media: Caixa, crop: Caixa, graus: number): Folha {
  // O visualizador mostra o recorte limitado à folha; recorte inválido é ignorado.
  let x0 = Math.max(media.x, crop.x);
  let y0 = Math.max(media.y, crop.y);
  let x1 = Math.min(media.x + media.width, crop.x + crop.width);
  let y1 = Math.min(media.y + media.height, crop.y + crop.height);
  if (x1 <= x0 || y1 <= y0) {
    x0 = media.x;
    y0 = media.y;
    x1 = media.x + media.width;
    y1 = media.y + media.height;
  }
  const rotacao = ((((Math.round(graus / 90) * 90) % 360) + 360) % 360) as Folha["rotacao"];
  const deitada = rotacao === 90 || rotacao === 270;
  const w = x1 - x0;
  const h = y1 - y0;
  return {
    largura: deitada ? h : w,
    altura: deitada ? w : h,
    rotacao,
    ponto: (u, v) => {
      if (rotacao === 90) return { x: x0 + v, y: y0 + u };
      if (rotacao === 180) return { x: x1 - u, y: y0 + v };
      if (rotacao === 270) return { x: x1 - v, y: y1 - u };
      return { x: x0 + u, y: y1 - v };
    },
  };
}
