/**
 * Server (nginx) HTTPS sertifikatini .env.production.local dagi manzillar bo'yicha tayyorlaydi:
 *   MEZON_DOMAIN=mezon.buxoro.uz
 *   MEZON_SERVER_IPS=192.168.100.12
 *
 * Hozirgi sertifikat shu domen/IP larning hammasini o'z ichiga olsa va muddati tugashiga
 * 30 kundan ko'p qolgan bo'lsa — hech narsa qilinmaydi. Aks holda eski sertifikat
 * zaxiralanadi va yangisini OraliQ CA (secrets/pki/issuing-ca.*) imzolaydi: bosh CA
 * kaliti kerak emas va serverda bo'lmasligi kerak (oflayn).
 *
 * Ishlatish (deploy.ps1 o'zi chaqiradi):
 *   npx tsx scripts/pki/ensure-server-cert.mts            — tekshirish va kerak bo'lsa yangilash
 *   npx tsx scripts/pki/ensure-server-cert.mts --check    — faqat holatni ko'rsatish
 */
import 'reflect-metadata';
import { randomBytes, webcrypto } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as x509 from '@peculiar/x509';

x509.cryptoProvider.set(webcrypto as unknown as Crypto);

const root = process.cwd();
const ENV_FILE = process.env.MEZON_ENV_FILE || path.join(root, '.env.production.local');
const TLS_DIR = process.env.TLS_DIR || path.join(root, 'secrets', 'pki-servers', 'server');
const CA_CERT = path.join(root, 'secrets', 'pki', 'issuing-ca.crt');
const CA_KEY = path.join(root, 'secrets', 'pki', 'issuing-ca.key');
const DAYS = 397; // brauzerlar 398 kundan uzun server sertifikatini qabul qilmaydi
const RENEW_BEFORE_DAYS = 30;
const checkOnly = process.argv.includes('--check');

