/**
 * lib/documentContentEncryption.ts: v1/v2/v3 formatlari testi.
 *   node_modules/.bin/jiti scripts/crypto/doc-encryption-test.ts
 * Har bir ssenariy alohida jarayonda (modul kalitlar va S-blokni keshlaydi).
 */
import { execFileSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes as nodeRandom } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const phase = process.argv[2];

if (!phase) {
  // ---- boshqaruvchi jarayon ----
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mezon-enc-'));
  const keyHex = nodeRandom(32).toString('hex');
  const kekHex = nodeRandom(32).toString('hex');
  writeFileSync(path.join(dir, 'key'), keyHex);
  writeFileSync(path.join(dir, 'kek'), kekHex);
  const jiti = path.join(ROOT, 'node_modules', 'jiti', 'lib', 'jiti-cli.mjs');
  const self = path.join(ROOT, 'scripts', 'crypto', 'doc-encryption-test.ts');
  const sbox = execFileSync(process.execPath, [jiti, path.join(ROOT, 'scripts/crypto/gen-sbox.ts')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .trim()
    .replace('MEZON_SBOX=', '');
  const run = (p: string, env: Record<string, string | undefined>) => {
    const base: NodeJS.ProcessEnv = { ...process.env };
    delete base.MEZON_SBOX_FILE;
    delete base.MEZON_SBOX;
    delete base.APP_ENCRYPTION_KEK_FILE;
    const e: NodeJS.ProcessEnv = { ...base, APP_ENCRYPTION_KEY_FILE: path.join(dir, 'key'), TEST_DIR: dir, ...env };
    return execFileSync(process.execPath, [jiti, self, p], { env: e, encoding: 'utf8', cwd: dir });
  };
  let failed = false;
  try {
    process.stdout.write(run('v2-yozish', {}));
    process.stdout.write(run('v3', { MEZON_SBOX: sbox }));
    process.stdout.write(run('v3-sblokisiz-oqish', {}));
    const wrapped = execFileSync(process.execPath, [jiti, path.join(ROOT, 'scripts/crypto/wrap-key.ts'), path.join(dir, 'key'), path.join(dir, 'kek')], {
      env: { ...process.env, MEZON_SBOX: sbox },
      encoding: 'utf8',
    }).trim();
    writeFileSync(path.join(dir, 'key-wrapped'), wrapped);
    process.stdout.write(
      run('orangan-kalit', { MEZON_SBOX: sbox, APP_ENCRYPTION_KEY_FILE: path.join(dir, 'key-wrapped'), APP_ENCRYPTION_KEK_FILE: path.join(dir, 'kek') })
    );
    writeFileSync(path.join(dir, 'kek-bad'), nodeRandom(32).toString('hex'));
    process.stdout.write(
      run('orangan-kalit-xato-kek', { MEZON_SBOX: sbox, APP_ENCRYPTION_KEY_FILE: path.join(dir, 'key-wrapped'), APP_ENCRYPTION_KEK_FILE: path.join(dir, 'kek-bad') })
    );
  } catch (e) {
    failed = true;
    const err = e as { stdout?: string; stderr?: string };
    console.log(err.stdout ?? '', err.stderr ?? '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(failed ? '\nNATIJA: XATO' : '\nNATIJA: hammasi OK');
  if (failed) process.exit(1);
} else {
  void runPhase(phase);
}

async function runPhase(p: string): Promise<void> {
  const fs = await import('node:fs');
  const enc = await import('../../lib/documentContentEncryption');
  const { hkdfExpand, hkdfExtract } = await import('../../lib/crypto/uz/mst285Mac');
  const { systemHashParams } = await import('../../lib/crypto/uz/params');
  const dir = process.env.TEST_DIR!;
  const masterHex = fs.readFileSync(path.join(dir, 'key'), 'utf8').trim();
  let fails = 0;
  const ok = (name: string, cond: boolean) => {
    if (!cond) fails++;
    console.log(`  ${cond ? 'OK  ' : 'XATO'} [${p}] ${name}`);
  };
  const throws = (fn: () => unknown) => {
    try {
      fn();
      return false;
    } catch {
      return true;
    }
  };
  const doc = { title: 'Buyruq №7', body: '<p>Maxfiy matn</p>', n: 42 };
  const file = nodeRandom(100_000);

  if (p === 'v2-yozish') {
    const e = enc.encryptDocumentContent(doc, 'doc-1') as Record<string, unknown>;
    ok('S-bloksiz yangi yozuv v2', e.__mexonEncryptedContent === 2 && e.algorithm === 'aes-256-gcm');
    ok('v2 ochiladi', JSON.stringify(enc.decryptDocumentContent(e, 'doc-1')) === JSON.stringify(doc));
    const f = enc.encryptDocumentFile(file, 'f-1');
    ok('S-bloksiz fayl MXF2', f.subarray(0, 4).toString() === 'MXF2' && enc.decryptDocumentFile(f, 'f-1').equals(file));
    // v1 (eski) yozuv hali ham o'qiladi
    const iv = nodeRandom(12);
    const c = createCipheriv('aes-256-gcm', Buffer.from(masterHex, 'hex'), iv);
    const data = Buffer.concat([c.update(JSON.stringify(doc)), c.final()]);
    const v1 = { __mexonEncryptedContent: 1, algorithm: 'aes-256-gcm', iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
    ok('v1 ochiladi', JSON.stringify(enc.decryptDocumentContent(v1, 'x')) === JSON.stringify(doc));
    fs.writeFileSync(path.join(dir, 'v2.json'), JSON.stringify(e));
    fs.writeFileSync(path.join(dir, 'f2.bin'), f);
    fs.writeFileSync(path.join(dir, 'f2.plain'), file);
  }

  if (p === 'v3') {
    const e = enc.encryptDocumentContent(doc, 'doc-1') as Record<string, unknown>;
    ok('S-blok bilan yangi yozuv v3 (mst270-gcm, hkdf-mst285)', e.__mexonEncryptedContent === 3 && e.algorithm === 'mst270-gcm' && e.kdf === 'hkdf-mst285');
    ok('isEncryptedDocumentContent(v3)', enc.isEncryptedDocumentContent(e));
    ok('v3 ochiladi', JSON.stringify(enc.decryptDocumentContent(e, 'doc-1')) === JSON.stringify(doc));
    ok('v3 boshqa hujjat ID si bilan ochilmaydi (AAD)', throws(() => enc.decryptDocumentContent(e, 'doc-2')));
    const bad = { ...e, data: Buffer.from(Buffer.from(e.data as string, 'base64').map((b, i) => (i === 3 ? b ^ 1 : b))).toString('base64') };
    ok('v3 o‘zgartirilgan shifrmatn rad etiladi', throws(() => enc.decryptDocumentContent(bad, 'doc-1')));
    // mustaqil tekshiruv: kalitni HKDF-285 bilan hosil qilib, OpenSSL AES-256-GCM bilan ochish
    const P = systemHashParams();
    const k = hkdfExpand(P, hkdfExtract(P, Buffer.from(e.salt as string, 'base64'), Buffer.from(masterHex, 'hex')), Buffer.from('mezon/document-content/v3'), 32);
    const d = createDecipheriv('aes-256-gcm', k, Buffer.from(e.iv as string, 'base64'));
    d.setAAD(Buffer.from('doc:doc-1'));
    d.setAuthTag(Buffer.from(e.tag as string, 'base64'));
    const plain = Buffer.concat([d.update(Buffer.from(e.data as string, 'base64')), d.final()]).toString();
    ok('v3 OpenSSL bilan mustaqil ochiladi (format = standart GCM)', plain === JSON.stringify(doc));

    const f = enc.encryptDocumentFile(file, 'f-1');
    ok('fayl MXF3', f.subarray(0, 4).toString() === 'MXF3');
    ok('MXF3 ochiladi', enc.decryptDocumentFile(f, 'f-1').equals(file));
    ok('MXF3 boshqa fayl ID si bilan ochilmaydi', throws(() => enc.decryptDocumentFile(f, 'f-2')));
    ok('eski v2 yozuv S-blok bor paytda ham ochiladi', JSON.stringify(enc.decryptDocumentContent(JSON.parse(fs.readFileSync(path.join(dir, 'v2.json'), 'utf8')), 'doc-1')) === JSON.stringify(doc));
    ok('eski MXF2 fayl ochiladi', enc.decryptDocumentFile(fs.readFileSync(path.join(dir, 'f2.bin')), 'f-1').equals(fs.readFileSync(path.join(dir, 'f2.plain'))));
    fs.writeFileSync(path.join(dir, 'v3.json'), JSON.stringify(e));
  }

  if (p === 'v3-sblokisiz-oqish') {
    const e = JSON.parse(fs.readFileSync(path.join(dir, 'v3.json'), 'utf8'));
    ok('S-bloksiz v3 ni ochish tushunarli xato beradi', throws(() => enc.decryptDocumentContent(e, 'doc-1')));
  }

  if (p === 'orangan-kalit') {
    const e = JSON.parse(fs.readFileSync(path.join(dir, 'v3.json'), 'utf8'));
    ok('O‘ralgan (270/3) kalit fayli bilan v3 ochiladi', JSON.stringify(enc.decryptDocumentContent(e, 'doc-1')) === JSON.stringify(doc));
  }

  if (p === 'orangan-kalit-xato-kek') {
    const e = JSON.parse(fs.readFileSync(path.join(dir, 'v3.json'), 'utf8'));
    ok('Noto‘g‘ri KEK bilan kalit ochilmaydi', throws(() => enc.decryptDocumentContent(e, 'doc-1')));
  }

  if (fails) process.exit(1);
}
