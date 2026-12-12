/**
 * Letras de las placas. Se convierten en trazos (SVG) con opentype.js: así la placa sale igual en cualquier
 * computadora o celular, tenga o no esas tipografías instaladas.
 *
 * Tres familias: Exo 2 (estilo Deportivo, en cursiva), Libre Franklin (Moderno y textos chicos) y Source Serif 4
 * (Clásico, Noche y la tapa de diario). Se cargan una vez al abrir la página.
 */
import opentype from 'opentype.js';
import exoI700 from '@fontsource/exo-2/files/exo-2-latin-700-italic.woff?url';
import exoI800 from '@fontsource/exo-2/files/exo-2-latin-800-italic.woff?url';
import exoI900 from '@fontsource/exo-2/files/exo-2-latin-900-italic.woff?url';
import exo500 from '@fontsource/exo-2/files/exo-2-latin-500-normal.woff?url';
import fr400 from '@fontsource/libre-franklin/files/libre-franklin-latin-400-normal.woff?url';
import fr600 from '@fontsource/libre-franklin/files/libre-franklin-latin-600-normal.woff?url';
import fr700 from '@fontsource/libre-franklin/files/libre-franklin-latin-700-normal.woff?url';
import fr800 from '@fontsource/libre-franklin/files/libre-franklin-latin-800-normal.woff?url';
import fr900 from '@fontsource/libre-franklin/files/libre-franklin-latin-900-normal.woff?url';
import se400 from '@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff?url';
import se700 from '@fontsource/source-serif-4/files/source-serif-4-latin-700-normal.woff?url';
import se800 from '@fontsource/source-serif-4/files/source-serif-4-latin-800-normal.woff?url';

type Font = ReturnType<typeof opentype.parse>;
export type CardFamily = 'exo-italic' | 'exo' | 'franklin' | 'serif';
export type Weight = 400 | 500 | 600 | 700 | 800 | 900;

const FILES: Record<string, string> = {
  'exo-italic:700': exoI700, 'exo-italic:800': exoI800, 'exo-italic:900': exoI900,
  'exo:500': exo500,
  'franklin:400': fr400, 'franklin:600': fr600, 'franklin:700': fr700, 'franklin:800': fr800, 'franklin:900': fr900,
  'serif:400': se400, 'serif:700': se700, 'serif:800': se800,
};
const fonts = new Map<string, Font>();

/** Carga todas las letras (unos 270 KB en total). */
export async function loadFonts(): Promise<void> {
  await Promise.all(Object.entries(FILES).map(async ([key, url]) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`No se pudo cargar la tipografía ${key}`);
    fonts.set(key, opentype.parse(await r.arrayBuffer()));
  }));
}

/** La letra pedida o, si ese peso no está, el más parecido de la misma familia. */
function font(weight: Weight, family: CardFamily): Font | null {
  const exact = fonts.get(`${family}:${weight}`);
  if (exact) return exact;
  let best: Font | null = null, dist = Infinity;
  for (const [key, f] of fonts) {
    const [fam, w] = key.split(':');
    if (fam !== family) continue;
    const d = Math.abs(Number(w) - weight);
    if (d < dist) { dist = d; best = f; }
  }
  return best;
}

/** Ancho de un texto a un tamaño dado. */
export function textWidth(text: string, size: number, weight: Weight = 900, family: CardFamily = 'exo-italic'): number {
  const f = font(weight, family);
  return f ? f.getAdvanceWidth(text, size, { kerning: true }) : text.length * size * 0.6;
}

/**
 * Un renglón como <path>. Si no entra en maxWidth, se achica hasta que entre (nunca por debajo de minSize).
 * Devuelve también el tamaño final, para acomodar lo que sigue.
 */
export function textPath(text: string, opts: { x: number; y: number; size: number; minSize?: number; maxWidth: number; fill: string; weight?: Weight; anchor?: 'start' | 'end'; family?: CardFamily }): { svg: string; size: number; width: number } {
  const weight = opts.weight ?? 900;
  const family = opts.family ?? 'exo-italic';
  const f = font(weight, family);
  let size = opts.size;
  const min = opts.minSize ?? Math.round(opts.size * 0.6);
  while (size > min && textWidth(text, size, weight, family) > opts.maxWidth) size -= 2;
  const width = textWidth(text, size, weight, family);
  if (!f) return { svg: '', size, width };
  const x = opts.anchor === 'end' ? opts.x - width : opts.x;
  const d = f.getPath(text, x, opts.y, size, { kerning: true }).toPathData(2);
  return { svg: `<path d="${d}" fill="${opts.fill}"/>`, size, width };
}
