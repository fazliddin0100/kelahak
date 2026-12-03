/**
 * O'zMSt 285:2024, 2-algoritm (7-bo'lim): 256 bitli xesh-funksiya.
 * Shifrlovchi o'zgartirish — O'zMSt 270:2024 3-algoritmi, oddiy almashtirish rejimi.
 *
 * So'zlar: V256 so'zi X = x4‖x3‖x2‖x1 (x1 — eng kichik 64 bit), baytlarda LITTLE-ENDIAN:
 * X[0..7] = x1, X[8..15] = x2, ... ; ξ1 = X[0] (eng kichik bayt), η1 = X[0..1] (eng kichik 16 bit).
 * Xabar M baytlar ketma-ketligi sifatida: birinchi 32 bayt — M_s (eng kichik 256 bit), 3.1-qadam.
 */
import { type Bytes, wipe } from './bytes';
import { Mst270Block64, type SBox } from './mst270Block64';

const W = 32; // V256 so'zi baytlarda

/** C3 = 1^8 0^8 1^16 0^24 1^16 0^8 (0^8 1^8)^2 1^8 0^8 (0^8 1^8)^4 (1^8 0^8)^4 (7.1.1), MSB chapda */
const C3_HEX = 'ff00ffff000000ffff0000ff00ffff0000ff00ff00ff00ffff00ff00ff00ff00';
const C3 = (() => {
  const be = new Uint8Array(32);
  for (let i = 0; i < 32; i++) be[i] = parseInt(C3_HEX.slice(2 * i, 2 * i + 2), 16);
  return be.reverse(); // little-endian
})();
const ZERO = new Uint8Array(W);
/** C2 = C4 = 0^256, C3 yuqorida */
const CONSTS = [ZERO, C3, ZERO];

/** A(X) = (x1 ⊕ x2) ‖ x4 ‖ x3 ‖ x2 */
function A(x: Bytes): Bytes {
  const out = new Uint8Array(W);
  out.set(x.subarray(8, 32), 0); // x2, x3, x4 -> pastki 192 bit
  for (let i = 0; i < 8; i++) out[24 + i] = x[i] ^ x[8 + i]; // x1 ⊕ x2 -> yuqori 64 bit
  return out;
}

/** P: ξ32…ξ1 -> ξφ(32)…ξφ(1), φ(i + 1 + 4(k − 1)) = 8i + k, i = 0..3, k = 1..8 */
const PHI = (() => {
  const phi = new Array<number>(33);
  for (let i = 0; i <= 3; i++) for (let k = 1; k <= 8; k++) phi[i + 1 + 4 * (k - 1)] = 8 * i + k;
  return phi;
})();
function P(x: Bytes): Bytes {
  const out = new Uint8Array(W);
  for (let j = 1; j <= 32; j++) out[j - 1] = x[PHI[j] - 1];
  return out;
}

/** ψ: η16‖…‖η1 -> (η1 ⊕ η2 ⊕ η3 ⊕ η4 ⊕ η13 ⊕ η16)‖η16‖…‖η2 */
function psiInPlace(y: Bytes): void {
  const lo = y[0] ^ y[2] ^ y[4] ^ y[6] ^ y[24] ^ y[30];
  const hi = y[1] ^ y[3] ^ y[5] ^ y[7] ^ y[25] ^ y[31];
  y.copyWithin(0, 2, 32);
  y[30] = lo;
  y[31] = hi;
}
function psiN(y: Bytes, n: number): void {
  for (let i = 0; i < n; i++) psiInPlace(y);
}

function xor32(a: Bytes, b: Bytes): Bytes {
  const out = new Uint8Array(W);
  for (let i = 0; i < W; i++) out[i] = a[i] ^ b[i];
  return out;
}

/** 2^256 modul bo'yicha qo'shish (⊞), little-endian */
function add256(a: Bytes, b: Bytes): Bytes {
  const out = new Uint8Array(W);
  let c = 0;
  for (let i = 0; i < W; i++) {
    const s = a[i] + b[i] + c;
    out[i] = s & 0xff;
    c = s >>> 8;
  }
  return out;
}

/** Kalitlarni generatsiya qilish (7.1.1): K1..K4 */
export function generateKeys(h: Bytes, m: Bytes): Bytes[] {
  let u: Bytes = Uint8Array.from(h);
  let v: Bytes = Uint8Array.from(m);
  const keys = [P(xor32(u, v))];
  for (let i = 0; i < 3; i++) {
    u = xor32(A(u), CONSTS[i]);
    v = A(A(v));
    keys.push(P(xor32(u, v)));
  }
  return keys;
}

