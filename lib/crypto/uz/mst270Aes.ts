/**
 * O'zMSt 270:2024, 2-algoritm (6-bo'lim): 128 bitli blok, 128/192/256 bitli kalit (Nk = 4/6/8, Nr = 10/12/14).
 * Ishlash rejimlari 6.5.5-bandga ko'ra NIST SP 800-38 seriyasi bo'yicha: bu yerda GCM (SP 800-38D).
 *
 * Bayt kelishuvi (6.3): kirish baytlari in0..in15 holat massiviga ustunlar bo'yicha: s[r, c] = in[r + 4c].
 * Bayt — GF(2^8) elementi, b7 katta bit; modul m(x) = x^8 + x^4 + x^3 + x + 1 (0x11B).
 * S-blok jadvalga yozib qo'yilmagan — 6.4.1 dagi ta'rif (teskari element + affin o'zgartirish) bo'yicha hisoblanadi.
 */
import { type Bytes, equalBytes, readU32BE, wipe, writeU32BE } from './bytes';

function xtime(b: number): number {
  return ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff;
}
function gmul(a: number, b: number): number {
  let r = 0;
  for (; b; b >>= 1) {
    if (b & 1) r ^= a;
    a = xtime(a);
  }
  return r;
}

const SBOX = new Uint8Array(256);
const INV_SBOX = new Uint8Array(256);
(() => {
  for (let x = 0; x < 256; x++) {
    // GF(2^8) da teskari element: x^254
    let inv = 0;
    if (x) {
      let p = 1;
      for (let i = 0; i < 254; i++) p = gmul(p, x);
      inv = p;
    }
    // affin o'zgartirish: b'_i = b_i ⊕ b_{i+4} ⊕ b_{i+5} ⊕ b_{i+6} ⊕ b_{i+7} ⊕ c_i, c = 0x63
    let s = inv;
    for (let k = 1; k <= 4; k++) s ^= ((inv << k) | (inv >>> (8 - k))) & 0xff;
    s ^= 0x63;
    SBOX[x] = s;
    INV_SBOX[s] = x;
  }
})();
export const AES_SBOX: Readonly<Uint8Array> = SBOX;

/** T-jadvallar: TE0[x] = [2·S(x), S(x), S(x), 3·S(x)] (MixColumns ustuni), TE1..TE3 — 8 bitga siklik surilgani */
const TE0 = new Uint32Array(256);
const TE1 = new Uint32Array(256);
const TE2 = new Uint32Array(256);
const TE3 = new Uint32Array(256);
for (let x = 0; x < 256; x++) {
  const s = SBOX[x];
  const s2 = xtime(s);
  const v = ((s2 << 24) | (s << 16) | (s << 8) | (s2 ^ s)) >>> 0;
  TE0[x] = v;
  TE1[x] = ((v >>> 8) | (v << 24)) >>> 0;
  TE2[x] = ((v >>> 16) | (v << 16)) >>> 0;
  TE3[x] = ((v >>> 24) | (v << 8)) >>> 0;
}

/** Kalitni kengaytirish (6.4.6): w[0..4(Nr+1)−1], so'zlar big-endian (w = [a0,a1,a2,a3], a0 katta bayt) */
export function expandKey(key: Bytes): Uint32Array {
  const nk = key.length / 4;
  if (![4, 6, 8].includes(nk)) throw new Error('AES kaliti 128, 192 yoki 256 bit bo‘lishi kerak');
  const nr = nk + 6;
  const w = new Uint32Array(4 * (nr + 1));
  for (let i = 0; i < nk; i++) w[i] = readU32BE(key, 4 * i);
  let rcon = 1;
  const subWord = (x: number) =>
    ((SBOX[x >>> 24] << 24) | (SBOX[(x >>> 16) & 0xff] << 16) | (SBOX[(x >>> 8) & 0xff] << 8) | SBOX[x & 0xff]) >>> 0;
  for (let i = nk; i < w.length; i++) {
    let t = w[i - 1];
    if (i % nk === 0) {
      t = (subWord(((t << 8) | (t >>> 24)) >>> 0) ^ (rcon << 24)) >>> 0;
      rcon = xtime(rcon);
    } else if (nk > 6 && i % nk === 4) {
      t = subWord(t);
    }
    w[i] = (w[i - nk] ^ t) >>> 0;
  }
  return w;
}

