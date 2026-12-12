/*
 * FStudio: placas, historias y reels para redes, con el texto para publicar en cada una.
 *
 * Todo pasa en el navegador. Cada diseño se dibuja en capas SVG (lib/placas.ts) y acá se arma la placa en un
 * <canvas>: capa de abajo, la foto o el video encuadrados, capa de arriba y el logo. La tira de diseños muestra
 * todos con el mismo fondo y encuadre, en vivo.
 * La imagen se descarga del canvas; el reel se graba cuadro por cuadro mientras el video se reproduce, con
 * WebCodecs (H.264 + AAC) y mp4-muxer: sale un MP4 común, sin subir el video a ningún lado.
 */
import './style.css';
import { buildLayers, type Layers } from './lib/capas';
import { socialCopy, xLength, type NetworkCopy } from './lib/copys';
import { cropRect, STORY_SAFE, type Encuadre } from './lib/encuadre';
import { loadFonts } from './lib/letras';
import { cleanDomain, ESTILOS, fileToDataUrl, loadImage, loadMarcaData, prepareMarca, saveMarcaData, type Estilo, type Marca, type MarcaData } from './lib/marca';
import { cleanCopete, isPlacaFormat, isPlacaStyle, PLACA_FORMATS, PLACA_STYLES, type PlacaFormat, type PlacaOptions, type PlacaStyle } from './lib/placas';

const root = document.querySelector<HTMLElement>('[data-estudio]')!;
const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
const $$ = <T extends Element>(sel: string) => [...root.querySelectorAll<T>(sel)];

const canvas = $<HTMLCanvasElement>('[data-canvas]');
const ctx = canvas.getContext('2d')!;
const titleIn = $<HTMLTextAreaElement>('[data-title]');
const copeteIn = $<HTMLInputElement>('[data-copete]');
const zoomIn = $<HTMLInputElement>('[data-zoom]');
const guidesIn = $<HTMLInputElement>('[data-guides]');
const msg = $<HTMLElement>('[data-msg]');
const status = $<HTMLElement>('[data-status]');
const fileFoto = $<HTMLInputElement>('[data-file-foto]');
const fileVideo = $<HTMLInputElement>('[data-file-video]');
const fileLogo = $<HTMLInputElement>('[data-file-logo]');
const startIn = $<HTMLInputElement>('[data-start]');
const durIn = $<HTMLInputElement>('[data-dur]');
const audioIn = $<HTMLInputElement>('[data-audio]');
const reelBtn = $<HTMLButtonElement>('[data-reel]');
const playBtn = $<HTMLButtonElement>('[data-play]');
const pickBtn = $<HTMLButtonElement>('[data-pick]');
const progress = $<HTMLElement>('[data-progress]');
const showDek = $<HTMLInputElement>('[data-show-dek]');
const dekIn = $<HTMLTextAreaElement>('[data-dek]');
const sizeIn = $<HTMLInputElement>('[data-size]');
const ksizeIn = $<HTMLInputElement>('[data-ksize]');
const showUrl = $<HTMLInputElement>('[data-show-url]');
const colorPicks = $$<HTMLElement>('[data-color]');
const accentPick = $<HTMLElement>('[data-accent]');
const linkIn = $<HTMLInputElement>('[data-link]');
const strip = $<HTMLElement>('[data-strip]');

// ---------- Preferencias guardadas ----------
const PREF = 'fstudio-pref';
const pref = (() => { try { return JSON.parse(localStorage.getItem(PREF) ?? '{}') ?? {}; } catch { return {}; } })() as { f?: string; e?: string; url?: boolean; red?: string };
const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify({ f: format, e: design, url: showUrl.checked, red: net })); } catch { /* */ } };

let format: PlacaFormat = isPlacaFormat(pref.f) ? pref.f : 'post';
let design: PlacaStyle = isPlacaStyle(pref.e) ? pref.e : 'foto';
showUrl.checked = !!pref.url;
let marcaData: MarcaData = loadMarcaData();
let marca: Marca | null = null;
let marcaVer = 0;
let bgKind: 'foto' | 'video' = 'foto';
let step = 1;
let main: Layers | null = null;
const thumbs = new Map<string, Layers>();
let ownImg: HTMLImageElement | null = null;
const video = document.createElement('video');
video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
let videoFile: File | null = null;
let videoUrl = '';
let exporting = false;
// Encuadre de cada fondo y formato.
const framing = new Map<string, Encuadre>();
const frameKey = () => `${bgKind}:${format}`;

const say = (text: string) => { status.textContent = text; };

// ---------- Formatos y diseños (los botones se arman desde las listas) ----------
const formatsEl = $<HTMLElement>('[data-formats]');
for (const f of Object.keys(PLACA_FORMATS) as PlacaFormat[]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip-btn fmt';
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(f === format));
  b.dataset.format = f;
  b.innerHTML = `<span class="fmt-icon fmt-${f}" aria-hidden="true"></span>`;
  b.append(PLACA_FORMATS[f].label);
  formatsEl.append(b);
}
for (const s of Object.keys(PLACA_STYLES) as PlacaStyle[]) {
  const card = document.createElement('div');
  card.className = 'design-card';
  card.dataset.design = s;
  card.setAttribute('role', 'radio');
  card.setAttribute('aria-checked', String(s === design));
  card.tabIndex = 0;
  card.title = PLACA_STYLES[s].desc;
  card.innerHTML = '<canvas data-thumb width="216" height="270"></canvas><span class="design-name"></span>';
  card.querySelector('.design-name')!.textContent = PLACA_STYLES[s].name;
  strip.append(card);
}
const cards = $$<HTMLElement>('[data-strip] [data-design]');
const estilosEl = $<HTMLElement>('[data-estilos]');
for (const e of Object.keys(ESTILOS) as Estilo[]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip-btn';
  b.setAttribute('role', 'radio');
  b.dataset.estilo = e;
  b.textContent = ESTILOS[e].name;
  estilosEl.append(b);
}

