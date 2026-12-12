// Tipos mínimos de opentype.js (solo lo que usa src/lib/cardtext.ts).
declare module 'opentype.js' {
  interface Path { toPathData(decimals?: number): string }
  interface Font {
    getPath(text: string, x: number, y: number, fontSize: number, options?: { kerning?: boolean }): Path;
    getAdvanceWidth(text: string, fontSize: number, options?: { kerning?: boolean }): number;
  }
  const opentype: { parse(buffer: ArrayBuffer): Font };
  export default opentype;
}
