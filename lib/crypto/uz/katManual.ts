/**
 * Kriptomodulni qo'lda tekshirish: foydalanuvchi kiritgan qiymatlarni tekshiradi, natijani hisoblaydi va
 * (berilgan bo'lsa) kutilgan qiymat bilan solishtiradi. Faqat ochiq sinov parametrlari yoki qo'lda kiritilgan
 * S-blok ishlatiladi — tizimning maxfiy S-bloki va kalitlariga murojaat yo'q.
 */
import { bigToBytesLE, bytesToHex, hexToBytes, leToWordHex, utf8 } from './bytes';
import { KM_OPS, type KmCheck, type KmField, type KmOp, type KmOutput, type KmResult, type KmResultOutput } from './katManualSpec';
import { Mst270Aes, Mst270Gcm } from './mst270Aes';
import { Mst270Block64, type SBox, validateSBox } from './mst270Block64';
import { Mst285Hash } from './mst285Hash';
import { hmac285 } from './mst285Mac';
import {
  CURVE_286_TEST,
  CURVE_BRAINPOOL_P256R1,
  type Curve,
  type Point,
  basePoint,
  invMod,
  isOnCurve,
  mod,
  pointAdd,
  publicFromPrivate,
  scalarMul,
  signWithK,
  verifyRS,
} from './mst286Sign';
import { TEST_SBOX_285 } from './testVectors';

type Parsed = Record<string, unknown>;
const clean = (s: string) => s.replace(/\s+/g, '').replace(/^0x/i, '');
const groupWords = (hex: string) => hex.match(/.{1,8}/g)?.join(' ') ?? '';
const wordsOut = (b: Uint8Array) => groupWords(leToWordHex(b));
const intOut = (n: bigint) => n.toString(16).toUpperCase();
const bytesLabel = (n: number) => `${n} bayt (${n * 8} bit)`;

function parseSBox(text: string): SBox {
  const rows = text
    .split(/[\r\n;]+/)
    .map((r) => r.replace(/\s+/g, ''))
    .filter(Boolean);
  if (rows.length !== 16) throw new Error(`16 qator kerak, ${rows.length} ta kiritilgan`);
  const s: number[][] = Array.from({ length: 8 }, () => new Array<number>(16));
  rows.forEach((row, i) => {
    if (!/^[0-9a-f]{8}$/i.test(row)) throw new Error(`${i + 1}-qator: 8 ta o‘n oltilik raqam kerak`);
    for (let c = 0; c < 8; c++) s[7 - c][i] = parseInt(row[c], 16);
  });
  validateSBox(s);
  return s;
}

function checkLength(f: KmField, n: number): string | null {
  if (f.lengths && !f.lengths.includes(n)) return `uzunlik ${f.lengths.map((l) => `${l}`).join(' / ')} bayt bo‘lishi kerak, kiritilgan: ${n} bayt`;
  if (f.max !== undefined && n > f.max) return `ko‘pi bilan ${f.max} bayt, kiritilgan: ${n} bayt`;
  if (!f.optional && n === 0 && f.kind !== 'text') return 'qiymat kiritilmagan';
  return null;
}

