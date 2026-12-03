/**
 * Standartlardagi nazorat misollari (KAT) bo'yicha hisobot: kirish qiymatlari, standartda berilgan (kutilgan)
 * chiqish va kriptomodul hozir hisoblagan (olingan) chiqish. Superadmin panelida ko'rsatiladi.
 * Faqat standartlardagi OCHIQ sinov qiymatlari ishlatiladi — tizim S-bloki va kalitlari bu yerda qatnashmaydi.
 */
import { bigFromHex, bigToBytesLE, bytesToHex, hexToBytes, leToWordHex, utf8, wordHexToLe } from './bytes';
import { Mst270Aes, Mst270Gcm } from './mst270Aes';
import { Mst270Block64 } from './mst270Block64';
import { Mst285Hash } from './mst285Hash';
import { CURVE_286_TEST, type VerifyTrace, publicFromPrivate, signWithK, verifyRS } from './mst286Sign';
import { systemHashParamsOrNull } from './params';
import { MST285_C31, MST285_C32, TEST_SBOX_285 } from './testVectors';

export type KatField = { label: string; value: string };
export type KatOutput = { label: string; expected: string; actual: string; ok: boolean };
export type KatCase = { title: string; source: string; inputs: KatField[]; outputs: KatOutput[] };
export type KatSection = { standard: string; algorithm: string; note?: string; params?: KatField[]; cases: KatCase[] };
export type KatReport = {
  generatedAt: string;
  ms: number;
  total: number;
  passed: number;
  systemSBox: boolean;
  sections: KatSection[];
};

const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();

function out(label: string, expected: string, compute: () => string): KatOutput {
  let actual: string;
  try {
    actual = compute();
  } catch (e) {
    actual = `xato: ${e instanceof Error ? e.message : String(e)}`;
  }
  return { label, expected, actual, ok: norm(actual) === norm(expected) };
}

const hx = (n: bigint) => n.toString(16).toUpperCase();