export class Mst270Aes {
  private readonly w: Uint32Array;
  readonly rounds: number;

  constructor(key: Bytes) {
    this.w = expandKey(key);
    this.rounds = key.length / 4 + 6;
  }

  private addRoundKey(s: Uint8Array, round: number): void {
    for (let c = 0; c < 4; c++) {
      const k = this.w[4 * round + c];
      s[4 * c] ^= k >>> 24;
      s[4 * c + 1] ^= (k >>> 16) & 0xff;
      s[4 * c + 2] ^= (k >>> 8) & 0xff;
      s[4 * c + 3] ^= k & 0xff;
    }
  }

  /**
   * Tezkor shifrlash (T-jadvallar): holat ustunlari — big-endian 32 bitli so'zlar (s_c = s[0,c]‖s[1,c]‖s[2,c]‖s[3,c]).
   * SubBytes+ShiftRows+MixColumns bitta jadval qidiruviga birlashtirilgan; natija encryptBlockSpec bilan bir xil.
   */
  encryptWords(i0: number, i1: number, i2: number, i3: number, out: Uint32Array): void {
    const w = this.w;
    let s0 = (i0 ^ w[0]) >>> 0, s1 = (i1 ^ w[1]) >>> 0, s2 = (i2 ^ w[2]) >>> 0, s3 = (i3 ^ w[3]) >>> 0;
    let k = 4;
    for (let r = 1; r < this.rounds; r++, k += 4) {
      const t0 = TE0[s0 >>> 24] ^ TE1[(s1 >>> 16) & 255] ^ TE2[(s2 >>> 8) & 255] ^ TE3[s3 & 255] ^ w[k];
      const t1 = TE0[s1 >>> 24] ^ TE1[(s2 >>> 16) & 255] ^ TE2[(s3 >>> 8) & 255] ^ TE3[s0 & 255] ^ w[k + 1];
      const t2 = TE0[s2 >>> 24] ^ TE1[(s3 >>> 16) & 255] ^ TE2[(s0 >>> 8) & 255] ^ TE3[s1 & 255] ^ w[k + 2];
      const t3 = TE0[s3 >>> 24] ^ TE1[(s0 >>> 16) & 255] ^ TE2[(s1 >>> 8) & 255] ^ TE3[s2 & 255] ^ w[k + 3];
      s0 = t0; s1 = t1; s2 = t2; s3 = t3;
    }
    const S = SBOX;
    out[0] = ((S[s0 >>> 24] << 24) | (S[(s1 >>> 16) & 255] << 16) | (S[(s2 >>> 8) & 255] << 8) | S[s3 & 255]) ^ w[k];
    out[1] = ((S[s1 >>> 24] << 24) | (S[(s2 >>> 16) & 255] << 16) | (S[(s3 >>> 8) & 255] << 8) | S[s0 & 255]) ^ w[k + 1];
    out[2] = ((S[s2 >>> 24] << 24) | (S[(s3 >>> 16) & 255] << 16) | (S[(s0 >>> 8) & 255] << 8) | S[s1 & 255]) ^ w[k + 2];
    out[3] = ((S[s3 >>> 24] << 24) | (S[(s0 >>> 16) & 255] << 16) | (S[(s1 >>> 8) & 255] << 8) | S[s2 & 255]) ^ w[k + 3];
    out[0] >>>= 0; out[1] >>>= 0; out[2] >>>= 0; out[3] >>>= 0;
  }