// ---------- Fondo actual ----------
type Source = { el: CanvasImageSource; w: number; h: number };
const source = (): Source | null => {
  if (bgKind === 'foto' && ownImg) return { el: ownImg, w: ownImg.naturalWidth, h: ownImg.naturalHeight };
  if (bgKind === 'video' && video.videoWidth) return { el: video, w: video.videoWidth, h: video.videoHeight };
  return null;
};
const defaultFrame = (): Encuadre => ({ x: 0.5, y: 0.45, z: 1 });
const frame = (): Encuadre => {
  const k = frameKey();
  if (!framing.has(k)) framing.set(k, defaultFrame());
  return framing.get(k)!;
};

// ---------- Dibujo (el mismo para la vista grande, las miniaturas y el reel) ----------
/** Sin foto todavía: un fondo de muestra, así se ven los diseños desde el principio. */
const placeholder = (c: CanvasRenderingContext2D, w: number, h: number) => {
  const g = c.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, '#8d99a6');
  g.addColorStop(1, '#4b5561');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const s = Math.min(w, h) * 0.22;
  c.save();
  c.translate(w / 2, h / 2);
  c.fillStyle = 'rgba(255,255,255,.28)';
  c.beginPath();
  c.moveTo(-s, s * 0.55); c.lineTo(-s * 0.3, -s * 0.25); c.lineTo(s * 0.1, s * 0.2); c.lineTo(s * 0.45, -s * 0.05); c.lineTo(s, s * 0.55); c.closePath();
  c.fill();
  c.beginPath(); c.arc(s * 0.5, -s * 0.5, s * 0.17, 0, Math.PI * 2); c.fill();
  c.restore();
};

const paint = (c: CanvasRenderingContext2D, L: Layers, guides = false) => {
  const { W, H, box } = L;
  const k = c.canvas.width / W;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, W, H);
  c.drawImage(L.under, 0, 0, W, H);
  const src = source();
  if (box) {
    c.save();
    c.translate(box.x, box.y);
    c.beginPath();
    if (box.clip) c.clip(new Path2D(box.clip));
    else if (box.radius) { c.roundRect(0, 0, box.w, box.h, box.radius); c.clip(); }
    else { c.rect(0, 0, box.w, box.h); c.clip(); }
    if (src) {
      const r = cropRect(src.w, src.h, box.w, box.h, frame());
      c.drawImage(src.el, r.left, r.top, r.width, r.height, 0, 0, box.w, box.h);
    } else placeholder(c, box.w, box.h);
    c.restore();
  }
  c.drawImage(L.over, 0, 0, W, H);
  for (const lg of L.logos) c.drawImage(lg.img, lg.x, lg.y, lg.w, lg.h);
  if (guides) drawGuides(c, W, H);
  c.setTransform(1, 0, 0, 1, 0, 0);
};

/** Guías (solo en la vista previa): lo que tapa Instagram en las historias y lo que se ve en la grilla del perfil. */
const GUIDE_HINT: Record<PlacaFormat, string> = {
  historia: 'Las franjas rojas son lo que tapan el nombre de la cuenta y la caja de respuesta en las historias: dejá ahí solo fondo.',
  post: 'Las líneas marcan lo que se ve en la grilla del perfil de Instagram (3:4): el resto aparece al abrir la publicación.',
  cuadrada: 'Las líneas marcan lo que se ve en la grilla del perfil de Instagram (3:4): los costados se recortan.',
  horizontal: 'X, Facebook y Telegram muestran la imagen entera.',
};
const drawGuides = (c: CanvasRenderingContext2D, W: number, H: number) => {
  c.save();
  c.font = `600 ${Math.round(W / 36)}px system-ui, sans-serif`;
  c.textBaseline = 'middle';
  const label = (t: string, x: number, y: number) => { c.fillStyle = 'rgba(0,0,0,.55)'; const w = c.measureText(t).width; c.fillRect(x - 8, y - W / 50, w + 16, W / 25); c.fillStyle = '#fff'; c.fillText(t, x, y); };
  if (format === 'historia') {
    c.fillStyle = 'rgba(230,30,70,.22)';
    c.fillRect(0, 0, W, STORY_SAFE.top);
    c.fillRect(0, H - STORY_SAFE.bottom, W, STORY_SAFE.bottom);
    label('Lo tapa la app (cuenta)', 24, STORY_SAFE.top / 2);
    label('Lo tapa la app (responder, botones)', 24, H - STORY_SAFE.bottom / 2);
  } else if (format === 'post' || format === 'cuadrada') {
    const vis = (H * 3) / 4, x0 = (W - vis) / 2;
    c.setLineDash([18, 12]);
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(230,30,70,.9)';
    c.strokeRect(x0, 2, vis, H - 4);
    c.fillStyle = 'rgba(230,30,70,.12)';
    c.fillRect(0, 0, x0, H);
    c.fillRect(W - x0, 0, x0, H);
  }
  c.restore();
};