function aesSection(): KatSection {
  const cases: KatCase[] = [];
  const k128 = '2b7e151628aed2a6abf7158809cf4f3c';
  const pt = '3243f6a8885a308d313198a2e0370734';
  const ct = '3925841d02dc09fbdc118597196a0b32';
  cases.push({
    title: 'Shifrlash misoli (128 bitli kalit)',
    source: 'O‘zMSt 270:2024, B ilova',
    inputs: [
      { label: 'Kalit (K)', value: k128 },
      { label: 'Ochiq matn (Input)', value: pt },
    ],
    outputs: [
      out('Shifrmatn (Output)', ct, () => bytesToHex(new Mst270Aes(hexToBytes(k128)).encryptBlock(hexToBytes(pt)))),
      out('Shifrmatn — standart bosqichlari bo‘yicha', ct, () => bytesToHex(new Mst270Aes(hexToBytes(k128)).encryptBlockSpec(hexToBytes(pt)))),
      out('Teskari almashtirish (ochiq matn)', pt, () => bytesToHex(new Mst270Aes(hexToBytes(k128)).decryptBlock(hexToBytes(ct)))),
    ],
  });

  const expansions: [string, string, number, string][] = [
    ['B.1', k128, 43, 'b6630ca6'],
    ['B.2', '8e73b0f7da0e6452c810f32b809079e562f8ead2522c6b7b', 51, '01002202'],
    ['B.3', '603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4', 59, '706c631e'],
  ];
  for (const [id, key, i, w] of expansions) {
    cases.push({
      title: `Kalitni kengaytirish (${key.length * 4} bit)`,
      source: `O‘zMSt 270:2024, ${id}`,
      inputs: [{ label: 'Kalit (K)', value: key }],
      outputs: [out(`Oxirgi raund so‘zi w${i}`, w, () => new Mst270Aes(hexToBytes(key)).roundWord(i).toString(16).padStart(8, '0'))],
    });
  }

  const fipsPt = '00112233445566778899aabbccddeeff';
  const fips: [string, string, string][] = [
    ['C.1', '000102030405060708090a0b0c0d0e0f', '69c4e0d86a7b0430d8cdb78070b4c55a'],
    ['C.2', '000102030405060708090a0b0c0d0e0f1011121314151617', 'dda97ca4864cdfe06eaf70a0ec0d7191'],
    ['C.3', '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', '8ea2b7ca516745bfeafc49904b496089'],
  ];
  for (const [id, key, c] of fips) {
    cases.push({
      title: `Blokni shifrlash, ${key.length * 4} bitli kalit`,
      source: `FIPS-197, ${id} (O‘zMSt 270 2-algoritmi bilan bir xil)`,
      inputs: [
        { label: 'Kalit (K)', value: key },
        { label: 'Ochiq matn', value: fipsPt },
      ],
      outputs: [
        out('Shifrmatn', c, () => bytesToHex(new Mst270Aes(hexToBytes(key)).encryptBlock(hexToBytes(fipsPt)))),
        out('Teskari almashtirish (ochiq matn)', fipsPt, () => bytesToHex(new Mst270Aes(hexToBytes(key)).decryptBlock(hexToBytes(c)))),
      ],
    });
  }

  const zero16 = '00000000000000000000000000000000';
  const zeroIv = '000000000000000000000000';
  const gk = 'feffe9928665731c6d6a8f9467308308';
  const giv = 'cafebabefacedbaddecaf888';
  const gpt64 =
    'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255';
  const gct64 =
    '42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e091473f5985';
  const gaad = 'feedfacedeadbeeffeedfacedeadbeefabaddad2';
  const gcm: { n: number; key: string; iv: string; pt: string; aad: string; ct: string; tag: string }[] = [
    { n: 1, key: zero16, iv: zeroIv, pt: '', aad: '', ct: '', tag: '58e2fccefa7e3061367f1d57a4e7455a' },
    { n: 2, key: zero16, iv: zeroIv, pt: zero16, aad: '', ct: '0388dace60b6a392f328c2b971b2fe78', tag: 'ab6e47d42cec13bdf53a67b21257bddf' },
    { n: 3, key: gk, iv: giv, pt: gpt64, aad: '', ct: gct64, tag: '4d5c2af327cd64a62cf35abd2ba6fab4' },
    { n: 4, key: gk, iv: giv, pt: gpt64.slice(0, 120), aad: gaad, ct: gct64.slice(0, 120), tag: '5bc94fbc3221a5db94fae95ae7121a47' },
  ];
  for (const g of gcm) {
    const seal = () => new Mst270Gcm(hexToBytes(g.key)).seal(hexToBytes(g.iv), hexToBytes(g.pt), hexToBytes(g.aad));
    const inputs: KatField[] = [
      { label: 'Kalit (K)', value: g.key },
      { label: 'Vektor (IV)', value: g.iv },
      { label: 'Ochiq matn (P)', value: g.pt || '(bo‘sh)' },
    ];
    if (g.aad) inputs.push({ label: 'Qo‘shimcha ma’lumot (AAD)', value: g.aad });
    const outputs: KatOutput[] = [];
    if (g.ct) outputs.push(out('Shifrmatn (C)', g.ct, () => bytesToHex(seal().subarray(0, g.pt.length / 2))));
    outputs.push(out('Autentifikatsiya tegi (T)', g.tag, () => bytesToHex(seal().subarray(g.pt.length / 2))));
    outputs.push(
      out('Ochish: C ‖ T → P', g.pt || '(bo‘sh)', () => {
        const p = new Mst270Gcm(hexToBytes(g.key)).open(hexToBytes(g.iv), hexToBytes(g.ct + g.tag), hexToBytes(g.aad));
        if (!p) return 'rad etildi';
        return bytesToHex(p) || '(bo‘sh)';
      })
    );
    cases.push({ title: `GCM rejimi, ${g.n}-holat`, source: `NIST SP 800-38D / McGrew–Viega, Test Case ${g.n}`, inputs, outputs });
  }

  return {
    standard: 'O‘zMSt 270:2024',
    algorithm: '2-algoritm (128 bitli blok, AES) va GCM rejimi',
    note: 'Qiymatlar baytlar ketma-ketligi (hex) ko‘rinishida, standart yozuvidagidek.',
    cases,
  };
}

const sboxRows = (): KatField[] =>
  Array.from({ length: 16 }, (_, i) => ({
    label: `i = ${i.toString(16).toUpperCase()}`,
    value: Array.from({ length: 8 }, (_, c) => TEST_SBOX_285[7 - c][i].toString(16).toUpperCase()).join(' '),
  }));

function block64Section(): KatSection {
  const v = MST285_C31.steps[0];
  const cases: KatCase[] = v.keys.map((k, i) => ({
    title: `Oddiy almashtirish: kalit K${i + 1}`,
    source: 'O‘zMSt 285:2024, C.3.1 (qadam funksiyasidagi oraliq qiymatlar)',
    inputs: [
      { label: `Kalit K${i + 1} (256 bit)`, value: k },
      { label: `Kirish bloki h${i + 1}`, value: '00000000 00000000' },
    ],
    outputs: [
      out(`Shifrlash: s${i + 1} = E_K${i + 1}(h${i + 1})`, v.s[i], () =>
        leToWordHex(new Mst270Block64(wordHexToLe(k), TEST_SBOX_285).encryptBlock(new Uint8Array(8)))
      ),
      out(`Teskari: D_K${i + 1}(s${i + 1})`, '00000000 00000000', () =>
        leToWordHex(new Mst270Block64(wordHexToLe(k), TEST_SBOX_285).decryptBlock(wordHexToLe(v.s[i])))
      ),
    ],
  }));
  return {
    standard: 'O‘zMSt 270:2024',
    algorithm: '3-algoritm (64 bitli blok), oddiy almashtirish rejimi',
    note:
      'O‘zMSt 270 3-algoritm uchun alohida raqamli misol bermaydi; O‘zMSt 285 C.3.1 dagi oraliq qiymatlar ' +
      '(4 ta kalit va ular bilan shifrlangan bloklar) aynan shu algoritm natijasi. Qiymatlar so‘zlar ko‘rinishida (katta so‘z chapda). ' +
      'Sinov o‘rniga qo‘yish bloki — O‘zMSt 285 C ilovasidan (satr i, ustunlar π8 … π1).',
    params: sboxRows(),
    cases,
  };
}

