/**
 * O'zMSt 286:2024, 2-algoritm (7-bo'lim): elliptik egri chiziqdagi elektron raqamli imzo.
 *
 * Belgilar (standart -> kod): r (modul) -> p; ye -> e; xs -> x_C; R -> rr.
 * E: y^2 = x^3 + a·x + b (mod p), N — t tartibli asos nuqta, d — yopiq kalit, T = [d]N — ochiq kalit.
 *
 * Bayt kelishuvi (realizatsiya tanlovi — standart baytlarni belgilamaydi):
 *  - m = H(M) — O'zMSt 285 so'zi; uning butun son qiymati little-endian baytlardan (285 dagi razryad raqamlanishi);
 *  - imzo: r ‖ s, har biri 32 bayt big-endian (64 bayt);
 *  - ochiq kalit: 0x04 ‖ x ‖ y, har biri 32 bayt big-endian (siqilmagan ko'rinish).
 *
 * Eslatma: BigInt arifmetikasi vaqt bo'yicha doimiy emas; skalyar ko'paytirish Montgomery narvoni bilan
 * (amallar ketma-ketligi kalit bitlariga bog'liq emas), lekin bu vaqt hujumlaridan to'liq himoya emas.
 */
import { type Bytes, bigFromHex, bigToBytesBE, bytesToBigBE, bytesToBigLE, concatBytes, randomBytes, wipe } from './bytes';
import { HASH_LEN, hkdfExpand, hkdfExtract } from './mst285Mac';
import type { Mst285Params } from './mst285Hash';

const N0 = BigInt(0);
const N1 = BigInt(1);
const N2 = BigInt(2);
const N3 = BigInt(3);
const N4 = BigInt(4);
const N8 = BigInt(8);

export type Curve = {
  name: string;
  p: bigint;
  a: bigint;
  b: bigint;
  /** nuqtalar gruppasi tartibi w = l·t */
  w: bigint;
  /** asos nuqta tartibi (tub) */
  t: bigint;
  gx: bigint;
  gy: bigint;
};

/** Affin nuqta; null — cheksizlikdagi nuqta O */
export type Point = { x: bigint; y: bigint } | null;

export function mod(a: bigint, m: bigint): bigint {
  const r = a % m;
  return r < N0 ? r + m : r;
}

/** Teskari element (kengaytirilgan Evklid algoritmi) */
export function invMod(a: bigint, m: bigint): bigint {
  let r0 = mod(a, m);
  let r1 = m;
  let s0 = N1;
  let s1 = N0;
  if (r0 === N0) throw new Error('Teskari element mavjud emas');
  while (r1 !== N0) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  if (r0 !== N1) throw new Error('Teskari element mavjud emas');
  return mod(s0, m);
}

export function powMod(b: bigint, e: bigint, m: bigint): bigint {
  let r = N1;
  b = mod(b, m);
  while (e > N0) {
    if (e & N1) r = (r * b) % m;
    b = (b * b) % m;
    e >>= N1;
  }
  return r;
}

/** Miller–Rabin: 20 ta kichik tub asos + 64 ta tasodifiy asos */
export function isProbablePrime(n: bigint): boolean {
  if (n < N2) return false;
  const small = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71].map((v) => BigInt(v));
  for (const q of small) {
    if (n === q) return true;
    if (n % q === N0) return false;
  }
  let d = n - N1;
  let s = 0;
  while ((d & N1) === N0) {
    d >>= N1;
    s++;
  }
  const len = Math.ceil(n.toString(16).length / 2) + 8;
  const bases = [...small];
  for (let i = 0; i < 64; i++) bases.push(N2 + mod(bytesToBigBE(randomBytes(len)), n - N4));
  outer: for (const a of bases) {
    let x = powMod(a, d, n);
    if (x === N1 || x === n - N1) continue;
    for (let r = 1; r < s; r++) {
      x = (x * x) % n;
      if (x === n - N1) continue outer;
    }
    return false;
  }
  return true;
}

