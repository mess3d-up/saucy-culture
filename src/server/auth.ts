import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Request } from 'express';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { OWNER_EMAIL } from '../utils/audit.js';

const firebaseKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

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

/**
 * Verifies a Firebase Google ID Token from Authorization: Bearer <token>.
 * Uses Firebase's public JWKS keys against the project ID from firebase-applet-config.json.
 */
export async function verifyBearerToken(
  req: Request
): Promise<{ uid: string; email: string; emailVerified: boolean }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Authorization Bearer token.');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new Error('Empty Bearer token.');
  }

  const { projectId } = firebaseConfig;
  const { payload, protectedHeader } = await jwtVerify(token, firebaseKeys, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
    requiredClaims: ['sub', 'exp', 'iat', 'auth_time'],
  });
  const now = Math.floor(Date.now() / 1000);
  if (!protectedHeader.kid || typeof payload.sub !== 'string' || !payload.sub ||
      payload.sub.length > 128 || payload.aud !== projectId ||
      typeof payload.iat !== 'number' || payload.iat > now ||
      typeof payload.auth_time !== 'number' || payload.auth_time > now) {
    throw new Error('Invalid Firebase ID token.');
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;

  const provider = (payload.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider;
  if (provider !== 'google.com' || !Number.isSafeInteger(payload.auth_time) ||
      now - payload.auth_time > 8 * 60 * 60 || payload.auth_time > payload.iat ||
      typeof payload.exp !== 'number' || payload.exp - payload.iat > 3600) {
    throw new Error('Sign in again with Google.');
  }
  if (!email || !emailVerified) {
    throw new Error('Verified Google email is required for admin access.');
  }

  return {
    uid: payload.sub,
    email,
    emailVerified,
  };
}

export function isOwnerEmail(email: string): boolean {
  return email.trim().toLowerCase() === OWNER_EMAIL;
}
