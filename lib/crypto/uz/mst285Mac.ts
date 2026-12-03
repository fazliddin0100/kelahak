/**
 * O'zMSt 285:2024 (2-algoritm) asosidagi yordamchi konstruksiyalar.
 * Diqqat: bular standart TARKIBIDA EMAS — xalqaro umumiy sxemalar xesh-funksiyaga qo'llanadi:
 *  - HMAC (RFC 2104), blok uzunligi B = 32 bayt (RFC 4357 4.1 dagi HMAC_GOSTR3411 kabi);
 *  - HKDF (RFC 5869) — kalitlarni ajratish (Mezon protokoli kalit jadvali uchun);
 *  - PBKDF2 (RFC 8018) — paroldan kalit olish.
 */
import { type Bytes, concatBytes, equalBytes, wipe, writeU32BE } from './bytes';
import { Mst285Hash, type Mst285Params } from './mst285Hash';

const B = 32;
export const HASH_LEN = 32;

export function hash285(params: Mst285Params, ...parts: Bytes[]): Bytes {
  const h = new Mst285Hash(params);
  for (const p of parts) h.update(p);
  return h.digest();
}

export class Hmac285 {
  private readonly ipad: Bytes;
  private readonly opad: Bytes;

  constructor(
    private readonly params: Mst285Params,
    key: Bytes
  ) {
    const k = new Uint8Array(B);
    k.set(key.length > B ? hash285(params, key) : key);
    this.ipad = k.map((b) => b ^ 0x36);
    this.opad = k.map((b) => b ^ 0x5c);
    wipe(k);
  }

  mac(...parts: Bytes[]): Bytes {
    const inner = hash285(this.params, this.ipad, ...parts);
    const out = hash285(this.params, this.opad, inner);
    wipe(inner);
    return out;
  }

  verify(tag: Bytes, ...parts: Bytes[]): boolean {
    return equalBytes(this.mac(...parts), tag);
  }

  wipe(): void {
    wipe(this.ipad, this.opad);
  }
}

export function hmac285(params: Mst285Params, key: Bytes, ...parts: Bytes[]): Bytes {
  const h = new Hmac285(params, key);
  const t = h.mac(...parts);
  h.wipe();
  return t;
}

/** HKDF-Extract (RFC 5869 2.2) */
export function hkdfExtract(params: Mst285Params, salt: Bytes, ikm: Bytes): Bytes {
  return hmac285(params, salt.length ? salt : new Uint8Array(HASH_LEN), ikm);
}

/** HKDF-Expand (RFC 5869 2.3) */
export function hkdfExpand(params: Mst285Params, prk: Bytes, info: Bytes, len: number): Bytes {
  if (len > 255 * HASH_LEN) throw new Error('HKDF: uzunlik juda katta');
  const h = new Hmac285(params, prk);
  const out = new Uint8Array(len);
  let t: Bytes = new Uint8Array(0);
  for (let i = 1, o = 0; o < len; i++) {
    t = h.mac(t, info, Uint8Array.of(i));
    out.set(t.subarray(0, Math.min(HASH_LEN, len - o)), o);
    o += HASH_LEN;
  }
  h.wipe();
  return out;
}

/** PBKDF2 (RFC 8018 5.2), PRF = HMAC-285 */
export function pbkdf2_285(params: Mst285Params, password: Bytes, salt: Bytes, iterations: number, len: number): Bytes {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('PBKDF2: iteratsiyalar soni noto‘g‘ri');
  const h = new Hmac285(params, password);
  const out = new Uint8Array(len);
  const idx = new Uint8Array(4);
  for (let block = 1, o = 0; o < len; block++, o += HASH_LEN) {
    writeU32BE(idx, 0, block);
    let u = h.mac(concatBytes(salt, idx));
    const t = Uint8Array.from(u);
    for (let i = 1; i < iterations; i++) {
      u = h.mac(u);
      for (let j = 0; j < HASH_LEN; j++) t[j] ^= u[j];
    }
    out.set(t.subarray(0, Math.min(HASH_LEN, len - o)), o);
  }
  h.wipe();
  return out;
}