// ---------- Nuqta arifmetikasi (Yakobi koordinatalari: x = X/Z², y = Y/Z³; Z = 0 — O) ----------

type J = [bigint, bigint, bigint];
const INF: J = [N1, N1, N0];

function jDouble(c: Curve, P: J): J {
  const [X, Y, Z] = P;
  const p = c.p;
  if (Z === N0 || Y === N0) return INF;
  const YY = (Y * Y) % p;
  const S = (N4 * X * YY) % p;
  const ZZ = (Z * Z) % p;
  const M = (N3 * X * X + c.a * ((ZZ * ZZ) % p)) % p;
  const X3 = mod(M * M - N2 * S, p);
  const Y3 = mod(M * (S - X3) - N8 * ((YY * YY) % p), p);
  const Z3 = (N2 * Y * Z) % p;
  return [X3, Y3, Z3];
}

function jAdd(c: Curve, P: J, Q: J): J {
  const p = c.p;
  if (P[2] === N0) return Q;
  if (Q[2] === N0) return P;
  const Z1Z1 = (P[2] * P[2]) % p;
  const Z2Z2 = (Q[2] * Q[2]) % p;
  const U1 = (P[0] * Z2Z2) % p;
  const U2 = (Q[0] * Z1Z1) % p;
  const S1 = (((P[1] * Q[2]) % p) * Z2Z2) % p;
  const S2 = (((Q[1] * P[2]) % p) * Z1Z1) % p;
  if (U1 === U2) return S1 === S2 ? jDouble(c, P) : INF;
  const H = mod(U2 - U1, p);
  const R = mod(S2 - S1, p);
  const HH = (H * H) % p;
  const HHH = (HH * H) % p;
  const V = (U1 * HH) % p;
  const X3 = mod(R * R - HHH - N2 * V, p);
  const Y3 = mod(R * (V - X3) - S1 * HHH, p);
  const Z3 = (((P[2] * Q[2]) % p) * H) % p;
  return [X3, Y3, Z3];
}

function toJ(P: Point): J {
  return P ? [P.x, P.y, N1] : INF;
}

function toAffine(c: Curve, P: J): Point {
  if (P[2] === N0) return null;
  const zi = invMod(P[2], c.p);
  const zi2 = (zi * zi) % c.p;
  return { x: (P[0] * zi2) % c.p, y: (((P[1] * zi2) % c.p) * zi) % c.p };
}

export function isOnCurve(c: Curve, P: Point): boolean {
  if (!P) return false;
  const { x, y } = P;
  if (x < N0 || x >= c.p || y < N0 || y >= c.p) return false;
  return mod(y * y - (x * x * x + c.a * x + c.b), c.p) === N0;
}

export function pointAdd(c: Curve, P: Point, Q: Point): Point {
  return toAffine(c, jAdd(c, toJ(P), toJ(Q)));
}

/** [k]P — Montgomery narvoni (bitlar soni o'zgarmas: t ning uzunligi) */
export function scalarMul(c: Curve, k: bigint, P: Point): Point {
  const bits = Math.max(c.t.toString(2).length, k.toString(2).length);
  let R0: J = INF;
  let R1: J = toJ(P);
  for (let i = bits - 1; i >= 0; i--) {
    if ((k >> BigInt(i)) & N1) {
      R0 = jAdd(c, R0, R1);
      R1 = jDouble(c, R1);
    } else {
      R1 = jAdd(c, R0, R1);
      R0 = jDouble(c, R0);
    }
  }
  return toAffine(c, R0);
}

/** [u]N + [v]Q (Shamir usuli; faqat ochiq qiymatlar bilan — tekshirishda) */
function doubleMul(c: Curve, u: bigint, P: Point, v: bigint, Q: Point): Point {
  const PJ = toJ(P);
  const QJ = toJ(Q);
  const PQ = jAdd(c, PJ, QJ);
  const bits = Math.max(u.toString(2).length, v.toString(2).length);
  let R: J = INF;
  for (let i = bits - 1; i >= 0; i--) {
    R = jDouble(c, R);
    const bu = (u >> BigInt(i)) & N1;
    const bv = (v >> BigInt(i)) & N1;
    if (bu && bv) R = jAdd(c, R, PQ);
    else if (bu) R = jAdd(c, R, PJ);
    else if (bv) R = jAdd(c, R, QJ);
  }
  return toAffine(c, R);
}

