/**
 * Mezon/1 protokoli testlari.
 * Ishga tushirish:  node_modules/.bin/jiti scripts/crypto/mezon-test.ts
 */
import { CERT_FLAG_CA, CERT_FLAG_CLIENT, CERT_FLAG_SERVER, issueCert, selfSignedRoot } from '../../lib/crypto/mezon/cert';
import { ALERT, MezonEndpoint, type MezonConfig, type ReceiveResult } from '../../lib/crypto/mezon/protocol';
import type { MezonCrypto } from '../../lib/crypto/mezon/suite';
import { type Bytes, bytesToHex, concatBytes, randomBytes, utf8 } from '../../lib/crypto/uz/bytes';
import { CURVE_BRAINPOOL_P256R1, generateKeyPair } from '../../lib/crypto/uz/mst286Sign';
import { generateSBox } from '../../lib/crypto/uz/sbox';

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, extra = ''): void {
  if (cond) {
    pass++;
    console.log(`  OK   ${name}`);
  } else {
    fail++;
    console.log(`  XATO ${name} ${extra}`);
  }
}

// Har ishga tushirishda yangi S-blok: protokol S-blokka bog'liq emasligini ham tekshiradi
const crypto: MezonCrypto = { curve: CURVE_BRAINPOOL_P256R1, hash: { sbox: generateSBox(randomBytes), iv: new Uint8Array(32) } };
const NOW = 1_800_000_000;
const YEAR = 365 * 86400;

const rootKey = generateKeyPair(crypto.curve);
const root = selfSignedRoot(crypto, 'Mezon Root CA', rootKey, NOW - YEAR, NOW + 10 * YEAR);
const interKey = generateKeyPair(crypto.curve);
const inter = issueCert(
  crypto,
  { subject: 'Mezon Server CA', issuer: 'Mezon Root CA', notBefore: NOW - YEAR, notAfter: NOW + 5 * YEAR, publicKey: interKey.T, flags: CERT_FLAG_CA },
  rootKey.d
);
const srvKey = generateKeyPair(crypto.curve);
const srvCert = issueCert(
  crypto,
  { subject: 'mezon.local', issuer: 'Mezon Server CA', notBefore: NOW - 86400, notAfter: NOW + YEAR, publicKey: srvKey.T, flags: CERT_FLAG_SERVER },
  interKey.d
);
const cliKey = generateKeyPair(crypto.curve);
const cliCert = issueCert(
  crypto,
  { subject: 'foydalanuvchi:42', issuer: 'Mezon Root CA', notBefore: NOW - 86400, notAfter: NOW + YEAR, publicKey: cliKey.T, flags: CERT_FLAG_CLIENT },
  rootKey.d
);

function server(extra: Partial<MezonConfig> = {}): MezonEndpoint {
  return new MezonEndpoint({
    role: 'server',
    crypto,
    certChain: [srvCert, inter],
    privateKey: srvKey.d,
    trustAnchors: [root],
    now: () => NOW,
    ...extra,
  });
}
function client(extra: Partial<MezonConfig> = {}): MezonEndpoint {
  return new MezonEndpoint({ role: 'client', crypto, trustAnchors: [root], serverName: 'mezon.local', now: () => NOW, ...extra });
}

type Log = { c: ReceiveResult[]; s: ReceiveResult[] };

/** Ikki tomon orasida baytlarni ular tinchigunicha almashtirish; tamper — yo'ldagi baytlarni o'zgartirish */
function pump(c: MezonEndpoint, s: MezonEndpoint, first: Bytes, tamper?: (dir: 'c2s' | 's2c', b: Bytes, n: number) => Bytes): Log {
  const log: Log = { c: [], s: [] };
  let toS = first;
  let toC: Bytes = new Uint8Array(0);
  let n = 0;
  while ((toS.length || toC.length) && n < 20) {
    n++;
    if (toS.length) {
      const r = s.receive(tamper ? tamper('c2s', toS, n) : toS);
      log.s.push(r);
      toS = new Uint8Array(0);
      toC = concatBytes(toC, r.out);
    }
    if (toC.length) {
      const r = c.receive(tamper ? tamper('s2c', toC, n) : toC);
      log.c.push(r);
      toC = new Uint8Array(0);
      toS = concatBytes(toS, r.out);
    }
  }
  return log;
}

const errOf = (rs: ReceiveResult[]) => rs.find((r) => r.error && !r.error.fromPeer)?.error;
const t0 = Date.now();

