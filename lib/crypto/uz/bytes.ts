/**
 * Bayt, so'z va katta son yordamchilari (milliy kriptografik algoritmlar uchun).
 *
 * Bayt tartibi kelishuvi (docs/kriptografiya/README.md, «Bitlar va baytlar» bo'limi):
 *  - O'zMSt 285/270 (3-algoritm) so'zlari raqamlanishi o'ngdan chapga: 1-simvol — eng kichik bit.
 *    Shuning uchun V_n so'zi baytlarda LITTLE-ENDIAN saqlanadi: bytes[0] — eng kichik 8 bit.
 *  - Standart misollarida so'zlar «katta razryad chapda» (MSB-first) hex ko'rinishida yozilgan:
 *    wordHexToLe / leToWordHex shu ikki ko'rinish orasida o'giradi.
 */

export type Bytes = Uint8Array;

export function hexToBytes(hex: string): Bytes {
  const h = hex.replace(/\s+/g, '').toLowerCase();
  if (h.length % 2 !== 0 || /[^0-9a-f]/.test(h)) throw new Error(`Noto'g'ri hex: ${hex.slice(0, 40)}`);
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}

export function bytesToHex(b: Bytes): string {
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

/** Standartdagi so'z yozuvi (MSB chapda) -> little-endian baytlar */
export function wordHexToLe(hex: string): Bytes {
  return hexToBytes(hex).reverse();
}

/** Little-endian baytlar -> standartdagi so'z yozuvi (MSB chapda, katta harf) */
export function leToWordHex(b: Bytes): string {
  return bytesToHex(Uint8Array.from(b).reverse()).toUpperCase();
}

export function concatBytes(...parts: Bytes[]): Bytes {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function xorBytes(a: Bytes, b: Bytes): Bytes {
  if (a.length !== b.length) throw new Error('xorBytes: uzunliklar teng emas');
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] ^ b[i];
  return out;
}

/** Vaqt bo'yicha teng taqqoslash (MAC/teglar uchun) */
export function equalBytes(a: Bytes, b: Bytes): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export function utf8(s: string): Bytes {
  return new TextEncoder().encode(s);
}

export function readU32LE(b: Bytes, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

export function writeU32LE(b: Bytes, o: number, v: number): void {
  b[o] = v & 0xff;
  b[o + 1] = (v >>> 8) & 0xff;
  b[o + 2] = (v >>> 16) & 0xff;
  b[o + 3] = (v >>> 24) & 0xff;
}

export function writeU32BE(b: Bytes, o: number, v: number): void {
  b[o] = (v >>> 24) & 0xff;
  b[o + 1] = (v >>> 16) & 0xff;
  b[o + 2] = (v >>> 8) & 0xff;
  b[o + 3] = v & 0xff;
}

export function readU32BE(b: Bytes, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

/** 64 bitli butun sonni 8 bayt big-endian (protokol sarlavhalari uchun) */
export function u64BE(n: number | bigint): Bytes {
  let v = BigInt(n);
  const out = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    out[i] = Number(v & BigInt(0xff));
    v >>= BigInt(8);
  }
  return out;
}

// ---------- Katta sonlar ----------

export function bytesToBigBE(b: Bytes): bigint {
  return b.length ? BigInt('0x' + bytesToHex(b)) : BigInt(0);
}

export function bytesToBigLE(b: Bytes): bigint {
  return bytesToBigBE(Uint8Array.from(b).reverse());
}

export function bigToBytesBE(n: bigint, len: number): Bytes {
  if (n < BigInt(0)) throw new Error('Manfiy son');
  const hex = n.toString(16).padStart(len * 2, '0');
  if (hex.length > len * 2) throw new Error(`Son ${len} baytga sig'maydi`);
  return hexToBytes(hex);
}

export function bigToBytesLE(n: bigint, len: number): Bytes {
  return bigToBytesBE(n, len).reverse();
}

export function bigFromHex(hex: string): bigint {
  return BigInt('0x' + hex.replace(/\s+/g, ''));
}

// ---------- Tasodifiy baytlar ----------

/** Kriptografik tasodifiy baytlar (brauzer va Node 20+ da globalThis.crypto) */
export function randomBytes(n: number): Bytes {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) throw new Error('Kriptografik tasodifiy sonlar generatori mavjud emas');
  const out = new Uint8Array(n);
  for (let o = 0; o < n; o += 65536) c.getRandomValues(out.subarray(o, Math.min(n, o + 65536)));
  return out;
}

/** Xotiradan maxfiy qiymatni o'chirish (imkon qadar) */
export function wipe(...arrs: (Bytes | Uint32Array | undefined)[]): void {
  for (const a of arrs) a?.fill(0);
}
