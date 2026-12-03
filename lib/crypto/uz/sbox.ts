/**
 * O'zMSt 270:2024 3-algoritmi uchun o'rniga qo'yish bloki (S-blok) — tizim parametri.
 *
 * Standart S-blokni qat'iy belgilamaydi (tarmoq bo'yicha umumiy, uzoq muddatli element).
 * Tizim uchun S-blok CSPRNG yordamida generatsiya qilinadi va har bir uzel quyidagi mezonlarga javob berishi shart:
 *  - biyektivlik (0..15 ning o'rin almashtirishi);
 *  - differensial bir xillik δ = 4 (4 bitli o'rin almashtirishlar uchun optimal);
 *  - chiziqlilik L = max|W(a,b)| = 8 (optimal), ya'ni chiziqli yaqinlashish ehtimoli |p − 1/2| ≤ 1/4;
 *  - qo'zg'almas nuqtasiz: π(x) ≠ x;
 *  - har bir chiqish bitining algebraik darajasi 3 (maksimal).
 * Bundan tashqari 8 ta uzelning barchasi har xil bo'lishi kerak.
 *
 * Kodlash: 128 hex simvol, uzel j (π_{j+1}) uchun 16 ta nibble π(0)..π(15).
 */
import type { SBox } from './mst270Block64';
import { validateSBox } from './mst270Block64';

/** Differensial bir xillik: max_{a≠0,b} #{x : π(x⊕a) ⊕ π(x) = b} */
export function differentialUniformity(p: readonly number[]): number {
  let max = 0;
  for (let a = 1; a < 16; a++) {
    const cnt = new Array<number>(16).fill(0);
    for (let x = 0; x < 16; x++) cnt[p[x ^ a] ^ p[x]]++;
    for (const c of cnt) if (c > max) max = c;
  }
  return max;
}

const parity4 = (v: number) => {
  v ^= v >> 2;
  v ^= v >> 1;
  return v & 1;
};

/** Chiziqlilik: max_{a, b≠0} |Σ_x (−1)^{a·x ⊕ b·π(x)}| */
export function linearity(p: readonly number[]): number {
  let max = 0;
  for (let b = 1; b < 16; b++) {
    for (let a = 0; a < 16; a++) {
      let s = 0;
      for (let x = 0; x < 16; x++) s += parity4((a & x) ^ (b & p[x])) ? -1 : 1;
      if (Math.abs(s) > max) max = Math.abs(s);
    }
  }
  return max;
}

/** Har bir chiqish bitining (va ularning chiziqli kombinatsiyalarining) minimal algebraik darajasi (ANF orqali) */
export function minAlgebraicDegree(p: readonly number[]): number {
  let min = 4;
  for (let b = 1; b < 16; b++) {
    const f = Array.from({ length: 16 }, (_, x) => parity4(b & p[x]));
    // Möbius o'zgartirishi
    for (let i = 0; i < 4; i++) for (let x = 0; x < 16; x++) if (x & (1 << i)) f[x] ^= f[x ^ (1 << i)];
    let deg = 0;
    for (let x = 0; x < 16; x++) if (f[x]) deg = Math.max(deg, popcnt(x));
    if (deg < min) min = deg;
  }
  return min;
}
function popcnt(x: number): number {
  let c = 0;
  for (; x; x &= x - 1) c++;
  return c;
}

export type NodeReport = { du: number; lin: number; deg: number; fixedPoints: number };

export function analyzeNode(p: readonly number[]): NodeReport {
  return {
    du: differentialUniformity(p),
    lin: linearity(p),
    deg: minAlgebraicDegree(p),
    fixedPoints: p.filter((v, i) => v === i).length,
  };
}

export function nodeMeetsCriteria(p: readonly number[]): boolean {
  if (new Set(p).size !== 16) return false;
  const r = analyzeNode(p);
  return r.du === 4 && r.lin === 8 && r.deg === 3 && r.fixedPoints === 0;
}

/** Tizim S-bloki mezonlarini tekshirish; buzilsa xato */
export function assertProductionSBox(sbox: SBox): void {
  validateSBox(sbox);
  const keys = new Set(sbox.map((r) => r.join(',')));
  if (keys.size !== 8) throw new Error('S-blok uzellari har xil bo‘lishi kerak');
  sbox.forEach((row, j) => {
    if (!nodeMeetsCriteria(row)) throw new Error(`S-blok π${j + 1} uzeli kriptografik mezonlarga javob bermaydi`);
  });
}

export function encodeSBox(sbox: SBox): string {
  return sbox.map((row) => row.map((v) => v.toString(16)).join('')).join('').toUpperCase();
}

export function decodeSBox(hex: string): SBox {
  const h = hex.replace(/\s+/g, '');
  if (!/^[0-9a-fA-F]{128}$/.test(h)) throw new Error('S-blok 128 ta hex simvoldan iborat bo‘lishi kerak');
  const s: number[][] = [];
  for (let j = 0; j < 8; j++) s.push(Array.from({ length: 16 }, (_, i) => parseInt(h[16 * j + i], 16)));
  validateSBox(s);
  return s;
}

/** Tasodifiy bayt manbaidan bir xil taqsimlangan butun son [0, n) (rad etish usuli bilan) */
function uniform(n: number, rnd: (k: number) => Uint8Array): number {
  const lim = 256 - (256 % n);
  for (;;) {
    const b = rnd(1)[0];
    if (b < lim) return b % n;
  }
}

/** Mezonlarga javob beruvchi S-blok generatsiyasi (Fisher–Yates + rad etish) */
export function generateSBox(rnd: (k: number) => Uint8Array): SBox {
  const nodes: number[][] = [];
  const seen = new Set<string>();
  while (nodes.length < 8) {
    const p = Array.from({ length: 16 }, (_, i) => i);
    for (let i = 15; i > 0; i--) {
      const j = uniform(i + 1, rnd);
      [p[i], p[j]] = [p[j], p[i]];
    }
    const key = p.join(',');
    if (!seen.has(key) && nodeMeetsCriteria(p)) {
      seen.add(key);
      nodes.push(p);
    }
  }
  return nodes;
}