let raf = 0;
let lastThumbs = 0;
const draw = () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame((now) => {
    if (main) paint(ctx, main, guidesIn.checked);
    // Las miniaturas con video se renuevan unas veces por segundo (no hace falta más).
    if (bgKind !== 'video' || video.paused || now - lastThumbs > 300) { paintThumbs(); lastThumbs = now; }
    if (bgKind === 'video' && !video.paused && !exporting) draw();
  });
};
const paintThumbs = () => {
  for (const card of cards) {
    const L = thumbs.get(card.dataset.design!);
    const tc = card.querySelector<HTMLCanvasElement>('[data-thumb]')!;
    if (!L) continue;
    const w = 216, h = Math.round((216 * L.H) / L.W);
    if (tc.width !== w || tc.height !== h) { tc.width = w; tc.height = h; }
    paint(tc.getContext('2d')!, L);
  }
};

// ---------- Capas de los diseños ----------
const SAMPLE_TITLE = 'Escribí acá el título de tu placa y mirá cómo se acomoda';
const plateText = () => {
  const title = titleIn.value.replace(/\s+/g, ' ').trim().slice(0, 200);
  return {
    title: title || SAMPLE_TITLE,
    copete: cleanCopete(copeteIn.value) || (title ? '' : 'ÚLTIMO MOMENTO'),
    dek: showDek.checked ? dekIn.value.replace(/\s+/g, ' ').trim().slice(0, 300) || 'Acá va la bajada: una o dos oraciones que amplían el título.' : '',
  };
};
const plateOptions = (): PlacaOptions => {
  const colors: PlacaOptions['colors'] = {};
  for (const pick of colorPicks) {
    if (!pick.classList.contains('on')) continue;
    const v = pick.querySelector('input')!.value;
    if (pick.dataset.color === 'cs') colors.surface = v; else colors.ink = v;
  }
  return {
    titleScale: Number(sizeIn.value) / 100,
    copeteScale: Number(ksizeIn.value) / 100,
    showDek: showDek.checked,
    showDomain: showUrl.checked && !!cleanDomain(marcaData.url),
    colors,
  };
};
const cache = new Map<string, Promise<Layers>>();
const getLayers = (d: PlacaStyle): Promise<Layers> => {
  const t = plateText(), o = plateOptions();
  const key = JSON.stringify([marcaVer, format, d, t, o]);
  if (!cache.has(key)) {
    if (cache.size > 120) cache.clear();
    const job = buildLayers(t, format, d, o, marca!);
    cache.set(key, job);
    job.catch(() => cache.delete(key));
  }
  return cache.get(key)!;
};

let seq = 0;
const refresh = async () => {
  if (!marca) return;
  const my = ++seq;
  root.classList.add('busy');
  try {
    const L = await getLayers(design);
    if (my !== seq) return;
    main = L;
    if (canvas.width !== L.W || canvas.height !== L.H) { canvas.width = L.W; canvas.height = L.H; }
    root.style.setProperty('--ratio', `${L.W} / ${L.H}`);
    syncUi();
    draw();
    summarize();
  } catch (err) {
    if (my === seq) say((err as Error).message);
  } finally {
    if (my === seq) root.classList.remove('busy');
  }
  // Las miniaturas de todos los diseños, de a una para no trabar la página.
  for (const card of cards) {
    if (my !== seq) return;
    const d = card.dataset.design as PlacaStyle;
    try {
      const L = await getLayers(d);
      if (my !== seq) return;
      thumbs.set(d, L);
      paintThumbs();
    } catch { /* la miniatura queda como estaba */ }
  }
};
let timer: number | undefined;
const redraw = () => { clearTimeout(timer); timer = window.setTimeout(() => { refresh(); renderCopySoon(); }, 250); };

// ---------- Controles ----------
const syncUi = () => {
  zoomIn.value = String(frame().z);
  const src = source();
  msg.hidden = !!src || bgKind === 'foto';
  msg.textContent = 'Elegí un video para el fondo.';
  reelBtn.hidden = bgKind !== 'video' || !video.videoWidth;
  playBtn.hidden = bgKind !== 'video' || !video.videoWidth;
  playBtn.textContent = video.paused ? 'Reproducir video' : 'Pausar video';
  pickBtn.textContent = bgKind === 'foto' ? (ownImg ? 'Cambiar foto' : 'Elegir foto') : videoFile ? 'Cambiar video' : 'Elegir video';
  $<HTMLElement>('[data-video-opts]').hidden = bgKind !== 'video';
  $<HTMLElement>('[data-guides-hint]').textContent = guidesIn.checked ? GUIDE_HINT[format] : '';
  $<HTMLElement>('[data-format-hint]').textContent = PLACA_FORMATS[format].hint;
  $<HTMLElement>('[data-bg-hint]').textContent = bgKind === 'foto'
    ? 'Una foto de tu compu o celular. Después la acomodás arrastrándola en la vista previa.'
    : 'Un video de tu compu o celular: se arma acá mismo, no se sube. Mejor vertical para historias y reels.';
};
const setRadio = (attr: string, value: string) => $$<HTMLElement>(`[data-${attr}]`).forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === value)));
const setBg = (kind: typeof bgKind, ask = true) => {
  bgKind = kind;
  setRadio('bg', kind);
  if (kind !== 'video') video.pause();
  if (ask && kind === 'foto' && !ownImg) fileFoto.click();
  if (ask && kind === 'video' && !videoFile) fileVideo.click();
  if (kind === 'video' && video.videoWidth) video.play().catch(() => {});
  syncUi();
  draw();
  summarize();
};

