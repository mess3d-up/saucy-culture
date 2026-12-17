import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { sql } from 'drizzle-orm';
import { getDb } from '../db/index.js';
import { OWNER_EMAIL } from '../utils/audit.js';

export interface VerifiedAdminIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: 'OWNER' | 'ADMIN';
  ipAddress: string;
}

export function extractRequestIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

const cookie = '__Host-sc-admin';
const options = { secure: true, httpOnly: true, sameSite: 'strict' as const, path: '/' };
const digest = (s: string) => createHash('sha256').update(s).digest();
const valid = (v: unknown): v is string => typeof v === 'string' && v.trim().length >= 20 && v.length <= 256;
function credential(email: string): string | undefined {
  const owner = process.env.ADMIN_PASSWORD;
  if (!valid(owner)) return;
  if (email === OWNER_EMAIL) return owner;
  const staff = JSON.parse(process.env.ADMIN_STAFF_PASSWORDS || '{}');
  const password = Object.hasOwn(staff, email) ? staff[email] : null;
  if (valid(password) && password !== owner) return password;
}
function token(req: Request) {
  return req.headers.cookie?.match(/(?:^|; *)__Host-sc-admin=([a-f0-9]{64})(?:;|$)/)?.[1];
}
function proof(key: string, password: string) {
  return createHmac('sha256', key).update(password).digest('hex');
}
export function sameSiteRequest(req: Request) {
  const site = req.get('sec-fetch-site');
  return req.get('x-store-admin') === '1' && (!site || site === 'same-origin');
}
export async function login(req: Request, res: Response, allowed: (email: string) => Promise<unknown>) {
  const name = String(req.body?.name ?? '').trim().toLowerCase();
  const email = name === 'owner' ? OWNER_EMAIL : name;
  const supplied = req.body?.password;
  const expected = credential(email);
  const equal = timingSafeEqual(digest(expected || ''), digest(typeof supplied === 'string' ? supplied : ''));
  if (!expected || !equal || !await allowed(email)) {
    res.status(401).json({ error: 'Unable to sign in.' }); return;
  }
  const db = getDb();
  if (!db) throw new Error('Sessions unavailable');
  const key = randomBytes(32).toString('hex');
  await db.execute(sql`CREATE TABLE IF NOT EXISTS sc_admin_sessions (
    id TEXT PRIMARY KEY, email TEXT NOT NULL, proof TEXT NOT NULL,
    issued TIMESTAMPTZ NOT NULL DEFAULT NOW(), seen TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  await db.execute(sql`DELETE FROM sc_admin_sessions WHERE issued < NOW() - interval '8 hours'
    OR seen < NOW() - interval '30 minutes' OR email = ${email}`);
  await db.execute(sql`INSERT INTO sc_admin_sessions(id,email,proof)
    VALUES (${digest(key).toString('hex')}, ${email}, ${proof(key, expected)})`);
  res.cookie(cookie, key, options).json({ ok: true });
}
export async function logout(req: Request, res: Response) {
  res.clearCookie(cookie, options);
  const key = token(req);
  if (key) await getDb()?.execute(sql`DELETE FROM sc_admin_sessions WHERE id = ${digest(key).toString('hex')}`);
  res.json({ ok: true });
}
export async function verifySession(req: Request) {
  const key = token(req);
  if (!key || !sameSiteRequest(req)) throw new Error('Unauthorized');
  const result = await getDb()?.execute(sql`UPDATE sc_admin_sessions SET seen = NOW()
    WHERE id = ${digest(key).toString('hex')} AND issued > NOW() - interval '8 hours'
    AND seen > NOW() - interval '30 minutes' RETURNING email, proof`);
  const row = result?.rows[0];
  const email = String(row?.email ?? '');
  const password = credential(email);
  if (!password || row?.proof !== proof(key, password)) throw new Error('Unauthorized');
  return { email };
}

export function isOwnerEmail(email: string): boolean {
  return email.trim().toLowerCase() === OWNER_EMAIL;
}
