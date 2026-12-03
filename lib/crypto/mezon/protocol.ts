/**
 * Mezon/1 — ma'lumot almashish xavfsiz kanal protokoli (TLS 1.3 g'oyalariga o'xshash, lekin mustaqil
 * format va faqat milliy algoritmlar). Spetsifikatsiya: docs/kriptografiya/mezon-protokoli.md
 *
 * Transportga bog'liq emas: endpoint baytlarni qabul qiladi (receive) va jo'natiladigan baytlarni qaytaradi.
 */
import { type Bytes, concatBytes, equalBytes, randomBytes, u64BE, wipe, xorBytes } from '../uz/bytes';
import { Mst270Gcm } from '../uz/mst270Aes';
import { HASH_LEN, hkdfExpand, hkdfExtract, hmac285 } from '../uz/mst285Mac';
import { type Point, decodePoint, ecdh, encodePoint, generateKeyPair, sign, verify } from '../uz/mst286Sign';
import { CERT_FLAG_CLIENT, CERT_FLAG_SERVER, CertError, type MezonCert, verifyChain } from './cert';
import { MezonDecodeError, Reader, Writer, utf8Enc } from './codec';
import { H, MEZON_VERSION, type MezonCrypto, SUITE_BP256_MST285_AES256GCM, curveId } from './suite';

// ---------- Konstantalar ----------

export const CT_ALERT = 21;
export const CT_HANDSHAKE = 22;
export const CT_PROTECTED = 23;
export const CT_APPDATA = 24;

const HS_CLIENT_HELLO = 1;
const HS_SERVER_HELLO = 2;
const HS_CERTIFICATE = 11;
const HS_CERT_REQUEST = 13;
const HS_CERT_VERIFY = 15;
const HS_FINISHED = 20;
const HS_KEY_UPDATE = 24;

export const ALERT = {
  close_notify: 0,
  unexpected_message: 10,
  bad_record_mac: 20,
  record_overflow: 22,
  handshake_failure: 40,
  bad_certificate: 42,
  certificate_expired: 45,
  illegal_parameter: 47,
  unknown_ca: 48,
  decode_error: 50,
  decrypt_error: 51,
  protocol_version: 70,
  internal_error: 80,
  certificate_required: 116,
} as const;

const HEADER_LEN = 5;
export const MAX_PLAINTEXT = 16384;
const MAX_CIPHERTEXT = MAX_PLAINTEXT + 1 + 16;
const LABEL_PREFIX = 'mezon1 ';

export class MezonAlert extends Error {
  constructor(
    readonly code: number,
    message: string
  ) {
    super(message);
  }
}

// ---------- Kalit jadvali (HKDF-285) ----------

function expandLabel(c: MezonCrypto, secret: Bytes, label: string, ctx: Bytes, len: number): Bytes {
  const info = new Writer().u16(len).vec8(utf8Enc(LABEL_PREFIX + label)).vec8(ctx).bytes();
  return hkdfExpand(c.hash, secret, info, len);
}

function deriveSecret(c: MezonCrypto, secret: Bytes, label: string, transcriptHash: Bytes): Bytes {
  return expandLabel(c, secret, label, transcriptHash, HASH_LEN);
}

type Direction = { gcm: Mst270Gcm; iv: Bytes; seq: number; secret: Bytes };

function makeDirection(c: MezonCrypto, secret: Bytes): Direction {
  const key = expandLabel(c, secret, 'kalit', new Uint8Array(0), 32);
  const iv = expandLabel(c, secret, 'iv', new Uint8Array(0), 12);
  const gcm = new Mst270Gcm(key);
  wipe(key);
  return { gcm, iv, seq: 0, secret: Uint8Array.from(secret) };
}

function destroyDirection(d: Direction | null): void {
  if (!d) return;
  d.gcm.wipe();
  wipe(d.iv, d.secret);
}

function nonce(d: Direction): Bytes {
  return xorBytes(d.iv, concatBytes(new Uint8Array(4), u64BE(d.seq)));
}

// ---------- Konfiguratsiya ----------

