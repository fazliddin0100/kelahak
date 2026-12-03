/**
 * Tizim S-blokini generatsiya qilish (CSPRNG + kriptografik mezonlar).
 * Natijani ekranga chiqaradi — uni xavfsiz joyda (.env, git'dan tashqari) MEZON_SBOX sifatida saqlang.
 *   node_modules/.bin/jiti scripts/crypto/gen-sbox.ts
 */
import { randomBytes } from '../../lib/crypto/uz/bytes';
import { analyzeNode, assertProductionSBox, encodeSBox, generateSBox } from '../../lib/crypto/uz/sbox';

const sbox = generateSBox(randomBytes);
assertProductionSBox(sbox);
sbox.forEach((row, j) => {
  const r = analyzeNode(row);
  console.error(`π${j + 1}: ${row.map((v) => v.toString(16).toUpperCase()).join(' ')}   δ=${r.du} L=${r.lin} daraja=${r.deg}`);
});
console.log(`MEZON_SBOX=${encodeSBox(sbox)}`);
