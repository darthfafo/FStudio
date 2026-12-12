/**
 * Los diez diseños de placas (los mismos del Estudio de FNews), armados en el navegador.
 *
 * Cada diseño se dibuja en dos capas SVG (abajo: el fondo; arriba: textos, degradés y marcos) y deja un recuadro
 * para la foto o el video, que se pone en el medio. Los logos se dibujan al final, encima de todo.
 *
 * El título se acomoda solo: prueba tamaños de letra de mayor a menor y lo reparte en renglones parejos, así un
 * título corto sale enorme y uno largo igual entra.
 */
import { textPath, textWidth, type CardFamily, type Weight } from './letras';
import { STORY_SAFE } from './encuadre';
import { cleanDomain, marcaAccent, type Logo, type Marca } from './marca';

export type PlacaFormat = 'post' | 'cuadrada' | 'historia' | 'horizontal';
export type PlacaStyle = 'foto' | 'bloque' | 'color' | 'revista' | 'urgente' | 'tarjeta' | 'zocalo' | 'duotono' | 'tipografica' | 'diario';

export const PLACA_FORMATS: Record<PlacaFormat, { w: number; h: number; label: string; hint: string }> = {
  post: { w: 1080, h: 1350, label: 'Post 4:5', hint: 'Instagram y Facebook: el que más lugar ocupa en el celular.' },
  cuadrada: { w: 1080, h: 1080, label: 'Cuadrada', hint: 'Instagram, Facebook y LinkedIn.' },
  historia: { w: 1080, h: 1920, label: 'Historia / Reel 9:16', hint: 'Historias y reels de Instagram, Facebook, TikTok y WhatsApp. Deja libres arriba y abajo las partes que tapa la app.' },
  horizontal: { w: 1200, h: 675, label: 'Horizontal 16:9', hint: 'X (Twitter), Facebook, Telegram y YouTube.' },
};

export const PLACA_STYLES: Record<PlacaStyle, { name: string; desc: string }> = {
  foto: { name: 'Foto completa', desc: 'La foto de fondo y el título abajo, sobre un degradé.' },
  bloque: { name: 'Foto y bloque', desc: 'La foto arriba y el título en un bloque liso.' },
  color: { name: 'Color de la marca', desc: 'Fondo del color principal y la foto cortada en diagonal.' },
  revista: { name: 'Revista', desc: 'Foto enmarcada en papel, como una tapa.' },
  urgente: { name: 'Último momento', desc: 'Franja grande arriba, título enorme y la foto chica.' },
  tarjeta: { name: 'Tarjeta', desc: 'Foto completa con marco de color y el título en una tarjeta.' },
  zocalo: { name: 'Zócalo de TV', desc: 'La foto entera y el título en una banda abajo, como en la tele.' },
  duotono: { name: 'Foto con color', desc: 'La foto teñida con el color principal, que se funde abajo con el título.' },
  tipografica: { name: 'Titular grande', desc: 'El título bien grande sobre un fondo liso y la foto en un círculo.' },
  diario: { name: 'Tapa de diario', desc: 'Logo al centro, fecha, título con letra de diario y la foto.' },
};

export const isPlacaFormat = (f: unknown): f is PlacaFormat => typeof f === 'string' && f in PLACA_FORMATS;
export const isPlacaStyle = (s: unknown): s is PlacaStyle => typeof s === 'string' && s in PLACA_STYLES;

/** Copete escrito a mano: una línea, sin caracteres de control, hasta 40 letras. */
export const cleanCopete = (raw: string | null | undefined) =>
  (raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

/** Lo que dice la placa. Sin copete, la placa va sin etiqueta. */
export interface PlacaText { title: string; copete?: string; dek?: string }

/** Ajustes de la placa. */
export interface PlacaOptions {
  titleScale?: number; // 0.6 a 1.4 (1 = automático)
  copeteScale?: number; // tamaño del copete: 0.7 a 1.6 (1 = el del diseño)
  showDek?: boolean; // sumar la bajada debajo del título
  showDomain?: boolean; // la dirección web de la marca
  colors?: { accent?: string; surface?: string; ink?: string }; // color principal, fondo y letras
}

// ---------- Colores ----------
const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex: string) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

// ---------- Título ----------
/**
 * Corte del título en n renglones que deja el renglón más largo lo más corto posible. Programación dinámica con los
 * anchos de cada tramo guardados: se arma en milisegundos aunque el título sea largo.
 */
function balanced(words: string[], n: number, width: (s: string) => number): string[] {
  const N = words.length;
  if (n <= 1 || N <= 1) return [words.join(' ')];
  n = Math.min(n, N);
  const memo = new Map<number, number>();
  const seg = (i: number, j: number) => {
    const k = i * 1024 + j;
    let v = memo.get(k);
    if (v === undefined) { v = width(words.slice(i, j).join(' ')); memo.set(k, v); }
    return v;
  };
  // best[r][i]: el renglón más largo al repartir las palabras desde i en r renglones; cut[r][i]: dónde corta el primero.
  const best = Array.from({ length: n + 1 }, () => new Array<number>(N + 1).fill(Infinity));
  const cut = Array.from({ length: n + 1 }, () => new Array<number>(N + 1).fill(N));
  for (let i = 0; i < N; i++) best[1][i] = seg(i, N);
  for (let r = 2; r <= n; r++) {
    for (let i = 0; i <= N - r; i++) {
      for (let j = i + 1; j <= N - (r - 1); j++) {
        const v = Math.max(seg(i, j), best[r - 1][j]);
        if (v < best[r][i]) { best[r][i] = v; cut[r][i] = j; }
      }
    }
  }
  const rows: string[] = [];
  let i = 0;
  for (let r = n; r > 1; r--) { const j = cut[r][i]; rows.push(words.slice(i, j).join(' ')); i = j; }
  rows.push(words.slice(i).join(' '));
  return rows;
}