const setFormat = (f: PlacaFormat) => {
  format = f;
  setRadio('format', f);
  thumbs.clear();
  savePref();
  refresh();
};
$$<HTMLButtonElement>('[data-format]').forEach((b) => b.addEventListener('click', () => setFormat(b.dataset.format as PlacaFormat)));
const pickDesign = (d: PlacaStyle) => { design = d; setRadio('design', d); savePref(); refresh(); };
for (const card of cards) {
  card.addEventListener('click', () => pickDesign(card.dataset.design as PlacaStyle));
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickDesign(card.dataset.design as PlacaStyle); } });
}
$$<HTMLButtonElement>('[data-bg]').forEach((b) => b.addEventListener('click', () => {
  const kind = b.dataset.bg as typeof bgKind;
  if (kind === bgKind) (kind === 'foto' ? fileFoto : fileVideo).click();
  else setBg(kind);
}));
pickBtn.addEventListener('click', () => (bgKind === 'foto' ? fileFoto : fileVideo).click());

titleIn.addEventListener('input', redraw);
copeteIn.addEventListener('input', redraw);
showDek.addEventListener('change', () => {
  dekIn.hidden = !showDek.checked;
  $<HTMLElement>('[data-dek-hint]').hidden = !showDek.checked;
  redraw();
});
dekIn.addEventListener('input', redraw);
const sizeLabel = () => { $<HTMLElement>('[data-size-label]').textContent = sizeIn.value === '100' ? 'Automático' : `${sizeIn.value}%`; };
sizeIn.addEventListener('input', () => { sizeLabel(); redraw(); });
sizeIn.addEventListener('dblclick', () => { sizeIn.value = '100'; sizeLabel(); redraw(); });
const ksizeLabel = () => { $<HTMLElement>('[data-ksize-label]').textContent = ksizeIn.value === '100' ? 'El del diseño' : `${ksizeIn.value}%`; };
ksizeIn.addEventListener('input', () => { ksizeLabel(); redraw(); });
ksizeIn.addEventListener('dblclick', () => { ksizeIn.value = '100'; ksizeLabel(); redraw(); });
showUrl.addEventListener('change', () => { savePref(); redraw(); });
for (const pick of colorPicks) {
  const input = pick.querySelector('input')!;
  input.addEventListener('input', () => { pick.classList.add('on'); redraw(); });
  pick.querySelector('[data-color-reset]')!.addEventListener('click', (e) => { e.preventDefault(); pick.classList.remove('on'); redraw(); });
}
guidesIn.addEventListener('change', () => { syncUi(); draw(); });

// ---------- Fondo: foto o video (elegido, arrastrado o pegado) ----------
const useFoto = async (f: File) => {
  try {
    const url = URL.createObjectURL(f);
    ownImg = await loadImage(url);
    [...framing.keys()].filter((k) => k.startsWith('foto:')).forEach((k) => framing.delete(k));
    setBg('foto', false);
    say('');
  } catch (err) { say((err as Error).message); }
};
const useVideo = (f: File) => {
  videoFile = f;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(f);
  [...framing.keys()].filter((k) => k.startsWith('video:')).forEach((k) => framing.delete(k));
  video.src = videoUrl;
  video.addEventListener('loadedmetadata', () => {
    // Algunos videos (grabados en el navegador) no dicen cuánto duran: se arma hasta donde terminen.
    const len = Number.isFinite(video.duration) ? video.duration : 0;
    durIn.value = String(len ? Math.max(1, Math.min(90, Math.floor(len))) : 30);
    durIn.max = String(len ? Math.min(180, Math.ceil(len)) : 180);
    startIn.max = String(len ? Math.max(0, Math.floor(len) - 1) : 0);
    setBg('video', false);
    // Un reel es vertical: si estaba en otro formato, pasa a Historia / Reel.
    if (format !== 'historia') { setFormat('historia'); say('El formato pasó a Historia / Reel (9:16), el de los reels.'); }
    video.play().then(() => { syncUi(); draw(); }).catch(() => syncUi());
  }, { once: true });
  video.addEventListener('error', () => say('Este navegador no puede abrir ese video. Probá con un MP4.'), { once: true });
};
const useFile = (f: File | undefined | null) => {
  if (!f) return;
  if (f.type.startsWith('image/')) useFoto(f);
  else if (f.type.startsWith('video/')) useVideo(f);
  else say('Ese archivo no es una foto ni un video.');
};
fileFoto.addEventListener('change', () => { useFile(fileFoto.files?.[0]); fileFoto.value = ''; });
fileVideo.addEventListener('change', () => { useFile(fileVideo.files?.[0]); fileVideo.value = ''; });
const stage = $<HTMLElement>('[data-stage]');
stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drop'); });
stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drop'); useFile(e.dataTransfer?.files[0]); });
document.addEventListener('paste', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea')) return;
  const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); useFile(f); }
});
playBtn.addEventListener('click', () => {
  if (video.paused) video.play().catch(() => {}); else video.pause();
  setTimeout(syncUi, 50);
});
video.addEventListener('seeked', () => draw());
video.addEventListener('play', () => draw());

