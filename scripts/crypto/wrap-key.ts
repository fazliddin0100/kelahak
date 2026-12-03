/**
 * Ilova shifrlash kalitini O'zMSt 270 (3-alg.) bilan o'rash: kalit fayli o'rniga yoziladigan qatorni chiqaradi.
 *   node_modules/.bin/jiti scripts/crypto/wrap-key.ts <kalit-fayli> <kek-fayli>
 * Ilova: APP_ENCRYPTION_KEY_FILE = o'ralgan fayl, APP_ENCRYPTION_KEK_FILE = KEK (alohida tashuvchida).
 * Tizim S-bloki (MEZON_SBOX yoki secrets/mezon-sbox) kerak.
 */
import { readFileSync } from 'node:fs';
import { hexToBytes, bytesToHex } from '../../lib/crypto/uz/bytes';
import { unwrapKey, wrapKey } from '../../lib/crypto/uz/mst270Block64';
import { systemHashParams } from '../../lib/crypto/uz/params';

const [keyFile, kekFile] = process.argv.slice(2);
if (!keyFile || !kekFile) {
  console.error('Foydalanish: jiti scripts/crypto/wrap-key.ts <kalit-fayli> <kek-fayli>');
  process.exit(2);
}
const readHex = (f: string) => {
  const h = readFileSync(f, 'utf8').trim();
  if (!/^[a-f\d]{64}$/i.test(h)) throw new Error(`${f}: 64 hex belgi kutilgan`);
  return hexToBytes(h);
};
const key = readHex(keyFile);
const kek = readHex(kekFile);
const sbox = systemHashParams().sbox;
const wrapped = wrapKey(kek, sbox, key);
const back = unwrapKey(kek, sbox, wrapped);
if (!back || bytesToHex(back) !== bytesToHex(key)) throw new Error('O‘rash tekshiruvi o‘tmadi');
console.log(`mst270-wrap:${bytesToHex(wrapped)}`);