export type MezonConfig = {
  role: 'client' | 'server';
  crypto: MezonCrypto;
  /** O'z sertifikatlar zanjiri (oxirgi foydalanuvchi birinchi) va yopiq kalit */
  certChain?: Bytes[];
  privateKey?: bigint;
  /** Qarshi tomon sertifikatlari uchun ishonch langarlari (ildiz CA) */
  trustAnchors: Bytes[];
  /** Mijoz: server sertifikati subyekti shu nomga teng bo'lishi shart */
  serverName?: string;
  /** Server: mijoz sertifikatini talab qilish */
  requireClientAuth?: boolean;
  /** Joriy vaqt (Unix soniyalari) */
  now?: () => number;
  /** Bir kalit bilan yozuvlar soni chegarasi — oshganda avtomatik KeyUpdate */
  maxRecordsPerKey?: number;
};

type State =
  | 'start'
  | 'wait_sh'
  | 'wait_server_flight'
  | 'wait_ch'
  | 'wait_client_flight'
  | 'connected'
  | 'closed';

export type ReceiveResult = {
  /** Qarshi tomonga jo'natiladigan baytlar (bo'sh bo'lishi mumkin) */
  out: Bytes;
  /** Qabul qilingan ilova ma'lumotlari */
  app: Bytes[];
  /** Ulanish yopildi (xato yoki close_notify) */
  closed: boolean;
  error?: { code: number; message: string; fromPeer: boolean };
};

export class MezonEndpoint {
  private state: State;
  private readonly cfg: MezonConfig;
  private readonly c: MezonCrypto;
  private inBuf: Bytes = new Uint8Array(0);
  private transcript: Bytes[] = [];
  private read: Direction | null = null;
  private write: Direction | null = null;
  private eph: { d: bigint; T: Point } | null = null;
  private random = randomBytes(32);
  private hsSecret: Bytes | null = null;
  private cHs: Bytes | null = null;
  private sHs: Bytes | null = null;
  private appSecrets: { c: Bytes; s: Bytes; exp: Bytes } | null = null;
  private certReqContext: Bytes | null = null;
  private peerChain: Bytes[] | null = null;
  private peerLeaf: MezonCert | null = null;
  private outQueue: Bytes[] = [];

  constructor(cfg: MezonConfig) {
    this.cfg = cfg;
    this.c = cfg.crypto;
    if (cfg.role === 'server' && (!cfg.certChain?.length || cfg.privateKey === undefined)) {
      throw new Error('Server sertifikat va yopiq kalitga ega bo‘lishi kerak');
    }
    if (cfg.role === 'client' && !cfg.serverName) throw new Error('Mijoz serverName ni ko‘rsatishi kerak');
    this.state = cfg.role === 'client' ? 'start' : 'wait_ch';
  }

  get established(): boolean {
    return this.state === 'connected';
  }
  get isClosed(): boolean {
    return this.state === 'closed';
  }
  /** Qarshi tomonning tekshirilgan sertifikati (bo'lsa) */
  get peerCertificate(): MezonCert | null {
    return this.peerLeaf;
  }
  /** Qarshi tomon yuborgan to'liq zanjir (audit jurnali uchun) */
  get peerCertificateChain(): Bytes[] | null {
    return this.peerChain;
  }

  private now(): number {
    return this.cfg.now ? this.cfg.now() : Math.floor(Date.now() / 1000);
  }

  // ----- yozuvlar qatlami -----

  private emitRecord(innerType: number, content: Bytes): void {
    if (!this.write) {
      // faqat ClientHello/ServerHello va kalitlargacha bo'lgan ogohlantirishlar ochiq yuboriladi
      this.outQueue.push(new Writer().u8(innerType).u16(MEZON_VERSION).vec16(content).bytes());
      return;
    }
    const limit = this.cfg.maxRecordsPerKey ?? 1 << 24;
    if (this.state === 'connected' && this.write.seq >= limit && innerType !== CT_HANDSHAKE) this.sendKeyUpdate(false);
    const inner = concatBytes(content, Uint8Array.of(innerType));
    const header = new Writer().u8(CT_PROTECTED).u16(MEZON_VERSION).u16(inner.length + 16).bytes();
    const sealed = this.write.gcm.seal(nonce(this.write), inner, header);
    this.write.seq++;
    this.outQueue.push(concatBytes(header, sealed));
  }