export function basePoint(c: Curve): Point {
  return { x: c.gx, y: c.gy };
}

// ---------- Parametrlar ----------

/** O'zMSt 286:2024 B ilovasi — FAQAT SINOV uchun (standart: «faqat to'g'ri ishlashni tekshirishda») */
export const CURVE_286_TEST: Curve = {
  name: 'O‘zMSt 286 B ilova (sinov)',
  p: bigFromHex('8000000000000000000000000000000000000000000000000000000000000431'),
  a: BigInt(7),
  b: bigFromHex('5FBFF498AA938CE739B8E022FBAFEF40563F6E6A3472FC2A514C0CE9DAE23B7E'),
  w: bigFromHex('8000000000000000000000000000000150FE8A1892976154C59CFC193ACCF5B3'),
  t: bigFromHex('8000000000000000000000000000000150FE8A1892976154C59CFC193ACCF5B3'),
  gx: BigInt(2),
  gy: bigFromHex('08E2A8A0E65147D4BD6316030E16D19C85C97F0A9CA267122B96ABBCEA7E8FC8'),
};

/**
 * Ishchi egri chiziq: brainpoolP256r1 (RFC 5639, 3.4) — parametrlari «tekshiriladigan tasodifiylik» bilan
 * ochiq generatsiya qilingan, kofaktor 1. 5.2.3-band talablari validateCurve() bilan dasturiy tekshiriladi.
 */
export const CURVE_BRAINPOOL_P256R1: Curve = {
  name: 'brainpoolP256r1',
  p: bigFromHex('A9FB57DBA1EEA9BC3E660A909D838D726E3BF623D52620282013481D1F6E5377'),
  a: bigFromHex('7D5A0975FC2C3057EEF67530417AFFE7FB8055C126DC5C6CE94A4B44F330B5D9'),
  b: bigFromHex('26DC5C6CE94A4B44F330B5D9BBD77CBF958416295CF7E1CE6BCCDC18FF8C07B6'),
  w: bigFromHex('A9FB57DBA1EEA9BC3E660A909D838D718C397AA3B561A6F7901E0E82974856A7'),
  t: bigFromHex('A9FB57DBA1EEA9BC3E660A909D838D718C397AA3B561A6F7901E0E82974856A7'),
  gx: bigFromHex('8BD2AEB9CB7E57CB2C4B482FFC81B7AFB9DE27E1E3BD23C23A4453BD9ACE3262'),
  gy: bigFromHex('547EF835C3DAC4FD97F8461A14611DC9C27745132DED8E545C1D54C72F046997'),
};

export type CurveCheck = { name: string; ok: boolean };

