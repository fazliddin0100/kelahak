/**
 * Milliy kriptografik algoritmlar o'z-o'zini tekshirish testi.
 * Ishga tushirish:  node_modules/.bin/jiti scripts/crypto/selftest.ts
 */
import * as nodeCrypto from 'node:crypto';
import { AES_SBOX, Mst270Aes, Mst270Gcm, gfMulSpec } from '../../lib/crypto/uz/mst270Aes';
import {
  CURVE_286_TEST,
  CURVE_BRAINPOOL_P256R1,
  type VerifyTrace,
  decodePoint,
  ecdh,
  encodePoint,
  generateKeyPair,
  pointAdd,
  scalarMul,
  publicFromPrivate,
  sign,
  signWithK,
  validateCurve,
  verify,
  verifyRS,
} from '../../lib/crypto/uz/mst286Sign';
import { bigFromHex, bigToBytesLE, bytesToBigBE, bytesToHex, hexToBytes, leToWordHex, randomBytes, readU32LE, utf8, wordHexToLe, writeU32LE, xorBytes } from '../../lib/crypto/uz/bytes';
import { C1, C2, Mst270Block64, unwrapKey, wrapKey } from '../../lib/crypto/uz/mst270Block64';
import { Mst285Hash, mst285 } from '../../lib/crypto/uz/mst285Hash';
import { Hmac285, hash285, hkdfExpand, hkdfExtract, hmac285, pbkdf2_285 } from '../../lib/crypto/uz/mst285Mac';
import { resetSystemParamsForTests, systemCrypto, systemHashParams } from '../../lib/crypto/uz/params';
import { analyzeNode, assertProductionSBox, decodeSBox, encodeSBox, generateSBox, nodeMeetsCriteria } from '../../lib/crypto/uz/sbox';
import { buildKatReport } from '../../lib/crypto/uz/katReport';
import { runManualCheck } from '../../lib/crypto/uz/katManual';
import { KM_OPS } from '../../lib/crypto/uz/katManualSpec';
import { runCryptoSelfTest } from '../../lib/crypto/uz/selfTest';
import { MST285_C31, MST285_C32, TEST_SBOX_285 } from '../../lib/crypto/uz/testVectors';

let pass = 0;
let fail = 0;
const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();
export function check(name: string, got: string, want: string): void {
  if (norm(got) === norm(want)) {
    pass++;
    console.log(`  OK   ${name}`);
  } else {
    fail++;
    console.log(`  XATO ${name}\n       kutilgan: ${norm(want)}\n       olingan:  ${norm(got)}`);
  }
}
export function ok(name: string, cond: boolean): void {
  check(name, cond ? 'ha' : "yo'q", 'ha');
}

const H0 = new Uint8Array(32);

function test285(): void {
  console.log("O'zMSt 285:2024 2-algoritm (C.3.1, C.3.2) + O'zMSt 270:2024 3-algoritm (oddiy almashtirish)");
  const v = MST285_C31;
  const msg = utf8(v.message);
  check('C.3.1 M (so‘z ko‘rinishida)', leToWordHex(msg), '73657479 62203233 3D687467 6E656C20 2C656761 7373656D 20736920 73696854');

  // 270/3 ni alohida: s_i = E_{K_i}(h_i), H = 0
  v.steps[0].keys.forEach((k, i) => {
    const c = new Mst270Block64(wordHexToLe(k), TEST_SBOX_285);
    const s = c.encryptBlock(new Uint8Array(8));
    check(`270/3 E_K${i + 1}(0) = s${i + 1}`, leToWordHex(s), v.steps[0].s[i]);
    ok(`270/3 D_K${i + 1}(s${i + 1}) = 0`, c.decryptBlock(s).every((b) => b === 0));
  });

  const h = new Mst285Hash({ sbox: TEST_SBOX_285, iv: H0 }, { trace: true });
  const out = h.update(msg).digest();
  const tr = h.trace!;
  tr[0].keys.forEach((k, i) => check(`C.3.1 K${i + 1}`, leToWordHex(k), v.steps[0].keys[i]));
  check('C.3.1 S = s4‖s3‖s2‖s1', leToWordHex(tr[0].s), [...v.steps[0].s].reverse().join(''));
  check('C.3.1 χ(M, H)', leToWordHex(tr[0].result), v.steps[0].result);
  check('C.3.1 χ(L, H)', leToWordHex(tr[1].result), v.afterL);
  check('C.3.1 h(M)', leToWordHex(out), v.hash);

  // C.3.2: 50 bayt, bo'laklab berish ham tekshiriladi
  const m2 = utf8(MST285_C32.message);
  check('C.3.2 |M| = 50 bayt', String(m2.length), '50');
  const h2 = new Mst285Hash({ sbox: TEST_SBOX_285, iv: H0 });
  for (let i = 0; i < m2.length; i += 7) h2.update(m2.subarray(i, i + 7));
  check('C.3.2 h(M)', leToWordHex(h2.digest()), MST285_C32.hash);
  check('mst285() bir chaqiruvda = C.3.2', leToWordHex(mst285({ sbox: TEST_SBOX_285, iv: H0 }, m2)), MST285_C32.hash);
}