console.log('Mezon/1: oddiy ulanish (server autentifikatsiyasi)');
{
  const c = client();
  const s = server();
  pump(c, s, c.start());
  ok('Ikki tomon ham ulandi', c.established && s.established);
  ok('Mijoz server sertifikatini tekshirdi', c.peerCertificate?.subject === 'mezon.local');
  ok('Server mijoz sertifikatini so‘ramadi', s.peerCertificate === null);
  ok('Mijozda server zanjiri saqlandi (2 ta sertifikat)', c.peerCertificateChain?.length === 2 && bytesToHex(c.peerCertificateChain[0]) === bytesToHex(srvCert));

  const r1 = s.receive(c.send(utf8('Salom, server!')));
  ok('Mijoz → server ma’lumot', new TextDecoder().decode(r1.app[0]) === 'Salom, server!');
  const r2 = c.receive(s.send(utf8('Salom, mijoz!')));
  ok('Server → mijoz ma’lumot', new TextDecoder().decode(r2.app[0]) === 'Salom, mijoz!');

  const big = randomBytes(50_000);
  const wire = c.send(big);
  // bayt-baytlab yetkazish (TCP bo'laklanishi)
  const got: Bytes[] = [];
  for (let i = 0; i < wire.length; i += 997) got.push(...s.receive(wire.subarray(i, i + 997)).app);
  ok('50 KB, 4 ta yozuvga bo‘linib, bo‘laklab yetkazildi', bytesToHex(concatBytes(...got)) === bytesToHex(big));

  ok(
    'Eksport kalit materiali ikki tomonda bir xil',
    bytesToHex(c.exportKeyingMaterial('hujjat', utf8('42'), 32)) === bytesToHex(s.exportKeyingMaterial('hujjat', utf8('42'), 32))
  );

  const ku = s.receive(c.keyUpdate(true));
  const back = c.receive(ku.out);
  ok('KeyUpdate (javob bilan) xatosiz', !ku.error && !back.error);
  ok('Yangi kalitlar bilan mijoz → server', new TextDecoder().decode(s.receive(c.send(utf8('yangi kalit'))).app[0]) === 'yangi kalit');
  ok('Yangi kalitlar bilan server → mijoz', new TextDecoder().decode(c.receive(s.send(utf8('ok'))).app[0]) === 'ok');

  const rec = c.send(utf8('takror'));
  s.receive(rec);
  const replay = s.receive(rec);
  ok('Yozuvni takror yuborish rad etildi (bad_record_mac)', replay.closed && replay.error?.code === ALERT.bad_record_mac);
}

console.log('\nMezon/1: avtomatik kalit yangilash');
{
  const c = client({ maxRecordsPerKey: 3 });
  const s = server({ maxRecordsPerKey: 3 });
  pump(c, s, c.start());
  let good = 0;
  for (let i = 0; i < 10; i++) {
    const r = s.receive(c.send(utf8(`xabar ${i}`)));
    if (!r.error && new TextDecoder().decode(r.app[0]) === `xabar ${i}`) good++;
  }
  ok('3 yozuvdan keyin avtomatik yangilanib, 10 ta xabar o‘tdi', good === 10);
}

console.log('\nMezon/1: mijoz autentifikatsiyasi (ERI sertifikati)');
{
  const c = client({ certChain: [cliCert], privateKey: cliKey.d });
  const s = server({ requireClientAuth: true });
  pump(c, s, c.start());
  ok('Ulanish o‘rnatildi', c.established && s.established);
  ok('Server mijozni aniqladi', s.peerCertificate?.subject === 'foydalanuvchi:42');
}
{
  const c = client();
  const s = server({ requireClientAuth: true });
  const log = pump(c, s, c.start());
  ok('Sertifikatsiz mijoz rad etildi (certificate_required)', !s.established && errOf(log.s)?.code === ALERT.certificate_required);
}
{
  // mijoz o'zgaga tegishli sertifikatni o'z kaliti bilan ishlatmoqchi
  const c = client({ certChain: [cliCert], privateKey: generateKeyPair(crypto.curve).d });
  const s = server({ requireClientAuth: true });
  const log = pump(c, s, c.start());
  ok('Begona sertifikat + boshqa kalit rad etildi (decrypt_error)', !s.established && errOf(log.s)?.code === ALERT.decrypt_error);
}