  encryptBlock(input: Bytes): Bytes {
    if (input.length !== 16) throw new Error('AES bloki 128 bit (16 bayt) bo‘lishi kerak');
    const o = new Uint32Array(4);
    this.encryptWords(readU32BE(input, 0), readU32BE(input, 4), readU32BE(input, 8), readU32BE(input, 12), o);
    const out = new Uint8Array(16);
    for (let i = 0; i < 4; i++) writeU32BE(out, 4 * i, o[i]);
    return out;
  }

  /** Standart 6.4-bandidagi bosqichlar bo'yicha to'g'ridan-to'g'ri realizatsiya (tezkor yo'lni tekshirish uchun) */
  encryptBlockSpec(input: Bytes): Bytes {
    if (input.length !== 16) throw new Error('AES bloki 128 bit (16 bayt) bo‘lishi kerak');
    const s = Uint8Array.from(input); // s[r + 4c]
    this.addRoundKey(s, 0);
    const t = new Uint8Array(16);
    for (let round = 1; round <= this.rounds; round++) {
      // SubBytes + ShiftRows: s'[r, c] = S(s[r, (c + r) mod 4])
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) t[r + 4 * c] = SBOX[s[r + 4 * ((c + r) & 3)]];
      if (round !== this.rounds) {
        // MixColumns
        for (let c = 0; c < 4; c++) {
          const a0 = t[4 * c], a1 = t[4 * c + 1], a2 = t[4 * c + 2], a3 = t[4 * c + 3];
          s[4 * c] = xtime(a0) ^ xtime(a1) ^ a1 ^ a2 ^ a3;
          s[4 * c + 1] = a0 ^ xtime(a1) ^ xtime(a2) ^ a2 ^ a3;
          s[4 * c + 2] = a0 ^ a1 ^ xtime(a2) ^ xtime(a3) ^ a3;
          s[4 * c + 3] = xtime(a0) ^ a0 ^ a1 ^ a2 ^ xtime(a3);
        }
      } else s.set(t);
      this.addRoundKey(s, round);
    }
    t.fill(0);
    return s;
  }

  decryptBlock(input: Bytes): Bytes {
    if (input.length !== 16) throw new Error('AES bloki 128 bit (16 bayt) bo‘lishi kerak');
    const s = Uint8Array.from(input);
    const t = new Uint8Array(16);
    this.addRoundKey(s, this.rounds);
    for (let round = this.rounds - 1; round >= 0; round--) {
      // InvShiftRows + InvSubBytes: s'[r, (c + r) mod 4] = S⁻¹(s[r, c])
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) t[r + 4 * ((c + r) & 3)] = INV_SBOX[s[r + 4 * c]];
      s.set(t);
      this.addRoundKey(s, round);
      if (round !== 0) {
        // InvMixColumns: {0e,0b,0d,09}
        for (let c = 0; c < 4; c++) {
          const a0 = s[4 * c], a1 = s[4 * c + 1], a2 = s[4 * c + 2], a3 = s[4 * c + 3];
          s[4 * c] = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2, 13) ^ gmul(a3, 9);
          s[4 * c + 1] = gmul(a0, 9) ^ gmul(a1, 14) ^ gmul(a2, 11) ^ gmul(a3, 13);
          s[4 * c + 2] = gmul(a0, 13) ^ gmul(a1, 9) ^ gmul(a2, 14) ^ gmul(a3, 11);
          s[4 * c + 3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2, 9) ^ gmul(a3, 14);
        }
      }
    }
    t.fill(0);
    return s;
  }

  /** Kalit kengaytmasining so'zi (test uchun) */
  roundWord(i: number): number {
    return this.w[i];
  }

  wipe(): void {
    this.w.fill(0);
  }
}

// ---------------- GCM (NIST SP 800-38D) ----------------

