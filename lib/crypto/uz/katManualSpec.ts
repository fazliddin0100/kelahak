/**
 * Kriptomodulni qo'lda tekshirish: amallar tavsifi (brauzer va server uchun umumiy, kriptografik kod yo'q).
 * Yozuv turlari:
 *  - hex   — baytlar ketma-ketligi (O'zMSt 270 2-algoritm, GCM, ma'lumotlar);
 *  - words — standart so'z yozuvi: katta so'z chapda (O'zMSt 270 3-algoritm, 285), ichida little-endian baytlar;
 *  - int   — o'n oltilik butun son (O'zMSt 286);
 *  - text  — UTF-8 matn; sbox — 16 qator × 8 o'n oltilik raqam (satr i, ustunlar π8 … π1).
 */

export type KmFieldKind = 'hex' | 'words' | 'int' | 'text' | 'sbox' | 'select';
export type KmField = {
  name: string;
  label: string;
  kind: KmFieldKind;
  /** Ruxsat etilgan uzunliklar (baytlarda); bo'lmasa — 0..max */
  lengths?: number[];
  max?: number;
  optional?: boolean;
  options?: { value: string; label: string }[];
  /** Faqat boshqa maydon shu qiymatda bo'lsa ko'rsatiladi */
  showIf?: { field: string; value: string };
  hint?: string;
};
export type KmOutput = { name: string; label: string; kind: 'hex' | 'words' | 'int' | 'bool' };
export type KmOp = {
  id: string;
  group: string;
  title: string;
  note?: string;
  fields: KmField[];
  outputs: KmOutput[];
  /** Standartdagi namuna (formani to'ldirish uchun) */
  example?: { source: string; values: Record<string, string>; expected: Record<string, string> };
};

export const KM_MAX_DATA = 32 * 1024; // bayt

const SBOX_FIELDS: KmField[] = [
  {
    name: 'sbox',
    label: 'O‘rniga qo‘yish bloki',
    kind: 'select',
    options: [
      { value: 'test', label: 'O‘zMSt 285 C ilovasi (sinov)' },
      { value: 'custom', label: 'Qo‘lda kiritish' },
    ],
    hint: 'Tizimning maxfiy S-bloki bu yerda ishlatilmaydi.',
  },
  {
    name: 'sboxCustom',
    label: 'S-blok jadvali',
    kind: 'sbox',
    showIf: { field: 'sbox', value: 'custom' },
    hint: '16 qator, har birida 8 ta o‘n oltilik raqam (π8 … π1), masalan: 1D4675E4',
  },
];

const CURVE_FIELD: KmField = {
  name: 'curve',
  label: 'Egri chiziq',
  kind: 'select',
  options: [
    { value: 'test', label: 'O‘zMSt 286 B ilovasi (sinov)' },
    { value: 'brainpool', label: 'brainpoolP256r1 (tizimning ishchi egri chizig‘i)' },
  ],
};

const C31_K1 = '733D2C20 65686573 74746769 79676120 626E7373 20657369 326C6568 33206D54';
const D286 = '7A929ADE789BB9BE10ED359DD39A72C11B60961F49397EEE1D19CE9891EC3B28';
const E286 = '2DFBC1B372D89A1188C09C52E0EEC61FCE52032AB1022E8E67ECE6672B043EE5';
const K286 = '77105C9B20BCD3122823C8CF6FCC7B956DE33814E95B7FE64FED924594DCEAB3';
const XT = '7F2B49E270DB6D90D8595BEC458B50C58585BA1D4E9B788F6689DBD8E56FD80B';
const YT = '26F1B489D6701DD185C8413A977B3CBBAF64D1C593D26627DFFB101A87FF77DA';
const R286 = '41AA28D2F1AB148280CD9ED56FEDA41974053554A42767B83AD043FD39DC0493';
const S286 = '1456C64BA4642A1653C235A98A60249BCD6D3F746B631DF928014F6C5BF9C40';
const GCM_PT =
  'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39';
const GCM_CT =
  '42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e091';

const G270_2 = 'O‘zMSt 270 — 2-algoritm (AES)';
const G270_3 = 'O‘zMSt 270 — 3-algoritm (64 bitli blok)';
const G285 = 'O‘zMSt 285 — xesh funksiyasi';
const G286 = 'O‘zMSt 286 — ERI';