  private emitHandshake(type: number, body: Bytes): Bytes {
    const msg = new Writer().u8(type).vec24(body).bytes();
    this.transcript.push(msg);
    this.emitRecord(CT_HANDSHAKE, msg);
    return msg;
  }

  private flush(): Bytes {
    const out = concatBytes(...this.outQueue);
    this.outQueue = [];
    return out;
  }

  private th(): Bytes {
    return H(this.c, ...this.transcript);
  }

  // ----- ommaviy API -----

  /** Mijoz: ClientHello yuborish */
  start(): Bytes {
    if (this.cfg.role !== 'client' || this.state !== 'start') throw new Error('start() faqat mijoz uchun bir marta');
    this.eph = generateKeyPair(this.c.curve);
    const body = new Writer()
      .u16(MEZON_VERSION)
      .raw(this.random)
      .vec8(new Writer().u16(SUITE_BP256_MST285_AES256GCM).bytes())
      .u16(curveId(this.c.curve))
      .vec8(encodePoint(this.c.curve, this.eph.T))
      .bytes();
    this.emitHandshake(HS_CLIENT_HELLO, body);
    this.state = 'wait_sh';
    return this.flush();
  }

  /** Ilova ma'lumotlarini shifrlab yuborish */
  send(data: Bytes): Bytes {
    if (this.state !== 'connected') throw new Error('Ulanish o‘rnatilmagan');
    let o = 0;
    do {
      this.emitRecord(CT_APPDATA, data.subarray(o, Math.min(o + MAX_PLAINTEXT, data.length)));
      o += MAX_PLAINTEXT;
    } while (o < data.length);
    return this.flush();
  }

  /** Kalitlarni yangilash (requestPeer — qarshi tomondan ham yangilashni so'rash) */
  keyUpdate(requestPeer = true): Bytes {
    if (this.state !== 'connected') throw new Error('Ulanish o‘rnatilmagan');
    this.sendKeyUpdate(requestPeer);
    return this.flush();
  }

  /** Ulanishni to'g'ri yopish */
  close(): Bytes {
    if (this.state === 'closed') return new Uint8Array(0);
    this.emitRecord(CT_ALERT, Uint8Array.of(1, ALERT.close_notify));
    this.teardown();
    return this.flush();
  }

  /** Ilova uchun qo'shimcha kalit materiali (RFC 5705 g'oyasi) */
  exportKeyingMaterial(label: string, context: Bytes, len: number): Bytes {
    if (!this.appSecrets) throw new Error('Ulanish o‘rnatilmagan');
    const s = deriveSecret(this.c, this.appSecrets.exp, label, H(this.c));
    return expandLabel(this.c, s, 'eksport', H(this.c, context), len);
  }

  receive(data: Bytes): ReceiveResult {
    const app: Bytes[] = [];
    if (this.state === 'closed') return { out: new Uint8Array(0), app, closed: true };
    this.inBuf = concatBytes(this.inBuf, data);
    try {
      while (this.inBuf.length >= HEADER_LEN && !this.isClosed) {
        const type = this.inBuf[0];
        const ver = (this.inBuf[1] << 8) | this.inBuf[2];
        const len = (this.inBuf[3] << 8) | this.inBuf[4];
        if (ver !== MEZON_VERSION) throw new MezonAlert(ALERT.protocol_version, 'Protokol versiyasi mos emas');
        if (len > MAX_CIPHERTEXT) throw new MezonAlert(ALERT.record_overflow, 'Yozuv juda katta');
        if (this.inBuf.length < HEADER_LEN + len) break;
        const header = this.inBuf.slice(0, HEADER_LEN);
        const body = this.inBuf.slice(HEADER_LEN, HEADER_LEN + len);
        this.inBuf = this.inBuf.slice(HEADER_LEN + len);
        const res = this.processRecord(type, header, body, app);
        if (res) return { out: this.flush(), app, closed: true, error: res };
      }
    } catch (e) {
      const code = e instanceof MezonAlert ? e.code : e instanceof MezonDecodeError ? ALERT.decode_error : ALERT.internal_error;
      const message = e instanceof Error ? e.message : String(e);
      try {
        this.emitRecord(CT_ALERT, Uint8Array.of(2, code));
      } catch {
        /* ogohlantirishni yuborib bo'lmasa — jim yopamiz */
      }
      this.teardown();
      return { out: this.flush(), app, closed: true, error: { code, message, fromPeer: false } };
    }
    return { out: this.flush(), app, closed: false };
  }

