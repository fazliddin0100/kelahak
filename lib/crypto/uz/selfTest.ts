/**
 * Kriptomodulning ishga tushishdagi o'z-o'zini tekshirishi (nazorat misollari, KAT).
 * Har qanday nomuvofiqlikda xato tashlanadi — ilova buzilgan kriptomodul bilan ishga tushmasligi kerak.
 * Manbalar: O'zMSt 285 C.3.1, O'zMSt 270 B ilova (FIPS-197), SP 800-38D (GCM 2-holat), O'zMSt 286 B ilova.
 */
import { bigFromHex, bigToBytesLE, bytesToHex, leToWordHex, utf8, wordHexToLe } from './bytes';
import { Mst270Aes, Mst270Gcm } from './mst270Aes';
import { Mst270Block64 } from './mst270Block64';
import { Mst285Hash } from './mst285Hash';
import { CURVE_286_TEST, publicFromPrivate, signWithK, verifyRS } from './mst286Sign';
import { systemHashParamsOrNull } from './params';
import { MST285_C31, TEST_SBOX_285 } from './testVectors';

function expect(name: string, got: string, want: string): void {
  if (got.replace(/\s+/g, '').toUpperCase() !== want.replace(/\s+/g, '').toUpperCase()) {
    throw new Error(`Kriptomodul o‘z-o‘zini tekshirishdan o‘tmadi: ${name}`);
  }
}

export type SelfTestResult = { ms: number; systemSBox: boolean };

export function runCryptoSelfTest(): SelfTestResult {
  const t0 = Date.now();

  // O'zMSt 270, 3-algoritm (oddiy almashtirish) va O'zMSt 285, 2-algoritm
  const c = new Mst270Block64(wordHexToLe(MST285_C31.steps[0].keys[0]), TEST_SBOX_285);
  expect('270/3 E_K1(0)', leToWordHex(c.encryptBlock(new Uint8Array(8))), MST285_C31.steps[0].s[0]);
  const h = new Mst285Hash({ sbox: TEST_SBOX_285, iv: new Uint8Array(32) }).update(utf8(MST285_C31.message)).digest();
  expect('285 C.3.1', leToWordHex(h), MST285_C31.hash);

  // O'zMSt 270, 2-algoritm
  const aes = new Mst270Aes(Uint8Array.from({ length: 16 }, (_, i) => [0x2b, 0x7e, 0x15, 0x16, 0x28, 0xae, 0xd2, 0xa6, 0xab, 0xf7, 0x15, 0x88, 0x09, 0xcf, 0x4f, 0x3c][i]));
  const pt = Uint8Array.of(0x32, 0x43, 0xf6, 0xa8, 0x88, 0x5a, 0x30, 0x8d, 0x31, 0x31, 0x98, 0xa2, 0xe0, 0x37, 0x07, 0x34);
  expect('270/2 B ilova', bytesToHex(aes.encryptBlock(pt)), '3925841d02dc09fbdc118597196a0b32');
  expect('270/2 B ilova (spec)', bytesToHex(aes.encryptBlockSpec(pt)), '3925841d02dc09fbdc118597196a0b32');
  const gcm = new Mst270Gcm(new Uint8Array(16));
  expect('GCM 2-holat', bytesToHex(gcm.seal(new Uint8Array(12), new Uint8Array(16))), '0388dace60b6a392f328c2b971b2fe78ab6e47d42cec13bdf53a67b21257bddf');

  // O'zMSt 286, 2-algoritm
  const cv = CURVE_286_TEST;
  const d = bigFromHex('7A929ADE789BB9BE10ED359DD39A72C11B60961F49397EEE1D19CE9891EC3B28');
  const e = bigFromHex('2DFBC1B372D89A1188C09C52E0EEC61FCE52032AB1022E8E67ECE6672B043EE5');
  const k = bigFromHex('77105C9B20BCD3122823C8CF6FCC7B956DE33814E95B7FE64FED924594DCEAB3');
  const sig = signWithK(cv, d, e, k);
  expect('286 B ilova s', sig ? sig.s.toString(16) : '', '1456C64BA4642A1653C235A98A60249BCD6D3F746B631DF928014F6C5BF9C40');
  const T = publicFromPrivate(cv, d);
  if (!sig || !verifyRS(cv, T, bigToBytesLE(e, 32), sig.r, sig.s)) throw new Error('Kriptomodul o‘z-o‘zini tekshirishdan o‘tmadi: 286 tasdiqlash');

  // Tizim S-bloki (sozlangan bo'lsa) mezonlar bo'yicha tekshiriladi
  const systemSBox = systemHashParamsOrNull() !== null;
  return { ms: Date.now() - t0, systemSBox };
}