interface FitOpts { max: number; min: number; maxLines: number; family: CardFamily; weight: Weight; lead: number }

/** El tamaño de letra más grande con el que el título entra en el recuadro, y sus renglones. */
function fitTitle(title: string, box: { w: number; h: number }, o: FitOpts): { size: number; rows: string[] } {
  const words = title.split(/\s+/).filter(Boolean);
  const greedy = (size: number) => {
    const width = (s: string) => textWidth(s, size, o.weight, o.family);
    const rows: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && width(next) > box.w) { rows.push(cur); cur = w; } else cur = next;
    }
    if (cur) rows.push(cur);
    return { rows, width };
  };
  for (let size = Math.round(o.max); size >= o.min; size -= 2) {
    const { rows, width } = greedy(size);
    if (rows.length > o.maxLines || rows.length * size * o.lead > box.h) continue;
    const even = balanced(words, rows.length, width);
    if (even.every((r) => width(r) <= box.w)) return { size, rows: even };
  }
  // No entra ni al mínimo: renglones a ese tamaño (textPath achica el que se pase).
  return { size: o.min, rows: greedy(o.min).rows.slice(0, o.maxLines) };
}

/** Dónde va la foto (o el video) en la placa, y con qué forma. */
export interface PhotoBox { x: number; y: number; w: number; h: number; radius?: number; clip?: string }
/** Un logo ubicado en la placa. */
export interface LogoLayer { img: HTMLImageElement; x: number; y: number; w: number; h: number }
/** La placa sin la foto: el fondo, lo de abajo, el recuadro de la foto, lo de arriba y los logos. */
export interface Scene { W: number; H: number; bg: string; under: string[]; over: string[]; logos: LogoLayer[]; box: PhotoBox | null }

