import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/** IP-hash: SHA-256(sól + IP). Surowego IP nie zapisujemy (CLAUDE.md §3.12). */
export function hashIp(ip: string, salt: string): string {
  return sha256Hex(`${salt}:${ip.trim().toLowerCase()}`);
}

/** Losowy token do linków (hex, 32 bajty). W bazie trzymamy tylko sha256Hex(token). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

/** Porównanie stałoczasowe (sekrety, tokeny). */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab); // wyrównanie czasu
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]!.trim();
  return headers.get('x-real-ip') ?? '0.0.0.0';
}