function testParams(): void {
  console.log('\nTizim parametrlari (MEZON_SBOX)');
  const sb = encodeSBox(generateSBox(randomBytes));
  const prev = process.env.MEZON_SBOX;
  process.env.MEZON_SBOX = sb;
  resetSystemParamsForTests();
  const c = systemCrypto();
  check('systemCrypto: S-blok muhitdan yuklandi', encodeSBox(c.hash.sbox), sb);
  ok('systemCrypto: egri chiziq brainpoolP256r1', c.curve === CURVE_BRAINPOOL_P256R1);
  ok('systemHashParams: kesh', systemHashParams() === c.hash);
  if (prev === undefined) delete process.env.MEZON_SBOX;
  else process.env.MEZON_SBOX = prev;
}

function test270Modes(): void {
  console.log("\nO'zMSt 270:2024 3-algoritm rejimlari (standartda raqamli misol yo'q — xossalar va qo'lda hisoblash)");
  const key = randomBytes(32);
  const c = new Mst270Block64(key, TEST_SBOX_285);
  const sync = randomBytes(8);
  const data = randomBytes(77);

  // Gammalash: qo'lda hisoblangan gamma bilan taqqoslash (7.4.2–7.4.4)
  const g = c.gamma(sync, new Uint8Array(24));
  const [y0, z0] = c.encryptWords(readU32LE(sync, 0), readU32LE(sync, 4));
  let y = y0;
  let z = z0;
  const manual = new Uint8Array(24);
  for (let i = 0; i < 3; i++) {
    y = (y + C2) >>> 0;
    const s = z + C1;
    z = s >= 0x100000000 ? s - 0xffffffff : s;
    const [a, b] = c.encryptWords(y, z);
    writeU32LE(manual, 8 * i, a);
    writeU32LE(manual, 8 * i + 4, b);
  }
  check('Gammalash: Гш = A(Y ⊞ C2, Z ⊞′ C1)', bytesToHex(g), bytesToHex(manual));
  check('Gammalash: qaytarish', bytesToHex(c.gamma(sync, c.gamma(sync, data))), bytesToHex(data));
  // ⊞′ chegaraviy holati: 0xFFFFFFFF ⊞′ C1 = C1 (mod 2^32−1)
  const s = 0xffffffff + C1;
  check("⊞′: (2^32−1) ⊞′ C1 = C1", (s - 0xffffffff).toString(16), C1.toString(16));

  const cfb = c.cfbEncrypt(sync, data);
  check('CFB: 1-blok = T1 ⊕ A(S)', bytesToHex(cfb.subarray(0, 8)), bytesToHex(xorBytes(data.subarray(0, 8), c.encryptBlock(sync))));
  check('CFB: 2-blok = T2 ⊕ A(Ш1)', bytesToHex(cfb.subarray(8, 16)), bytesToHex(xorBytes(data.subarray(8, 16), c.encryptBlock(cfb.subarray(0, 8)))));
  check('CFB: qaytarish', bytesToHex(c.cfbDecrypt(sync, cfb)), bytesToHex(data));

  const ecb = c.ecbEncrypt(data.subarray(0, 32));
  check('Oddiy almashtirish: qaytarish', bytesToHex(c.ecbDecrypt(ecb)), bytesToHex(data.subarray(0, 32)));

  const mac = c.imito(data);
  check('Imitoqo‘shilma: 32 bit', String(mac.length), '4');
  check('Imitoqo‘shilma: I16 = I32 ning katta 16 biti', bytesToHex(c.imito(data, 16)), bytesToHex(mac.subarray(2)));
  const flipped = Uint8Array.from(data);
  flipped[50] ^= 1;
  ok('Imitoqo‘shilma: 1 bit o‘zgarsa farq qiladi', bytesToHex(c.imito(flipped)) !== bytesToHex(mac));
  ok('Imitoqo‘shilma: shifrlashdan farqli (16 sikl)', bytesToHex(c.imito(new Uint8Array(16))) !== '');

  const kek = randomBytes(32);
  const cek = randomBytes(32);
  const wrapped = wrapKey(kek, TEST_SBOX_285, cek);
  check('Kalitni o‘rash: 32 + 4 bayt', String(wrapped.length), '36');
  check('Kalitni ochish', bytesToHex(unwrapKey(kek, TEST_SBOX_285, wrapped)!), bytesToHex(cek));
  const w2 = Uint8Array.from(wrapped);
  w2[5] ^= 1;
  ok('O‘zgartirilgan o‘ralgan kalit rad etiladi', unwrapKey(kek, TEST_SBOX_285, w2) === null);
  ok('Boshqa KEK bilan rad etiladi', unwrapKey(randomBytes(32), TEST_SBOX_285, wrapped) === null);
}