/** 5.2.3-band talablari va umumiy to'g'rilik shartlari */
export function validateCurve(c: Curve, B = 31): CurveCheck[] {
  const res: CurveCheck[] = [];
  const add = (name: string, ok: boolean) => res.push({ name, ok });
  const two255 = N1 << BigInt(255);
  const two254 = N1 << BigInt(254);
  const two256 = N1 << BigInt(256);
  add('p — tub son', isProbablePrime(c.p));
  add('p > 2^255', c.p > two255);
  const disc = mod(N4 * c.a * c.a * c.a + BigInt(27) * c.b * c.b, c.p);
  add('4a³ + 27b² ≠ 0 (mod p) — egri chiziq silliq', disc !== N0);
  const j = disc === N0 ? N0 : mod(BigInt(1728) * N4 * c.a * c.a * c.a * invMod(disc, c.p), c.p);
  add('J(E) ≠ 0', j !== N0);
  add('J(E) ≠ 1728', j !== BigInt(1728));
  add('t — tub son', isProbablePrime(c.t));
  add('2^254 < t < 2^256', c.t > two254 && c.t < two256);
  add('w = l·t (t | w)', c.w % c.t === N0);
  add('w ≠ p (anomal emas)', c.w !== c.p);
  // Hasse chegarasi: |w − (p + 1)| ≤ 2√p  ⇔  (w − p − 1)² ≤ 4p
  const dlt = c.w - c.p - N1;
  add('Hasse chegarasi |w − p − 1| ≤ 2√p', dlt * dlt <= N4 * c.p);
  let movOk = true;
  let pi = N1;
  for (let i = 1; i <= B; i++) {
    pi = (pi * c.p) % c.t;
    if (pi === N1) movOk = false;
  }
  add(`p^i ≠ 1 (mod t), i = 1..${B} (MOV)`, movOk);
  const G = basePoint(c);
  add('N egri chiziqda', isOnCurve(c, G));
  add('[t]N = O', scalarMul(c, c.t, G) === null);
  add('[w]N = O', scalarMul(c, c.w, G) === null);
  return res;
}

// ---------- Kalitlar va imzo ----------

export type KeyPair = { d: bigint; T: Point };

/** Yopiq kalit: 0 < d < t, CSPRNG dan (t dan 64 bit uzunroq son, keyin mod (t−1) + 1 — siljish ≤ 2^−64) */
export function generateKeyPair(c: Curve): KeyPair {
  const len = Math.ceil(c.t.toString(16).length / 2) + 8;
  const raw = randomBytes(len);
  const d = mod(bytesToBigBE(raw), c.t - N1) + N1;
  wipe(raw);
  return { d, T: scalarMul(c, d, basePoint(c)) };
}

export function publicFromPrivate(c: Curve, d: bigint): Point {
  if (d <= N0 || d >= c.t) throw new Error('Yopiq kalit 0 < d < t shartini qanoatlantirmaydi');
  return scalarMul(c, d, basePoint(c));
}

export function encodePoint(c: Curve, P: Point): Bytes {
  if (!P) throw new Error('Cheksizlikdagi nuqtani kodlab bo‘lmaydi');
  const L = Math.ceil(c.p.toString(16).length / 2);
  return concatBytes(Uint8Array.of(4), bigToBytesBE(P.x, L), bigToBytesBE(P.y, L));
}

/** Ochiq kalitni dekodlash va to'liq tekshirish (egri chiziqda, O emas, [t]Q = O) */
export function decodePoint(c: Curve, b: Bytes): Point {
  const L = Math.ceil(c.p.toString(16).length / 2);
  if (b.length !== 1 + 2 * L || b[0] !== 4) throw new Error('Nuqta kodlanishi noto‘g‘ri');
  const P = { x: bytesToBigBE(b.subarray(1, 1 + L)), y: bytesToBigBE(b.subarray(1 + L)) };
  if (!isOnCurve(c, P)) throw new Error('Nuqta egri chiziqda emas');
  if (c.w !== c.t && scalarMul(c, c.t, P) !== null) throw new Error('Nuqta t tartibli qism gruppada emas');
  return P;
}

/** 2-qadam: e = m (mod t), e = 0 bo'lsa e = 1. m — 285 xesh so'zi (little-endian baytlar) */
export function hashToE(c: Curve, m: Bytes): bigint {
  const e = mod(bytesToBigLE(m), c.t);
  return e === N0 ? N1 : e;
}

/** 7.2, 4–5-qadamlar: berilgan k bilan (sinov uchun ochiq; amalda sign() dan foydalaning) */
export function signWithK(c: Curve, d: bigint, e: bigint, k: bigint): { r: bigint; s: bigint; C: Point } | null {
  if (k <= N0 || k >= c.t) throw new Error('k 0 < k < t shartini qanoatlantirmaydi');
  const C = scalarMul(c, k, basePoint(c));
  if (!C) return null;
  const r = mod(C.x, c.t);
  if (r === N0) return null;
  const s = mod(r * d + k * e, c.t);
  if (s === N0) return null;
  return { r, s, C };
}