/** GF(2^128) da ko'paytirish (SP 800-38D, 6.3, 1-algoritm). Bloklar 4 ta big-endian 32 bitli so'z. */
function gfMul(x: Uint32Array, y: Uint32Array, out: Uint32Array): void {
  let z0 = 0, z1 = 0, z2 = 0, z3 = 0;
  let v0 = y[0], v1 = y[1], v2 = y[2], v3 = y[3];
  for (let i = 0; i < 128; i++) {
    if ((x[i >>> 5] >>> (31 - (i & 31))) & 1) {
      z0 ^= v0; z1 ^= v1; z2 ^= v2; z3 ^= v3;
    }
    const lsb = v3 & 1;
    v3 = (v3 >>> 1) | (v2 << 31);
    v2 = (v2 >>> 1) | (v1 << 31);
    v1 = (v1 >>> 1) | (v0 << 31);
    v0 = v0 >>> 1;
    if (lsb) v0 ^= 0xe1000000; // R = 11100001 ‖ 0^120
  }
  out[0] = z0 >>> 0; out[1] = z1 >>> 0; out[2] = z2 >>> 0; out[3] = z3 >>> 0;
}

/** SP 800-38D 1-algoritmi — tezkor jadvalli ko'paytirishni tekshirish uchun etalon */
export function gfMulSpec(x: Bytes, y: Bytes): Bytes {
  const a = new Uint32Array(4);
  const b = new Uint32Array(4);
  for (let i = 0; i < 4; i++) {
    a[i] = readU32BE(x, 4 * i);
    b[i] = readU32BE(y, 4 * i);
  }
  gfMul(a, b, a);
  const out = new Uint8Array(16);
  for (let i = 0; i < 4; i++) writeU32BE(out, 4 * i, a[i]);
  return out;
}

/**
 * 8 bitga o'ngga surishda chiqib ketgan bayt b uchun qisqartma (yuqori so'zga XOR qilinadi):
 * b ni 8 marta 1 bitdan surib, har safar R = 0xE1 ‖ 0^120 qo'shish bilan hisoblanadi.
 */
const R8 = (() => {
  const r = new Uint32Array(256);
  for (let b = 0; b < 256; b++) {
    let lo = b; // faqat eng kichik bayt
    let hi = 0;
    for (let k = 0; k < 8; k++) {
      const lsb = lo & 1;
      lo >>>= 1;
      hi = (hi >>> 1) ^ (lsb ? 0xe1000000 : 0);
    }
    r[b] = hi >>> 0;
  }
  return r;
})();

/**
 * GHASH — Shoup usuli, 8 bitli jadval: T[i] = i·H (i — bayt, uning katta biti = x^0).
 * Y·H bayt-bayt (oxirgi baytdan) hisoblanadi. Natija gfMul (SP 800-38D 1-algoritmi) bilan bir xil — testda tekshiriladi.
 */
class Ghash {
  private readonly t0 = new Uint32Array(256);
  private readonly t1 = new Uint32Array(256);
  private readonly t2 = new Uint32Array(256);
  private readonly t3 = new Uint32Array(256);
  private y0 = 0;
  private y1 = 0;
  private y2 = 0;
  private y3 = 0;
  private readonly blk = new Uint8Array(16);

  constructor(hBytes: Bytes) {
    const { t0, t1, t2, t3 } = this;
    t0[128] = readU32BE(hBytes, 0);
    t1[128] = readU32BE(hBytes, 4);
    t2[128] = readU32BE(hBytes, 8);
    t3[128] = readU32BE(hBytes, 12);
    for (let i = 64; i > 0; i >>= 1) {
      // T[i] = T[2i]·x (o'ngga 1 bit surish + qisqartirish)
      const j = 2 * i;
      const lsb = t3[j] & 1;
      t3[i] = ((t3[j] >>> 1) | (t2[j] << 31)) >>> 0;
      t2[i] = ((t2[j] >>> 1) | (t1[j] << 31)) >>> 0;
      t1[i] = ((t1[j] >>> 1) | (t0[j] << 31)) >>> 0;
      t0[i] = ((t0[j] >>> 1) ^ (lsb ? 0xe1000000 : 0)) >>> 0;
    }
    for (let i = 2; i < 256; i <<= 1) {
      for (let j = 1; j < i; j++) {
        t0[i + j] = t0[i] ^ t0[j];
        t1[i + j] = t1[i] ^ t1[j];
        t2[i + j] = t2[i] ^ t2[j];
        t3[i + j] = t3[i] ^ t3[j];
      }
    }
  }