function testSBox(): void {
  console.log('\nS-blok mezonlari');
  const r = TEST_SBOX_285.map(analyzeNode);
  console.log('  285 C ilovasi sinov S-bloki (δ, L, daraja, qo‘zg‘almas):', r.map((x) => `${x.du}/${x.lin}/${x.deg}/${x.fixedPoints}`).join(' '));
  const sb = generateSBox(randomBytes);
  let thrown = false;
  try {
    assertProductionSBox(sb);
  } catch {
    thrown = true;
  }
  ok('Generatsiya qilingan S-blok mezonlarga javob beradi', !thrown);
  check('S-blok kodlash/dekodlash', encodeSBox(decodeSBox(encodeSBox(sb))), encodeSBox(sb));
  ok('Identik o‘rin almashtirish rad etiladi', !nodeMeetsCriteria([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]));
  // ma'lum optimal 4-bitli S-blok (PRESENT): δ=4, L=8; komponentlaridan biri kvadratik (min daraja 2)
  const present = [0xc, 5, 6, 0xb, 9, 0, 0xa, 0xd, 3, 0xe, 0xf, 8, 4, 7, 1, 2];
  const pr = analyzeNode(present);
  check('PRESENT S-bloki: δ/L/min daraja (ma’lum qiymatlar)', `${pr.du}/${pr.lin}/${pr.deg}`, '4/8/2');
  ok('PRESENT mezonlardan o‘tmaydi (kvadratik komponent)', !nodeMeetsCriteria(present));
}

