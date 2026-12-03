/**
 * O'zMSt 270:2024, 3-algoritm (7-bo'lim): 64 bitli blok, 256 bitli kalit, 32 sikl.
 *
 * Rejimlar:
 *  - oddiy almashtirish (7.3) — encryptBlock / decryptBlock (standart bo'yicha faqat kalitlar uchun, 7.3.2.6);
 *  - gammalash (7.4) — gamma();
 *  - teskari aloqali gammalash (7.5) — cfbEncrypt / cfbDecrypt;
 *  - imitoqo'shilma (7.6) — imito().
 *
 * Bit/bayt kelishuvi (7.2.4, 7.3.1.1, 7.3.1.5):
 *  - kalit W1..W256: X_i = (W_{32i+32} … W_{32i+1}), W1 — X0 ning 1-razryadi (eng kichik bit).
 *    Baytlarda: X_i = little-endian uint32(key[4i..4i+3]).
 *  - blok T = (a1..a32, b1..b32): N1 = (a32..a1), N2 = (b32..b1).
 *    Baytlarda: N1 = LE32(block[0..3]), N2 = LE32(block[4..7]).
 *  - natija Tsh = (a1(32)..a32(32), b1(32)..b32(32)) => block[0..3] = LE32(N1), block[4..7] = LE32(N2).
 *  Bu kelishuv O'zMSt 285:2024 C ilovasidagi oraliq qiymatlar (K1..K4 -> s1..s4) bilan tekshirilgan.
 */
import { type Bytes, readU32LE, writeU32LE } from './bytes';

/** O'rniga qo'yish bloki: 8 ta uzel, har biri 16 ta 4 bitli qiymat. sbox[j][i] = π_{j+1}(i) */
export type SBox = readonly (readonly number[])[];

/** C1 = N6 registri (7.1): 25-, 17-, 9-, 3-razryadlar = 1 */
export const C1 = 0x01010104;
/** C2 = N5 registri (7.1): 25-, 17-, 9-, 1-razryadlar = 1 */
export const C2 = 0x01010101;

/** 2^32 modul bo'yicha qo'shish (⊞) */
const add32 = (a: number, b: number) => (a + b) >>> 0;
/** (2^32 − 1) modul bo'yicha qo'shish (⊞'), 7.1-band qoidasi */
const add32m1 = (a: number, b: number) => {
  const s = a + b;
  return s >= 0x100000000 ? (s - 0x100000000 + 1) >>> 0 : s >>> 0;
};

export function validateSBox(sbox: SBox): void {
  if (sbox.length !== 8) throw new Error('S-blok 8 ta uzeldan iborat bo‘lishi kerak');
  for (const row of sbox) {
    if (row.length !== 16) throw new Error('Har bir uzel 16 ta qiymatdan iborat bo‘lishi kerak');
    const seen = new Set(row);
    if (seen.size !== 16 || row.some((v) => !Number.isInteger(v) || v < 0 || v > 15)) {
      throw new Error('Har bir uzel 0..15 ning o‘rin almashtirishi bo‘lishi kerak');
    }
  }
}

/** Sikl funksiyasi uchun tezlashtirilgan jadvallar: K bloki + 11 razryad chapga siklik surish */
function buildTables(sbox: SBox): Uint32Array[] {
  validateSBox(sbox);
  const t: Uint32Array[] = [];
  for (let byteIdx = 0; byteIdx < 4; byteIdx++) {
    const lo = sbox[2 * byteIdx];
    const hi = sbox[2 * byteIdx + 1];
    const tab = new Uint32Array(256);
    for (let b = 0; b < 256; b++) {
      const v = ((hi[b >>> 4] << 4) | lo[b & 15]) << (8 * byteIdx);
      tab[b] = ((v << 11) | (v >>> 21)) >>> 0; // R: 11 razryad katta tomonga siklik
    }
    t.push(tab);
  }
  return t;
}

export class Mst270Block64 {
  private readonly x: Uint32Array;
  private readonly t: Uint32Array[];

  constructor(key: Bytes, sbox: SBox) {
    if (key.length !== 32) throw new Error('O‘zMSt 270 (3-algoritm) kaliti 256 bit (32 bayt) bo‘lishi kerak');
    this.x = new Uint32Array(8);
    for (let i = 0; i < 8; i++) this.x[i] = readU32LE(key, 4 * i);
    this.t = buildTables(sbox);
  }

  /** f(a, X) = R(K(a ⊞ X)) */
  private f(a: number, k: number): number {
    const s = (a + k) >>> 0;
    const t = this.t;
    return (t[0][s & 0xff] | t[1][(s >>> 8) & 0xff] | t[2][(s >>> 16) & 0xff] | t[3][s >>> 24]) >>> 0;
  }