const DOMAIN_RE = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** .env dan faqat kerakli kalitlar o'qiladi (maxfiy qiymatlar ekranga chiqmaydi) */
function readEnv(keys: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(ENV_FILE)) return out;
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=(.*)$/);
    if (!m || !keys.includes(m[1])) continue;
    out[m[1]] = m[2].replace(/\s+#.*$/, '').replace(/^#.*$/, '').trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = readEnv(['MEZON_DOMAIN', 'MEZON_SERVER_IPS']);
const domain = (env.MEZON_DOMAIN ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
const ips = (env.MEZON_SERVER_IPS ?? '').split(',').map((v) => v.trim()).filter(Boolean);

if (domain && !DOMAIN_RE.test(domain)) {
  console.error(`MEZON_DOMAIN noto'g'ri yozilgan: "${domain}" (masalan: mezon.buxoro.uz)`);
  process.exit(1);
}
const badIp = ips.find((ip) => !IPV4_RE.test(ip));
if (badIp) {
  console.error(`MEZON_SERVER_IPS da noto'g'ri IP: "${badIp}"`);
  process.exit(1);
}

const wantDns = [...(domain ? [domain] : []), 'localhost'];
const wantIps = [...new Set([...ips, '127.0.0.1'])];

function currentState(): { ok: boolean; reason: string } {
  const crtFile = path.join(TLS_DIR, 'server.crt');
  if (!existsSync(crtFile)) return { ok: false, reason: 'sertifikat yo‘q' };
  const cert = new x509.X509Certificate(readFileSync(crtFile, 'utf8'));
  const san = cert.getExtension(x509.SubjectAlternativeNameExtension);
  const names = (san?.names.toJSON() ?? []).map((n) => `${n.type}:${String(n.value).toLowerCase()}`);
  const missing = [
    ...wantDns.filter((d) => !names.includes(`dns:${d}`)),
    ...wantIps.filter((ip) => !names.includes(`ip:${ip}`)),
  ];
  if (missing.length) return { ok: false, reason: `sertifikatda yo‘q: ${missing.join(', ')}` };
  const daysLeft = Math.floor((cert.notAfter.getTime() - Date.now()) / 86400000);
  if (daysLeft < RENEW_BEFORE_DAYS) return { ok: false, reason: `muddati tugashiga ${daysLeft} kun qoldi` };
  return { ok: true, reason: `${[...wantDns, ...wantIps].join(', ')}; ${daysLeft} kun amal qiladi` };
}

function pemToDer(pem: string): ArrayBuffer {
  const b = Buffer.from(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''), 'base64');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

async function issue() {
  if (!existsSync(CA_CERT) || !existsSync(CA_KEY)) {
    throw new Error('Oraliq CA topilmadi: secrets/pki/issuing-ca.crt va issuing-ca.key kerak.');
  }
  const caPem = readFileSync(CA_CERT, 'utf8');
  const ca = new x509.X509Certificate(caPem);
  // Bosh CA oraliq CA ostida sertifikat berishga ruxsat beradimi (pathlen >= 1)
  const rootFile = path.join(root, 'secrets', 'pki', 'ca.crt');
  if (existsSync(rootFile)) {
    const rootCert = new x509.X509Certificate(readFileSync(rootFile, 'utf8'));
    const bc = rootCert.getExtension(x509.BasicConstraintsExtension);
    if (bc?.pathLength === 0) {
      throw new Error(
        `Bosh CA (${rootCert.subject}) pathlen:0 — oraliq CA server sertifikatini imzolasa brauzerlar qabul qilmaydi. ` +
          'Haqiqiy oflayn bosh CA ni pathlen:1 bilan yarating (scripts/pki/create-ca.sh, keyin issue-intermediate.sh). ' +
          'Hozirgi server sertifikati o‘zgartirilmadi.'
      );
    }
  }
  const caKey = await webcrypto.subtle.importKey('pkcs8', pemToDer(readFileSync(CA_KEY, 'utf8')), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);

  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const now = Date.now();
  const cert = await x509.X509CertificateGenerator.create({
    serialNumber: randomBytes(16).toString('hex').replace(/^[89a-f]/, '1'),
    subject: `CN=${domain || ips[0] || 'localhost'}, O=Mezon`,
    issuer: ca.subjectName,
    notBefore: new Date(now - 5 * 60 * 1000),
    notAfter: new Date(now + DAYS * 86400000),
    signingAlgorithm: { name: 'ECDSA', hash: 'SHA-256' },
    publicKey: keys.publicKey as CryptoKey,
    signingKey: caKey as CryptoKey,
    extensions: [
      new x509.BasicConstraintsExtension(false, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
      new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.serverAuth], false),
      new x509.SubjectAlternativeNameExtension([
        ...wantDns.map((value) => ({ type: 'dns' as const, value })),
        ...wantIps.map((value) => ({ type: 'ip' as const, value })),
      ]),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey as CryptoKey),
      await x509.AuthorityKeyIdentifierExtension.create(ca),
    ],
  });

  // Eski sertifikat va kalit zaxiraga
  if (existsSync(TLS_DIR)) {
    const backup = `${TLS_DIR}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    cpSync(TLS_DIR, backup, { recursive: true });
    console.log(`Eski sertifikat zaxiralandi: ${path.relative(root, backup)}`);
  }
  mkdirSync(TLS_DIR, { recursive: true });
  const pkcs8 = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', keys.privateKey as CryptoKey)).toString('base64');
  const keyPem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
  const certPem = cert.toString('pem').trim() + '\n';
  writeFileSync(path.join(TLS_DIR, 'server.key'), keyPem, { mode: 0o600 });
  writeFileSync(path.join(TLS_DIR, 'server.crt'), certPem);
  // nginx: server + oraliq CA (brauzer bosh CA ga ishonadi)
  writeFileSync(path.join(TLS_DIR, 'server.fullchain.crt'), certPem + caPem.trim() + '\n');
  console.log(`Yangi server sertifikati: ${[...wantDns, ...wantIps].join(', ')} (${DAYS} kun, Mezon Issuing CA)`);
}

const state = currentState();
if (state.ok) {
  console.log(`Server sertifikati joyida: ${state.reason}`);
} else if (checkOnly) {
  console.log(`Server sertifikatini yangilash kerak: ${state.reason}`);
  process.exit(2);
} else {
  console.log(`Server sertifikati yangilanadi: ${state.reason}`);
  try {
    await issue();
  } catch (e) {
    console.error(`Server sertifikati yangilanmadi: ${(e as Error).message}`);
    process.exit(3);
  }
}