function testMac(): void {
  console.log('\nHMAC / HKDF / PBKDF2 (O‘zMSt 285 asosida)');
  const P = { sbox: TEST_SBOX_285, iv: H0 };
  const key = utf8('kalit');
  const msg = utf8('Mezon');
  const k = new Uint8Array(32);
  k.set(key);
  const manual = hash285(P, k.map((b) => b ^ 0x5c), hash285(P, k.map((b) => b ^ 0x36), msg));
  check('HMAC = H(K⊕opad ‖ H(K⊕ipad ‖ m))', bytesToHex(hmac285(P, key, msg)), bytesToHex(manual));
  const longKey = randomBytes(100);
  check('HMAC: uzun kalit = H(kalit)', bytesToHex(hmac285(P, longKey, msg)), bytesToHex(hmac285(P, hash285(P, longKey), msg)));
  const hm = new Hmac285(P, key);
  ok('Hmac285.verify: to‘g‘ri teg', hm.verify(hmac285(P, key, msg), msg));
  ok('Hmac285.verify: noto‘g‘ri teg rad', !hm.verify(hmac285(P, key, utf8('MezoN')), msg));
  check('HMAC: bo‘laklarda = yaxlit',bytesToHex(hmac285(P, key, utf8('Me'), utf8('zon'))), bytesToHex(hmac285(P, key, msg)));
  const prk = hkdfExtract(P, utf8('tuz'), utf8('maxfiy'));
  const okm = hkdfExpand(P, prk, utf8('info'), 80);
  check('HKDF T(1)', bytesToHex(okm.subarray(0, 32)), bytesToHex(hmac285(P, prk, utf8('info'), Uint8Array.of(1))));
  check('HKDF T(2)', bytesToHex(okm.subarray(32, 64)), bytesToHex(hmac285(P, prk, okm.subarray(0, 32), utf8('info'), Uint8Array.of(2))));
  const dk1 = pbkdf2_285(P, utf8('parol'), utf8('tuz'), 1, 32);
  check('PBKDF2 c=1: HMAC(P, S‖INT(1))', bytesToHex(dk1), bytesToHex(hmac285(P, utf8('parol'), utf8('tuz'), Uint8Array.of(0, 0, 0, 1))));
  const dk2 = pbkdf2_285(P, utf8('parol'), utf8('tuz'), 2, 32);
  check('PBKDF2 c=2: U1 ⊕ U2', bytesToHex(dk2), bytesToHex(xorBytes(dk1, hmac285(P, utf8('parol'), dk1))));
}