/**
 * k generatsiyasi (3-qadam): «himoyalangan» usul — k = HKDF(d ‖ CSPRNG, m) mod (t−1) + 1.
 * CSPRNG ishlamay qolsa ham k takrorlanmaydi (d va m ga bog'liq), CSPRNG yaxshi bo'lsa — to'liq tasodifiy.
 */
function deriveK(c: Curve, h: Mst285Params, d: bigint, m: Bytes, counter: number): bigint {
  const L = Math.ceil(c.t.toString(16).length / 2);
  const ikm = concatBytes(bigToBytesBE(d, L), randomBytes(32));
  const prk = hkdfExtract(h, m, ikm);
  const okm = hkdfExpand(h, prk, concatBytes(new TextEncoder().encode('Mezon O‘zMSt 286 k'), Uint8Array.of(counter)), L + 8);
  const k = mod(bytesToBigBE(okm), c.t - N1) + N1;
  wipe(ikm, prk, okm);
  return k;
}

/** ERIni shakllantirish (7.2): M xabar, H — 285 parametrlari. Natija r ‖ s (64 bayt) */
export function sign(c: Curve, h: Mst285Params, d: bigint, m: Bytes): Bytes {
  if (m.length !== HASH_LEN) throw new Error('m = H(M) 256 bit bo‘lishi kerak');
  if (d <= N0 || d >= c.t) throw new Error('Yopiq kalit 0 < d < t shartini qanoatlantirmaydi');
  const e = hashToE(c, m);
  for (let i = 0; i < 256; i++) {
    const sig = signWithK(c, d, e, deriveK(c, h, d, m, i));
    if (sig) {
      const L = Math.ceil(c.t.toString(16).length / 2);
      return concatBytes(bigToBytesBE(sig.r, L), bigToBytesBE(sig.s, L));
    }
  }
  throw new Error('ERI shakllantirilmadi');
}

export type VerifyTrace = { e: bigint; v: bigint; z1: bigint; z2: bigint; C: Point; rr: bigint };

/** ERI haqiqiyligini tasdiqlash (7.3), butun sonlar bilan */
export function verifyRS(c: Curve, T: Point, m: Bytes, r: bigint, s: bigint, trace?: (t: VerifyTrace) => void): boolean {
  if (!(r > N0 && r < c.t && s > N0 && s < c.t)) return false; // 1-qadam
  if (!T || !isOnCurve(c, T)) return false;
  const e = hashToE(c, m); // 2–3
  const v = invMod(e, c.t); // 4
  const z1 = mod(s * v, c.t); // 5
  const z2 = mod(-r * v, c.t);
  const C = doubleMul(c, z1, basePoint(c), z2, T); // 6
  const rr = C ? mod(C.x, c.t) : N0;
  trace?.({ e, v, z1, z2, C, rr });
  return C !== null && rr === r; // 7
}

export function verify(c: Curve, T: Point, m: Bytes, signature: Bytes): boolean {
  const L = Math.ceil(c.t.toString(16).length / 2);
  if (signature.length !== 2 * L || m.length !== HASH_LEN) return false;
  return verifyRS(c, T, m, bytesToBigBE(signature.subarray(0, L)), bytesToBigBE(signature.subarray(L)));
}

/** ECDH (Mezon protokoli uchun): umumiy sir = x([d]Q), Q to'liq tekshiriladi */
export function ecdh(c: Curve, d: bigint, Q: Point): Bytes {
  if (!Q || !isOnCurve(c, Q)) throw new Error('Qarshi tomon ochiq kaliti noto‘g‘ri');
  const S = scalarMul(c, d, Q);
  if (!S) throw new Error('ECDH natijasi cheksizlikdagi nuqta');
  return bigToBytesBE(S.x, Math.ceil(c.p.toString(16).length / 2));
}
