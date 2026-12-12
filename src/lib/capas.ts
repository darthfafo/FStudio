/**
 * Las capas de una placa listas para el <canvas>: abajo (opaca), el recuadro de la foto, arriba (transparente) y
 * los logos. Las capas son SVG con las letras ya convertidas en trazos.
 */
import { loadImage, type Marca } from './marca';
import { scene, type LogoLayer, type PhotoBox, type PlacaFormat, type PlacaOptions, type PlacaStyle, type PlacaText } from './placas';

export interface Layers { W: number; H: number; box: PhotoBox | null; under: HTMLImageElement; over: HTMLImageElement; logos: LogoLayer[] }

const svgUrl = (W: number, H: number, parts: string[], bg?: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ''}${parts.join('\n')}</svg>`)}`;

export async function buildLayers(t: PlacaText, f: PlacaFormat, s: PlacaStyle, o: PlacaOptions, m: Marca): Promise<Layers> {
  const sc = scene(t, f, s, o, m);
  const [under, over] = await Promise.all([loadImage(svgUrl(sc.W, sc.H, sc.under, sc.bg)), loadImage(svgUrl(sc.W, sc.H, sc.over))]);
  return { W: sc.W, H: sc.H, box: sc.box, under, over, logos: sc.logos };
}
