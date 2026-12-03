/**
 * Deklaratsiya qilinmagan imkoniyatlar (NDV) yo'qligini nazorat qilish — avtomatlashtirilgan tahlil.
 * O'z DSt 2816:2014 asos qilingan nazorat metodikasi bo'yicha (fayl/funksiya ortiqchaligi, funksional obyektlar,
 * ular orasidagi bog'lanishlar, axborot obyektlari, dinamik bajarilish, xavfli konstruksiyalar).
 *
 * Ishga tushirish:  node_modules/.bin/jiti scripts/ndv/analyze.ts
 * Natija:           docs/2816/hisobot-avto.md, docs/2816/funksional-obyektlar.json
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'docs', '2816');
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join('/');
const norm = (f: string) => path.resolve(f).toLowerCase();

// ---------------- Loyiha dasturi ----------------

const cfgPath = path.join(ROOT, 'tsconfig.json');
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(cfgPath, ts.sys.readFile).config, ts.sys, ROOT);
const extraScripts = listFiles(path.join(ROOT, 'scripts'), /\.(ts|mts)$/);
const program = ts.createProgram({ rootNames: [...new Set([...cfg.fileNames, ...extraScripts])], options: { ...cfg.options, noEmit: true } });
const checker = program.getTypeChecker();

function listFiles(dir: string, re: RegExp): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, re));
    else if (re.test(e.name)) out.push(p);
  }
  return out;
}

const tracked = new Set(
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .map((f) => norm(path.join(ROOT, f)))
);

const projectFiles = program
  .getSourceFiles()
  .filter((sf) => !sf.isDeclarationFile && !sf.fileName.includes('node_modules') && tracked.has(norm(sf.fileName)));

// ---------------- 1. Fayl darajasida ortiqchalik (import grafi) ----------------

function moduleSpecifiers(sf: ts.SourceFile): string[] {
  const specs: string[] = [];
  const visit = (n: ts.Node) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      specs.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.arguments.length === 1 && ts.isStringLiteralLike(n.arguments[0])) {
      if (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === 'require')) {
        specs.push((n.arguments[0] as ts.StringLiteral).text);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return specs;
}

const importGraph = new Map<string, Set<string>>();
for (const sf of projectFiles) {
  const deps = new Set<string>();
  for (const spec of moduleSpecifiers(sf)) {
    const r = ts.resolveModuleName(spec, sf.fileName, cfg.options, ts.sys).resolvedModule;
    if (r && !r.isExternalLibraryImport && !r.resolvedFileName.includes('node_modules')) deps.add(norm(r.resolvedFileName));
  }
  importGraph.set(norm(sf.fileName), deps);
}

const NEXT_ENTRY =
  /[\\/]app[\\/].*[\\/]?(page|layout|route|loading|error|not-found|template|default|global-error|icon|apple-icon|opengraph-image|sitemap|robots|manifest)\.(tsx?|jsx?)$/;
const isEntry = (f: string) => {
  const r = rel(f);
  return (
    NEXT_ENTRY.test(f) ||
    /^(middleware|instrumentation|instrumentation\.node|next\.config)\.ts$/.test(r) ||
    r.startsWith('scripts/') ||
    r.startsWith('prisma/')
  );
};
const reachable = new Set<string>();
const stack = projectFiles.map((s) => norm(s.fileName)).filter(isEntry);
while (stack.length) {
  const f = stack.pop()!;
  if (reachable.has(f)) continue;
  reachable.add(f);
  for (const d of importGraph.get(f) ?? []) stack.push(d);
}
const nameOf = new Map(projectFiles.map((s) => [norm(s.fileName), rel(s.fileName)]));
const unreachableFiles = projectFiles
  .map((s) => norm(s.fileName))
  .filter((f) => !reachable.has(f) && !f.endsWith('.d.ts'))
  .map((f) => nameOf.get(f)!)
  .sort();

// ---------------- 2. Xavfli konstruksiyalar (butun loyiha) ----------------

type Finding = { file: string; line: number; kind: string; text: string };
const findings: Finding[] = [];
const envVars = new Map<string, Set<string>>();
const urls = new Map<string, Set<string>>();
const LOCAL_URL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|\$\{)/i;
const DOC_URL = /^https?:\/\/(www\.w3\.org|schemas\.|ns\.adobe|purl\.org|json-schema\.org|reactjs\.org|nextjs\.org|github\.com\/[^/]+\/[^/]+\/(issues|blob))/i;

function addFinding(sf: ts.SourceFile, n: ts.Node, kind: string): void {
  const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
  findings.push({ file: rel(sf.fileName), line: line + 1, kind, text: n.getText(sf).replace(/\s+/g, ' ').slice(0, 120) });
}

for (const sf of projectFiles) {
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const callee = n.expression.getText(sf);
      if (callee === 'eval') addFinding(sf, n, 'eval');
      if (ts.isNewExpression(n) && callee === 'Function') addFinding(sf, n, 'new Function');
      if (/^(fetch|axios(\.\w+)?|http\.request|https\.request|http\.get|https\.get|net\.connect|tls\.connect|dgram\.createSocket)$/.test(callee)) {
        const a0 = n.arguments?.[0];
        if (a0 && (ts.isStringLiteralLike(a0) || ts.isTemplateExpression(a0))) {
          const t = a0.getText(sf).slice(1);
          if (/^(https?|wss?):\/\//i.test(t) && !LOCAL_URL.test(t)) addFinding(sf, n, 'tashqi tarmoq so‘rovi');
        }
      }
      if (/^(Math\.random)$/.test(callee) && /lib[\\/](crypto|eimzo)|documentContentEncryption|auth/i.test(sf.fileName)) {
        addFinding(sf, n, 'Math.random kriptografik kodda');
      }
    }
    if ((ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) || (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'require')) {
      const spec = ts.isImportDeclaration(n) ? (n.moduleSpecifier as ts.StringLiteral).text : (n.arguments[0] as ts.StringLiteral)?.text;
      if (spec && /^(node:)?(child_process|vm|worker_threads|cluster|dgram|net)$/.test(spec)) addFinding(sf, n, `modul: ${spec}`);
    }
    if (ts.isJsxAttribute(n) && n.name.getText(sf) === 'dangerouslySetInnerHTML') addFinding(sf, n, 'dangerouslySetInnerHTML');
    if (ts.isPropertyAccessExpression(n) && n.expression.getText(sf) === 'process.env') {
      const v = n.name.text;
      if (!envVars.has(v)) envVars.set(v, new Set());
      envVars.get(v)!.add(rel(sf.fileName));
    }
    if (ts.isStringLiteralLike(n) && /^(https?|wss?):\/\/[^\s'"`]+$/i.test(n.text) && !LOCAL_URL.test(n.text) && !DOC_URL.test(n.text)) {
      if (!urls.has(n.text)) urls.set(n.text, new Set());
      urls.get(n.text)!.add(rel(sf.fileName));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

// Mezon agenti (C#) — matn bo'yicha
const csFiles = listFiles(path.join(ROOT, 'agent'), /\.cs$/).filter((f) => tracked.has(norm(f)));
const CS_PATTERNS: [RegExp, string][] = [
  [/Process\.Start/, 'jarayon ishga tushirish'],
  [/HttpClient|WebClient|WebRequest|TcpClient|Socket\b/, 'tarmoq'],
  [/Registry\./, 'reyestr'],
  [/File\.Delete|Directory\.Delete/, 'fayl o‘chirish'],
  [/File\.Write|File\.Create|StreamWriter/, 'faylga yozish'],
  [/\.bat\b|cmd\.exe|powershell/i, 'skript/qobiq'],
  [/DllImport|Marshal\./, 'tizim API (P/Invoke)'],
];
const csFindings: Finding[] = [];
let csLines = 0;
for (const f of csFiles) {
  const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  csLines += lines.length;
  lines.forEach((l, i) => {
    for (const [re, kind] of CS_PATTERNS) if (re.test(l)) csFindings.push({ file: rel(f), line: i + 1, kind, text: l.trim().slice(0, 120) });
  });
}

// ---------------- 3. Kriptografik modul: funksional obyektlar va bog'lanishlar ----------------

const CRYPTO_DIRS = ['lib/crypto/uz/', 'lib/crypto/mezon/'];
const inCrypto = (f: string) => CRYPTO_DIRS.some((d) => rel(f).startsWith(d));
const cryptoFiles = projectFiles.filter((s) => inCrypto(s.fileName));

type Fn = {
  id: string;
  file: string;
  name: string;
  line: number;
  loc: number;
  exported: boolean;
  kind: string;
  calls: Set<string>;
  calledBy: Set<string>;
  runtimeName: string;
  executed?: number;
};
const fns = new Map<string, Fn>();
const declToFn = new Map<ts.Node, string>();
type Info = { id: string; file: string; name: string; line: number; exported: boolean; readers: Set<string> };
const infos = new Map<string, Info>();
const declToInfo = new Map<ts.Node, string>();

function isExported(n: ts.Node): boolean {
  const mods = ts.canHaveModifiers(n) ? ts.getModifiers(n) : undefined;
  return !!mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

function registerFn(sf: ts.SourceFile, node: ts.Node, name: string, kind: string, exported: boolean, runtimeName: string): void {
  const start = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const end = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
  const id = `${rel(sf.fileName)}#${name}`;
  fns.set(id, { id, file: rel(sf.fileName), name, line: start, loc: end - start + 1, exported, kind, calls: new Set(), calledBy: new Set(), runtimeName });
  declToFn.set(node, id);
}

for (const sf of cryptoFiles) {
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name) registerFn(sf, st, st.name.text, 'funksiya', isExported(st), st.name.text);
    if (ts.isClassDeclaration(st) && st.name) {
      const cls = st.name.text;
      const clsExported = isExported(st);
      for (const m of st.members) {
        const priv = !!(ts.canHaveModifiers(m) && ts.getModifiers(m)?.some((x) => x.kind === ts.SyntaxKind.PrivateKeyword));
        if (ts.isConstructorDeclaration(m)) registerFn(sf, m, `${cls}.constructor`, 'konstruktor', clsExported, cls);
        else if (ts.isMethodDeclaration(m) && m.name) registerFn(sf, m, `${cls}.${m.name.getText(sf)}`, priv ? 'xususiy metod' : 'metod', clsExported && !priv, m.name.getText(sf));
        else if (ts.isGetAccessorDeclaration(m)) registerFn(sf, m, `${cls}.${m.name.getText(sf)}`, 'getter', clsExported && !priv, `get ${m.name.getText(sf)}`);
        else if (ts.isPropertyDeclaration(m) && m.initializer && (ts.isArrowFunction(m.initializer) || ts.isFunctionExpression(m.initializer))) {
          registerFn(sf, m, `${cls}.${m.name.getText(sf)}`, 'metod', clsExported && !priv, m.name.getText(sf));
        }
      }
    }
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (!ts.isIdentifier(d.name)) continue;
        const init = d.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          registerFn(sf, d, d.name.text, 'funksiya', isExported(st), d.name.text);
        } else {
          const id = `${rel(sf.fileName)}#${d.name.text}`;
          infos.set(id, {
            id,
            file: rel(sf.fileName),
            name: d.name.text,
            line: sf.getLineAndCharacterOfPosition(d.getStart(sf)).line + 1,
            exported: isExported(st),
            readers: new Set(),
          });
          declToInfo.set(d, id);
        }
      }
    }
  }
}

function resolveDecl(n: ts.Node): ts.Declaration | undefined {
  let sym = checker.getSymbolAtLocation(n);
  if (!sym) return undefined;
  if (sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
  const d = sym.valueDeclaration ?? sym.declarations?.[0];
  if (!d) return undefined;
  // klass nomi bilan `new X()` -> konstruktor
  if (ts.isClassDeclaration(d)) return (d.members.find(ts.isConstructorDeclaration) as ts.Declaration | undefined) ?? d;
  return d;
}

function enclosingFn(n: ts.Node): string | undefined {
  for (let p: ts.Node | undefined = n; p; p = p.parent) {
    const id = declToFn.get(p);
    if (id) return id;
  }
  return undefined;
}

// Barcha loyiha fayllaridan kriptomodulga murojaatlar (tashqi foydalanuvchilar)
const externalUsers = new Map<string, Set<string>>();
for (const sf of projectFiles) {
  const visit = (n: ts.Node) => {
    if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) {
      const parent = n.parent;
      // deklaratsiya nomining o'zi murojaat emas
      if (!(parent && (parent as ts.NamedDeclaration).name === n && (declToFn.has(parent) || declToInfo.has(parent)))) {
        const d = resolveDecl(n);
        if (d) {
          const caller = inCrypto(sf.fileName) ? enclosingFn(n) ?? `${rel(sf.fileName)}#<modul>` : `TASHQI:${rel(sf.fileName)}`;
          const fid = declToFn.get(d);
          if (fid && caller !== fid) {
            if (caller.startsWith('TASHQI:')) {
              if (!externalUsers.has(fid)) externalUsers.set(fid, new Set());
              externalUsers.get(fid)!.add(caller.slice(7));
            } else {
              fns.get(caller)?.calls.add(fid);
              fns.get(fid)!.calledBy.add(caller);
            }
          }
          const iid = declToInfo.get(d);
          if (iid) infos.get(iid)!.readers.add(caller.startsWith('TASHQI:') ? caller.slice(7) : caller);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
// Modul darajasidagi kod (jadvallarni hisoblovchi IIFE lar) ham murojaat manbai
for (const f of fns.values()) for (const c of f.calledBy) if (c.endsWith('#<modul>')) f.calledBy.add(c);

// Ichki ortiqchalik: eksport qilinmagan va hech kim chaqirmaydigan funksiyalar
const deadInternal = [...fns.values()].filter((f) => !f.exported && f.calledBy.size === 0 && f.kind !== 'konstruktor');
// Eksport qilingan, lekin modul ichida ham, tashqarida ham ishlatilmaydigan (testlardan tashqari)
const isTest = (f: string) => f.startsWith('scripts/crypto/') || f.startsWith('scripts/ndv/');
const unusedExports = [...fns.values()].filter((f) => {
  if (!f.exported || f.kind === 'konstruktor') return false;
  const ext = [...(externalUsers.get(f.id) ?? [])];
  return f.calledBy.size === 0 && ext.filter((u) => !isTest(u)).length === 0;
});

// ---------------- 4. Dinamik tahlil: testlarni V8 coverage bilan ishga tushirish ----------------

const covDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ndv-cov-'));
const jitiCli = path.join(ROOT, 'node_modules', 'jiti', 'lib', 'jiti-cli.mjs');
const testRuns: { script: string; result: string }[] = [];
for (const script of ['scripts/crypto/selftest.ts', 'scripts/crypto/mezon-test.ts']) {
  const out = execFileSync(process.execPath, [jitiCli, script], { cwd: ROOT, env: { ...process.env, NODE_V8_COVERAGE: covDir }, encoding: 'utf8' });
  testRuns.push({ script, result: out.trim().split('\n').pop() ?? '' });
}
const execCount = new Map<string, number>(); // "fayl#runtimeName" -> soni
for (const f of fs.readdirSync(covDir)) {
  const j = JSON.parse(fs.readFileSync(path.join(covDir, f), 'utf8')) as {
    result: { url: string; functions: { functionName: string; ranges: { count: number }[] }[] }[];
  };
  for (const s of j.result) {
    if (!s.url.startsWith('file://')) continue;
    const file = rel(decodeURIComponent(new URL(s.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
    if (!CRYPTO_DIRS.some((d) => file.startsWith(d))) continue;
    for (const fn of s.functions) {
      const k = `${file}#${fn.functionName}`;
      execCount.set(k, (execCount.get(k) ?? 0) + fn.ranges[0].count);
    }
  }
}
fs.rmSync(covDir, { recursive: true, force: true });
for (const f of fns.values()) f.executed = execCount.get(`${f.file}#${f.runtimeName}`) ?? 0;
const notExecuted = [...fns.values()].filter((f) => !f.executed);

// ---------------- 5. Nazorat yig'indilari ----------------

const checksums = cryptoFiles
  .map((s) => ({ file: rel(s.fileName), sha256: createHash('sha256').update(fs.readFileSync(s.fileName)).digest('hex'), lines: s.getLineStarts().length }))
  .sort((a, b) => a.file.localeCompare(b.file));

// ---------------- 6. Bog'liqliklar ----------------

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
const lockPkgs = Object.keys(lock.packages ?? {}).filter((k) => k.startsWith('node_modules/'));
const cryptoExternalImports = new Set<string>();
for (const sf of cryptoFiles) {
  for (const spec of moduleSpecifiers(sf)) if (!spec.startsWith('.')) cryptoExternalImports.add(spec);
}

// ---------------- Hisobot ----------------

fs.mkdirSync(OUT_DIR, { recursive: true });
const fnList = [...fns.values()].sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(
  path.join(OUT_DIR, 'funksional-obyektlar.json'),
  JSON.stringify(
    {
      funksiyalar: fnList.map((f) => ({
        id: f.id,
        tur: f.kind,
        satr: f.line,
        hajm: f.loc,
        eksport: f.exported,
        chaqiradi: [...f.calls].sort(),
        chaqiriladi: [...f.calledBy].sort(),
        tashqiFoydalanuvchilar: [...(externalUsers.get(f.id) ?? [])].sort(),
        testdaBajarildi: f.executed,
      })),
      axborotObyektlari: [...infos.values()].map((i) => ({ id: i.id, satr: i.line, eksport: i.exported, oqiydi: [...i.readers].sort() })),
      nazoratYigindilari: checksums,
    },
    null,
    2
  ) + '\n'
);

const md: string[] = [];
const p = (s = '') => md.push(s);
const yesNo = (b: boolean) => (b ? 'ha' : 'yo‘q');
p('# O‘z DSt 2816 — avtomatlashtirilgan NDV tahlili natijalari');
p();
p('> Bu fayl `scripts/ndv/analyze.ts` tomonidan yaratilgan; qo‘lda tahrirlamang. Izoh va xulosalar: [README.md](README.md).');
p();
p('## 1. Tahlil obyekti');
p();
p(`- Loyiha fayllari (git, TypeScript/JavaScript): **${projectFiles.length}**; Mezon agenti (C#): **${csFiles.length}** fayl, ${csLines} satr.`);
p(`- Kriptografik modul (\`lib/crypto/uz\`, \`lib/crypto/mezon\`): **${cryptoFiles.length}** fayl, ${checksums.reduce((a, c) => a + c.lines, 0)} satr, **${fns.size}** funksional obyekt, **${infos.size}** axborot obyekti (modul darajasidagi o‘zgarmas/jadval).`);
p(`- Kriptografik modulning tashqi importlari: ${cryptoExternalImports.size ? [...cryptoExternalImports].map((x) => `\`${x}\``).join(', ') : '**yo‘q** (faqat o‘z fayllari)'}.`);
p(`- npm bog‘liqliklari: to‘g‘ridan-to‘g‘ri ${Object.keys(pkg.dependencies ?? {}).length} + ${Object.keys(pkg.devDependencies ?? {}).length} (dev), \`package-lock.json\` da jami ${lockPkgs.length} paket (versiyalari qotirilgan).`);
p();
p('## 2. Fayl darajasida ortiqchalik');
p();
p('Kirish nuqtalari: Next.js `app/**/(page|layout|route|…)`, `middleware.ts`, `instrumentation*.ts`, `next.config.ts`, `scripts/**`, `prisma/**`. Ulardan import grafi bo‘yicha erishib bo‘lmaydigan fayllar:');
p();
if (unreachableFiles.length) for (const f of unreachableFiles) p(`- \`${f}\``);
else p('- yo‘q');
p();
p('## 3. Kriptografik modul: funksional obyektlar');
p();
p('| Funksional obyekt | Tur | Satr | Eksport | Chaqiradi | Chaqiriladi | Testda bajarildi |');
p('|---|---|---|---|---|---|---|');
for (const f of fnList) {
  p(`| \`${f.id}\` | ${f.kind} | ${f.line} | ${yesNo(f.exported)} | ${f.calls.size} | ${f.calledBy.size + (externalUsers.get(f.id)?.size ?? 0)} | ${f.executed ? f.executed.toLocaleString('en-US') : '**0**'} |`);
}
p();
p('### 3.1 Funksiya darajasida ortiqchalik');
p();
p(`- Eksport qilinmagan va hech qayerdan chaqirilmaydigan funksiyalar (o‘lik kod): ${deadInternal.length ? deadInternal.map((f) => `\`${f.id}\``).join(', ') : '**yo‘q**'}.`);
p(`- Eksport qilingan, lekin tizimda (testlardan tashqari) hali ishlatilmaydigan funksiyalar: ${unusedExports.length}. Bu kutilgan holat — modul hali tizimga ulanmagan (integratsiya bosqichlari).`);
p();
p('### 3.2 Dinamik tahlil (testlar)');
p();
for (const r of testRuns) p(`- \`${r.script}\`: ${r.result}`);
p(`- Testlarda bir marta ham bajarilmagan funksional obyektlar: ${notExecuted.length ? notExecuted.map((f) => `\`${f.id}\``).join(', ') : '**yo‘q**'}.`);
p();
p('### 3.3 Axborot obyektlari (modul darajasidagi qiymatlar)');
p();
p('| Obyekt | Satr | Eksport | Murojaat qiluvchilar |');
p('|---|---|---|---|');
for (const i of [...infos.values()].sort((a, b) => a.id.localeCompare(b.id))) p(`| \`${i.id}\` | ${i.line} | ${yesNo(i.exported)} | ${i.readers.size} |`);
p();
p('## 4. Potensial xavfli konstruksiyalar');
p();
const cryptoFindings = findings.filter((f) => CRYPTO_DIRS.some((d) => f.file.startsWith(d)));
p(`- Kriptografik modulda: ${cryptoFindings.length ? '' : '**topilmadi** (eval, new Function, child_process, tarmoq, Math.random yo‘q).'}`);
for (const f of cryptoFindings) p(`  - ${f.kind}: \`${f.file}:${f.line}\` — \`${f.text}\``);
p();
const byKind = new Map<string, Finding[]>();
for (const f of findings.filter((x) => !CRYPTO_DIRS.some((d) => x.file.startsWith(d)))) {
  if (!byKind.has(f.kind)) byKind.set(f.kind, []);
  byKind.get(f.kind)!.push(f);
}
p('Butun loyihada (ko‘rib chiqish uchun):');
p();
if (!byKind.size) p('- topilmadi');
for (const [k, list] of byKind) {
  p(`- **${k}** (${list.length}):`);
  for (const f of list) p(`  - \`${f.file}:${f.line}\` — \`${f.text}\``);
}
p();
p('### 4.1 Koddagi tashqi manzillar (lokal tarmoq va hujjat havolalaridan tashqari)');
p();
if (!urls.size) p('- yo‘q');
for (const [u, files] of [...urls].sort()) p(`- \`${u}\` — ${[...files].map((x) => `\`${x}\``).join(', ')}`);
p();
p('### 4.2 Mezon agenti (C#)');
p();
if (!csFindings.length) p('- topilmadi');
const csBy = new Map<string, Finding[]>();
for (const f of csFindings) {
  if (!csBy.has(f.kind)) csBy.set(f.kind, []);
  csBy.get(f.kind)!.push(f);
}
for (const [k, list] of csBy) {
  p(`- **${k}** (${list.length}):`);
  for (const f of list) p(`  - \`${f.file}:${f.line}\` — \`${f.text}\``);
}
p();
p('### 4.3 Muhit o‘zgaruvchilari (konfiguratsiya kirishlari)');
p();
p([...envVars.keys()].sort().map((v) => `\`${v}\``).join(', ') || 'yo‘q');
p();
p('## 5. Kriptografik modul fayllarining nazorat yig‘indilari (SHA-256)');
p();
p('| Fayl | Satr | SHA-256 |');
p('|---|---|---|');
for (const c of checksums) p(`| \`${c.file}\` | ${c.lines} | \`${c.sha256}\` |`);
p();
fs.writeFileSync(path.join(OUT_DIR, 'hisobot-avto.md'), md.join('\n'));

console.log(`Loyiha fayllari: ${projectFiles.length}, erishib bo'lmaydigan: ${unreachableFiles.length}`);
console.log(`Kripto: ${cryptoFiles.length} fayl, ${fns.size} funksiya, o'lik: ${deadInternal.length}, testda bajarilmagan: ${notExecuted.length}`);
console.log(`Xavfli konstruksiyalar: kripto ${cryptoFindings.length}, loyiha ${findings.length - cryptoFindings.length}; agent: ${csFindings.length}; tashqi URL: ${urls.size}`);
for (const r of testRuns) console.log(`${r.script}: ${r.result}`);
