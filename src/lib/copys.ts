/**
 * Textos para publicar una nota en redes, adaptados a lo que funciona en cada una:
 *  - Instagram: los links no se pueden tocar (se manda a la bio), solo se ven ~125 letras antes del "más",
 *    3 a 5 hashtags.
 *  - Facebook: corto, con el link al final (arma la vista previa) y una pregunta; casi sin hashtags.
 *  - X: hasta 280 caracteres; cada link cuenta 23. Uno o dos hashtags.
 *  - WhatsApp (canal, estados, grupos): negrita con *asteriscos*, el link al final para la vista previa.
 *  - Threads: tono de charla, hasta 500 caracteres y un solo tema.
 *  - TikTok / Reels: gancho corto, 3 a 5 hashtags, sin link.
 * Se arman con el título, la bajada, el comienzo de la nota, los temas y el lugar. Son un punto de partida:
 * en el Estudio se pueden editar antes de copiarlos.
 */
export interface CopyInput {
  title: string;
  dek: string;
  body: string; // texto plano de la nota
  section: string;
  copete: string; // el copete elegido para la placa (vacío: ninguno)
  tags: string[];
  place: string | null; // localidad o alcance (Trelew, Chubut, Argentina…)
  url: string;
  live: boolean; // publicada: el link ya funciona
  siteName: string;
  instagram: string; // usuario sin @
  x: string;
}

export interface CopyVariant { name: string; text: string }
export interface NetworkCopy { id: string; name: string; limit: number; linkWeight?: number; tip: string; variants: CopyVariant[] }

const BREAKING = /^(último momento|ultimo momento|urgente|ahora|en vivo|atención|atencion)$/i;

/** Un emoji que acompaña el tema de la nota (se elige por la sección y las palabras del título). */
const EMOJI: [RegExp, string][] = [
  [/f[uú]tbol|deport|boca|river|\bgol|liga|torneo|copa|campe[oó]n|selecci[oó]n|cl[aá]sico/i, '⚽'],
  [/polic|seguridad|delit|robo|detenid|crimen|pr[oó]fugo|choque|accidente|incendio|homicid|estafa/i, '🚨'],
  [/clima|alerta|tormenta|lluvia|viento|nieve|temperatura|fr[ií]o|calor/i, '🌦️'],
  [/econom|inflaci[oó]n|precio|salari|d[oó]lar|aguinaldo|sueldo|bono|tarifa|impuesto/i, '💰'],
  [/petr[oó]le|energ[ií]a|miner|gas\b|hidrocarbur|producci[oó]n/i, '🛢️'],
  [/pol[ií]tic|elecci|gobiern|legislatura|concejo|intendent|gobernador|ministr|\bley\b|diputad|senad/i, '🏛️'],
  [/salud|hospital|vacuna|m[eé]dic|enfermedad|dengue|gripe/i, '🏥'],
  [/educaci[oó]n|escuela|docente|universidad|clases|alumn/i, '📚'],
  [/cultura|m[uú]sica|festival|teatro|cine|libro|muestra|concierto/i, '🎭'],
  [/turismo|ballena|ping[uü]ino|temporada|vacaciones|playa/i, '🐋'],
  [/tr[aá]nsito|colectivo|ruta|transporte|vuelo|aeropuerto/i, '🚌'],
  [/obra|vivienda|construcci/i, '🏗️'],
  [/eclipse|ciencia|tecnolog|espacio/i, '🔭'],
];
const emojiFor = (text: string) => EMOJI.find(([re]) => re.test(text))?.[1] ?? '📰';