  // ----- ichki ishlov -----

  private processRecord(type: number, header: Bytes, body: Bytes, app: Bytes[]): ReceiveResult['error'] | void {
    let innerType: number;
    let content: Bytes;
    if (this.read) {
      if (type !== CT_PROTECTED) throw new MezonAlert(ALERT.unexpected_message, 'Shifrlanmagan yozuv kutilmagan');
      const inner = this.read.gcm.open(nonce(this.read), body, header);
      if (!inner) throw new MezonAlert(ALERT.bad_record_mac, 'Yozuv autentifikatsiyadan o‘tmadi');
      this.read.seq++;
      let i = inner.length - 1;
      while (i >= 0 && inner[i] === 0) i--; // to'ldirish (kelajak uchun)
      if (i < 0) throw new MezonAlert(ALERT.unexpected_message, 'Ichki tur yo‘q');
      innerType = inner[i];
      content = inner.subarray(0, i);
    } else {
      if (type !== CT_HANDSHAKE && type !== CT_ALERT) throw new MezonAlert(ALERT.unexpected_message, 'Kalitlarsiz kutilmagan yozuv turi');
      innerType = type;
      content = body;
    }

    if (innerType === CT_ALERT) {
      if (content.length !== 2) throw new MezonAlert(ALERT.decode_error, 'Ogohlantirish formati noto‘g‘ri');
      const code = content[1];
      this.teardown();
      if (code === ALERT.close_notify) return { code, message: 'Qarshi tomon ulanishni yopdi', fromPeer: true };
      return { code, message: `Qarshi tomon xato yubordi (${code})`, fromPeer: true };
    }
    if (innerType === CT_APPDATA) {
      if (this.state !== 'connected') throw new MezonAlert(ALERT.unexpected_message, 'Qo‘l siqishdan oldin ilova ma’lumoti');
      app.push(content);
      return;
    }
    if (innerType !== CT_HANDSHAKE) throw new MezonAlert(ALERT.unexpected_message, 'Noma’lum yozuv turi');

    // bitta yozuvda bir nechta to'liq qo'l siqish xabari bo'lishi mumkin; xabar yozuvlar orasida bo'linmaydi
    const r = new Reader(content);
    while (r.remaining() > 0) {
      const t = r.u8();
      const b = r.vec24();
      const raw = new Writer().u8(t).vec24(b).bytes();
      this.handleHandshake(t, b, raw);
    }
  }

  private handleHandshake(type: number, body: Bytes, raw: Bytes): void {
    const s = this.state;
    if (type === HS_KEY_UPDATE) {
      if (s !== 'connected') throw new MezonAlert(ALERT.unexpected_message, 'KeyUpdate kutilmagan');
      const r = new Reader(body);
      const req = r.u8();
      r.end();
      if (req > 1) throw new MezonAlert(ALERT.illegal_parameter, 'KeyUpdate qiymati noto‘g‘ri');
      const next = expandLabel(this.c, this.read!.secret, 'yangilash', new Uint8Array(0), HASH_LEN);
      destroyDirection(this.read);
      this.read = makeDirection(this.c, next);
      if (req === 1) this.sendKeyUpdate(false);
      return;
    }
    if (this.cfg.role === 'server') {
      if (s === 'wait_ch' && type === HS_CLIENT_HELLO) return this.onClientHello(body, raw);
      if (s === 'wait_client_flight') return this.onClientFlight(type, body, raw);
    } else {
      if (s === 'wait_sh' && type === HS_SERVER_HELLO) return this.onServerHello(body, raw);
      if (s === 'wait_server_flight') return this.onServerFlight(type, body, raw);
    }
    throw new MezonAlert(ALERT.unexpected_message, `Kutilmagan qo‘l siqish xabari (${type})`);
  }