export type StepTrace = { keys: Bytes[]; s: Bytes; result: Bytes };

/** Qadam funksiyasi χ(M, H) = ψ^61(H ⊕ ψ(M ⊕ ψ^12(S))) (7.1) */
export function stepFunction(m: Bytes, h: Bytes, sbox: SBox, trace?: StepTrace[]): Bytes {
  const keys = generateKeys(h, m);
  // Shifrlovchi o'zgartirish (7.1.2): s_i = E_{K_i}(h_i), S = s4‖s3‖s2‖s1
  const s = new Uint8Array(W);
  for (let i = 0; i < 4; i++) {
    const c = new Mst270Block64(keys[i], sbox);
    s.set(c.encryptBlock(h.subarray(8 * i, 8 * i + 8)), 8 * i);
    c.wipe();
  }
  // Aralashtiruvchi o'zgartirish (7.1.3)
  const y = Uint8Array.from(s);
  psiN(y, 12);
  const y2 = xor32(m, y);
  psiInPlace(y2);
  const y3 = xor32(h, y2);
  psiN(y3, 61);
  if (trace) trace.push({ keys, s, result: Uint8Array.from(y3) });
  else wipe(...keys);
  return y3;
}

export type Mst285Params = {
  /** O'rniga qo'yish bloki (O'zMSt 270, 3-algoritm) */
  sbox: SBox;
  /** Boshlang'ich xeshlash vektori H (little-endian, 32 bayt) */
  iv: Bytes;
};

/** 64 bitli uzunlik hisoblagichi o'rniga 256 bitli L (bitlarda) */
function lengthWord(bits: bigint): Bytes {
  const out = new Uint8Array(W);
  let v = bits;
  for (let i = 0; i < W && v > BigInt(0); i++) {
    out[i] = Number(v & BigInt(0xff));
    v >>= BigInt(8);
  }
  return out;
}

/**
 * Oqimli xeshlash (7.2): update() ixtiyoriy bo'laklar bilan, digest() bir marta.
 * Natija — V256 so'zi little-endian baytlarda (standart yozuvi uchun leToWordHex).
 */
export class Mst285Hash {
  private h: Bytes;
  private sigma: Bytes = new Uint8Array(W);
  private lenBits = BigInt(0);
  private buf = new Uint8Array(W);
  private bufLen = 0;
  private done = false;
  readonly trace?: StepTrace[];

  constructor(
    private readonly params: Mst285Params,
    opts?: { trace?: boolean }
  ) {
    if (params.iv.length !== W) throw new Error('Boshlang‘ich xeshlash vektori 256 bit bo‘lishi kerak');
    this.h = Uint8Array.from(params.iv);
    if (opts?.trace) this.trace = [];
  }

  private compress(block: Bytes): void {
    // 3-bosqich: H := χ(Ms, H); L := L ⊞ 256; Σ := Σ ⊞ Ms
    this.h = stepFunction(block, this.h, this.params.sbox, this.trace);
    this.sigma = add256(this.sigma, block);
    this.lenBits += BigInt(256);
  }

  update(data: Bytes): this {
    if (this.done) throw new Error('Xesh allaqachon yakunlangan');
    let o = 0;
    // Bufer to'lsa va undan keyin yana ma'lumot bo'lsagina siqiladi: oxirgi (≤256 bit) blok 2-bosqichga qoladi
    while (o < data.length) {
      if (this.bufLen === W) {
        this.compress(this.buf);
        this.bufLen = 0;
      }
      const n = Math.min(W - this.bufLen, data.length - o);
      this.buf.set(data.subarray(o, o + n), this.bufLen);
      this.bufLen += n;
      o += n;
    }
    return this;
  }

  digest(): Bytes {
    if (this.done) throw new Error('Xesh allaqachon yakunlangan');
    this.done = true;
    // 2-bosqich: |M| ≤ 256
    const mPrime = new Uint8Array(W); // M' = 0^{256−|M|} ‖ M
    mPrime.set(this.buf.subarray(0, this.bufLen));
    const L = lengthWord(this.lenBits + BigInt(this.bufLen * 8));
    const sigma = add256(this.sigma, mPrime);
    let h = stepFunction(mPrime, this.h, this.params.sbox, this.trace); // 2.5
    h = stepFunction(L, h, this.params.sbox, this.trace); // 2.6
    h = stepFunction(sigma, h, this.params.sbox, this.trace); // 2.7
    wipe(this.buf, mPrime, this.sigma);
    return h;
  }
}

export function mst285(params: Mst285Params, data: Bytes): Bytes {
  return new Mst285Hash(params).update(data).digest();
}
