/**
 * Mezon/1 kriptografik to'plami: O'zMSt 286 (2-alg.) ERI + ECDH, O'zMSt 285 (2-alg.) xesh/HMAC/HKDF,
 * O'zMSt 270 (2-alg., AES-256) GCM rejimida.
 */
import type { Bytes } from '../uz/bytes';
import type { Mst285Params } from '../uz/mst285Hash';
import { hash285 } from '../uz/mst285Mac';
import { CURVE_286_TEST, CURVE_BRAINPOOL_P256R1, type Curve } from '../uz/mst286Sign';

/** Protokol versiyasi: ASCII «M1» */
export const MEZON_VERSION = 0x4d31;

/** Kriptografik to'plam identifikatori */
export const SUITE_BP256_MST285_AES256GCM = 0x4d01;

/** Egri chiziq identifikatorlari (sertifikat va kalit almashuvida) */
export const CURVE_IDS: Record<number, Curve> = {
  0x0001: CURVE_BRAINPOOL_P256R1,
  0xff00: CURVE_286_TEST, // faqat testlar uchun
};

export function curveId(c: Curve): number {
  for (const [id, cv] of Object.entries(CURVE_IDS)) if (cv === c) return Number(id);
  throw new Error(`Noma'lum egri chiziq: ${c.name}`);
}

export type MezonCrypto = {
  curve: Curve;
  hash: Mst285Params;
};

export function H(c: MezonCrypto, ...parts: Bytes[]): Bytes {
  return hash285(c.hash, ...parts);
}