/** Bitta maydonni tekshirish va o'girish */
function parseField(f: KmField, raw: string, all: Record<string, string>): { value?: unknown; message: string; ok: boolean } {
  const v = raw ?? '';
  try {
    switch (f.kind) {
      case 'select': {
        const opt = f.options?.find((o) => o.value === v);
        if (!opt) return { ok: false, message: 'ro‘yxatdan tanlang' };
        return { ok: true, value: v, message: opt.label };
      }
      case 'hex':
      case 'words': {
        const h = clean(v);
        if (h === '' && f.optional) return { ok: true, value: new Uint8Array(0), message: 'bo‘sh' };
        if (/[^0-9a-f]/i.test(h)) return { ok: false, message: 'faqat o‘n oltilik belgilar (0–9, A–F) bo‘lishi kerak' };
        if (h.length % 2 !== 0) return { ok: false, message: `belgilar soni juft bo‘lishi kerak (${h.length} ta)` };
        const b = hexToBytes(h);
        const err = checkLength(f, b.length);
        if (err) return { ok: false, message: err };
        return { ok: true, value: f.kind === 'words' ? b.reverse() : b, message: bytesLabel(b.length) };
      }
      case 'int': {
        const h = clean(v);
        if (!h) return { ok: false, message: 'qiymat kiritilmagan' };
        if (/[^0-9a-f]/i.test(h)) return { ok: false, message: 'o‘n oltilik son bo‘lishi kerak' };
        if (h.length > 130) return { ok: false, message: 'son juda katta' };
        return { ok: true, value: BigInt(`0x${h}`), message: `${BigInt(`0x${h}`).toString(2).length} bitli son` };
      }
      case 'text': {
        const asHex = all.format === 'hex';
        if (asHex) {
          const h = clean(v);
          if (/[^0-9a-f]/i.test(h)) return { ok: false, message: 'faqat o‘n oltilik belgilar bo‘lishi kerak' };
          if (h.length % 2 !== 0) return { ok: false, message: 'belgilar soni juft bo‘lishi kerak' };
          const b = hexToBytes(h);
          const err = checkLength(f, b.length);
          return err ? { ok: false, message: err } : { ok: true, value: b, message: bytesLabel(b.length) };
        }
        const b = utf8(v);
        const err = checkLength(f, b.length);
        return err ? { ok: false, message: err } : { ok: true, value: b, message: `${v.length} belgi, ${bytesLabel(b.length)} (UTF-8)` };
      }
      case 'sbox': {
        const s = parseSBox(v);
        return { ok: true, value: s, message: '8 ta uzel, har biri 0..15 ning o‘rin almashtirishi' };
      }
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

const visible = (f: KmField, values: Record<string, string>) => !f.showIf || values[f.showIf.field] === f.showIf.value;

function curveOf(p: Parsed): Curve {
  return p.curve === 'brainpool' ? CURVE_BRAINPOOL_P256R1 : CURVE_286_TEST;
}
function sboxOf(p: Parsed): SBox {
  return p.sbox === 'custom' ? (p.sboxCustom as SBox) : TEST_SBOX_285;
}

/** Amalga xos qo'shimcha shartlar (masalan, 0 < d < t) */
function extraChecks(op: KmOp, p: Parsed): KmCheck[] {
  const out: KmCheck[] = [];
  if (op.group.startsWith('O‘zMSt 286')) {
    const c = curveOf(p);
    const range = (name: string, label: string) => {
      const x = p[name] as bigint;
      const ok = x > BigInt(0) && x < c.t;
      out.push({ field: name, label, ok, message: ok ? '0 < qiymat < t — bajarildi' : '0 < qiymat < t sharti bajarilmadi' });
    };
    if (op.id === 'sig-public' || op.id === 'sig-sign') range('d', 'Imzo kaliti (d)');
    if (op.id === 'sig-sign') {
      range('e', 'Son (e)');
      range('k', 'Tasodifiy son (k)');
    }
    if (op.id === 'sig-verify') {
      range('e', 'Son (e)');
      const T: Point = { x: p.xT as bigint, y: p.yT as bigint };
      const inField = T.x < c.p && T.y < c.p;
      const on = inField && isOnCurve(c, T);
      out.push({ field: 'xT', label: 'Ochiq kalit T', ok: on, message: on ? 'nuqta egri chiziqda yotadi' : 'nuqta egri chiziqda yotmaydi' });
    }
  }
  return out;
}

const ZERO = BigInt(0);

function compute(op: KmOp, p: Parsed): Record<string, string> {
  const b = (n: string) => p[n] as Uint8Array;
  switch (op.id) {
    case 'aes-encrypt':
      return { out: bytesToHex(new Mst270Aes(b('key')).encryptBlock(b('block'))) };
    case 'aes-decrypt':
      return { out: bytesToHex(new Mst270Aes(b('key')).decryptBlock(b('block'))) };
    case 'gcm-seal': {
      const sealed = new Mst270Gcm(b('key')).seal(b('iv'), b('pt'), b('aad'));
      const n = b('pt').length;
      return { ct: bytesToHex(sealed.subarray(0, n)), tag: bytesToHex(sealed.subarray(n)) };
    }
    case 'gcm-open': {
      const sealed = new Uint8Array(b('ct').length + 16);
      sealed.set(b('ct'));
      sealed.set(b('tag'), b('ct').length);
      const pt = new Mst270Gcm(b('key')).open(b('iv'), sealed, b('aad'));
      return { valid: pt ? 'ha' : 'yo‘q', pt: pt ? bytesToHex(pt) : '— (teg mos emas, matn berilmaydi)' };
    }
    case 'b64-encrypt':
      return { out: wordsOut(new Mst270Block64(b('key'), sboxOf(p)).encryptBlock(b('block'))) };
    case 'b64-decrypt':
      return { out: wordsOut(new Mst270Block64(b('key'), sboxOf(p)).decryptBlock(b('block'))) };
    case 'b64-gamma':
      return { out: bytesToHex(new Mst270Block64(b('key'), sboxOf(p)).gamma(b('sync'), b('data'))) };
    case 'b64-cfb-encrypt':
      return { out: bytesToHex(new Mst270Block64(b('key'), sboxOf(p)).cfbEncrypt(b('sync'), b('data'))) };
    case 'b64-cfb-decrypt':
      return { out: bytesToHex(new Mst270Block64(b('key'), sboxOf(p)).cfbDecrypt(b('sync'), b('data'))) };
    case 'b64-imito':
      return { out: wordsOut(new Mst270Block64(b('key'), sboxOf(p)).imito(b('data'), Number(p.l))) };
    case 'hash285': {
      const iv = b('h0').length ? b('h0') : new Uint8Array(32);
      return { out: wordsOut(new Mst285Hash({ sbox: sboxOf(p), iv }).update(b('message')).digest()) };
    }
    case 'hmac285':
      return { out: bytesToHex(hmac285({ sbox: sboxOf(p), iv: new Uint8Array(32) }, b('key'), b('message'))) };
    case 'sig-public': {
      const T = publicFromPrivate(curveOf(p), p.d as bigint);
      if (!T) throw new Error('T = O (cheksizlikdagi nuqta)');
      return { xT: intOut(T.x), yT: intOut(T.y) };
    }
    case 'sig-sign': {
      const sig = signWithK(curveOf(p), p.d as bigint, p.e as bigint, p.k as bigint);
      if (!sig || !sig.C) throw new Error('Bu k bilan imzo hosil bo‘lmaydi (r = 0 yoki s = 0) — boshqa k tanlang');
      return { xC: intOut(sig.C.x), yC: intOut(sig.C.y), r: intOut(sig.r), s: intOut(sig.s) };
    }
    case 'sig-verify': {
      const c = curveOf(p);
      const [e, r, s] = [p.e as bigint, p.r as bigint, p.s as bigint];
      const T: Point = { x: p.xT as bigint, y: p.yT as bigint };
      const v = invMod(e, c.t);
      const z1 = mod(s * v, c.t);
      const z2 = mod(-r * v, c.t);
      const C = pointAdd(c, scalarMul(c, z1, basePoint(c)), scalarMul(c, z2, T));
      const R = C ? mod(C.x, c.t) : ZERO;
      const rangeOk = r > ZERO && r < c.t && s > ZERO && s < c.t;
      const valid = rangeOk && verifyRS(c, T, bigToBytesLE(e, 32), r, s);
      return { v: intOut(v), z1: intOut(z1), z2: intOut(z2), R: C ? intOut(R) : 'O (cheksizlikdagi nuqta)', valid: valid ? 'ha' : 'yo‘q' };
    }
  }
  throw new Error('Noma’lum amal');
}

/** Kutilgan qiymatni tekshirish va hisoblangan bilan solishtirish */
function compareExpected(o: KmOutput, actual: string, expectedRaw: string | undefined): Pick<KmResultOutput, 'expected' | 'ok' | 'message'> {
  const exp = (expectedRaw ?? '').trim();
  if (!exp) return {};
  if (o.kind === 'bool') {
    const e = exp.toLowerCase().replace(/[‘’'`ʻ]/g, '‘');
    const norm = ['ha', 'true', '1', 'haqiqiy'].includes(e) ? 'ha' : ['yo‘q', 'yoq', 'false', '0', 'haqiqiy emas'].includes(e) ? 'yo‘q' : null;
    if (!norm) return { expected: exp, ok: false, message: 'kutilgan qiymat «ha» yoki «yo‘q» bo‘lishi kerak' };
    return { expected: norm, ok: norm === actual, message: norm === actual ? 'mos' : 'mos emas' };
  }
  const e = clean(exp);
  if (/[^0-9a-f]/i.test(e)) return { expected: exp, ok: false, message: 'kutilgan qiymatda o‘n oltilik bo‘lmagan belgilar bor' };
  const a = clean(actual);
  if (/[^0-9a-f]/i.test(a)) return { expected: exp, ok: false, message: 'natija hisoblanmadi' };
  if (o.kind === 'int') {
    const ok = BigInt(`0x${e || '0'}`) === BigInt(`0x${a || '0'}`);
    return { expected: e.toUpperCase(), ok, message: ok ? 'mos' : 'mos emas' };
  }
  if (e.length !== a.length) {
    return {
      expected: o.kind === 'words' ? groupWords(e.toUpperCase()) : e.toLowerCase(),
      ok: false,
      message: `uzunlik farq qiladi: kutilgan ${e.length / 2} bayt, hisoblangan ${a.length / 2} bayt`,
    };
  }
  const ok = e.toLowerCase() === a.toLowerCase();
  let message = 'mos';
  if (!ok) {
    let i = 0;
    while (i < e.length && e[i].toLowerCase() === a[i].toLowerCase()) i++;
    message = `mos emas: ${Math.floor(i / 2) + 1}-baytdan farq qiladi`;
  }
  return { expected: o.kind === 'words' ? groupWords(e.toUpperCase()) : e.toLowerCase(), ok, message };
}

export function runManualCheck(opId: string, values: Record<string, string>, expected: Record<string, string>): KmResult {
  const t0 = Date.now();
  const op = KM_OPS.find((o) => o.id === opId);
  if (!op) throw new Error('Noma’lum amal');
  const vals: Record<string, string> = {};
  for (const f of op.fields) vals[f.name] = typeof values?.[f.name] === 'string' ? values[f.name] : f.kind === 'select' ? (f.options?.[0]?.value ?? '') : '';

  const checks: KmCheck[] = [];
  const parsed: Parsed = {};
  for (const f of op.fields) {
    if (!visible(f, vals)) continue;
    const r = parseField(f, vals[f.name], vals);
    checks.push({ field: f.name, label: f.label, ok: r.ok, message: r.message });
    if (r.ok) parsed[f.name] = r.value;
  }
  let inputsOk = checks.every((c) => c.ok);
  if (inputsOk) {
    const extra = extraChecks(op, parsed);
    checks.push(...extra);
    inputsOk = extra.every((c) => c.ok);
  }

  const outputs: KmResultOutput[] = [];
  if (inputsOk) {
    let res: Record<string, string> | null = null;
    let err = '';
    try {
      res = compute(op, parsed);
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
    }
    for (const o of op.outputs) {
      const actual = res ? (res[o.name] ?? '') : `hisoblanmadi: ${err}`;
      outputs.push({ name: o.name, label: o.label, actual, ...(res ? compareExpected(o, actual, expected?.[o.name]) : {}) });
    }
  }
  return { op: op.id, inputsOk, inputChecks: checks, outputs, ms: Date.now() - t0 };
}