const AES_KEY: KmField = { name: 'key', label: 'Kalit (K)', kind: 'hex', lengths: [16, 24, 32], hint: '128, 192 yoki 256 bit' };
const B64_KEY: KmField = { name: 'key', label: 'Kalit (K), 256 bit', kind: 'words', lengths: [32], hint: 'So‘zlar yozuvida, masalan 733D2C20 65686573 …' };
const SYNC: KmField = { name: 'sync', label: 'Sinxrojo‘natma (S), 64 bit', kind: 'words', lengths: [8] };

export const KM_OPS: KmOp[] = [
  {
    id: 'aes-encrypt',
    group: G270_2,
    title: 'Blokni shifrlash',
    fields: [AES_KEY, { name: 'block', label: 'Ochiq matn bloki (128 bit)', kind: 'hex', lengths: [16] }],
    outputs: [{ name: 'out', label: 'Shifrmatn', kind: 'hex' }],
    example: {
      source: 'O‘zMSt 270, B ilova',
      values: { key: '2b7e151628aed2a6abf7158809cf4f3c', block: '3243f6a8885a308d313198a2e0370734' },
      expected: { out: '3925841d02dc09fbdc118597196a0b32' },
    },
  },
  {
    id: 'aes-decrypt',
    group: G270_2,
    title: 'Blokni dastlabki matnga o‘girish',
    fields: [AES_KEY, { name: 'block', label: 'Shifrmatn bloki (128 bit)', kind: 'hex', lengths: [16] }],
    outputs: [{ name: 'out', label: 'Ochiq matn', kind: 'hex' }],
    example: {
      source: 'FIPS-197, C.3',
      values: { key: '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', block: '8ea2b7ca516745bfeafc49904b496089' },
      expected: { out: '00112233445566778899aabbccddeeff' },
    },
  },
  {
    id: 'gcm-seal',
    group: G270_2,
    title: 'GCM: shifrlash va teg hisoblash',
    fields: [
      AES_KEY,
      { name: 'iv', label: 'Vektor (IV)', kind: 'hex', lengths: undefined, max: 128, hint: 'Odatda 96 bit (12 bayt)' },
      { name: 'pt', label: 'Ochiq matn (P)', kind: 'hex', max: KM_MAX_DATA, optional: true },
      { name: 'aad', label: 'Qo‘shimcha ma’lumot (AAD)', kind: 'hex', max: KM_MAX_DATA, optional: true },
    ],
    outputs: [
      { name: 'ct', label: 'Shifrmatn (C)', kind: 'hex' },
      { name: 'tag', label: 'Autentifikatsiya tegi (T)', kind: 'hex' },
    ],
    example: {
      source: 'NIST SP 800-38D, Test Case 4',
      values: { key: 'feffe9928665731c6d6a8f9467308308', iv: 'cafebabefacedbaddecaf888', pt: GCM_PT, aad: 'feedfacedeadbeeffeedfacedeadbeefabaddad2' },
      expected: { ct: GCM_CT, tag: '5bc94fbc3221a5db94fae95ae7121a47' },
    },
  },
  {
    id: 'gcm-open',
    group: G270_2,
    title: 'GCM: tegni tekshirish va ochish',
    fields: [
      AES_KEY,
      { name: 'iv', label: 'Vektor (IV)', kind: 'hex', max: 128 },
      { name: 'ct', label: 'Shifrmatn (C)', kind: 'hex', max: KM_MAX_DATA, optional: true },
      { name: 'tag', label: 'Teg (T)', kind: 'hex', lengths: [16] },
      { name: 'aad', label: 'Qo‘shimcha ma’lumot (AAD)', kind: 'hex', max: KM_MAX_DATA, optional: true },
    ],
    outputs: [
      { name: 'valid', label: 'Teg to‘g‘ri', kind: 'bool' },
      { name: 'pt', label: 'Ochiq matn (P)', kind: 'hex' },
    ],
    example: {
      source: 'NIST SP 800-38D, Test Case 2',
      values: { key: '00000000000000000000000000000000', iv: '000000000000000000000000', ct: '0388dace60b6a392f328c2b971b2fe78', tag: 'ab6e47d42cec13bdf53a67b21257bddf', aad: '' },
      expected: { valid: 'ha', pt: '00000000000000000000000000000000' },
    },
  },
  {
    id: 'b64-encrypt',
    group: G270_3,
    title: 'Oddiy almashtirish: shifrlash',
    fields: [...SBOX_FIELDS, B64_KEY, { name: 'block', label: 'Ochiq matn bloki (64 bit)', kind: 'words', lengths: [8] }],
    outputs: [{ name: 'out', label: 'Shifrmatn bloki', kind: 'words' }],
    example: {
      source: 'O‘zMSt 285, C.3.1 (s1 = E_K1(h1))',
      values: { sbox: 'test', key: C31_K1, block: '00000000 00000000' },
      expected: { out: '42ABBCCE 32BC0B1B' },
    },
  },
  {
    id: 'b64-decrypt',
    group: G270_3,
    title: 'Oddiy almashtirish: dastlabki matnga o‘girish',
    fields: [...SBOX_FIELDS, B64_KEY, { name: 'block', label: 'Shifrmatn bloki (64 bit)', kind: 'words', lengths: [8] }],
    outputs: [{ name: 'out', label: 'Ochiq matn bloki', kind: 'words' }],
    example: {
      source: 'O‘zMSt 285, C.3.1 (D_K1(s1) = h1)',
      values: { sbox: 'test', key: C31_K1, block: '42ABBCCE 32BC0B1B' },
      expected: { out: '00000000 00000000' },
    },
  },
  {
    id: 'b64-gamma',
    group: G270_3,
    title: 'Gammalash (shifrlash = ochish)',
    note: 'Standartda bu rejim uchun raqamli misol yo‘q.',
    fields: [...SBOX_FIELDS, B64_KEY, SYNC, { name: 'data', label: 'Ma’lumot (baytlar)', kind: 'hex', max: KM_MAX_DATA }],
    outputs: [{ name: 'out', label: 'Natija (baytlar)', kind: 'hex' }],
  },
  {
    id: 'b64-cfb-encrypt',
    group: G270_3,
    title: 'Teskari aloqali gammalash: shifrlash',
    note: 'Standartda bu rejim uchun raqamli misol yo‘q.',
    fields: [...SBOX_FIELDS, B64_KEY, SYNC, { name: 'data', label: 'Ochiq matn (baytlar)', kind: 'hex', max: KM_MAX_DATA }],
    outputs: [{ name: 'out', label: 'Shifrmatn (baytlar)', kind: 'hex' }],
  },
  {
    id: 'b64-cfb-decrypt',
    group: G270_3,
    title: 'Teskari aloqali gammalash: ochish',
    note: 'Standartda bu rejim uchun raqamli misol yo‘q.',
    fields: [...SBOX_FIELDS, B64_KEY, SYNC, { name: 'data', label: 'Shifrmatn (baytlar)', kind: 'hex', max: KM_MAX_DATA }],
    outputs: [{ name: 'out', label: 'Ochiq matn (baytlar)', kind: 'hex' }],
  },
  {
    id: 'b64-imito',
    group: G270_3,
    title: 'Imitoqo‘shilma',
    note: 'Standartda bu rejim uchun raqamli misol yo‘q.',
    fields: [
      ...SBOX_FIELDS,
      B64_KEY,
      { name: 'data', label: 'Ma’lumot (baytlar)', kind: 'hex', max: KM_MAX_DATA },
      {
        name: 'l',
        label: 'Uzunlik l',
        kind: 'select',
        options: ['32', '24', '16', '8'].map((v) => ({ value: v, label: `${v} bit` })),
      },
    ],
    outputs: [{ name: 'out', label: 'Imitoqo‘shilma I_l', kind: 'words' }],
  },
  {
    id: 'hash285',
    group: G285,
    title: 'Xesh qiymatini hisoblash',
    fields: [
      ...SBOX_FIELDS,
      { name: 'h0', label: 'Boshlang‘ich xesh qiymati (H)', kind: 'words', lengths: [32], optional: true, hint: 'Bo‘sh — 0' },
      {
        name: 'format',
        label: 'Xabar yozuvi',
        kind: 'select',
        options: [
          { value: 'text', label: 'Matn (UTF-8)' },
          { value: 'hex', label: 'Baytlar (hex)' },
        ],
      },
      { name: 'message', label: 'Xabar (M)', kind: 'text', max: KM_MAX_DATA, optional: true },
    ],
    outputs: [{ name: 'out', label: 'Xesh qiymati h(M)', kind: 'words' }],
    example: {
      source: 'O‘zMSt 285, C.3.1',
      values: { sbox: 'test', h0: '', format: 'text', message: 'This is message, length=32 bytes' },
      expected: { out: 'FAFF37A6 15A81669 1CFF3EF8 B68CA247 E09525F3 9F811983 2EB81975 D366C4B1' },
    },
  },
  {
    id: 'hmac285',
    group: G285,
    title: 'HMAC (O‘zMSt 285 asosida)',
    note: 'HMAC standartda yo‘q (RFC 2104 sxemasi, xesh — O‘zMSt 285); raqamli misol yo‘q.',
    fields: [
      ...SBOX_FIELDS,
      { name: 'key', label: 'Kalit', kind: 'hex', max: 1024 },
      {
        name: 'format',
        label: 'Xabar yozuvi',
        kind: 'select',
        options: [
          { value: 'text', label: 'Matn (UTF-8)' },
          { value: 'hex', label: 'Baytlar (hex)' },
        ],
      },
      { name: 'message', label: 'Xabar', kind: 'text', max: KM_MAX_DATA, optional: true },
    ],
    outputs: [{ name: 'out', label: 'HMAC (baytlar)', kind: 'hex' }],
  },
  {
    id: 'sig-public',
    group: G286,
    title: 'Ochiq kalitni hosil qilish',
    fields: [CURVE_FIELD, { name: 'd', label: 'Imzo kaliti (d)', kind: 'int' }],
    outputs: [
      { name: 'xT', label: 'Ochiq kalit T, x', kind: 'int' },
      { name: 'yT', label: 'Ochiq kalit T, y', kind: 'int' },
    ],
    example: { source: 'O‘zMSt 286, B ilova', values: { curve: 'test', d: D286 }, expected: { xT: XT, yT: YT } },
  },
  {
    id: 'sig-sign',
    group: G286,
    title: 'Imzo hosil qilish (berilgan k bilan)',
    fields: [
      CURVE_FIELD,
      { name: 'd', label: 'Imzo kaliti (d)', kind: 'int' },
      { name: 'e', label: 'Xesh qiymatidan olingan son (e)', kind: 'int' },
      { name: 'k', label: 'Tasodifiy son (k)', kind: 'int' },
    ],
    outputs: [
      { name: 'xC', label: 'C = [k]N, x', kind: 'int' },
      { name: 'yC', label: 'C = [k]N, y', kind: 'int' },
      { name: 'r', label: 'r', kind: 'int' },
      { name: 's', label: 's', kind: 'int' },
    ],
    example: {
      source: 'O‘zMSt 286, B ilova',
      values: { curve: 'test', d: D286, e: E286, k: K286 },
      expected: {
        xC: R286,
        yC: '489C375A9941A3049E33B34361DD204172AD98C3E5916DE27695D22A61FAE46E',
        r: R286,
        s: S286,
      },
    },
  },
  {
    id: 'sig-verify',
    group: G286,
    title: 'Imzoni tekshirish',
    fields: [
      CURVE_FIELD,
      { name: 'xT', label: 'Ochiq kalit T, x', kind: 'int' },
      { name: 'yT', label: 'Ochiq kalit T, y', kind: 'int' },
      { name: 'e', label: 'Son (e)', kind: 'int' },
      { name: 'r', label: 'Imzo (r)', kind: 'int' },
      { name: 's', label: 'Imzo (s)', kind: 'int' },
    ],
    outputs: [
      { name: 'v', label: 'v = e⁻¹ mod t', kind: 'int' },
      { name: 'z1', label: 'z1 = s·v mod t', kind: 'int' },
      { name: 'z2', label: 'z2 = −r·v mod t', kind: 'int' },
      { name: 'R', label: 'R = xC mod t', kind: 'int' },
      { name: 'valid', label: 'Imzo haqiqiy', kind: 'bool' },
    ],
    example: {
      source: 'O‘zMSt 286, B ilova',
      values: { curve: 'test', xT: XT, yT: YT, e: E286, r: R286, s: S286 },
      expected: {
        v: '271A4EE429F84EBC423E388964555BB29D3BA53C7BF945E5FAC8F381706354C2',
        z1: '5358F8FFB38F7C09ABC782A2DF2A3927DA4077D07205F763682F3A76C9019B4F',
        z2: '3221B4FBBF6D101074EC14AFAC2D4F7EFAC4CF9FEC1ED11BAE336D27D527665',
        R: R286,
        valid: 'ha',
      },
    },
  },
];

export type KmCheck = { field: string; label: string; ok: boolean; message: string };
export type KmResultOutput = { name: string; label: string; actual: string; expected?: string; ok?: boolean; message?: string };
export type KmResult = { op: string; inputsOk: boolean; inputChecks: KmCheck[]; outputs: KmResultOutput[]; ms: number };