  /** 32 sikl: shifrlash tartibi X0..X7 ×3, X7..X0 (7.3.1.3) */
  encryptWords(n1: number, n2: number): [number, number] {
    let a = n1 >>> 0;
    let b = n2 >>> 0;
    const x = this.x;
    for (let j = 0; j < 24; j++) {
      const na = (this.f(a, x[j & 7]) ^ b) >>> 0;
      b = a;
      a = na;
    }
    for (let j = 7; j >= 1; j--) {
      const na = (this.f(a, x[j]) ^ b) >>> 0;
      b = a;
      a = na;
    }
    // 32-sikl: natija N2 ga yoziladi, N1 o'zgarmaydi (7.3.1.4)
    b = (this.f(a, x[0]) ^ b) >>> 0;
    return [a, b];
  }

  /** 32 sikl: dastlabki matnga o'girish tartibi X0..X7, X7..X0 ×3 (7.3.2.2) */
  decryptWords(n1: number, n2: number): [number, number] {
    let a = n1 >>> 0;
    let b = n2 >>> 0;
    const x = this.x;
    for (let j = 0; j < 8; j++) {
      const na = (this.f(a, x[j]) ^ b) >>> 0;
      b = a;
      a = na;
    }
    for (let r = 0; r < 3; r++) {
      for (let j = 7; j >= 0; j--) {
        if (r === 2 && j === 0) break;
        const na = (this.f(a, x[j]) ^ b) >>> 0;
        b = a;
        a = na;
      }
    }
    b = (this.f(a, x[0]) ^ b) >>> 0;
    return [a, b];
  }

  /** Imitoqo'shilma uchun: shifrlashning dastlabki 16 sikli (7.6.3), surishsiz */
  private mac16(n1: number, n2: number): [number, number] {
    let a = n1 >>> 0;
    let b = n2 >>> 0;
    for (let j = 0; j < 16; j++) {
      const na = (this.f(a, this.x[j & 7]) ^ b) >>> 0;
      b = a;
      a = na;
    }
    return [a, b];
  }

  // ----- Oddiy almashtirish rejimi (7.3) -----

  encryptBlock(block: Bytes): Bytes {
    if (block.length !== 8) throw new Error('Blok 64 bit (8 bayt) bo‘lishi kerak');
    const [a, b] = this.encryptWords(readU32LE(block, 0), readU32LE(block, 4));
    const out = new Uint8Array(8);
    writeU32LE(out, 0, a);
    writeU32LE(out, 4, b);
    return out;
  }

  decryptBlock(block: Bytes): Bytes {
    if (block.length !== 8) throw new Error('Blok 64 bit (8 bayt) bo‘lishi kerak');
    const [a, b] = this.decryptWords(readU32LE(block, 0), readU32LE(block, 4));
    const out = new Uint8Array(8);
    writeU32LE(out, 0, a);
    writeU32LE(out, 4, b);
    return out;
  }

  /** Oddiy almashtirish: uzunlik 8 ga karrali bo'lishi shart (kalitlarni shifrlash uchun, 7.2.7) */
  ecbEncrypt(data: Bytes): Bytes {
    if (data.length % 8 !== 0) throw new Error('Oddiy almashtirish rejimida uzunlik 8 baytga karrali bo‘lishi kerak');
    const out = new Uint8Array(data.length);
    for (let o = 0; o < data.length; o += 8) out.set(this.encryptBlock(data.subarray(o, o + 8)), o);
    return out;
  }

  ecbDecrypt(data: Bytes): Bytes {
    if (data.length % 8 !== 0) throw new Error('Oddiy almashtirish rejimida uzunlik 8 baytga karrali bo‘lishi kerak');
    const out = new Uint8Array(data.length);
    for (let o = 0; o < data.length; o += 8) out.set(this.decryptBlock(data.subarray(o, o + 8)), o);
    return out;
  }

  // ----- Gammalash rejimi (7.4): shifrlash va dastlabki matnga o'girish bir xil -----

  gamma(sync: Bytes, data: Bytes): Bytes {
    if (sync.length !== 8) throw new Error('Sinxrojo‘natma 64 bit (8 bayt) bo‘lishi kerak');
    // A(S) = (Y0, Z0): N3 <- N1, N4 <- N2
    let [y, z] = this.encryptWords(readU32LE(sync, 0), readU32LE(sync, 4));
    const out = new Uint8Array(data.length);
    const g = new Uint8Array(8);
    for (let o = 0; o < data.length; o += 8) {
      y = add32(y, C2); // N3 ⊞ C2
      z = add32m1(z, C1); // N4 ⊞' C1
      const [ga, gb] = this.encryptWords(y, z);
      writeU32LE(g, 0, ga);
      writeU32LE(g, 4, gb);
      const n = Math.min(8, data.length - o); // oxirgi to'liq bo'lmagan blokda ortiqcha gamma tashlanadi
      for (let i = 0; i < n; i++) out[o + i] = data[o + i] ^ g[i];
    }
    g.fill(0);
    return out;
  }