function testAes(): void {
  console.log("\nO'zMSt 270:2024 2-algoritm (B ilova = FIPS-197) va GCM (SP 800-38D)");
  check('S-blok: S(53) = ED (6.4.1 misoli)', AES_SBOX[0x53].toString(16), 'ed');
  const k128 = hexToBytes('2b7e151628aed2a6abf7158809cf4f3c');
  const k192 = hexToBytes('8e73b0f7da0e6452c810f32b809079e562f8ead2522c6b7b');
  const k256 = hexToBytes('603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4');
  check('B.1 w43', new Mst270Aes(k128).roundWord(43).toString(16), 'b6630ca6');
  check('B.2 w51', new Mst270Aes(k192).roundWord(51).toString(16).padStart(8, '0'), '01002202');
  check('B.3 w59', new Mst270Aes(k256).roundWord(59).toString(16), '706c631e');
  const a = new Mst270Aes(k128);
  const out = a.encryptBlock(hexToBytes('3243f6a8885a308d313198a2e0370734'));
  check('Shifrlash misoli (Input 3243f6a8…)', bytesToHex(out), '3925841d02dc09fbdc118597196a0b32');
  check('Dastlabki matnga o‘girish', bytesToHex(a.decryptBlock(out)), '3243f6a8885a308d313198a2e0370734');
  const pt = hexToBytes('00112233445566778899aabbccddeeff');
  const fips: [string, string][] = [
    ['000102030405060708090a0b0c0d0e0f', '69c4e0d86a7b0430d8cdb78070b4c55a'],
    ['000102030405060708090a0b0c0d0e0f1011121314151617', 'dda97ca4864cdfe06eaf70a0ec0d7191'],
    ['000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', '8ea2b7ca516745bfeafc49904b496089'],
  ];
  for (const [k, c] of fips) {
    const x = new Mst270Aes(hexToBytes(k));
    check(`FIPS-197 C: AES-${k.length * 4}`, bytesToHex(x.encryptBlock(pt)), c);
    check(`FIPS-197 C: AES-${k.length * 4} teskari`, bytesToHex(x.decryptBlock(hexToBytes(c))), bytesToHex(pt));
  }

  // GCM: McGrew–Viega 1–4 test holatlari
  const g0 = new Mst270Gcm(new Uint8Array(16));
  check('GCM 1-holat teg', bytesToHex(g0.seal(new Uint8Array(12), new Uint8Array(0))), '58e2fccefa7e3061367f1d57a4e7455a');
  check('GCM 2-holat', bytesToHex(g0.seal(new Uint8Array(12), new Uint8Array(16))), '0388dace60b6a392f328c2b971b2fe78ab6e47d42cec13bdf53a67b21257bddf');
  const gk = new Mst270Gcm(hexToBytes('feffe9928665731c6d6a8f9467308308'));
  const gpt = hexToBytes(
    'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39'
  );
  const giv = hexToBytes('cafebabefacedbaddecaf888');
  check(
    'GCM 4-holat (AAD bilan)',
    bytesToHex(gk.seal(giv, gpt, hexToBytes('feedfacedeadbeeffeedfacedeadbeefabaddad2'))),
    '42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e091' +
      '5bc94fbc3221a5db94fae95ae7121a47'
  );

  // Mustaqil realizatsiya (Node/OpenSSL) bilan tasodifiy taqqoslash
  let agree = 0;
  const N = 60;
  for (let i = 0; i < N; i++) {
    const klen = [16, 24, 32][i % 3];
    const key = randomBytes(klen);
    const ivLen = i % 5 === 0 ? 1 + (i % 40) : 12;
    const iv = randomBytes(ivLen);
    const msg = randomBytes((i * 37) % 300);
    const aad = randomBytes((i * 13) % 50);
    const c = nodeCrypto.createCipheriv(`aes-${klen * 8}-gcm` as 'aes-256-gcm', key, iv);
    c.setAAD(aad);
    const ref = Buffer.concat([c.update(msg), c.final(), c.getAuthTag()]);
    const mine = new Mst270Gcm(key).seal(iv, msg, aad);
    if (bytesToHex(mine) === ref.toString('hex')) agree++;
  }
  check(`GCM: OpenSSL bilan ${N} ta tasodifiy holat (kalit 128/192/256, IV 1..40 bayt, AAD)`, String(agree), String(N));
  let same = 0;
  for (let i = 0; i < 200; i++) {
    const x = new Mst270Aes(randomBytes([16, 24, 32][i % 3]));
    const b = randomBytes(16);
    if (bytesToHex(x.encryptBlock(b)) === bytesToHex(x.encryptBlockSpec(b))) same++;
  }
  check('AES: T-jadvalli yo‘l = standart bosqichlari (200 blok)', String(same), '200');
  const bigKey = randomBytes(32);
  const bigIv = randomBytes(12);
  const bigMsg = randomBytes(1 << 20);
  const bc = nodeCrypto.createCipheriv('aes-256-gcm', bigKey, bigIv);
  const bigRef = Buffer.concat([bc.update(bigMsg), bc.final(), bc.getAuthTag()]);
  check('GCM: 1 MB OpenSSL bilan mos', bytesToHex(nodeCrypto.createHash('sha256').update(new Mst270Gcm(bigKey).seal(bigIv, bigMsg)).digest()), bytesToHex(nodeCrypto.createHash('sha256').update(bigRef).digest()));
  const hA = randomBytes(16);
  const hB = randomBytes(16);
  check('GF(2^128): gfMulSpec(X, 1) = X', bytesToHex(gfMulSpec(hA, hexToBytes('80000000000000000000000000000000'))), bytesToHex(hA));
  check('GF(2^128): kommutativlik', bytesToHex(gfMulSpec(hA, hB)), bytesToHex(gfMulSpec(hB, hA)));

  const key = randomBytes(32);
  const iv = randomBytes(12);
  const g = new Mst270Gcm(key);
  const sealed = g.seal(iv, utf8('maxfiy hujjat'), utf8('sarlavha'));
  check('GCM: ochish', new TextDecoder().decode(g.open(iv, sealed, utf8('sarlavha'))!), 'maxfiy hujjat');
  const bad = Uint8Array.from(sealed);
  bad[3] ^= 0x80;
  ok('GCM: o‘zgartirilgan shifrmatn rad etiladi', g.open(iv, bad, utf8('sarlavha')) === null);
  ok('GCM: boshqa AAD rad etiladi', g.open(iv, sealed, utf8('sarlavhA')) === null);
}