function hashSection(): KatSection {
  const v = MST285_C31;
  const P = { sbox: TEST_SBOX_285, iv: new Uint8Array(32) };
  const msg = utf8(v.message);
  const h = new Mst285Hash(P, { trace: true });
  let digest = '';
  let tr: ReturnType<() => Mst285Hash['trace']> = undefined;
  try {
    digest = leToWordHex(h.update(msg).digest());
    tr = h.trace;
  } catch {
    /* natijalar "xato" sifatida ko'rsatiladi */
  }
  const need = <T,>(x: T | undefined): T => {
    if (x === undefined) throw new Error('hisoblanmadi');
    return x;
  };
  const c31: KatCase = {
    title: '32 baytli xabar',
    source: 'O‘zMSt 285:2024, C.3.1',
    inputs: [
      { label: 'Xabar (M)', value: `"${v.message}"` },
      { label: 'M so‘zlar ko‘rinishida', value: leToWordHex(msg) },
      { label: 'Boshlang‘ich xesh qiymati (H)', value: '0 (256 bit)' },
    ],
    outputs: [
      ...v.steps[0].keys.map((k, i) => out(`Kalit K${i + 1}`, k, () => leToWordHex(need(tr)[0].keys[i]))),
      out('S = s4 ‖ s3 ‖ s2 ‖ s1', [...v.steps[0].s].reverse().join(' '), () => leToWordHex(need(tr)[0].s)),
      out('Qadam funksiyasi χ(M, H)', v.steps[0].result, () => leToWordHex(need(tr)[0].result)),
      out('Uzunlik bilan qadam χ(L, H)', v.afterL, () => leToWordHex(need(tr)[1].result)),
      out('Xesh qiymati h(M)', v.hash, () => digest),
    ],
  };
  const c32: KatCase = {
    title: '50 baytli xabar',
    source: 'O‘zMSt 285:2024, C.3.2',
    inputs: [
      { label: 'Xabar (M)', value: `"${MST285_C32.message}"` },
      { label: 'Boshlang‘ich xesh qiymati (H)', value: '0 (256 bit)' },
    ],
    outputs: [out('Xesh qiymati h(M)', MST285_C32.hash, () => leToWordHex(new Mst285Hash(P).update(utf8(MST285_C32.message)).digest()))],
  };
  return {
    standard: 'O‘zMSt 285:2024',
    algorithm: '2-algoritm (256 bitli xesh funksiyasi)',
    note: 'Sinov o‘rniga qo‘yish bloki — C ilovasidan (3-algoritm bo‘limidagi jadval). Qiymatlar so‘zlar ko‘rinishida (katta so‘z chapda).',
    cases: [c31, c32],
  };
}

