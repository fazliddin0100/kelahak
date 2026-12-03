/**
 * Tizim kriptografik parametrlari.
 * S-blok (O'zMSt 270, 3-alg.) — tarmoq bo'yicha umumiy uzoq muddatli maxfiy element: git'da saqlanmaydi,
 * MEZON_SBOX muhit o'zgaruvchisida (128 hex) beriladi va har yuklashda mezonlar bo'yicha tekshiriladi.
 * Generatsiya: node_modules/.bin/jiti scripts/crypto/gen-sbox.ts
 */
import type { MezonCrypto } from '../mezon/suite';
import type { Mst285Params } from './mst285Hash';
import { CURVE_BRAINPOOL_P256R1 } from './mst286Sign';
import { assertProductionSBox, decodeSBox } from './sbox';

let cached: Mst285Params | null = null;

export function systemHashParams(): Mst285Params {
  if (cached) return cached;
  const hex = process.env.MEZON_SBOX;
  if (!hex) throw new Error('MEZON_SBOX o‘rnatilmagan (tizim S-bloki)');
  const sbox = decodeSBox(hex);
  assertProductionSBox(sbox);
  // Boshlang'ich xeshlash vektori: 0^256 (285 C ilovasidagi kabi); S-blok tizimga xos
  cached = { sbox, iv: new Uint8Array(32) };
  return cached;
}

export function systemCrypto(): MezonCrypto {
  return { curve: CURVE_BRAINPOOL_P256R1, hash: systemHashParams() };
}