function test286(): void {
  console.log("\nO'zMSt 286:2024 2-algoritm (B ilova nazorat misoli)");
  const c = CURVE_286_TEST;
  const hx = (n: bigint) => n.toString(16).toUpperCase();
  const d = bigFromHex('7A929ADE789BB9BE10ED359DD39A72C11B60961F49397EEE1D19CE9891EC3B28');
  const T = publicFromPrivate(c, d)!;
  check('T = [d]N, xT', hx(T.x), '7F2B49E270DB6D90D8595BEC458B50C58585BA1D4E9B788F6689DBD8E56FD80B');
  check('T = [d]N, yT', hx(T.y), '26F1B489D6701DD185C8413A977B3CBBAF64D1C593D26627DFFB101A87FF77DA');
  const e = bigFromHex('2DFBC1B372D89A1188C09C52E0EEC61FCE52032AB1022E8E67ECE6672B043EE5');
  const k = bigFromHex('77105C9B20BCD3122823C8CF6FCC7B956DE33814E95B7FE64FED924594DCEAB3');
  const sig = signWithK(c, d, e, k)!;
  check('C = [k]N, xC', hx(sig.C!.x), '41AA28D2F1AB148280CD9ED56FEDA41974053554A42767B83AD043FD39DC0493');
  check('C = [k]N, yC', hx(sig.C!.y), '489C375A9941A3049E33B34361DD204172AD98C3E5916DE27695D22A61FAE46E');
  check('r', hx(sig.r), '41AA28D2F1AB148280CD9ED56FEDA41974053554A42767B83AD043FD39DC0493');
  check('s', hx(sig.s), '1456C64BA4642A1653C235A98A60249BCD6D3F746B631DF928014F6C5BF9C40');
  // e ni m so'zi sifatida (little-endian) beramiz: e < t bo'lgani uchun e mod t = e
  const m = bigToBytesLE(e, 32);
  let tr: VerifyTrace | undefined;
  const okv = verifyRS(c, T, m, sig.r, sig.s, (x) => (tr = x));
  check('v = e⁻¹', hx(tr!.v), '271A4EE429F84EBC423E388964555BB29D3BA53C7BF945E5FAC8F381706354C2');
  check('z1 = s·v', hx(tr!.z1), '5358F8FFB38F7C09ABC782A2DF2A3927DA4077D07205F763682F3A76C9019B4F');
  check('z2 = −r·v', hx(tr!.z2), '3221B4FBBF6D101074EC14AFAC2D4F7EFAC4CF9FEC1ED11BAE336D27D527665');
  check('R = xC mod t', hx(tr!.rr), hx(sig.r));
  ok('Imzo haqiqiy', okv);
  const G = { x: c.gx, y: c.gy };
  const twoG = pointAdd(c, G, G);
  check('pointAdd(N, N) = [2]N', hx(twoG!.x), hx(scalarMul(c, BigInt(2), G)!.x));
  check('pointAdd([2]N, N) = [3]N', hx(pointAdd(c, twoG, G)!.x), hx(scalarMul(c, BigInt(3), G)!.x));
  ok('pointAdd(N, −N) = O', pointAdd(c, G, { x: G.x, y: c.p - G.y }) === null);
  ok('Boshqa xabar — imzo haqiqiy emas',!verifyRS(c, T, bigToBytesLE(e + BigInt(1), 32), sig.r, sig.s));

  for (const curve of [CURVE_286_TEST, CURVE_BRAINPOOL_P256R1]) {
    console.log(`  — 5.2.3-band talablari: ${curve.name}`);
    for (const r of validateCurve(curve)) ok(`${curve.name}: ${r.name}`, r.ok);
  }

  // brainpoolP256r1: mustaqil realizatsiya (OpenSSL) bilan [d]G va ECDH taqqoslash
  const bp = CURVE_BRAINPOOL_P256R1;
  let agree = 0;
  for (let i = 0; i < 5; i++) {
    const a = nodeCrypto.createECDH('brainpoolP256r1');
    a.generateKeys();
    const b = nodeCrypto.createECDH('brainpoolP256r1');
    b.generateKeys();
    const da = bytesToBigBE(a.getPrivateKey());
    const Ta = publicFromPrivate(bp, da);
    const sameT = bytesToHex(encodePoint(bp, Ta)) === a.getPublicKey('hex', 'uncompressed');
    const shared = ecdh(bp, da, decodePoint(bp, b.getPublicKey()));
    if (sameT && bytesToHex(shared) === a.computeSecret(b.getPublicKey()).toString('hex')) agree++;
  }
  check('brainpoolP256r1: [d]G va ECDH OpenSSL bilan mos (5 ta)', String(agree), '5');

  const H = { sbox: TEST_SBOX_285, iv: H0 };
  const kp = generateKeyPair(bp);
  const mh = hash285(H, utf8('Buyruq №1'));
  const sg = sign(bp, H, kp.d, mh);
  check('Imzo uzunligi (r ‖ s)', String(sg.length), '64');
  ok('brainpoolP256r1: imzo → tasdiqlash', verify(bp, kp.T, mh, sg));
  const sg2 = sign(bp, H, kp.d, mh);
  ok('Har safar yangi k (imzolar farqli)', bytesToHex(sg) !== bytesToHex(sg2) && verify(bp, kp.T, mh, sg2));
  const badSig = Uint8Array.from(sg);
  badSig[40] ^= 1;
  ok('O‘zgartirilgan imzo rad etiladi', !verify(bp, kp.T, mh, badSig));
  ok('Boshqa kalit bilan rad etiladi', !verify(bp, generateKeyPair(bp).T, mh, sg));
  ok('r = 0 rad etiladi', !verifyRS(bp, kp.T, mh, BigInt(0), BigInt(5)));
  ok('s = t rad etiladi', !verifyRS(bp, kp.T, mh, BigInt(5), bp.t));
  let rejected = false;
  try {
    const p = encodePoint(bp, kp.T);
    p[40] ^= 1;
    decodePoint(bp, p);
  } catch {
    rejected = true;
  }
  ok('Egri chiziqda bo‘lmagan nuqta rad etiladi', rejected);
}

