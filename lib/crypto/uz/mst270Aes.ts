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

  encryptBlock(input: Bytes): Bytes {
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

class Ghash {
  private readonly h = new Uint32Array(4);
  private readonly y = new Uint32Array(4);
  private readonly blk = new Uint8Array(16);

  constructor(hBytes: Bytes) {
    for (let i = 0; i < 4; i++) this.h[i] = readU32BE(hBytes, 4 * i);
  }

  /** Ma'lumotni 16 baytli bloklarga bo'lib (oxirgisi nollar bilan to'ldiriladi) qo'shish */
  update(data: Bytes): void {
    for (let o = 0; o < data.length; o += 16) {
      this.blk.fill(0);
      this.blk.set(data.subarray(o, Math.min(o + 16, data.length)));
      for (let i = 0; i < 4; i++) this.y[i] ^= readU32BE(this.blk, 4 * i);
      gfMul(this.y, this.h, this.y);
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
    for (let i = 0; i < 4; i++) writeU32BE(out, 4 * i, this.y[i]);
    this.h.fill(0);
    this.y.fill(0);
    return out;
  }
}

function inc32(cb: Bytes): void {
  writeU32BE(cb, 12, (readU32BE(cb, 12) + 1) >>> 0);
}

function gctr(aes: Mst270Aes, icb: Bytes, data: Bytes): Bytes {
  const out = new Uint8Array(data.length);
  const cb = Uint8Array.from(icb);
  for (let o = 0; o < data.length; o += 16) {
    const ks = aes.encryptBlock(cb);
    const n = Math.min(16, data.length - o);
    for (let i = 0; i < n; i++) out[o + i] = data[o + i] ^ ks[i];
    inc32(cb);
  }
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