// ---------- Acomodar: arrastrar, flechas y zoom ----------
const nudge = (dx: number, dy: number) => {
  const src = source(), box = main?.box;
  if (!src || !box) return;
  const e = frame();
  const scale = Math.max(box.w / src.w, box.h / src.h) * e.z;
  e.x -= dx / scale / src.w;
  e.y -= dy / scale / src.h;
  // Que el centro quede donde realmente se puede (así el arrastre no se "traba" en los bordes).
  const r = cropRect(src.w, src.h, box.w, box.h, e);
  e.x = (r.left + r.width / 2) / src.w;
  e.y = (r.top + r.height / 2) / src.h;
  draw();
};
const setZoom = (z: number) => {
  frame().z = Math.min(4, Math.max(1, z));
  zoomIn.value = String(frame().z);
  nudge(0, 0);
};
let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (ev) => {
  if (exporting) return;
  if (!source()) { (bgKind === 'foto' ? fileFoto : fileVideo).click(); return; }
  drag = { x: ev.clientX, y: ev.clientY };
  canvas.setPointerCapture(ev.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  const k = canvas.width / canvas.clientWidth;
  nudge((ev.clientX - drag.x) * k, (ev.clientY - drag.y) * k);
  drag = { x: ev.clientX, y: ev.clientY };
});
const endDrag = () => { drag = null; canvas.classList.remove('dragging'); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (ev) => { if (!source()) return; ev.preventDefault(); setZoom(frame().z * (ev.deltaY < 0 ? 1.06 : 1 / 1.06)); }, { passive: false });
canvas.addEventListener('keydown', (ev) => {
  const st = ev.shiftKey ? 60 : 12;
  const moves: Record<string, [number, number]> = { ArrowLeft: [st, 0], ArrowRight: [-st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] };
  if (moves[ev.key]) { ev.preventDefault(); nudge(...moves[ev.key]); }
  else if (ev.key === '+' || ev.key === '=') setZoom(frame().z * 1.08);
  else if (ev.key === '-') setZoom(frame().z / 1.08);
});
zoomIn.addEventListener('input', () => setZoom(Number(zoomIn.value)));
$<HTMLButtonElement>('[data-reset]').addEventListener('click', () => { framing.set(frameKey(), defaultFrame()); syncUi(); draw(); });

// ---------- Tu marca ----------
const nameIn = $<HTMLInputElement>('[data-m="name"]');
const urlIn = $<HTMLInputElement>('[data-m="url"]');
const igIn = $<HTMLInputElement>('[data-m="instagram"]');
const xIn = $<HTMLInputElement>('[data-m="x"]');
const accentIn = accentPick.querySelector('input')!;

const applyMarca = async (save = true) => {
  if (save && !saveMarcaData(marcaData)) say('El logo es muy pesado para guardarlo en este navegador: se usa ahora, pero la próxima vez hay que volver a elegirlo.');
  marca = await prepareMarca(marcaData);
  marcaVer++;
  thumbs.clear();
  syncMarcaUi();
  await refresh();
  renderCopySoon();
};
const syncMarcaUi = () => {
  for (const k of ['logo', 'logoDark'] as const) {
    const box = $<HTMLElement>(`[data-logo-box="${k}"]`);
    const img = box.querySelector<HTMLImageElement>('[data-logo-img]')!;
    const src = marcaData[k];
    img.hidden = !src;
    if (src) img.src = src; else img.removeAttribute('src');
    box.querySelector<HTMLElement>('[data-logo-empty]')!.hidden = !!src;
    $<HTMLElement>(`[data-logo-del="${k}"]`).hidden = !src;
    $<HTMLElement>(`[data-logo-pick="${k}"]`).textContent = src ? 'Cambiar' : 'Elegir logo';
  }
  if (marcaData.logoDark) $<HTMLDetailsElement>('[data-dark-wrap]').open = true;
  const auto = !marcaData.accent;
  accentPick.classList.toggle('on', !auto);
  accentIn.value = marcaData.accent ?? marca?.accentAuto ?? '#d62839';
  accentPick.querySelector('small')!.textContent = auto ? (marcaData.logo ? 'el color de tu logo' : 'etiqueta, franjas, marcos') : 'etiqueta, franjas, marcos';
  setRadio('estilo', marcaData.style);
  $<HTMLElement>('[data-estilo-hint]').textContent = ESTILOS[marcaData.style].desc;
  $<HTMLElement>('[data-first-time]').hidden = !!(marcaData.logo || marcaData.name);
};
nameIn.value = marcaData.name;
urlIn.value = marcaData.url;
igIn.value = marcaData.instagram;
xIn.value = marcaData.x;