console.log('\nMezon/1: sertifikat hujumlari');
{
  const c = client({ serverName: 'boshqa.local' });
  const log = pump(c, server(), c.start());
  ok('Boshqa nom — rad (bad_certificate)', !c.established && errOf(log.c)?.code === ALERT.bad_certificate);
}
{
  const c = client({ now: () => NOW + 2 * YEAR });
  const log = pump(c, server({ now: () => NOW + 2 * YEAR }), c.start());
  ok('Muddati o‘tgan sertifikat — rad (certificate_expired)', !c.established && errOf(log.c)?.code === ALERT.certificate_expired);
}
{
  const otherRootKey = generateKeyPair(crypto.curve);
  const otherRoot = selfSignedRoot(crypto, 'Mezon Root CA', otherRootKey, NOW - YEAR, NOW + YEAR); // nomi bir xil, kaliti boshqa
  const c = client({ trustAnchors: [otherRoot] });
  const log = pump(c, server(), c.start());
  ok('Soxta ildiz (nomi bir xil, kaliti boshqa) — rad', !c.established && !!errOf(log.c));
}
{
  // hujumchi server sertifikati o'rniga o'zi chiqargan sertifikatni qo'yadi (o'zining CA si bilan)
  const evilKey = generateKeyPair(crypto.curve);
  const evilRoot = selfSignedRoot(crypto, 'Evil CA', evilKey, NOW - YEAR, NOW + YEAR);
  const evilCert = issueCert(
    crypto,
    { subject: 'mezon.local', issuer: 'Evil CA', notBefore: NOW - 1, notAfter: NOW + YEAR, publicKey: evilKey.T, flags: CERT_FLAG_SERVER },
    evilKey.d
  );
  const c = client();
  const s = server({ certChain: [evilCert, evilRoot], privateKey: evilKey.d });
  const log = pump(c, s, c.start());
  ok('Ishonchsiz CA chiqargan sertifikat — rad (unknown_ca)', !c.established && errOf(log.c)?.code === ALERT.unknown_ca);
}

console.log('\nMezon/1: kanal hujumlari');
{
  const c = client();
  const s = server();
  pump(c, s, c.start());
  const rec = Uint8Array.from(c.send(utf8('pul o‘tkazish: 100')));
  rec[10] ^= 0x01;
  const r = s.receive(rec);
  ok('Shifrmatndagi 1 bit o‘zgarishi aniqlandi (bad_record_mac)', r.closed && r.error?.code === ALERT.bad_record_mac && r.app.length === 0);
}
{
  // MITM: ServerHello dagi efemer kalitni almashtirish
  const mitm = generateKeyPair(crypto.curve);
  const c = client();
  const s = server();
  const log = pump(c, s, c.start(), (dir, b, n) => {
    if (dir !== 's2c' || n !== 1) return b;
    const x = Uint8Array.from(b);
    // SH: yozuv sarlavhasi 5 + xabar sarlavhasi 4 + ver 2 + random 32 + suite 2 + len 1 = 46 dan boshlab nuqta
    const pt = new Uint8Array(65);
    pt[0] = 4;
    const L = 32;
    const hex = (v: bigint) => v.toString(16).padStart(2 * L, '0');
    for (let i = 0; i < L; i++) {
      pt[1 + i] = parseInt(hex(mitm.T!.x).slice(2 * i, 2 * i + 2), 16);
      pt[1 + L + i] = parseInt(hex(mitm.T!.y).slice(2 * i, 2 * i + 2), 16);
    }
    x.set(pt, 46);
    return x;
  });
  ok('Efemer kalit almashtirilgan MITM aniqlandi', !c.established && !s.established && !!errOf(log.c));
}
{
  // ClientHello dagi client_random ni o'zgartirish (transkript buziladi)
  const c = client();
  const s = server();
  const log = pump(c, s, c.start(), (dir, b, n) => {
    if (dir !== 'c2s' || n !== 1) return b;
    const x = Uint8Array.from(b);
    x[5 + 4 + 2 + 5] ^= 0xff;
    return x;
  });
  ok('ClientHello o‘zgartirilgani aniqlandi (Finished/CV)', !c.established && !s.established && !!(errOf(log.c) || errOf(log.s)));
}
{
  const s = server();
  const r = s.receive(new Uint8Array([24, 0x4d, 0x31, 0, 3, 1, 2, 3]));
  ok('Qo‘l siqishdan oldin ilova ma’lumoti — rad', r.closed && r.error?.code === ALERT.unexpected_message);
}
{
  const s = server();
  const r = s.receive(new Uint8Array([22, 0x03, 0x03, 0, 1, 0]));
  ok('Boshqa protokol versiyasi (TLS) — rad (protocol_version)', r.closed && r.error?.code === ALERT.protocol_version);
}
{
  const c = client();
  const s = server();
  pump(c, s, c.start());
  const r = s.receive(c.close());
  ok('close_notify: server yopildi', r.closed && r.error?.fromPeer === true && r.error.code === ALERT.close_notify && s.isClosed && c.isClosed);
}

console.log(`\nJami: ${pass} OK, ${fail} XATO  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (fail) process.exit(1);