/** "Elecciones 2027" → #Elecciones2027 ; "Río Mayo" → #RíoMayo. */
export function hashtag(raw: string): string | null {
  const words = raw.normalize('NFC').replace(/[#'’"“”.,;:!¡?¿()[\]{}/\\|+*=<>~^`$%&@-]/g, ' ').split(/\s+/).filter(Boolean);
  // Todo en mayúsculas ("EN RACHA") → #EnRacha; las siglas sueltas en un texto normal quedan (YPF, AFA).
  const shouting = raw === raw.toUpperCase() && words.length > 1;
  const tag = words.map((w) => (w === w.toUpperCase() && (shouting || w.length > 3) ? w[0] + w.slice(1).toLowerCase() : w[0].toUpperCase() + w.slice(1))).join('');
  return tag.length >= 3 && tag.length <= 30 && /\p{L}/u.test(tag) ? `#${tag}` : null;
}

const uniq = <T,>(xs: (T | null | undefined)[]) => [...new Set(xs.filter((x): x is T => x != null))];

/** Corta un texto en el último espacio antes de n letras y le agrega "…". */
function clip(text: string, n: number): string {
  const t = text.trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, Math.max(0, n - 1));
  const sp = cut.lastIndexOf(' ');
  return `${(sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/** Oraciones de un texto (para el resumen en viñetas). */
function sentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?…])\s+(?=[A-ZÁÉÍÓÚÑ¿¡"“0-9])/).map((s) => s.trim()).filter((s) => s.length > 25);
}

/**
 * Un título TODO EN MAYÚSCULAS pasado a mayúsculas normales para los textos de charla. Los nombres propios se
 * recuperan de la bajada, la nota, los temas y el lugar: una palabra que ahí aparece con mayúscula en medio de
 * una oración ("de Trelew", "la Policía del Chubut") la lleva también acá.
 */
export function softTitle(title: string, context: string, names: string[] = []): string {
  const letters = title.replace(/[^\p{L}]/gu, '');
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length;
  if (letters.length < 8 || upper / letters.length < 0.75) return title;
  const proper = new Set<string>();
  // Temas y lugar: son nombres (Boca, River, Comodoro Rivadavia).
  for (const n of names) for (const w of n.match(/[\p{L}\p{N}]+/gu) ?? []) if (/^\p{Lu}/u.test(w)) proper.add(w.toLowerCase());
  for (const sentence of context.split(/(?<=[.!?…:])\s+|\n+/)) {
    const words = sentence.match(/[\p{L}\p{N}]+/gu) ?? [];
    words.forEach((w, i) => { if (i > 0 && /^\p{Lu}/u.test(w) && w !== w.toUpperCase()) proper.add(w.toLowerCase()); });
    words.forEach((w) => { if (w.length >= 2 && w === w.toUpperCase() && /\p{Lu}{2}/u.test(w) && w.length <= 5) proper.add(`=${w}`); }); // siglas: YPF, AFA
  }
  let first = true;
  return title.toLowerCase().replace(/[\p{L}\p{N}]+/gu, (w) => {
    const orig = w.toUpperCase();
    let out = w;
    if (proper.has(`=${orig}`)) out = orig;
    else if (proper.has(w) || first) out = w[0].toUpperCase() + w.slice(1);
    first = false;
    return out;
  }).replace(/([.!?¿¡]\s+)(\p{Ll})/gu, (_, sep, c) => sep + c.toUpperCase());
}

/** Largo como lo cuenta X: cada link vale 23 y los emojis 2. */
export function xLength(text: string): number {
  let n = 0;
  for (const part of text.split(/(https?:\/\/\S+)/)) {
    if (/^https?:\/\//.test(part)) { n += 23; continue; }
    for (const ch of part) n += /\p{Extended_Pictographic}/u.test(ch) ? 2 : 1;
  }
  return n;
}

/** Arma el texto con lo que entra: prueba las partes opcionales y saca las que hacen pasar el límite. */
function fit(parts: (string | null)[], limit: number, measure: (s: string) => number = (s) => [...s].length): string {
  const join = (p: (string | null)[]) => p.filter((x) => x).join('').replace(/\n{3,}/g, '\n\n').trim();
  let cur = [...parts];
  while (measure(join(cur)) > limit) {
    const i = cur.findLastIndex((x) => x && x.startsWith('\u0000'));
    if (i < 0) break;
    cur.splice(i, 1);
  }
  return join(cur.map((x) => (x ? x.replace(/^\u0000/, '') : x)));
}
/** Marca una parte como opcional (se saca si no entra). */
const opt = (s: string | null | false) => (s ? `\u0000${s}` : null);

export function socialCopy(i: CopyInput): NetworkCopy[] {
  const title = i.title.trim();
  const dek = i.dek.trim();
  // Para los textos de charla, el título sin gritar (si venía todo en mayúsculas).
  const soft = softTitle(title, `${dek}\n${i.body.slice(0, 3000)}`, [...i.tags, i.place ?? '']);
  const copete = i.copete.trim();
  const breaking = BREAKING.test(copete);
  const e = breaking ? '🔴' : emojiFor(`${i.section} ${title} ${dek}`);
  const head = copete ? `${copete.toUpperCase()} | ${title}` : title;
  // Lo que agrega la nota además de la bajada: sus primeras oraciones.
  const fromBody = sentences(i.body).filter((s) => !dek.includes(s.slice(0, 40))).slice(0, 4);
  const points = [...sentences(dek), ...fromBody].slice(0, 3).map((s) => clip(s, 150));
  const extra = clip(fromBody.slice(0, 2).join(' '), 380);
  const domain = i.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');
  const brand = hashtag(i.siteName.replace(/[!¡]/g, ''));
  const tagsH = i.tags.map(hashtag);
  const placeH = i.place ? hashtag(i.place) : null;
  const sectionH = hashtag(i.section);
  // El hashtag del portal va siempre (al final); los demás, por importancia: lugar, temas, sección.
  const tags = (n: number, more: (string | null)[] = []) => uniq([...uniq([placeH, ...tagsH, sectionH, ...more]).filter((t) => t !== brand).slice(0, n - 1), brand]).join(' ');
  const ig = i.instagram ? `@${i.instagram.replace(/^@/, '')}` : '';
  const notLive = i.live ? '' : ' La nota todavía no está publicada: el link va a funcionar cuando se publique.';

  return [
    {
      id: 'instagram',
      name: 'Instagram',
      limit: 2200,
      tip: 'Los links no se pueden tocar en las publicaciones: mandá a la bio. Antes del "más" se ven unas 125 letras: el título va primero. Usá de 3 a 5 hashtags.',
      variants: [
        { name: 'Informativo', text: fit([`${e} ${head}`, dek && `\n\n${dek}`, opt(extra && `\n\n${extra}`), `\n\n📲 Nota completa en el link de la bio${ig ? ` (${ig})` : ''}.`, `\n\n${tags(5)}`], 2200) },
        { name: 'Puntos clave', text: fit([breaking ? `🔴 ${copete.toUpperCase()}\n` : '', `${breaking ? title : head}`, points.length ? `\n\nLo que tenés que saber 👇\n${points.map((p) => `▪️ ${p}`).join('\n')}` : dek && `\n\n${dek}`, `\n\n🔗 Link en la bio · ${domain}`, `\n\n${tags(5)}`], 2200) },
        { name: 'Conversación', text: fit([`${soft} ${e}`, dek && `\n\n${dek}`, `\n\n¿Qué opinás? Te leemos en los comentarios 👇`, `\n\n${tags(3)}`], 2200) },
      ],
    },
    {
      id: 'facebook',
      name: 'Facebook',
      limit: 2000,
      tip: `Funciona mejor corto, con el link al final (arma la vista previa con la foto) y una pregunta para que comenten. Uno o dos hashtags como mucho.${notLive}`,
      variants: [
        { name: 'Con link', text: fit([`${e} ${head}`, dek && `\n\n${dek}`, `\n\n👉 Leé la nota completa: ${i.url}`], 2000) },
        { name: 'Pregunta', text: fit([soft, dek && `\n\n${dek}`, `\n\n¿Vos qué opinás? 👇`, `\n\n${i.url}`, opt(`\n\n${tags(2)}`)], 2000) },
        { name: 'Breve', text: `${e} ${head} ➜ ${i.url}` },
      ],
    },
    {
      id: 'x',
      name: 'X (Twitter)',
      limit: 280,
      linkWeight: 23,
      tip: `Hasta 280 caracteres; el link cuenta como 23 y arma la tarjeta con la foto. Uno o dos hashtags.${notLive}`,
      variants: [
        { name: 'Titular', text: fit([`${e} ${head}`, `\n\n${i.url}`, opt(`\n\n${tags(2)}`)], 280, xLength) },
        { name: 'Con contexto', text: (() => {
          const base = `${head}\n\n\n\n${i.url}`;
          const room = 280 - xLength(base) - 1;
          return room > 30 && dek ? `${head}\n\n${clip(dek, room)}\n\n${i.url}` : `${head}\n\n${i.url}`;
        })() },
        { name: breaking ? 'Último momento' : 'Corto', text: fit([breaking ? `🔴 ${copete.toUpperCase()}: ${title}` : `${title}`, ` ${i.url}`, opt(placeH && ` ${placeH}`)], 280, xLength) },
      ],
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp',
      limit: 1000,
      tip: `Para el canal, los estados o grupos. *Entre asteriscos* sale en negrita. El link al final arma la vista previa con la foto.${notLive}`,
      variants: [
        { name: 'Canal', text: fit([`${e} *${head}*`, dek && `\n\n${dek}`, `\n\n👉 ${i.url}`], 1000) },
        { name: breaking ? 'Último momento' : 'Destacado', text: breaking ? `🔴 *${copete.toUpperCase()}*\n\n*${title}*\n\n${i.url}` : `📌 *${title}*\n\n${dek ? `${clip(dek, 220)}\n\n` : ''}Más en 👉 ${i.url}` },
        { name: 'Resumen', text: fit([`*${title}*`, points.length ? `\n\n${points.map((p) => `▪️ ${p}`).join('\n')}` : dek && `\n\n${dek}`, `\n\n👉 ${i.url}`], 1000) },
      ],
    },
    {
      id: 'threads',
      name: 'Threads',
      limit: 500,
      tip: `Tono de charla, hasta 500 caracteres y un solo tema (#). El link arma la vista previa.${notLive}`,
      variants: [
        { name: 'Conversación', text: fit([soft, opt(dek && `\n\n${dek}`), `\n\n${i.url}`, opt(placeH ? `\n\n${placeH}` : sectionH && `\n\n${sectionH}`)], 500) },
        { name: 'Pregunta', text: fit([`${soft.replace(/[.!?…]+$/, '')}. ¿Qué piensan? 👇`, `\n\n${i.url}`], 500) },
      ],
    },
    {
      id: 'tiktok',
      name: 'TikTok / Reels',
      limit: 2200,
      tip: 'Para el video: un gancho corto arriba y de 3 a 5 hashtags. El link no se puede tocar: nombrá el portal.',
      variants: [
        { name: 'Gancho', text: `${e} ${breaking ? `${copete.toUpperCase()}: ` : ''}${title}\n\nTe lo contamos en el video 👀 Más en ${domain}\n\n${tags(4, ['#Noticias'])}` },
        { name: 'Pregunta', text: `${soft.replace(/[.!?…]+$/, '')}. ¿Qué opinás? 👇\n\n${tags(4, ['#Noticias'])}` },
      ],
    },
  ];
}
