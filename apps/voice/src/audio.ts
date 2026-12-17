/** Conversões entre o áudio da telefonia (G.711 µ-law, 8 kHz) e PCM16. */
export function ulawDecode(byte: number) {
  const u = ~byte & 0xff;
  const t = (((u & 0x0f) << 3) + 0x84) << ((u & 0x70) >> 4);
  return u & 0x80 ? 0x84 - t : t - 0x84;
}
export function ulawEncode(sample: number) {
  const sign = sample < 0 ? 0x80 : 0;
  const v = Math.min(Math.abs(sample), 32635) + 0x84;
  let exponent = 7;
  for (let mask = 0x4000; !(v & mask) && exponent > 0; mask >>= 1) exponent--;
  return ~(sign | (exponent << 4) | ((v >> (exponent + 3)) & 0x0f)) & 0xff;
}
export function ulawToPcm8(base64: string) {
  const src = Buffer.from(base64, "base64"), out = Buffer.alloc(src.length * 2);
  src.forEach((b, i) => out.writeInt16LE(ulawDecode(b), i * 2));
  return out.toString("base64");
}
/** PCM 24 kHz → µ-law 8 kHz, com média de cada 3 amostras como filtro simples. */
export function pcm24ToUlaw8(base64: string, rest: { bytes: Buffer }) {
  const src = Buffer.concat([rest.bytes, Buffer.from(base64, "base64")]);
  const n = Math.floor(src.length / 6), out = Buffer.alloc(n);
  for (let i = 0; i < n; i++)
    out[i] = ulawEncode(Math.round((src.readInt16LE(i * 6) + src.readInt16LE(i * 6 + 2) + src.readInt16LE(i * 6 + 4)) / 3));
  rest.bytes = src.subarray(n * 6);
  return out.toString("base64");
}
/** Volume (RMS) de um bloco de áudio do interlocutor. */
export function loudness(base64: string, ulaw: boolean) {
  const b = Buffer.from(base64, "base64");
  const n = ulaw ? b.length : b.length >> 1;
  let sum = 0;
  for (let i = 0; i < n; i++) { const s = ulaw ? ulawDecode(b[i]) : b.readInt16LE(i * 2); sum += s * s; }
  return Math.sqrt(sum / (n || 1));
}
/** PCM 24 kHz → 16 kHz, a taxa nativa de entrada da Gemini. */
export function pcm24To16(base64: string) {
  const src = Buffer.from(base64, "base64");
  const n = Math.floor(src.length / 2), out = Buffer.alloc(Math.floor((n * 2) / 3) * 2);
  for (let i = 0; i < out.length / 2; i++) {
    const pos = i * 1.5, j = Math.floor(pos), f = pos - j;
    out.writeInt16LE(Math.round(src.readInt16LE(j * 2) * (1 - f) + src.readInt16LE(Math.min(j + 1, n - 1) * 2) * f), i * 2);
  }
  return out.toString("base64");
}