let logoSlot: 'logo' | 'logoDark' = 'logo';
$$<HTMLButtonElement>('[data-logo-pick]').forEach((b) => b.addEventListener('click', () => { logoSlot = b.dataset.logoPick as typeof logoSlot; fileLogo.click(); }));
$$<HTMLButtonElement>('[data-logo-del]').forEach((b) => b.addEventListener('click', () => { marcaData[b.dataset.logoDel as typeof logoSlot] = null; applyMarca(); }));
fileLogo.addEventListener('change', async () => {
  const f = fileLogo.files?.[0];
  fileLogo.value = '';
  if (!f) return;
  try {
    marcaData[logoSlot] = await fileToDataUrl(f);
    await applyMarca();
  } catch (err) { say((err as Error).message); }
});
let marcaTimer: number | undefined;
const marcaSoon = () => { clearTimeout(marcaTimer); marcaTimer = window.setTimeout(() => applyMarca(), 300); };
nameIn.addEventListener('input', () => { marcaData.name = nameIn.value.trim(); marcaSoon(); });
urlIn.addEventListener('input', () => {
  marcaData.url = cleanDomain(urlIn.value);
  if (marcaData.url && !showUrl.checked && document.activeElement === urlIn) { showUrl.checked = true; savePref(); }
  marcaSoon();
});
igIn.addEventListener('input', () => { marcaData.instagram = igIn.value.trim().replace(/^@/, ''); saveMarcaData(marcaData); renderCopySoon(); });
xIn.addEventListener('input', () => { marcaData.x = xIn.value.trim().replace(/^@/, ''); saveMarcaData(marcaData); renderCopySoon(); });
accentIn.addEventListener('input', () => { marcaData.accent = accentIn.value; marcaSoon(); });
accentPick.querySelector('[data-accent-reset]')!.addEventListener('click', (e) => { e.preventDefault(); marcaData.accent = null; applyMarca(); });
$$<HTMLButtonElement>('[data-estilo]').forEach((b) => b.addEventListener('click', () => { marcaData.style = b.dataset.estilo as Estilo; applyMarca(); }));

// ---------- Descargas ----------
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const fileBase = () => `${slug(titleIn.value) || 'placa'}-${format}-${design}`;
const download = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
};
$<HTMLButtonElement>('[data-dl-img]').addEventListener('click', () => {
  if (!main) return;
  if (!source() && !confirm('Todavía no elegiste una foto: la placa sale con el fondo de muestra. ¿Descargarla igual?')) return;
  paint(ctx, main, false); // sin las guías
  canvas.toBlob((b) => {
    if (b) { download(b, `${fileBase()}.jpg`); say('Imagen descargada.'); } else say('No se pudo armar la imagen.');
    draw();
  }, 'image/jpeg', 0.92);
});

// ---------- Reel: MP4 con WebCodecs ----------
const showProgress = (p: number, text: string) => {
  progress.hidden = false;
  $<HTMLElement>('[data-progress-bar]').style.width = `${Math.round(p * 100)}%`;
  $<HTMLElement>('[data-progress-text]').textContent = text;
};

reelBtn.addEventListener('click', async () => {
  if (!main || !videoFile || exporting) return;
  if (!('VideoEncoder' in window)) { say('Para armar reels hace falta Chrome, Edge o Safari actualizados.'); return; }
  exporting = true;
  reelBtn.disabled = true;
  root.classList.add('exporting');
  const L = main;
  const { W, H } = L;
  const fps = 30;
  const len = Number.isFinite(video.duration) ? video.duration : Infinity;
  const start = Math.max(0, Math.min(Number(startIn.value) || 0, len - 0.5));
  const end = Math.min(len, start + Math.max(1, Math.min(180, Number(durIn.value) || 30)));
  try {
    const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');

    // Video: H.264 (lo que piden Instagram, Facebook y WhatsApp).
    let vconf: VideoEncoderConfig | null = null;
    for (const codec of ['avc1.640033', 'avc1.4d0033', 'avc1.42e033', 'avc1.640028']) {
      const c: VideoEncoderConfig = { codec, width: W, height: H, bitrate: W * H > 1_500_000 ? 10_000_000 : 6_000_000, framerate: fps };
      if ((await VideoEncoder.isConfigSupported(c)).supported) { vconf = c; break; }
    }
    if (!vconf) throw new Error('Este navegador no puede armar videos MP4. Probá con Chrome actualizado.');

    // Sonido: se decodifica entero y se pasa a AAC (si el navegador no puede, el reel sale sin sonido).
    let audio: AudioBuffer | null = null;
    let aconf: AudioEncoderConfig | null = null;
    if (audioIn.checked) {
      showProgress(0, 'Preparando el sonido…');
      try {
        const actx = new AudioContext();
        audio = await actx.decodeAudioData(await videoFile.arrayBuffer());
        actx.close();
        const c: AudioEncoderConfig = { codec: 'mp4a.40.2', sampleRate: audio.sampleRate, numberOfChannels: Math.min(2, audio.numberOfChannels), bitrate: 128_000 };
        if ('AudioEncoder' in window && (await AudioEncoder.isConfigSupported(c)).supported) aconf = c;
      } catch { audio = null; }
    }

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      ...(aconf ? { audio: { codec: 'aac' as const, numberOfChannels: aconf.numberOfChannels, sampleRate: aconf.sampleRate } } : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    let failure: Error | null = null;

    if (audio && aconf) {
      const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failure = e; } });
      aenc.configure(aconf);
      const sr = audio.sampleRate, ch = aconf.numberOfChannels;
      const from = Math.floor(start * sr), to = Math.min(audio.length, Math.floor(Math.min(end, audio.duration) * sr));
      for (let i = from; i < to; i += 1024) {
        const n = Math.min(1024, to - i);
        const data = new Float32Array(n * ch);
        for (let c = 0; c < ch; c++) data.set(audio.getChannelData(Math.min(c, audio.numberOfChannels - 1)).subarray(i, i + n), c * n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(((i - from) / sr) * 1e6), data });
        aenc.encode(ad);
        ad.close();
      }
      await aenc.flush();
      aenc.close();
    }

    // Imagen: se reproduce el video desde "Desde" y se graba cada cuadro con el diseño encima.
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const octx = out.getContext('2d')!;
    const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failure = e; } });
    venc.configure(vconf);
    video.pause();
    video.loop = false;
    video.currentTime = start;
    await new Promise((ok) => video.addEventListener('seeked', ok, { once: true }));
    let last = -1, frames = 0;
    await new Promise<void>((ok, fail) => {
      video.addEventListener('ended', () => ok(), { once: true });
      const onFrame = (_now: number, meta: VideoFrameCallbackMetadata) => {
        if (failure) { fail(failure); return; }
        const t = meta.mediaTime;
        if (t >= end - 0.001) { ok(); return; }
        const ts = Math.round((t - start) * 1e6);
        if (t >= start && ts > last) {
          paint(octx, L);
          const vf = new VideoFrame(out, { timestamp: ts });
          venc.encode(vf, { keyFrame: frames % (fps * 2) === 0 });
          vf.close();
          last = ts;
          frames++;
          const total = Number.isFinite(end) ? end - start : 0;
          showProgress(total ? (t - start) / total : 0.5, `Grabando el reel… ${Math.round(t - start)}${total ? ` de ${Math.round(total)}` : ''} s. Dejá esta pestaña a la vista.`);
          paint(ctx, L, guidesIn.checked);
        }
        video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
      video.play().catch(fail);
    });
    video.pause();
    showProgress(1, 'Terminando el archivo…');
    await venc.flush();
    venc.close();
    if (failure) throw failure;
    if (!frames) throw new Error('No se grabó ningún cuadro. Probá con otro video.');
    muxer.finalize();
    download(new Blob([muxer.target.buffer], { type: 'video/mp4' }), `${fileBase()}.mp4`);
    const secs = Math.round(last / 1e6);
    say(`Reel listo: ${secs} s${aconf ? ', con sonido' : audioIn.checked ? ', sin sonido (este navegador no pudo pasarlo a AAC)' : ', sin sonido'}.`);
    progress.hidden = true;
  } catch (err) {
    say(`No se pudo armar el reel: ${(err as Error).message}`);
    progress.hidden = true;
  } finally {
    exporting = false;
    reelBtn.disabled = false;
    root.classList.remove('exporting');
    video.loop = true;
    video.currentTime = start;
    video.play().catch(() => {});
    syncUi();
  }
});

