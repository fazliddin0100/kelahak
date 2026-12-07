/**
 * Tizim manzili — bitta joyda (.env.production.local):
 *   MEZON_DOMAIN=mezon.buxoro.uz        (bo'sh bo'lsa sayt faqat IP orqali ishlaydi)
 *   MEZON_SERVER_IPS=192.168.100.12     (vergul bilan bir nechta)
 *   APP_ORIGIN=...                      (ixtiyoriy, qo'shimcha manzillar)
 *
 * Shulardan: E-IMZO imzosi qaysi saytlarda qabul qilinadi, server HTTPS sertifikati
 * (scripts/pki/ensure-server-cert.mts) va userlarning E-IMZO sertifikati qaysi domenga
 * bog'lanadi (lib/eimzo/issuer.ts).
 */

const DOMAIN_RE = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** `KEY=qiymat   # izoh` — qator oxiridagi izoh tashlanadi */
const envValue = (key: string) => (process.env[key] ?? '').replace(/\s+#.*$/, '').replace(/^#.*$/, '').trim();

/** Tizim domeni (kichik harflarda) yoki '' — noto'g'ri yozilgan bo'lsa ham '' */
export function getAppDomain(): string {
  const d = envValue('MEZON_DOMAIN').toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return DOMAIN_RE.test(d) ? d : '';
}

export function getServerIps(): string[] {
  return envValue('MEZON_SERVER_IPS')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => IPV4_RE.test(v));
}

/** E-IMZO imzosi qabul qilinadigan sayt manzillari (bo'sh — so'rovdagi Host bo'yicha) */
export function allowedOrigins(): string[] {
  const list = envValue('APP_ORIGIN')
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const domain = getAppDomain();
  if (domain) list.push(`https://${domain}`);
  for (const ip of getServerIps()) list.push(`https://${ip}`);
  // Server kompyuterning o'zidan kirish (boshqa kompyuterdan bu manzillarga yetib bo'lmaydi)
  if (list.length > 0) list.push('https://127.0.0.1', 'https://localhost');
  return [...new Set(list)];
}

/**
 * O'tish davri: domen yoqilishidan oldin berilgan (hech qanday tizim domeni yozilmagan) E-IMZO
 * sertifikatlari vaqtincha qabul qilinadi. EIMZO_DOMAIN_LEGACY_CERTS=true. Boshqa domenga berilgan
 * sertifikatlar baribir rad etiladi. Hamma userga yangi E-IMZO berilgach o'chiring.
 */
export function legacyCertsAllowed(): boolean {
  return envValue('EIMZO_DOMAIN_LEGACY_CERTS').toLowerCase() === 'true';
}

/** User E-IMZO sertifikatiga yoziladigan tizim belgisi (SAN URI) */
export const domainUri = (domain: string) => `https://${domain}`;