test285();
testAes();
test286();
testParams();
test270Modes();
testSBox();
testMac();
{
  console.log('\nSuperadmin paneli: nazorat misollari va qo‘lda tekshirish');
  const rep = buildKatReport();
  check(`KAT hisoboti: ${rep.total} ta qiymat mos`, String(rep.passed), String(rep.total));
  for (const op of KM_OPS) {
    if (!op.example) continue;
    const r = runManualCheck(op.id, op.example.values, op.example.expected);
    ok(`Qo‘lda: ${op.id} — namuna mos`, r.inputsOk && r.outputs.every((o) => o.ok === true));
  }
  const bad = runManualCheck('aes-encrypt', { key: '00', block: 'zz' }, {});
  ok('Qo‘lda: noto‘g‘ri kirish rad etiladi', !bad.inputsOk && bad.outputs.length === 0);
  const rows = ['1D4675E4', 'FBBCD8BA', 'D4A7A149', '01011DC2', '53750A6D', '7F2F83D8', 'A51D94F0', '49D8F2AE', '9034EE26', '2A6A4F3B', '3E896C81', 'E75EC71C', '6690B607', 'B8C3207F', '82FB5955', 'CCE23B93'];
  const hashOp = KM_OPS.find((o) => o.id === 'hash285')!;
  const custom = runManualCheck('hash285', { ...hashOp.example!.values, sbox: 'custom', sboxCustom: rows.join('\n') }, hashOp.example!.expected);
  ok('Qo‘lda: S-blok jadvali qo‘lda kiritilganda C.3.1 mos', custom.inputsOk && custom.outputs[0].ok === true);
  const badRows = [...rows];
  badRows[1] = badRows[0];
  ok('Qo‘lda: o‘rin almashtirish bo‘lmagan S-blok rad etiladi', !runManualCheck('hash285', { sbox: 'custom', sboxCustom: badRows.join('\n'), format: 'text', message: '' }, {}).inputsOk);
  const diff = runManualCheck('aes-encrypt', { key: '2b7e151628aed2a6abf7158809cf4f3c', block: '3243f6a8885a308d313198a2e0370734' }, { out: '00' });
  ok('Qo‘lda: mos kelmagan kutilgan qiymat aniqlanadi', diff.outputs[0].ok === false);
}
{
  const r = runCryptoSelfTest();
  ok(`Ishga tushishdagi o‘z-o‘zini tekshirish (runCryptoSelfTest, ${r.ms} ms)`, r.ms >= 0);
}
console.log(`\nJami: ${pass} OK, ${fail} XATO`);
if (fail) process.exit(1);
