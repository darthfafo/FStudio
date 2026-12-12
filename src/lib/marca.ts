/**
 * La marca de quien arma la placa: nombre, logo (y uno para fondos oscuros, si tiene), color principal, estilo de
 * letra, dirección web y usuarios de redes. Se guarda en este navegador (localStorage): no se sube a ningún lado.
 */
export type Estilo = 'clasico' | 'moderno' | 'deportivo' | 'noche';

export const ESTILOS: Record<Estilo, { name: string; desc: string }> = {
  moderno: { name: 'Moderno', desc: 'Letra de palo seco, esquinas redondeadas.' },
  clasico: { name: 'Clásico', desc: 'Títulos con letra de diario, fondos claros.' },
  noche: { name: 'Noche', desc: 'Letra de diario sobre fondos oscuros.' },
  deportivo: { name: 'Deportivo', desc: 'Letra cursiva y gruesa, fondos oscuros.' },
};

export interface MarcaData {
  name: string;
  logo: string | null; // data: URL
  logoDark: string | null; // versión para fondos oscuros (opcional)
  accent: string | null; // null: el color del logo (o el de fábrica)
  style: Estilo;
  url: string; // dirección del sitio (ej. midiario.com)
  instagram: string;
  x: string;
}

/** Un logo listo para dibujar: la imagen, su tamaño y cómo es (luminosidad media y su color más fuerte). */
export interface Logo { img: HTMLImageElement; w: number; h: number; lum: number; color: string | null }

export interface Marca extends Omit<MarcaData, 'logo' | 'logoDark'> { logo: Logo | null; logoDark: Logo | null; accentAuto: string }

export const DEFAULT_ACCENT = '#d62839';
const KEY = 'fstudio-marca';

export const emptyMarca = (): MarcaData => ({ name: '', logo: null, logoDark: null, accent: null, style: 'moderno', url: '', instagram: '', x: '' });

export function loadMarcaData(): MarcaData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const d = { ...emptyMarca(), ...raw } as MarcaData;
      if (!(d.style in ESTILOS)) d.style = 'moderno';
      return d;
    }
  } catch { /* sin almacenamiento o dato roto */ }
  return emptyMarca();
}

/** Guarda la marca. Si el logo es muy pesado para el almacenamiento del navegador, se guarda sin él. */
export function saveMarcaData(d: MarcaData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
    return true;
  } catch {
    try { localStorage.setItem(KEY, JSON.stringify({ ...d, logo: null, logoDark: null })); } catch { /* */ }
    return false;
  }
}

const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');

export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error('No se pudo abrir la imagen.'));
  img.src = src;
});

/**
 * Cómo es el logo: su luminosidad media (para saber si se lee sobre blanco o negro) y su color más fuerte (el
 * color principal, si no se eligió otro). Los colores fuertes se agrupan por tono y gana el que más se repite.
 */
async function analyze(src: string): Promise<Logo> {
  const img = await loadImage(src);
  // Los SVG sin tamaño propio vienen con 0 × 0 (o 150 × 150): se les da uno razonable.
  const w = img.naturalWidth || 600, h = img.naturalHeight || 200;
  const k = Math.min(1, 160 / w);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const bins = Array.from({ length: 12 }, () => ({ n: 0, r: 0, g: 0, b: 0 }));
  let n = 0, lum = 0, cn = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 140) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    n++;
    lum += 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max > 60 && (max - min) / max > 0.45) {
      const d = max - min;
      const hh = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      const bin = bins[Math.floor((hh / 6) * 12) % 12];
      bin.n++; bin.r += r; bin.g += g; bin.b += b;
      cn++;
    }
  }
  const top = bins.reduce((x, y) => (y.n > x.n ? y : x));
  return {
    img, w, h,
    lum: n ? lum / n : 0,
    color: cn > n * 0.15 && top.n ? `#${hex(top.r / top.n)}${hex(top.g / top.n)}${hex(top.b / top.n)}` : null,
  };
}

/** La marca lista para dibujar (con los logos abiertos y analizados). */
export async function prepareMarca(d: MarcaData): Promise<Marca> {
  const [logo, logoDark] = await Promise.all([
    d.logo ? analyze(d.logo).catch(() => null) : null,
    d.logoDark ? analyze(d.logoDark).catch(() => null) : null,
  ]);
  return { ...d, logo, logoDark, accentAuto: logo?.color ?? DEFAULT_ACCENT };
}

/** El color principal: el elegido o, si no, el del logo. */
export const marcaAccent = (m: Marca) => (m.accent && /^#[0-9a-f]{6}$/i.test(m.accent) ? m.accent : m.accentAuto);

/** La dirección sin "https://", "www." ni barra final (ej. midiario.com). */
export const cleanDomain = (raw: string) => raw.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '').slice(0, 60);

/** Un archivo de imagen como data: URL, achicado si es enorme (para que entre en el almacenamiento). */
export async function fileToDataUrl(file: File, maxSide = 1200): Promise<string> {
  const raw = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(new Error('No se pudo leer el archivo.'));
    r.readAsDataURL(file);
  });
  if (file.type === 'image/svg+xml') return raw;
  const img = await loadImage(raw);
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 && raw.length < 600_000) return raw;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