  /** Y := (Y ⊕ X)·H, X — 4 ta big-endian so'z */
  private mulBlock(x0: number, x1: number, x2: number, x3: number): void {
    const { t0, t1, t2, t3 } = this;
    const a0 = (this.y0 ^ x0) >>> 0, a1 = (this.y1 ^ x1) >>> 0, a2 = (this.y2 ^ x2) >>> 0, a3 = (this.y3 ^ x3) >>> 0;
    let b = a3 & 0xff; // oxirgi bayt
    let z0 = t0[b], z1 = t1[b], z2 = t2[b], z3 = t3[b];
    for (let n = 1; n < 16; n++) {
      const word = n < 4 ? a3 : n < 8 ? a2 : n < 12 ? a1 : a0;
      b = (word >>> (8 * (n & 3))) & 0xff;
      const rem = z3 & 0xff;
      z3 = ((z3 >>> 8) | (z2 << 24)) >>> 0;
      z2 = ((z2 >>> 8) | (z1 << 24)) >>> 0;
      z1 = ((z1 >>> 8) | (z0 << 24)) >>> 0;
      z0 = (z0 >>> 8) ^ R8[rem] ^ t0[b];
      z1 ^= t1[b];
      z2 ^= t2[b];
      z3 ^= t3[b];
    }
    this.y0 = z0 >>> 0;
    this.y1 = z1 >>> 0;
    this.y2 = z2 >>> 0;
    this.y3 = z3 >>> 0;
  }

  /** Ma'lumotni 16 baytli bloklarga bo'lib (oxirgisi nollar bilan to'ldiriladi) qo'shish */
  update(data: Bytes): void {
    let o = 0;
    for (; o + 16 <= data.length; o += 16) {
      this.mulBlock(readU32BE(data, o), readU32BE(data, o + 4), readU32BE(data, o + 8), readU32BE(data, o + 12));
    }
    if (o < data.length) {
      this.blk.fill(0);
      this.blk.set(data.subarray(o));
      this.mulBlock(readU32BE(this.blk, 0), readU32BE(this.blk, 4), readU32BE(this.blk, 8), readU32BE(this.blk, 12));
    }
  }

  digest(aadLen: number, ctLen: number): Bytes {
    const lens = new Uint8Array(16);
    const a = aadLen * 8;
    const c = ctLen * 8;
    writeU32BE(lens, 0, Math.floor(a / 0x100000000));
    writeU32BE(lens, 4, a >>> 0);
    writeU32BE(lens, 8, Math.floor(c / 0x100000000));
    writeU32BE(lens, 12, c >>> 0);
    this.update(lens);
    const out = new Uint8Array(16);
    writeU32BE(out, 0, this.y0);
    writeU32BE(out, 4, this.y1);
    writeU32BE(out, 8, this.y2);
    writeU32BE(out, 12, this.y3);
    for (const t of [this.t0, this.t1, this.t2, this.t3]) t.fill(0);
    this.y0 = this.y1 = this.y2 = this.y3 = 0;
    return out;
  }
}

function inc32(cb: Bytes): void {
  writeU32BE(cb, 12, (readU32BE(cb, 12) + 1) >>> 0);
}

