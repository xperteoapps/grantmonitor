import { unzipSync } from 'fflate';

// Bezpieczne rozpakowanie (pliki z obcych serwerów): limit liczby wpisów i łącznego rozmiaru PO rozpakowaniu
// liczony z nagłówków PRZED dekompresją (ochrona przed zip-bombą), bez ścieżek wychodzących poza archiwum.

export class ZipLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipLimitError';
  }
}

export type ZipLimits = { maxEntries?: number; maxTotalBytes?: number; filter?: (name: string) => boolean };

export function safeUnzip(bytes: Uint8Array, limits: ZipLimits = {}): Record<string, Uint8Array> {
  const maxEntries = limits.maxEntries ?? 500;
  const maxTotal = limits.maxTotalBytes ?? 80 * 1024 * 1024;
  let entries = 0;
  let total = 0;
  return unzipSync(bytes, {
    filter: (f) => {
      if (f.name.endsWith('/') || f.name.includes('..') || f.name.startsWith('/')) return false;
      if (limits.filter && !limits.filter(f.name)) return false;
      entries += 1;
      total += f.originalSize;
      if (entries > maxEntries) throw new ZipLimitError(`za dużo plików w archiwum (> ${maxEntries})`);
      if (total > maxTotal) throw new ZipLimitError(`archiwum po rozpakowaniu > ${Math.round(maxTotal / 1048576)} MB`);
      return true;
    },
  });
}

export const isZip = (b: Uint8Array) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
export const isPdf = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