  private sendKeyUpdate(requestPeer: boolean): void {
    const w = this.write!;
    // KeyUpdate eski kalit bilan shifrlanadi, keyin yozish kaliti yangilanadi
    const msg = new Writer().u8(HS_KEY_UPDATE).vec24(Uint8Array.of(requestPeer ? 1 : 0)).bytes();
    const inner = concatBytes(msg, Uint8Array.of(CT_HANDSHAKE));
    const header = new Writer().u8(CT_PROTECTED).u16(MEZON_VERSION).u16(inner.length + 16).bytes();
    this.outQueue.push(concatBytes(header, w.gcm.seal(nonce(w), inner, header)));
    w.seq++;
    const next = expandLabel(this.c, w.secret, 'yangilash', new Uint8Array(0), HASH_LEN);
    destroyDirection(w);
    this.write = makeDirection(this.c, next);
  }

  private computeHandshakeSecrets(peerPub: Point): void {
    const z = ecdh(this.c.curve, this.eph!.d, peerPub);
    this.eph = null; // efemer kalit endi kerak emas (oldinga yo'naltirilgan maxfiylik)
    const salt = H(this.c, utf8Enc('Mezon/1'));
    this.hsSecret = hkdfExtract(this.c.hash, salt, z);
    wipe(z);
    const th = this.th(); // ClientHello..ServerHello
    this.cHs = deriveSecret(this.c, this.hsSecret, 'c hs', th);
    this.sHs = deriveSecret(this.c, this.hsSecret, 's hs', th);
  }

  private computeAppSecrets(): void {
    const th = this.th(); // ClientHello..server Finished
    const derived = deriveSecret(this.c, this.hsSecret!, 'hosila', H(this.c));
    const ms = hkdfExtract(this.c.hash, derived, new Uint8Array(HASH_LEN));
    this.appSecrets = {
      c: deriveSecret(this.c, ms, 'c ap', th),
      s: deriveSecret(this.c, ms, 's ap', th),
      exp: deriveSecret(this.c, ms, 'eksport', th),
    };
    wipe(derived, ms, this.hsSecret!);
    this.hsSecret = null;
  }

  private finishedMac(base: Bytes): Bytes {
    const fk = expandLabel(this.c, base, 'yakun', new Uint8Array(0), HASH_LEN);
    const mac = hmac285(this.c.hash, fk, this.th());
    wipe(fk);
    return mac;
  }

  private cvDigest(role: 'server' | 'client'): Bytes {
    return H(this.c, utf8Enc(`Mezon/1 ${role === 'server' ? 'server' : 'mijoz'} CertificateVerify`), Uint8Array.of(0), this.th());
  }

  private sendCertificateFlight(role: 'server' | 'client', context: Bytes): void {
    const w = new Writer().vec8(context).u8(this.cfg.certChain!.length);
    for (const cert of this.cfg.certChain!) w.vec16(cert);
    this.emitHandshake(HS_CERTIFICATE, w.bytes());
    const sig = sign(this.c.curve, this.c.hash, this.cfg.privateKey!, this.cvDigest(role));
    this.emitHandshake(HS_CERT_VERIFY, new Writer().vec8(sig).bytes());
  }

  private parseCertificate(body: Bytes, expectedContext: Bytes): Bytes[] {
    const r = new Reader(body);
    const ctx = r.vec8();
    if (!equalBytes(ctx, expectedContext)) throw new MezonAlert(ALERT.illegal_parameter, 'Sertifikat konteksti mos emas');
    const n = r.u8();
    const chain: Bytes[] = [];
    for (let i = 0; i < n; i++) chain.push(r.vec16());
    r.end();
    return chain;
  }

  private checkPeerChain(chain: Bytes[], usage: number, name?: string): void {
    try {
      this.peerLeaf = verifyChain(this.c, chain, this.cfg.trustAnchors, { now: this.now(), usage, name });
    } catch (e) {
      if (e instanceof CertError) {
        const code = /muddat/.test(e.message) ? ALERT.certificate_expired : /ildiz/i.test(e.message) ? ALERT.unknown_ca : ALERT.bad_certificate;
        throw new MezonAlert(code, e.message);
      }
      throw new MezonAlert(ALERT.bad_certificate, e instanceof Error ? e.message : 'Sertifikat noto‘g‘ri');
    }
  }

