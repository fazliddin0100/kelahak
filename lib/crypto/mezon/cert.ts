/**
 * Mezon sertifikati (ixcham ikkilik format, O'zMSt 286 ERI bilan imzolanadi).
 *
 * TBS  = u8 versiya(1) ‖ vec8 seriya ‖ vec16 subyekt ‖ vec16 nashr etuvchi ‖ u64 notBefore ‖ u64 notAfter
 *        ‖ u16 egri chiziq ‖ vec8 ochiq kalit (0x04‖x‖y) ‖ u8 bayroqlar
 * Cert = vec16 TBS ‖ vec8 imzo (r‖s)
 * Imzo = ERI_issuer( H285("Mezon/1 sertifikat" ‖ 0x00 ‖ TBS) )
 * Vaqt — Unix soniyalari.
 */
import { type Bytes, randomBytes } from '../uz/bytes';
import { type Point, decodePoint, encodePoint, sign, verify } from '../uz/mst286Sign';
import { MezonDecodeError, Reader, Writer, utf8Dec, utf8Enc } from './codec';
import { CURVE_IDS, H, type MezonCrypto, curveId } from './suite';

export const CERT_FLAG_CA = 1;
export const CERT_FLAG_SERVER = 2;
export const CERT_FLAG_CLIENT = 4;

export type MezonCert = {
  serial: Bytes;
  subject: string;
  issuer: string;
  notBefore: number;
  notAfter: number;
  curveId: number;
  publicKey: Point;
  flags: number;
  tbs: Bytes;
  signature: Bytes;
  raw: Bytes;
};

const CERT_CTX = utf8Enc('Mezon/1 sertifikat');

function tbsDigest(c: MezonCrypto, tbs: Bytes): Bytes {
  return H(c, CERT_CTX, Uint8Array.of(0), tbs);
}

export type CertTemplate = {
  subject: string;
  issuer: string;
  notBefore: number;
  notAfter: number;
  publicKey: Point;
  flags: number;
  serial?: Bytes;
};

/** Sertifikat chiqarish (CA vositasi uchun): issuerKey — nashr etuvchining yopiq kaliti */
export function issueCert(c: MezonCrypto, t: CertTemplate, issuerKey: bigint): Bytes {
  const tbs = new Writer()
    .u8(1)
    .vec8(t.serial ?? randomBytes(16))
    .vec16(utf8Enc(t.subject))
    .vec16(utf8Enc(t.issuer))
    .u64(t.notBefore)
    .u64(t.notAfter)
    .u16(curveId(c.curve))
    .vec8(encodePoint(c.curve, t.publicKey))
    .u8(t.flags)
    .bytes();
  const sig = sign(c.curve, c.hash, issuerKey, tbsDigest(c, tbs));
  return new Writer().vec16(tbs).vec8(sig).bytes();
}

export function parseCert(c: MezonCrypto, raw: Bytes): MezonCert {
  const r = new Reader(raw);
  const tbs = r.vec16();
  const signature = r.vec8();
  r.end();
  const t = new Reader(tbs);
  if (t.u8() !== 1) throw new MezonDecodeError('Sertifikat versiyasi qo‘llab-quvvatlanmaydi');
  const serial = t.vec8();
  const subject = utf8Dec(t.vec16());
  const issuer = utf8Dec(t.vec16());
  const notBefore = t.u64();
  const notAfter = t.u64();
  const cid = t.u16();
  const pub = t.vec8();
  const flags = t.u8();
  t.end();
  if (CURVE_IDS[cid] !== c.curve) throw new MezonDecodeError('Sertifikat egri chizig‘i kutilganidan farq qiladi');
  return { serial, subject, issuer, notBefore, notAfter, curveId: cid, publicKey: decodePoint(c.curve, pub), flags, tbs, signature, raw };
}

export class CertError extends Error {}

/**
 * Zanjirni tekshirish: chain[0] — oxirgi foydalanuvchi, keyingilari — oraliq CA lar.
 * Ishonch langari (root) o'z-o'zini imzolagan bo'lishi va trustAnchors ichida bayt-baayt mavjud bo'lishi shart.
 */
export function verifyChain(
  c: MezonCrypto,
  chain: Bytes[],
  trustAnchors: Bytes[],
  opts: { now: number; usage: number; name?: string }
): MezonCert {
  if (chain.length === 0 || chain.length > 4) throw new CertError('Sertifikatlar zanjiri uzunligi noto‘g‘ri');
  const certs = chain.map((b) => parseCert(c, b));
  const anchors = trustAnchors.map((b) => parseCert(c, b));
  const leaf = certs[0];
  if (!(leaf.flags & opts.usage)) throw new CertError('Sertifikat bu maqsad uchun mo‘ljallanmagan');
  if (opts.name !== undefined && leaf.subject !== opts.name) throw new CertError('Sertifikat subyekti kutilgan nomga mos emas');

  const timeOk = (x: MezonCert) => opts.now >= x.notBefore && opts.now <= x.notAfter;
  for (let i = 0; i < certs.length; i++) {
    const cur = certs[i];
    if (!timeOk(cur)) throw new CertError(`Sertifikat amal qilish muddati tashqarisida: ${cur.subject}`);
    const next = certs[i + 1];
    if (next) {
      if (!(next.flags & CERT_FLAG_CA)) throw new CertError(`CA bo‘lmagan sertifikat imzolagan: ${next.subject}`);
      if (next.subject !== cur.issuer) throw new CertError('Zanjir uzilgan (nashr etuvchi nomi mos emas)');
      if (!verify(c.curve, next.publicKey, tbsDigest(c, cur.tbs), cur.signature)) throw new CertError(`Imzo noto‘g‘ri: ${cur.subject}`);
      continue;
    }
    // zanjir oxiri: ishonch langari bilan imzolangan bo'lishi kerak
    const anchor = anchors.find((a) => a.subject === cur.issuer && a.flags & CERT_FLAG_CA);
    if (!anchor) throw new CertError(`Ishonchli ildiz topilmadi: ${cur.issuer}`);
    if (anchor.issuer !== anchor.subject || !verify(c.curve, anchor.publicKey, tbsDigest(c, anchor.tbs), anchor.signature)) {
      throw new CertError('Ildiz sertifikat o‘z-o‘zini to‘g‘ri imzolamagan');
    }
    if (!timeOk(anchor)) throw new CertError('Ildiz sertifikat muddati tugagan');
    if (!verify(c.curve, anchor.publicKey, tbsDigest(c, cur.tbs), cur.signature)) throw new CertError(`Imzo noto‘g‘ri: ${cur.subject}`);
  }
  return leaf;
}

export function selfSignedRoot(c: MezonCrypto, name: string, key: { d: bigint; T: Point }, notBefore: number, notAfter: number): Bytes {
  return issueCert(c, { subject: name, issuer: name, notBefore, notAfter, publicKey: key.T, flags: CERT_FLAG_CA }, key.d);
}
