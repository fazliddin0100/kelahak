/** Mezon protokoli: ikkilik kodlash (barcha butun sonlar big-endian, vektorlar uzunlik prefiksi bilan) */
import type { Bytes } from '../uz/bytes';

export class MezonDecodeError extends Error {}

export class Writer {
  private parts: Bytes[] = [];
  private n = 0;

  private push(b: Bytes): this {
    this.parts.push(b);
    this.n += b.length;
    return this;
  }
  u8(v: number): this {
    return this.push(Uint8Array.of(v & 0xff));
  }
  u16(v: number): this {
    return this.push(Uint8Array.of((v >>> 8) & 0xff, v & 0xff));
  }
  u24(v: number): this {
    return this.push(Uint8Array.of((v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff));
  }
  u32(v: number): this {
    return this.push(Uint8Array.of((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff));
  }
  u64(v: number): this {
    if (!Number.isSafeInteger(v) || v < 0) throw new Error('u64: noto‘g‘ri qiymat');
    return this.u32(Math.floor(v / 0x100000000)).u32(v >>> 0);
  }
  raw(b: Bytes): this {
    return this.push(b);
  }
  vec8(b: Bytes): this {
    if (b.length > 0xff) throw new Error('vec8: juda uzun');
    return this.u8(b.length).raw(b);
  }
  vec16(b: Bytes): this {
    if (b.length > 0xffff) throw new Error('vec16: juda uzun');
    return this.u16(b.length).raw(b);
  }
  vec24(b: Bytes): this {
    if (b.length > 0xffffff) throw new Error('vec24: juda uzun');
    return this.u24(b.length).raw(b);
  }
  bytes(): Bytes {
    const out = new Uint8Array(this.n);
    let o = 0;
    for (const p of this.parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
}

export class Reader {
  private o = 0;
  constructor(private readonly b: Bytes) {}

  private need(n: number): void {
    if (this.o + n > this.b.length) throw new MezonDecodeError('Xabar kutilganidan qisqa');
  }
  u8(): number {
    this.need(1);
    return this.b[this.o++];
  }
  u16(): number {
    this.need(2);
    const v = (this.b[this.o] << 8) | this.b[this.o + 1];
    this.o += 2;
    return v;
  }
  u24(): number {
    this.need(3);
    const v = (this.b[this.o] << 16) | (this.b[this.o + 1] << 8) | this.b[this.o + 2];
    this.o += 3;
    return v;
  }
  u32(): number {
    this.need(4);
    const v = ((this.b[this.o] << 24) | (this.b[this.o + 1] << 16) | (this.b[this.o + 2] << 8) | this.b[this.o + 3]) >>> 0;
    this.o += 4;
    return v;
  }
  u64(): number {
    const hi = this.u32();
    const lo = this.u32();
    const v = hi * 0x100000000 + lo;
    if (!Number.isSafeInteger(v)) throw new MezonDecodeError('u64 qiymati juda katta');
    return v;
  }
  raw(n: number): Bytes {
    this.need(n);
    const v = this.b.slice(this.o, this.o + n);
    this.o += n;
    return v;
  }
  vec8(): Bytes {
    return this.raw(this.u8());
  }
  vec16(): Bytes {
    return this.raw(this.u16());
  }
  vec24(): Bytes {
    return this.raw(this.u24());
  }
  remaining(): number {
    return this.b.length - this.o;
  }
  end(): void {
    if (this.o !== this.b.length) throw new MezonDecodeError('Xabar oxirida ortiqcha baytlar');
  }
}

export const utf8Enc = (s: string) => new TextEncoder().encode(s);
export const utf8Dec = (b: Bytes) => new TextDecoder('utf-8', { fatal: true }).decode(b);
