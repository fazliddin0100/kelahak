/**
 * Tizim kriptografik parametrlari.
 * S-blok (O'zMSt 270, 3-alg.) — tarmoq bo'yicha umumiy uzoq muddatli maxfiy element: git'da saqlanmaydi.
 * Manba (birinchi topilgani): MEZON_SBOX (128 hex) yoki MEZON_SBOX_FILE (standart: secrets/mezon-sbox).
 * Har yuklashda kriptografik mezonlar bo'yicha tekshiriladi.
 * Generatsiya: node_modules/.bin/jiti scripts/crypto/gen-sbox.ts
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { MezonCrypto } from '../mezon/suite';
import type { Mst285Params } from './mst285Hash';
import { CURVE_BRAINPOOL_P256R1 } from './mst286Sign';
import { assertProductionSBox, decodeSBox } from './sbox';

let cached: Mst285Params | null | undefined;

function readSBoxHex(): string | null {
  if (process.env.MEZON_SBOX) return process.env.MEZON_SBOX;
  const file = process.env.MEZON_SBOX_FILE ?? path.join(process.cwd(), 'secrets', 'mezon-sbox');
  try {
    return readFileSync(file, 'utf8').replace(/^MEZON_SBOX=/, '').trim();
  } catch (e) {
    if (process.env.MEZON_SBOX_FILE) throw new Error(`Tizim S-bloki fayli o‘qilmadi (${file})`);
    void e;
    return null;
  }
}

/** Tizim S-bloki sozlanmagan bo'lsa null */
export function systemHashParamsOrNull(): Mst285Params | null {
  if (cached !== undefined) return cached;
  const hex = readSBoxHex();
  if (!hex) {
    cached = null;
    return null;
  }
  const sbox = decodeSBox(hex);
  assertProductionSBox(sbox);
  // Boshlang'ich xeshlash vektori: 0^256 (285 C ilovasidagi kabi); S-blok tizimga xos
  cached = { sbox, iv: new Uint8Array(32) };
  return cached;
}

export function systemHashParams(): Mst285Params {
  const p = systemHashParamsOrNull();
  if (!p) throw new Error('Tizim S-bloki sozlanmagan (MEZON_SBOX yoki secrets/mezon-sbox)');
  return p;
}

export function systemCrypto(): MezonCrypto {
  return { curve: CURVE_BRAINPOOL_P256R1, hash: systemHashParams() };
}

/** Faqat testlar uchun: keshni tozalash */
export function resetSystemParamsForTests(): void {
  cached = undefined;
}