// ---------- Texto para publicar ----------
const nets = $<HTMLElement>('[data-nets]');
const variantsEl = $<HTMLElement>('[data-variants]');
const copyText = $<HTMLTextAreaElement>('[data-copy-text]');
const countEl = $<HTMLElement>('[data-count]');
const cutEl = $<HTMLElement>('[data-cut]');
const tipEl = $<HTMLElement>('[data-tip]');
let networks: NetworkCopy[] = [];
let net = pref.red || 'instagram';
const variantOf = new Map<string, number>();
const edits = new Map<string, string>(); // lo que se editó a mano (por red y variante), hasta que cambie el texto de la placa
const key = () => `${net}|${variantOf.get(net) ?? 0}`;
let copyBasis = '';

/** Sin link, las frases que lo anuncian se sacan (los textos de lib/copys.ts lo ponen siempre). */
const NO_LINK = '\u0000LINK\u0000';
const dropLink = (text: string) => text
  .replace(/\n*👉 Leé la nota completa: \u0000LINK\u0000/g, '')
  .replace(/Más en 👉 \u0000LINK\u0000/g, '')
  .replace(/ ➜ \u0000LINK\u0000/g, '')
  .replace(/\n*👉 \u0000LINK\u0000/g, '')
  .replace(/[ \n]*\u0000LINK\u0000/g, '')
  .replace(/🔗 Link en la bio · \n/g, '🔗 Link en la bio\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const buildCopy = () => {
  const title = titleIn.value.replace(/\s+/g, ' ').trim();
  const link = linkIn.value.trim();
  const url = /^https?:\/\/\S+$/i.test(link) ? link : '';
  const site = cleanDomain(marcaData.url);
  const all = socialCopy({
    title: title || 'Tu título',
    dek: showDek.checked ? dekIn.value.replace(/\s+/g, ' ').trim() : '',
    body: '',
    section: '',
    copete: cleanCopete(copeteIn.value),
    tags: [],
    place: null,
    url: url || (site ? `https://${site}` : NO_LINK),
    live: true,
    siteName: marcaData.name,
    instagram: marcaData.instagram,
    x: marcaData.x,
  });
  return all.map((n) => ({ ...n, variants: n.variants.map((v) => ({ ...v, text: dropLink(v.text) })) }));
};