  private verifyPeerCv(body: Bytes, role: 'server' | 'client'): void {
    const r = new Reader(body);
    const sig = r.vec8();
    r.end();
    if (!this.peerLeaf || !verify(this.c.curve, this.peerLeaf.publicKey, this.cvDigest(role), sig)) {
      throw new MezonAlert(ALERT.decrypt_error, 'CertificateVerify imzosi noto‘g‘ri');
    }
  }

  // ----- server -----

  private onClientHello(body: Bytes, raw: Bytes): void {
    const r = new Reader(body);
    const ver = r.u16();
    r.raw(32); // client_random — transkriptga kiradi
    const suites = new Reader(r.vec8());
    const cid = r.u16();
    const pubRaw = r.vec8();
    r.end();
    if (ver !== MEZON_VERSION) throw new MezonAlert(ALERT.protocol_version, 'Versiya mos emas');
    let found = false;
    while (suites.remaining() > 0) if (suites.u16() === SUITE_BP256_MST285_AES256GCM) found = true;
    if (!found) throw new MezonAlert(ALERT.handshake_failure, 'Umumiy kriptografik to‘plam yo‘q');
    if (cid !== curveId(this.c.curve)) throw new MezonAlert(ALERT.handshake_failure, 'Egri chiziq mos emas');
    let peerPub: Point;
    try {
      peerPub = decodePoint(this.c.curve, pubRaw);
    } catch {
      throw new MezonAlert(ALERT.illegal_parameter, 'Mijoz efemer kaliti noto‘g‘ri');
    }
    this.transcript.push(raw);

    this.eph = generateKeyPair(this.c.curve);
    const sh = new Writer()
      .u16(MEZON_VERSION)
      .raw(this.random)
      .u16(SUITE_BP256_MST285_AES256GCM)
      .vec8(encodePoint(this.c.curve, this.eph.T))
      .bytes();
    this.emitHandshake(HS_SERVER_HELLO, sh);
    this.computeHandshakeSecrets(peerPub);
    this.write = makeDirection(this.c, this.sHs!);
    this.read = makeDirection(this.c, this.cHs!);

    if (this.cfg.requireClientAuth) {
      this.certReqContext = randomBytes(32);
      this.emitHandshake(HS_CERT_REQUEST, new Writer().vec8(this.certReqContext).bytes());
    }
    this.sendCertificateFlight('server', new Uint8Array(0));
    this.emitHandshake(HS_FINISHED, this.finishedMac(this.sHs!));
    this.computeAppSecrets();
    this.state = 'wait_client_flight';
  }

  private clientFlightStep = 0; // 0: Certificate kutilmoqda (agar so'ralgan bo'lsa), 1: CertificateVerify, 2: Finished

  private onClientFlight(type: number, body: Bytes, raw: Bytes): void {
    if (this.certReqContext && this.clientFlightStep === 0) {
      if (type !== HS_CERTIFICATE) throw new MezonAlert(ALERT.certificate_required, 'Mijoz sertifikati talab qilinadi');
      const chain = this.parseCertificate(body, this.certReqContext);
      if (chain.length === 0) throw new MezonAlert(ALERT.certificate_required, 'Mijoz sertifikati talab qilinadi');
      this.transcript.push(raw);
      this.checkPeerChain(chain, CERT_FLAG_CLIENT);
      this.peerChain = chain;
      this.clientFlightStep = 1;
      return;
    }
    if (this.certReqContext && this.clientFlightStep === 1) {
      if (type !== HS_CERT_VERIFY) throw new MezonAlert(ALERT.unexpected_message, 'CertificateVerify kutilgan edi');
      this.verifyPeerCv(body, 'client');
      this.transcript.push(raw);
      this.clientFlightStep = 2;
      return;
    }
    if (type !== HS_FINISHED) throw new MezonAlert(ALERT.unexpected_message, 'Finished kutilgan edi');
    if (!equalBytes(body, this.finishedMac(this.cHs!))) throw new MezonAlert(ALERT.decrypt_error, 'Mijoz Finished qiymati noto‘g‘ri');
    this.transcript.push(raw);
    destroyDirection(this.read);
    destroyDirection(this.write);
    this.read = makeDirection(this.c, this.appSecrets!.c);
    this.write = makeDirection(this.c, this.appSecrets!.s);
    this.finishHandshake();
  }