  // ----- Teskari aloqali gammalash (7.5) -----

  cfbEncrypt(sync: Bytes, data: Bytes): Bytes {
    if (sync.length !== 8) throw new Error('Sinxrojo‘natma 64 bit (8 bayt) bo‘lishi kerak');
    const out = new Uint8Array(data.length);
    let fb = Uint8Array.from(sync);
    for (let o = 0; o < data.length; o += 8) {
      const g = this.encryptBlock(fb);
      const n = Math.min(8, data.length - o);
      for (let i = 0; i < n; i++) out[o + i] = data[o + i] ^ g[i];
      fb = out.slice(o, o + 8);
    }
    return out;
  }

  cfbDecrypt(sync: Bytes, data: Bytes): Bytes {
    if (sync.length !== 8) throw new Error('Sinxrojo‘natma 64 bit (8 bayt) bo‘lishi kerak');
    const out = new Uint8Array(data.length);
    let fb = Uint8Array.from(sync);
    for (let o = 0; o < data.length; o += 8) {
      const g = this.encryptBlock(fb);
      const n = Math.min(8, data.length - o);
      for (let i = 0; i < n; i++) out[o + i] = data[o + i] ^ g[i];
      fb = data.slice(o, o + 8);
    }
    return out;
  }

  // ----- Imitoqo'shilma (7.6) -----

  /**
   * I_l: l bit (1..32). Standart M ≥ 2 blokni talab qiladi: ma'lumot 8 baytdan qisqa yoki teng bo'lsa,
   * nollardan iborat ikkinchi blok qo'shiladi (oxirgi blok nollar bilan to'ldiriladi — 7.6.3).
   * Natija: N1 ning eng katta l razryadi [a_{32-l+1} .. a_32], l/8 bayt (l 8 ga karrali bo'lishi kerak).
   */
  imito(data: Bytes, lBits = 32): Bytes {
    if (lBits < 8 || lBits > 32 || lBits % 8 !== 0) throw new Error('Imitoqo‘shilma uzunligi 8, 16, 24 yoki 32 bit');
    const blocks = Math.max(2, Math.ceil(data.length / 8));
    const buf = new Uint8Array(blocks * 8);
    buf.set(data);
    let a = 0;
    let b = 0;
    for (let i = 0; i < blocks; i++) {
      a = (a ^ readU32LE(buf, 8 * i)) >>> 0;
      b = (b ^ readU32LE(buf, 8 * i + 4)) >>> 0;
      [a, b] = this.mac16(a, b);
    }
    const full = new Uint8Array(4);
    writeU32LE(full, 0, a);
    // N1 ning eng katta l biti: LE baytlarda oxirgi l/8 bayt
    return full.slice(4 - lBits / 8);
  }

  wipe(): void {
    this.x.fill(0);
  }
}

/**
 * Kalitni o'rash (7.2.7, 7.3.2.6): CEK oddiy almashtirish rejimida KEK bilan shifrlanadi,
 * yaxlitlik — ochiq CEK bo'yicha 32 bitli imitoqo'shilma. Natija: E_KEK(CEK) ‖ I32 (CEK + 4 bayt).
 */
export function wrapKey(kek: Bytes, sbox: SBox, cek: Bytes): Bytes {
  const c = new Mst270Block64(kek, sbox);
  const out = new Uint8Array(cek.length + 4);
  out.set(c.ecbEncrypt(cek));
  out.set(c.imito(cek, 32), cek.length);
  c.wipe();
  return out;
}

/** O'ralgan kalitni ochish; imitoqo'shilma mos kelmasa null */
export function unwrapKey(kek: Bytes, sbox: SBox, wrapped: Bytes): Bytes | null {
  if (wrapped.length < 12 || (wrapped.length - 4) % 8 !== 0) return null;
  const c = new Mst270Block64(kek, sbox);
  const cek = c.ecbDecrypt(wrapped.subarray(0, wrapped.length - 4));
  const mac = c.imito(cek, 32);
  c.wipe();
  let d = 0;
  for (let i = 0; i < 4; i++) d |= mac[i] ^ wrapped[wrapped.length - 4 + i];
  if (d !== 0) {
    cek.fill(0);
    return null;
  }
  return cek;
}