function signSection(): KatSection {
  const c = CURVE_286_TEST;
  const d = '7A929ADE789BB9BE10ED359DD39A72C11B60961F49397EEE1D19CE9891EC3B28';
  const e = '2DFBC1B372D89A1188C09C52E0EEC61FCE52032AB1022E8E67ECE6672B043EE5';
  const k = '77105C9B20BCD3122823C8CF6FCC7B956DE33814E95B7FE64FED924594DCEAB3';
  const r = '41AA28D2F1AB148280CD9ED56FEDA41974053554A42767B83AD043FD39DC0493';
  const s = '1456C64BA4642A1653C235A98A60249BCD6D3F746B631DF928014F6C5BF9C40';
  const dB = bigFromHex(d);
  const eB = bigFromHex(e);
  const T = (() => {
    try {
      return publicFromPrivate(c, dB);
    } catch {
      return null;
    }
  })();
  const sig = (() => {
    try {
      return signWithK(c, dB, eB, bigFromHex(k));
    } catch {
      return null;
    }
  })();
  let tr: VerifyTrace | undefined;
  let valid = false;
  try {
    valid = verifyRS(c, T, bigToBytesLE(eB, 32), bigFromHex(r), bigFromHex(s), (x) => (tr = x));
  } catch {
    valid = false;
  }
  const need = <T,>(x: T | null | undefined): NonNullable<T> => {
    if (x === null || x === undefined) throw new Error('hisoblanmadi');
    return x as NonNullable<T>;
  };
  const keyCase: KatCase = {
    title: 'Ochiq kalitni hosil qilish',
    source: 'O‘zMSt 286:2024, B ilova',
    inputs: [{ label: 'Imzo kaliti (d)', value: d }],
    outputs: [
      out('Ochiq kalit T = [d]N, xT', '7F2B49E270DB6D90D8595BEC458B50C58585BA1D4E9B788F6689DBD8E56FD80B', () => hx(need(T).x)),
      out('Ochiq kalit T = [d]N, yT', '26F1B489D6701DD185C8413A977B3CBBAF64D1C593D26627DFFB101A87FF77DA', () => hx(need(T).y)),
    ],
  };
  const signCase: KatCase = {
    title: 'Imzo hosil qilish',
    source: 'O‘zMSt 286:2024, B ilova',
    inputs: [
      { label: 'Imzo kaliti (d)', value: d },
      { label: 'Xesh qiymatidan olingan son (e)', value: e },
      { label: 'Tasodifiy son (k)', value: k },
    ],
    outputs: [
      out('C = [k]N, xC', '41AA28D2F1AB148280CD9ED56FEDA41974053554A42767B83AD043FD39DC0493', () => hx(need(need(sig).C).x)),
      out('C = [k]N, yC', '489C375A9941A3049E33B34361DD204172AD98C3E5916DE27695D22A61FAE46E', () => hx(need(need(sig).C).y)),
      out('Imzoning r qismi (r = xC mod t)', r, () => hx(need(sig).r)),
      out('Imzoning s qismi (s = r·d + k·e mod t)', s, () => hx(need(sig).s)),
    ],
  };
  const verifyCase: KatCase = {
    title: 'Imzoni tekshirish',
    source: 'O‘zMSt 286:2024, B ilova',
    inputs: [
      { label: 'Ochiq kalit T (xT)', value: '7F2B49E270DB6D90D8595BEC458B50C58585BA1D4E9B788F6689DBD8E56FD80B' },
      { label: 'Ochiq kalit T (yT)', value: '26F1B489D6701DD185C8413A977B3CBBAF64D1C593D26627DFFB101A87FF77DA' },
      { label: 'Son (e)', value: e },
      { label: 'Imzo (r)', value: r },
      { label: 'Imzo (s)', value: s },
    ],
    outputs: [
      out('v = e⁻¹ mod t', '271A4EE429F84EBC423E388964555BB29D3BA53C7BF945E5FAC8F381706354C2', () => hx(need(tr).v)),
      out('z1 = s·v mod t', '5358F8FFB38F7C09ABC782A2DF2A3927DA4077D07205F763682F3A76C9019B4F', () => hx(need(tr).z1)),
      out('z2 = −r·v mod t', '3221B4FBBF6D101074EC14AFAC2D4F7EFAC4CF9FEC1ED11BAE336D27D527665', () => hx(need(tr).z2)),
      out('R = xC mod t', r, () => hx(need(tr).rr)),
      out('Natija (R = r)', 'imzo haqiqiy', () => (valid ? 'imzo haqiqiy' : 'imzo haqiqiy emas')),
    ],
  };
  return {
    standard: 'O‘zMSt 286:2024',
    algorithm: '2-algoritm (elliptik egri chiziqdagi elektron raqamli imzo)',
    note: 'Sinov egri chizig‘i B ilovadan. Butun sonlar o‘n oltilik ko‘rinishda.',
    params: [
      { label: 'Modul p', value: hx(c.p) },
      { label: 'Koeffitsiyent a', value: hx(c.a) },
      { label: 'Koeffitsiyent b', value: hx(c.b) },
      { label: 'Nuqtalar soni w', value: hx(c.w) },
      { label: 'Asos nuqta tartibi t', value: hx(c.t) },
      { label: 'Asos nuqta N, x', value: hx(c.gx) },
      { label: 'Asos nuqta N, y', value: hx(c.gy) },
    ],
    cases: [keyCase, signCase, verifyCase],
  };
}

export function buildKatReport(): KatReport {
  const t0 = Date.now();
  const sections = [aesSection(), block64Section(), hashSection(), signSection()];
  const all = sections.flatMap((s) => s.cases.flatMap((c) => c.outputs));
  let systemSBox = false;
  try {
    systemSBox = systemHashParamsOrNull() !== null;
  } catch {
    systemSBox = false;
  }
  return {
    generatedAt: new Date().toISOString(),
    ms: Date.now() - t0,
    total: all.length,
    passed: all.filter((o) => o.ok).length,
    systemSBox,
    sections,
  };
}
