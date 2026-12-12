/**
 * Encuadre de la foto (o el video) en una placa: qué parte se ve y con cuánto zoom. Se usa igual en el servidor
 * (placas que se descargan desde la nota) y en el navegador (Estudio), así lo que se acomoda es lo que sale.
 *
 * x, y: el punto de la imagen que queda en el centro del recuadro (de 0 a 1). z: zoom (1 = la imagen justo cubre
 * el recuadro; hasta 4).
 */
export interface Encuadre { x: number; y: number; z: number }
export type Encuadres = Partial<Record<string, Encuadre>>; // por formato: post, cuadrada, historia, horizontal

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function cleanEncuadre(raw: unknown): Encuadre | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, z } = raw as Record<string, unknown>;
  if (![x, y, z].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return { x: clamp(x as number, 0, 1), y: clamp(y as number, 0, 1), z: clamp(z as number, 1, 4) };
}

/** La parte de la imagen (de sw × sh) que se ve en un recuadro de bw × bh con ese encuadre. */
export function cropRect(sw: number, sh: number, bw: number, bh: number, e: Encuadre) {
  const scale = Math.max(bw / sw, bh / sh) * clamp(e.z, 1, 4);
  const width = Math.min(sw, bw / scale), height = Math.min(sh, bh / scale);
  const left = clamp(e.x * sw - width / 2, 0, sw - width);
  const top = clamp(e.y * sh - height / 2, 0, sh - height);
  return { left, top, width, height };
}

/**
 * Zonas que tapa la app en historias y reels (1080 × 1920): arriba el nombre de la cuenta y la barra de progreso,
 * abajo la caja de respuesta y los botones. Meta recomienda dejar libre el 14 % de arriba y el 20 % de abajo.
 * Las placas no ponen nada ahí y el Estudio las marca en rojo.
 */
export const STORY_SAFE = { top: 270, bottom: 384 };