/** GCTR (SP 800-38D 6.5): hisoblagich — 4 ta so'z, faqat oxirgisi (mod 2^32) oshiriladi */
function gctr(aes: Mst270Aes, icb: Bytes, data: Bytes): Bytes {
  const out = new Uint8Array(data.length);
  const c0 = readU32BE(icb, 0), c1 = readU32BE(icb, 4), c2 = readU32BE(icb, 8);
  let c3 = readU32BE(icb, 12);
  const ks = new Uint32Array(4);
  let o = 0;
  for (; o + 16 <= data.length; o += 16) {
    aes.encryptWords(c0, c1, c2, c3, ks);
    c3 = (c3 + 1) >>> 0;
    writeU32BE(out, o, readU32BE(data, o) ^ ks[0]);
    writeU32BE(out, o + 4, readU32BE(data, o + 4) ^ ks[1]);
    writeU32BE(out, o + 8, readU32BE(data, o + 8) ^ ks[2]);
    writeU32BE(out, o + 12, readU32BE(data, o + 12) ^ ks[3]);
  }
  if (o < data.length) {
    aes.encryptWords(c0, c1, c2, c3, ks);
    const kb = new Uint8Array(16);
    for (let i = 0; i < 4; i++) writeU32BE(kb, 4 * i, ks[i]);
    for (let i = 0; o + i < data.length; i++) out[o + i] = data[o + i] ^ kb[i];
    kb.fill(0);
  }
  ks.fill(0);
  return out;
}

export const GCM_TAG_LEN = 16;
export const GCM_IV_LEN = 12;

/** Ochiq matn uchun SP 800-38D cheklovi: 2^39 − 256 bit */
const MAX_PT = 2 ** 36 - 32;

export class Mst270Gcm {
  private readonly aes: Mst270Aes;
  private readonly hKey: Bytes;

  constructor(key: Bytes) {
    this.aes = new Mst270Aes(key);
    this.hKey = this.aes.encryptBlock(new Uint8Array(16)); // H = CIPH_K(0^128)
  }

  private j0(iv: Bytes): Bytes {
    if (iv.length === 0) throw new Error('GCM: IV bo‘sh bo‘lmasligi kerak');
    if (iv.length === 12) {
      const j = new Uint8Array(16);
      j.set(iv);
      j[15] = 1;
      return j;
    }
    const g = new Ghash(this.hKey);
    g.update(iv);
    return g.digest(0, iv.length);
  }

  /** Natija: shifrmatn ‖ teg (16 bayt) */
  seal(iv: Bytes, plaintext: Bytes, aad: Bytes = new Uint8Array(0)): Bytes {
    if (plaintext.length > MAX_PT) throw new Error('GCM: ochiq matn juda uzun');
    const j0 = this.j0(iv);
    const icb = Uint8Array.from(j0);
    inc32(icb);
    const ct = gctr(this.aes, icb, plaintext);
    const g = new Ghash(this.hKey);
    g.update(aad);
    g.update(ct);
    const s = g.digest(aad.length, ct.length);
    const tag = gctr(this.aes, j0, s);
    const out = new Uint8Array(ct.length + GCM_TAG_LEN);
    out.set(ct);
    out.set(tag, ct.length);
    return out;
  }

  /** Teg mos kelmasa null qaytaradi (ochiq matn chiqarilmaydi) */
  open(iv: Bytes, sealed: Bytes, aad: Bytes = new Uint8Array(0)): Bytes | null {
    if (sealed.length < GCM_TAG_LEN) return null;
    const ct = sealed.subarray(0, sealed.length - GCM_TAG_LEN);
    const tag = sealed.subarray(sealed.length - GCM_TAG_LEN);
    const j0 = this.j0(iv);
    const g = new Ghash(this.hKey);
    g.update(aad);
    g.update(ct);
    const expected = gctr(this.aes, j0, g.digest(aad.length, ct.length));
    if (!equalBytes(expected, tag)) return null;
    const icb = Uint8Array.from(j0);
    inc32(icb);
    return gctr(this.aes, icb, ct);
  }

  wipe(): void {
    this.aes.wipe();
    wipe(this.hKey);
  }
}