export function scene(n: PlacaText, f: PlacaFormat, s: PlacaStyle, o: PlacaOptions, m: Marca): Scene {
  const { w: W, h: H } = PLACA_FORMATS[f];
  const style = m.style;
  const darkSite = style === 'noche' || style === 'deportivo';
  const horiz = f === 'horizontal', story = f === 'historia';

  // Las letras del sitio: títulos con la de los títulos (serif en Clásico y Noche, Libre Franklin en Moderno,
  // Exo 2 en Deportivo), copete y pie con la de los menús y la bajada en una letra de texto.
  const fam = style === 'deportivo'
    ? { head: 'exo-italic' as CardFamily, hw: 900 as Weight, ui: 'exo-italic' as CardFamily, uw: 800 as Weight, lead: 1.03, dek: 'exo' as CardFamily, dw: 500 as Weight }
    : style === 'moderno'
      ? { head: 'franklin' as CardFamily, hw: 800 as Weight, ui: 'franklin' as CardFamily, uw: 800 as Weight, lead: 1.07, dek: 'franklin' as CardFamily, dw: 400 as Weight }
      : { head: 'serif' as CardFamily, hw: 700 as Weight, ui: 'franklin' as CardFamily, uw: 800 as Weight, lead: 1.1, dek: 'serif' as CardFamily, dw: 400 as Weight };
  // La tapa de diario va siempre con letra de diario.
  if (s === 'diario') Object.assign(fam, { head: 'serif', hw: 800, lead: 1.08, dek: 'serif', dw: 400 });
  // Esquinas como en el sitio: rectas en Clásico y Deportivo, redondeadas en Moderno.
  const photoRound = style === 'moderno' ? 28 : style === 'noche' ? 12 : 0;
  const chipRound = style === 'moderno' ? 999 : style === 'noche' ? 8 : style === 'deportivo' ? 2 : 3;

  // Colores: los de la marca o los elegidos. Sobre cada fondo, letras blancas o negras según se lean.
  const accent = o.colors?.accent ?? marcaAccent(m);
  const onAccent = lum(accent) > 0.4 ? '#0b0b0c' : '#ffffff';
  const isDark = (c: string) => lum(c) < 0.4;
  /** El color principal para letras: sobre oscuro se aclara si hace falta; sobre claro, si es muy claro, va negro. */
  const accentOn = (dark: boolean) => (dark ? (lum(accent) < 0.18 ? mix(accent, '#ffffff', 0.55) : accent) : lum(accent) > 0.35 ? '#111114' : accent);
  const surface = (def: string) => o.colors?.surface ?? def;
  const inkOn = (bg: string) => o.colors?.ink ?? (isDark(bg) ? '#ffffff' : '#111114');
  const photoInk = o.colors?.ink ?? '#ffffff';
  const soft = (hex: string, a: number) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };

  const MY = story ? 84 : horiz ? 56 : 72; // margen
  // En las historias, Instagram tapa arriba (nombre de la cuenta) y abajo (responder): el contenido va más adentro.
  const top = story ? STORY_SAFE.top + 10 : MY, bottom = story ? STORY_SAFE.bottom + 10 : MY;
  // En la grilla del perfil, Instagram muestra los posts recortados a 3:4: en el 4:5 se pierden unos 34 px de cada
  // costado y en el cuadrado, 135. Los textos, el logo y las etiquetas van siempre adentro de lo que se ve.
  const side = f === 'post' || f === 'cuadrada' ? Math.ceil((W - (H * 3) / 4) / 2) : 0;
  const M = Math.max(MY, side + 30); // margen de los costados
  const sz = story ? { max: 112, min: 52, lines: 7 } : f === 'cuadrada' ? { max: 86, min: 44, lines: 5 } : horiz ? { max: 64, min: 30, lines: 5 } : { max: 98, min: 46, lines: 6 };
  const ts = Math.min(1.4, Math.max(0.6, o.titleScale ?? 1)); // tamaño del título elegido (1 = automático)
  const logoH = story ? 78 : horiz ? 48 : f === 'cuadrada' ? 60 : 66;
  const footSize = story ? 32 : horiz ? 20 : 26;
  const ks = Math.min(1.6, Math.max(0.7, o.copeteScale ?? 1)); // tamaño del copete elegido
  const chipSize = Math.round((story ? 34 : horiz ? 22 : 30) * ks);
  const chipH = Math.round(chipSize * 1.6);
  const labelSize = Math.round((story ? 34 : horiz ? 22 : 28) * ks);
  const dekSize = story ? 40 : horiz ? 22 : f === 'cuadrada' ? 30 : 33;
  const dekMax = story ? 4 : horiz ? 2 : 3;
  const dekText = o.showDek ? (n.dek ?? '').replace(/\s+/g, ' ').trim() : '';
  const dom = o.showDomain ? cleanDomain(m.url) : '';
  const copeteCustom = !!n.copete;
  const copete = (n.copete || '').toUpperCase();

  let bg = '#000000';
  const under: string[] = [], over: string[] = [];
  const logos: LogoLayer[] = [];

  /** Dónde va la foto (o el video): cada diseño tiene un solo recuadro. */
  let box: PhotoBox | null = null;
  const photo = (x: number, y: number, w: number, h: number, p: { radius?: number; clip?: string } = {}) => {
    box = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), ...(p.radius ? { radius: p.radius } : {}), ...(p.clip ? { clip: p.clip } : {}) };
  };

  // ---------- Textos ----------
  const fit = (b: { w: number; h: number }, scale = 1) =>
    fitTitle(n.title, b, { max: sz.max * scale * ts, min: Math.round(sz.min * Math.min(1, scale * ts)), maxLines: sz.lines + (ts > 1.15 ? 1 : 0), family: fam.head, weight: fam.hw, lead: fam.lead });

  const drawTitle = (t: { size: number; rows: string[] }, x: number, y: number, fill: string, w: number) => {
    for (const row of t.rows) {
      over.push(textPath(row, { x, y: Math.round(y + t.size * 0.86), size: t.size, minSize: t.size * 0.8, maxWidth: w, fill, weight: fam.hw, family: fam.head }).svg);
      y += t.size * fam.lead;
    }
  };

  /** La bajada en renglones (hasta dekMax; si sobra, el último termina en "…"). */
  const dekRows = (w: number): string[] => {
    if (!dekText) return [];
    const width = (t: string) => textWidth(t, dekSize, fam.dw, fam.dek);
    const rows: string[] = [];
    let cur = '';
    for (const word of dekText.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && width(next) > w) { rows.push(cur); cur = word; } else cur = next;
    }
    if (cur) rows.push(cur);
    if (rows.length <= dekMax) return rows;
    const out = rows.slice(0, dekMax);
    let last = `${out[dekMax - 1]}…`;
    while (width(last) > w && last.includes(' ')) last = `${last.slice(0, last.lastIndexOf(' '))}…`;
    out[dekMax - 1] = last;
    return out;
  };
  const dekLead = 1.32;
  const dekHeight = (rows: string[]) => (rows.length ? Math.round(dekSize * 0.75) + rows.length * dekSize * dekLead : 0);
  const drawDek = (rows: string[], x: number, y: number, fill: string, w: number) => {
    y += Math.round(dekSize * 0.75);
    for (const row of rows) {
      over.push(textPath(row, { x, y: Math.round(y + dekSize * 0.86), size: dekSize, minSize: dekSize * 0.85, maxWidth: w, fill, weight: fam.dw, family: fam.dek }).svg);
      y += dekSize * dekLead;
    }
  };

  /**
   * Título (y bajada, si va) dentro de un recuadro, arriba, al medio o abajo. Con "grow", un título agrandado a
   * mano puede crecer hacia arriba sobre la foto. Devuelve dónde quedó.
   */
  const textBlock = (b: { x: number; y: number; w: number; h: number }, p: { fill: string; dekFill?: string; valign?: 'top' | 'center' | 'bottom'; scale?: number; grow?: boolean }) => {
    const rows = dekRows(b.w);
    const dH = dekHeight(rows);
    const room = b.h * (p.grow && ts > 1 ? ts : 1);
    const t = fit({ w: b.w, h: Math.max(room - dH, sz.min * fam.lead) }, p.scale);
    const th = t.rows.length * t.size * fam.lead;
    const total = th + dH;
    const y = p.valign === 'bottom' ? b.y + b.h - total : p.valign === 'center' ? b.y + Math.max(0, (b.h - total) / 2) : b.y;
    drawTitle(t, b.x, y, p.fill, b.w);
    drawDek(rows, b.x, y + th, p.dekFill ?? soft(p.fill.startsWith('#') ? p.fill : '#ffffff', 0.82), b.w);
    return { top: y, height: total, size: t.size };
  };

  /** Etiqueta con el copete (fondo de color). */
  const chip = (x: number, y: number, c: { bg: string; fg: string; text?: string }) => {
    const text = c.text ?? copete;
    if (!text) return 0;
    const tw = Math.min(textWidth(text, chipSize, fam.uw, fam.ui), W - 2 * M - chipSize * 1.1);
    const w = Math.round(tw + chipSize * 1.1);
    over.push(`<rect x="${x}" y="${y}" width="${w}" height="${chipH}" rx="${Math.min(chipRound, chipH / 2)}" fill="${c.bg}"/>`);
    over.push(textPath(text, { x: x + chipSize * 0.55, y: y + chipH / 2 + chipSize * 0.36, size: chipSize, maxWidth: tw, fill: c.fg, weight: fam.uw, family: fam.ui }).svg);
    return w;
  };

  /** Copete como texto (sin fondo) con una rayita del color principal adelante. y = línea de base. */
  const label = (x: number, y: number, c: { fill: string; maxW?: number }) => {
    if (!copete) return;
    const bw = Math.round(labelSize * 1.5);
    over.push(`<rect x="${x}" y="${Math.round(y - labelSize * 0.62)}" width="${bw}" height="${Math.max(4, Math.round(labelSize * 0.24))}" fill="${accent}"/>`);
    over.push(textPath(copete, { x: x + bw + labelSize * 0.5, y, size: labelSize, maxWidth: (c.maxW ?? W - 2 * M) - bw - labelSize * 0.5, fill: c.fill, weight: fam.uw, family: fam.ui }).svg);
  };

  /** Dirección web (solo si se pidió). y = línea de base. Con "bar", una raya del color principal adelante. */
  const domainText = (x: number, y: number, c: { fill: string; anchor?: 'start' | 'end'; bar?: string; maxW?: number }) => {
    if (!dom) return false;
    let tx = x;
    if (c.bar && c.anchor !== 'end') {
      over.push(`<rect x="${x}" y="${Math.round(y - footSize * 0.6)}" width="${Math.round(footSize * 1.5)}" height="${Math.max(4, Math.round(footSize * 0.26))}" fill="${c.bar}"/>`);
      tx = x + Math.round(footSize * 2);
    }
    over.push(textPath(dom, { x: tx, y, size: footSize, maxWidth: c.maxW ?? W * 0.5, fill: c.fill, weight: 700, family: fam.ui, anchor: c.anchor }).svg);
    return true;
  };

  /** Logo de la marca. Si no se leería sobre el fondo, va sobre una placa del color contrario. Sin logo, el nombre. */
  const logo = (x: number, y: number, c: { dark: boolean; h?: number; maxW?: number; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'bottom' }) => {
    const h = c.h ?? logoH;
    const maxW = c.maxW ?? Math.round(W * 0.42);
    const src: Logo | null = (c.dark && m.logoDark) || m.logo;
    const place = (bw: number, bh: number) => ({
      left: Math.round(c.align === 'right' ? x - bw : c.align === 'center' ? x - bw / 2 : x),
      top: Math.round(c.valign === 'bottom' ? y - bh : y),
    });
    if (!src) {
      const name = m.name.trim();
      if (!name) return { w: 0, h: 0 };
      const size = Math.round(h * 0.78);
      const w = Math.min(maxW, textWidth(name, size, 900, fam.ui));
      const p = place(w, size);
      over.push(textPath(name, { x: p.left, y: p.top + size * 0.86, size, maxWidth: maxW, fill: c.dark ? '#ffffff' : '#111114', weight: 900, family: fam.ui }).svg);
      return { w, h: size };
    }
    const k = Math.min(h / src.h, maxW / src.w);
    const lw = Math.round(src.w * k), lh = Math.round(src.h * k);
    const plate = c.dark ? src.lum < 0.35 : src.lum > 0.6;
    const px = plate ? Math.round(lh * 0.28) : 0;
    const bw = lw + px * 2, bh = lh + px * 2;
    const p = place(bw, bh);
    if (plate) over.push(`<rect x="${p.left}" y="${p.top}" width="${bw}" height="${bh}" rx="${Math.min(chipRound, bh / 2)}" fill="${c.dark ? '#ffffff' : '#111114'}"/>`);
    logos.push({ img: src.img, x: p.left + px, y: p.top + px, w: lw, h: lh });
    return { w: bw, h: bh };
  };

  /** Línea de base para un texto del pie centrado a lo alto con el logo. */
  const midBase = (bottomY: number, h: number) => Math.round(bottomY - h / 2 + footSize * 0.36);

  const gradients = (bottomFrom: number, color = '#000', strong = 0.93) => over.push(`<defs>
      <linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset=".45" stop-color="${color}" stop-opacity="${(strong * 0.65).toFixed(2)}"/><stop offset="1" stop-color="${color}" stop-opacity="${strong}"/></linearGradient>
      <linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    </defs>
    <rect y="${bottomFrom}" width="${W}" height="${H - bottomFrom}" fill="url(#gb)"/><rect width="${W}" height="${Math.round(top + logoH * 2.2)}" fill="url(#gt)"/>`);

  /**
   * Tarjeta o banda con el texto (diseños Tarjeta y Zócalo): se mide el título (y la bajada) y la caja se arma a
   * su alto, apoyada en "bottomY".
   */
  const card = (x: number, w: number, bottomY: number, c: { bg: string; ink: string; pad: number; radius: number; shadow?: boolean; bar?: boolean; chipAbove?: boolean; maxH: number; scale: number }) => {
    const barW = c.bar ? Math.round(c.pad * 0.4) : 0;
    const inner = w - 2 * c.pad - barW;
    const rows = dekRows(inner);
    const dH = dekHeight(rows);
    const t = fit({ w: inner, h: c.maxH * (ts > 1 ? ts : 1) - dH }, c.scale);
    const th = t.rows.length * t.size * fam.lead;
    const labelH = copete && !c.chipAbove ? labelSize + 24 : 0;
    const domH = dom ? footSize + 22 : 0;
    const h = Math.round(c.pad + labelH + th + dH + domH + c.pad - 6);
    const y = bottomY - h;
    if (c.shadow) over.push(`<defs><filter id="sh" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="22" flood-color="#000" flood-opacity=".4"/></filter></defs>`);
    over.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${c.radius}" fill="${c.bg}"${c.shadow ? ' filter="url(#sh)"' : ''}/>`);
    if (c.bar) over.push(`<rect x="${x}" y="${y}" width="${barW}" height="${h}" fill="${accent}"/>`);
    const tx = x + barW + c.pad;
    let ty = y + c.pad;
    if (labelH) { label(tx, ty + Math.round(labelSize * 0.8), { fill: accentOn(isDark(c.bg)), maxW: inner }); ty += labelH; }
    drawTitle(t, tx, ty, c.ink, inner);
    drawDek(rows, tx, ty + th, soft(c.ink, 0.78), inner);
    if (dom) domainText(tx, y + h - c.pad + 6, { fill: soft(c.ink, 0.55), maxW: inner });
    if (c.chipAbove) chip(c.bar ? tx : x + c.pad, y - chipH - 14, { bg: accent, fg: onAccent });
    return { y, h };
  };

  // ---------- Los diez diseños ----------
  if (s === 'foto' || s === 'duotono') {
    photo(0, 0, W, H);
    const tint = s === 'duotono';
    if (tint) over.push(`<rect width="${W}" height="${H}" fill="${accent}" fill-opacity=".14"/>`);
    gradients(Math.round(H * (horiz ? 0.22 : tint ? 0.3 : 0.36)), tint ? accent : '#000', tint ? 0.96 : 0.93);
    logo(M, top, { dark: true });
    const ink = tint ? o.colors?.ink ?? onAccent : photoInk;
    const footY = H - bottom;
    const hasDom = domainText(M, footY, { fill: soft(ink, 0.82), bar: tint ? ink : accent });
    const boxBottom = hasDom ? footY - footSize - Math.round(footSize * 1.3) : footY;
    const boxH = Math.round(H * (story ? 0.36 : horiz ? 0.44 : 0.42));
    const t = textBlock({ x: M, y: boxBottom - boxH, w: horiz ? Math.round(W * 0.76) : W - 2 * M, h: boxH }, { fill: ink, valign: 'bottom', grow: true });
    chip(M, Math.round(t.top - chipH - t.size * 0.4), tint ? { bg: ink, fg: accent } : { bg: accent, fg: onAccent });
  }

  if (s === 'bloque') {
    bg = surface(darkSite ? '#0e0f13' : '#ffffff');
    const ink = inkOn(bg), muted = soft(ink, 0.62);
    if (!horiz) {
      const ph = Math.round(H * (f === 'post' ? 0.54 : 0.5));
      photo(0, 0, W, ph);
      over.push(`<rect y="${ph - 5}" width="${W}" height="10" fill="${accent}"/>`);
      chip(M, ph - Math.round(chipH / 2), { bg: accent, fg: onAccent });
      const fy = H - bottom;
      const lg = logo(M, fy, { dark: isDark(bg), valign: 'bottom' });
      domainText(W - M, midBase(fy, lg.h), { fill: muted, anchor: 'end' });
      const gap = story ? 56 : 40;
      const boxTop = ph + chipH / 2 + gap, boxBottom = fy - lg.h - gap;
      textBlock({ x: M, y: boxTop, w: W - 2 * M, h: boxBottom - boxTop }, { fill: ink, dekFill: soft(ink, 0.72), valign: 'center' });
    } else {
      const pw = Math.round(W * 0.54);
      photo(0, 0, pw, H);
      over.push(`<rect x="${pw - 5}" width="10" height="${H}" fill="${accent}"/>`);
      const x = pw + 44, w = W - x - M;
      chip(x, M, { bg: accent, fg: onAccent });
      const fy = H - M;
      const lg = logo(x, fy, { dark: isDark(bg), valign: 'bottom', maxW: Math.round(w * 0.75) });
      const boxTop = M + chipH + 26;
      textBlock({ x, y: boxTop, w, h: fy - lg.h - 26 - boxTop }, { fill: ink, dekFill: soft(ink, 0.72), valign: 'center' });
    }
  }

  if (s === 'color') {
    bg = o.colors?.surface ?? accent;
    const ink = inkOn(bg), dark = isDark(bg);
    under.push(`<path d="M${Math.round(W * 0.5)} ${H}L${W} ${Math.round(H * 0.5)}V${H}Z" fill="${ink}" fill-opacity=".07"/>`);
    if (!horiz) {
      const ph = Math.round(H * (f === 'cuadrada' ? 0.46 : story ? 0.47 : 0.5));
      const cut = Math.round(W * 0.09);
      photo(0, 0, W, ph, { clip: `M0 0H${W}V${ph - cut}L0 ${ph}Z` });
      const cy = ph + (story ? 40 : 30);
      chip(M, cy, { bg: ink, fg: bg });
      const fy = H - bottom;
      const lg = logo(M, fy, { dark, valign: 'bottom' });
      domainText(W - M, midBase(fy, lg.h), { fill: soft(ink, 0.78), anchor: 'end' });
      const gap = story ? 44 : 32;
      const boxTop = cy + chipH + gap, boxBottom = fy - lg.h - gap;
      textBlock({ x: M, y: boxTop, w: W - 2 * M, h: boxBottom - boxTop }, { fill: ink, dekFill: soft(ink, 0.8), valign: 'center', scale: 1.05 });
    } else {
      const x0 = Math.round(W * 0.47), cut = 90;
      photo(x0, 0, W - x0, H, { clip: `M${cut} 0H${W - x0}V${H}H0Z` });
      const w = x0 - M - 24;
      chip(M, M, { bg: ink, fg: bg });
      const fy = H - M;
      const lg = logo(M, fy, { dark, valign: 'bottom', maxW: Math.round(w * 0.7) });
      const boxTop = M + chipH + 26;
      textBlock({ x: M, y: boxTop, w, h: fy - lg.h - 26 - boxTop }, { fill: ink, dekFill: soft(ink, 0.8), valign: 'center' });
    }
  }

  if (s === 'revista') {
    bg = surface(darkSite ? '#111317' : '#f4f1ea');
    const ink = inkOn(bg), muted = soft(ink, 0.6), dark = isDark(bg);
    const acc = accentOn(dark);
    if (!horiz) {
      const lg = logo(W / 2, top, { dark, align: 'center', h: Math.round(logoH * 0.9) });
      const ruleY = top + lg.h + (story ? 34 : 24);
      over.push(`<rect x="${M}" y="${ruleY}" width="${W - 2 * M}" height="2" fill="${ink}" fill-opacity=".18"/>`);
      const py = ruleY + (story ? 40 : 28);
      const ph = Math.round(H * (f === 'post' ? 0.42 : 0.36) * (dekText ? 0.88 : 1));
      photo(M, py, W - 2 * M, ph, { radius: photoRound });
      const ly = py + ph + (story ? 74 : 58);
      label(M, ly, { fill: acc });
      const fy = H - bottom;
      if (dom) {
        const dw = textWidth(dom, footSize, 700, fam.ui);
        over.push(textPath(dom, { x: (W - dw) / 2, y: fy, size: footSize, maxWidth: W - 2 * M, fill: muted, weight: 700, family: fam.ui }).svg);
        over.push(`<rect x="${M}" y="${fy - footSize - 22}" width="${W - 2 * M}" height="2" fill="${ink}" fill-opacity=".18"/>`);
      }
      const boxTop = ly + 26, boxBottom = (dom ? fy - footSize - 22 : fy) - 20;
      textBlock({ x: M, y: boxTop, w: W - 2 * M, h: boxBottom - boxTop }, { fill: ink, dekFill: soft(ink, 0.72), valign: 'center', scale: 0.95 });
    } else {
      const pw = Math.round(W * 0.48);
      photo(M, M, pw, H - 2 * M, { radius: photoRound });
      const x = M + pw + 44, w = W - x - M;
      const lg = logo(x, M, { dark, h: 44, maxW: Math.round(w * 0.8) });
      const ly = M + lg.h + 54;
      label(x, ly, { fill: acc, maxW: w });
      const fy = H - M;
      const hasDom = domainText(x, fy, { fill: muted, maxW: w });
      const boxTop = ly + 22;
      textBlock({ x, y: boxTop, w, h: (hasDom ? fy - footSize - 26 : fy) - boxTop }, { fill: ink, dekFill: soft(ink, 0.72), valign: 'center' });
    }
  }

  if (s === 'urgente') {
    bg = surface('#0c0c0e');
    const ink = inkOn(bg), dark = isDark(bg);
    const text = copeteCustom ? copete : 'ÚLTIMO MOMENTO';
    const band = (y: number, h: number) => {
      under.push(`<rect y="${y}" width="${W}" height="${h}" fill="${accent}"/>`);
      const tsz = Math.round(h * Math.min(0.5, 0.36 * ks)), cy = y + h / 2, cx = M + tsz * 0.4;
      over.push(`<circle cx="${cx}" cy="${cy}" r="${tsz * 0.62}" fill="${onAccent}" fill-opacity=".25"/><circle cx="${cx}" cy="${cy}" r="${tsz * 0.32}" fill="${onAccent}"/>`);
      over.push(textPath(text, { x: M + tsz * 1.3, y: cy + tsz * 0.36, size: tsz, minSize: tsz * 0.6, maxWidth: W - 2 * M - tsz * 1.3, fill: onAccent, weight: 900, family: fam.ui }).svg);
    };
    if (!horiz) {
      const bandY = story ? top : 0, bandH = story ? 150 : f === 'cuadrada' ? 118 : 136;
      band(bandY, bandH);
      const fy = H - bottom;
      const lg = logo(M, fy, { dark, valign: 'bottom' });
      domainText(W - M, midBase(fy, lg.h), { fill: soft(ink, 0.7), anchor: 'end' });
      const ph = Math.round(H * (f === 'cuadrada' ? 0.27 : story ? 0.26 : 0.3) * (dekText ? 0.85 : 1));
      const py = fy - lg.h - (story ? 44 : 34) - ph;
      photo(M, py, W - 2 * M, ph, { radius: photoRound });
      const boxTop = bandY + bandH + (story ? 56 : 40), boxBottom = py - (story ? 50 : 36);
      textBlock({ x: M, y: boxTop, w: W - 2 * M, h: boxBottom - boxTop }, { fill: ink, dekFill: soft(ink, 0.78), valign: 'center', scale: 1.12 });
    } else {
      const bandH = 100;
      band(0, bandH);
      const x1 = Math.round(W * 0.6), py = bandH + 32;
      photo(x1, py, W - x1 - M, H - py - M, { radius: photoRound });
      const fy = H - M;
      const lg = logo(M, fy, { dark, valign: 'bottom', h: 44 });
      textBlock({ x: M, y: py, w: x1 - M - 36, h: fy - lg.h - 28 - py }, { fill: ink, dekFill: soft(ink, 0.78), valign: 'center', scale: 1.05 });
    }
  }

  if (s === 'tarjeta') {
    photo(0, 0, W, H);
    const fi = story ? 34 : horiz ? 20 : 24, sw = horiz ? 10 : 12;
    const cardBg = surface(darkSite ? '#111216' : '#ffffff');
    over.push(`<defs><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>
      <rect width="${W}" height="${Math.round(top + logoH * 2)}" fill="url(#gt)"/>
      <rect x="${Math.max(fi, side + 8)}" y="${fi}" width="${W - 2 * Math.max(fi, side + 8)}" height="${H - 2 * fi}" rx="${photoRound ? photoRound + 8 : 0}" fill="none" stroke="${accent}" stroke-width="${sw}"/>`);
    logo(M + 4, top + 4, { dark: true, h: horiz ? 44 : logoH });
    card(M + 4, horiz ? Math.round(W * 0.58) : W - 2 * M - 8, H - (story ? bottom : horiz ? MY : MY + 8), {
      bg: cardBg, ink: inkOn(cardBg), pad: horiz ? 30 : story ? 52 : 44, radius: photoRound ? photoRound - 6 : 2, shadow: true,
      maxH: H * (story ? 0.3 : horiz ? 0.4 : 0.34), scale: 0.9,
    });
  }

  if (s === 'zocalo') {
    // Zócalo de TV: la foto entera y abajo una banda con el título, con la etiqueta encima y una barra de color.
    photo(0, 0, W, H);
    over.push(`<defs><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
      <linearGradient id="gz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient></defs>
      <rect width="${W}" height="${Math.round(top + logoH * 2)}" fill="url(#gt)"/><rect y="${Math.round(H * 0.55)}" width="${W}" height="${Math.round(H * 0.45)}" fill="url(#gz)"/>`);
    logo(M, top, { dark: true });
    const bandBg = surface('#ffffff');
    card(side, horiz ? Math.round(W * 0.82) : W - side - Math.round(M * 0.75), H - (story ? bottom : horiz ? 40 : 56), {
      bg: bandBg, ink: inkOn(bandBg), pad: horiz ? 22 : story ? 40 : 34, radius: 0, bar: true, chipAbove: true,
      maxH: H * (story ? 0.28 : horiz ? 0.36 : 0.32), scale: 0.92,
    });
  }

  if (s === 'tipografica') {
    // Titular grande: casi todo es el título, sobre un fondo liso; la foto va chica, en un círculo.
    bg = surface(darkSite ? '#0e0f13' : '#111114');
    const ink = inkOn(bg), dark = isDark(bg);
    if (!horiz) {
      const d = Math.round(W * (story ? 0.42 : f === 'cuadrada' ? 0.3 : 0.36));
      const fy = H - bottom;
      const px = W - M - d, py = fy - d;
      photo(px, py, d, d, { radius: d / 2 });
      over.push(`<circle cx="${px + d / 2}" cy="${py + d / 2}" r="${d / 2 + 4}" fill="none" stroke="${accent}" stroke-width="8"/>`);
      const lg = logo(M, fy, { dark, valign: 'bottom', maxW: Math.round(W - 2 * M - d - 40) });
      domainText(M, fy - lg.h - 20, { fill: soft(ink, 0.6), maxW: W - 2 * M - d - 40 });
      const ly = top + labelSize;
      label(M, ly, { fill: accentOn(dark) });
      over.push(`<rect x="${M}" y="${py - 46}" width="${Math.round(W * 0.18)}" height="10" fill="${accent}"/>`);
      const boxTop = ly + (story ? 60 : 44), boxBottom = py - 80;
      textBlock({ x: M, y: boxTop, w: W - 2 * M, h: boxBottom - boxTop }, { fill: ink, dekFill: soft(ink, 0.72), valign: 'center', scale: 1.22 });
    } else {
      const d = Math.round(H * 0.62);
      const px = W - M - d, py = Math.round((H - d) / 2);
      photo(px, py, d, d, { radius: d / 2 });
      over.push(`<circle cx="${px + d / 2}" cy="${py + d / 2}" r="${d / 2 + 4}" fill="none" stroke="${accent}" stroke-width="6"/>`);
      const w = px - M - 50;
      label(M, M + labelSize, { fill: accentOn(dark), maxW: w });
      const fy = H - M;
      const lg = logo(M, fy, { dark, valign: 'bottom', h: 44, maxW: Math.round(w * 0.6) });
      const boxTop = M + labelSize + 30;
      textBlock({ x: M, y: boxTop, w, h: fy - lg.h - 26 - boxTop }, { fill: ink, dekFill: soft(ink, 0.72), valign: 'center', scale: 1.15 });
    }
  }

  if (s === 'diario') {
    // Tapa de diario: logo arriba al centro, doble filete, fecha, título en letra de diario y la foto.
    bg = surface(darkSite ? '#15171b' : '#f6f2e8');
    const ink = inkOn(bg), dark = isDark(bg), muted = soft(ink, 0.62);
    const date = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}).format(new Date());
    const smallSize = story ? 28 : horiz ? 17 : 22;
    const masthead = (cx: number, y: number, w: number, x0: number) => {
      const lg = logo(cx, y, { dark, align: 'center', h: Math.round(logoH * (horiz ? 0.85 : 1.05)), maxW: Math.round(w * 0.7) });
      let ry = y + lg.h + (story ? 26 : 18);
      over.push(`<rect x="${x0}" y="${ry}" width="${w}" height="5" fill="${ink}"/><rect x="${x0}" y="${ry + 10}" width="${w}" height="2" fill="${ink}"/>`);
      ry += 12 + smallSize + 12;
      over.push(textPath(date.toUpperCase(), { x: x0, y: ry, size: smallSize, maxWidth: w * 0.62, fill: muted, weight: 600, family: 'franklin' }).svg);
      if (copete) over.push(textPath(copete, { x: x0 + w, y: ry, size: Math.round(smallSize * Math.min(ks, 1.3)), maxWidth: w * 0.36, fill: accentOn(dark), weight: 800, family: 'franklin', anchor: 'end' }).svg);
      ry += 14;
      over.push(`<rect x="${x0}" y="${ry}" width="${w}" height="2" fill="${ink}" fill-opacity=".5"/>`);
      return ry + 2;
    };
    if (!horiz) {
      const afterHead = masthead(W / 2, top, W - 2 * M, M);
      const fy = H - bottom;
      const hasDom = !!dom;
      if (hasDom) {
        const dw = textWidth(dom, footSize, 700, fam.ui);
        over.push(textPath(dom, { x: (W - dw) / 2, y: fy, size: footSize, maxWidth: W - 2 * M, fill: muted, weight: 700, family: fam.ui }).svg);
      }
      const photoBottom = hasDom ? fy - footSize - 24 : fy;
      // El título manda: primero se mide, y la foto ocupa lo que queda.
      const boxTop = afterHead + (story ? 44 : 30);
      const t = textBlock({ x: M, y: boxTop, w: W - 2 * M, h: Math.round(H * (story ? 0.3 : f === 'cuadrada' ? 0.3 : 0.32)) }, { fill: ink, dekFill: soft(ink, 0.75), valign: 'top', scale: 1.02 });
      const py = Math.round(t.top + t.height + (story ? 40 : 28));
      photo(M, py, W - 2 * M, Math.max(80, photoBottom - py), { radius: Math.min(photoRound, 8) });
    } else {
      const afterHead = masthead(W / 2, 30, W - 2 * M, M);
      const half = Math.round((W - 2 * M - 40) / 2);
      const boxTop = afterHead + 26;
      textBlock({ x: M, y: boxTop, w: half, h: H - M - boxTop }, { fill: ink, dekFill: soft(ink, 0.75), valign: 'top' });
      photo(M + half + 40, boxTop, half, H - M - boxTop, { radius: Math.min(photoRound, 8) });
    }
  }

  return { W, H, bg, under, over, logos, box };
}