const renderCopy = () => {
  const basis = JSON.stringify([titleIn.value, copeteIn.value, showDek.checked && dekIn.value, linkIn.value, marcaData.name, marcaData.url, marcaData.instagram, marcaData.x]);
  if (basis !== copyBasis) { copyBasis = basis; networks = buildCopy(); edits.clear(); }
  const n = networks.find((x) => x.id === net) ?? networks[0];
  if (!n) return;
  net = n.id;
  nets.replaceChildren(...networks.map((x) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `net-tab net-${x.id}`;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(x.id === net));
    b.textContent = x.name;
    b.addEventListener('click', () => { net = x.id; savePref(); renderCopy(); });
    return b;
  }));
  const vi = Math.min(variantOf.get(net) ?? 0, n.variants.length - 1);
  variantsEl.replaceChildren(...n.variants.map((v, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip-btn';
    b.setAttribute('aria-checked', String(i === vi));
    b.textContent = v.name;
    b.addEventListener('click', () => { variantOf.set(net, i); renderCopy(); });
    return b;
  }));
  copyText.value = edits.get(key()) ?? n.variants[vi].text;
  tipEl.textContent = n.tip.replace(/ La nota todavía no está publicada[^.]*\./, '');
  countCopy();
  summarize();
};
let copyTimer: number | undefined;
function renderCopySoon() { clearTimeout(copyTimer); copyTimer = window.setTimeout(renderCopy, 200); }
const countCopy = () => {
  const n = networks.find((x) => x.id === net);
  if (!n) return;
  const text = copyText.value;
  const len = n.linkWeight ? xLength(text) : [...text].length;
  countEl.textContent = `${len} / ${n.limit}`;
  countEl.classList.toggle('over', len > n.limit);
  const first = [...text.split('\n')[0]];
  cutEl.textContent = n.id === 'instagram' || n.id === 'tiktok'
    ? `Antes del "más" se ve: «${first.slice(0, 125).join('')}${first.length > 125 ? '…' : ''}»`
    : len > n.limit ? `Sobran ${len - n.limit} caracteres.` : '';
};
copyText.addEventListener('input', () => { edits.set(key(), copyText.value); countCopy(); });
linkIn.addEventListener('input', renderCopySoon);
$<HTMLButtonElement>('[data-copy-btn]').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget as HTMLButtonElement;
  try {
    await navigator.clipboard.writeText(copyText.value);
  } catch {
    copyText.select();
    document.execCommand('copy');
  }
  btn.textContent = '¡Copiado!';
  setTimeout(() => (btn.textContent = 'Copiar texto'), 1800);
});

// ---------- Paso a paso ----------
// Un paso a la vez a la izquierda; la vista previa queda siempre a la vista. La lista de arriba muestra en qué
// paso se está y lo elegido en cada uno; se puede saltar a cualquiera.
const steps = $$<HTMLElement>('[data-step]');
const gotos = $$<HTMLButtonElement>('[data-goto]');
const names = gotos.map((b) => b.querySelector('strong')!.textContent ?? '');
const visited = new Set<number>([step]);
const goStep = (n: number, scroll = true) => {
  step = Math.min(steps.length, Math.max(1, n));
  visited.add(step);
  steps.forEach((s) => (s.hidden = Number(s.dataset.step) !== step));
  gotos.forEach((b) => {
    const i = Number(b.dataset.goto);
    if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    b.classList.toggle('done', i !== step && visited.has(i));
  });
  gotos[step - 1]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: scroll ? 'smooth' : 'auto' });
  if (step === 4) paintThumbs();
  if (step === 6) renderCopy();
  if (scroll) {
    const top = root.getBoundingClientRect().top;
    if (top < 0) window.scrollBy({ top: top - 12, behavior: 'smooth' });
  }
};
gotos.forEach((b) => b.addEventListener('click', () => goStep(Number(b.dataset.goto))));
for (const s of steps) {
  const n = Number(s.dataset.step);
  const nav = s.querySelector<HTMLElement>('[data-step-nav]')!;
  if (n > 1) {
    const prev = document.createElement('button');
    prev.type = 'button'; prev.className = 'btn'; prev.textContent = '← Anterior';
    prev.addEventListener('click', () => goStep(n - 1));
    nav.append(prev);
  }
  if (n < steps.length) {
    const next = document.createElement('button');
    next.type = 'button'; next.className = 'btn primary'; next.textContent = `Siguiente: ${names[n]} →`;
    next.addEventListener('click', () => goStep(n + 1));
    nav.append(next);
  }
}

/** Lo elegido en cada paso, debajo de su nombre en la lista de arriba. */
function summarize() {
  const sum = (n: number, text: string) => { const el = root.querySelector<HTMLElement>(`[data-sum="${n}"]`); if (el) el.textContent = text; };
  const t = titleIn.value.trim();
  sum(1, t ? (t.length > 34 ? `${t.slice(0, 32)}…` : t) : 'Título y copete');
  sum(2, bgKind === 'foto' ? (ownImg ? 'Foto' : 'Foto o video') : videoFile ? 'Video (reel)' : 'Video: elegilo');
  sum(3, PLACA_FORMATS[format].label);
  sum(4, PLACA_STYLES[design].name);
  sum(5, marcaData.name || (marcaData.logo ? 'Con logo' : 'Logo y colores'));
  sum(6, networks.find((x) => x.id === net)?.name ?? 'Descargar y copiar');
}

window.addEventListener('beforeunload', (e) => { if (exporting) e.preventDefault(); });

// ---------- Arranque ----------
goStep(1, false);
syncUi();
msg.hidden = false;
msg.textContent = 'Cargando las letras…';
loadFonts()
  .then(() => { msg.hidden = true; return applyMarca(false); })
  .catch((err) => { msg.hidden = false; msg.textContent = (err as Error).message; });