  // ----- mijoz -----

  private onServerHello(body: Bytes, raw: Bytes): void {
    const r = new Reader(body);
    const ver = r.u16();
    r.raw(32);
    const suite = r.u16();
    const pubRaw = r.vec8();
    r.end();
    if (ver !== MEZON_VERSION) throw new MezonAlert(ALERT.protocol_version, 'Versiya mos emas');
    if (suite !== SUITE_BP256_MST285_AES256GCM) throw new MezonAlert(ALERT.illegal_parameter, 'Server taklif qilinmagan to‘plamni tanladi');
    let peerPub: Point;
    try {
      peerPub = decodePoint(this.c.curve, pubRaw);
    } catch {
      throw new MezonAlert(ALERT.illegal_parameter, 'Server efemer kaliti noto‘g‘ri');
    }
    this.transcript.push(raw);
    this.computeHandshakeSecrets(peerPub);
    this.read = makeDirection(this.c, this.sHs!);
    this.write = makeDirection(this.c, this.cHs!);
    this.state = 'wait_server_flight';
  }

  private serverFlightStep = 0; // 0: CertReq|Certificate, 1: CertificateVerify, 2: Finished

  private onServerFlight(type: number, body: Bytes, raw: Bytes): void {
    if (this.serverFlightStep === 0 && type === HS_CERT_REQUEST && !this.certReqContext) {
      const r = new Reader(body);
      this.certReqContext = r.vec8();
      r.end();
      if (this.certReqContext.length === 0) throw new MezonAlert(ALERT.illegal_parameter, 'CertificateRequest konteksti bo‘sh');
      this.transcript.push(raw);
      return;
    }
    if (this.serverFlightStep === 0) {
      if (type !== HS_CERTIFICATE) throw new MezonAlert(ALERT.unexpected_message, 'Server sertifikati kutilgan edi');
      const chain = this.parseCertificate(body, new Uint8Array(0));
      this.transcript.push(raw);
      this.checkPeerChain(chain, CERT_FLAG_SERVER, this.cfg.serverName);
      this.peerChain = chain;
      this.serverFlightStep = 1;
      return;
    }
    if (this.serverFlightStep === 1) {
      if (type !== HS_CERT_VERIFY) throw new MezonAlert(ALERT.unexpected_message, 'CertificateVerify kutilgan edi');
      this.verifyPeerCv(body, 'server');
      this.transcript.push(raw);
      this.serverFlightStep = 2;
      return;
    }
    if (type !== HS_FINISHED) throw new MezonAlert(ALERT.unexpected_message, 'Finished kutilgan edi');
    if (!equalBytes(body, this.finishedMac(this.sHs!))) throw new MezonAlert(ALERT.decrypt_error, 'Server Finished qiymati noto‘g‘ri');
    this.transcript.push(raw);
    this.computeAppSecrets();

    if (this.certReqContext) {
      if (!this.cfg.certChain?.length || this.cfg.privateKey === undefined) {
        // sertifikat yo'q: bo'sh Certificate yuboriladi, server qaror qiladi
        this.emitHandshake(HS_CERTIFICATE, new Writer().vec8(this.certReqContext).u8(0).bytes());
      } else {
        this.sendCertificateFlight('client', this.certReqContext);
      }
    }
    this.emitHandshake(HS_FINISHED, this.finishedMac(this.cHs!));
    destroyDirection(this.read);
    destroyDirection(this.write);
    this.read = makeDirection(this.c, this.appSecrets!.s);
    this.write = makeDirection(this.c, this.appSecrets!.c);
    this.finishHandshake();
  }

  private finishHandshake(): void {
    wipe(this.cHs!, this.sHs!);
    this.cHs = this.sHs = null;
    this.transcript = [];
    this.state = 'connected';
  }

  private teardown(): void {
    destroyDirection(this.read);
    destroyDirection(this.write);
    this.read = this.write = null;
    if (this.appSecrets) wipe(this.appSecrets.c, this.appSecrets.s, this.appSecrets.exp);
    this.eph = null;
    this.state = 'closed';
  }
}
