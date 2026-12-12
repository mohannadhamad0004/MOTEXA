import {createHash, randomBytes} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {prisma} from '../prisma.js';
import type {UserRole} from '../generated/prisma/enums.js';

const accessLifetimeSeconds = 15 * 60;
type Account = {id: string; role: UserRole; sessionVersion: number};

export function accessToken(account: Account, secret: string, sessionId?: string) {
  return jwt.sign(
    {role: account.role, sessionVersion: account.sessionVersion, ...(sessionId ? {sid: sessionId} : {})},
    secret,
    {subject: account.id, expiresIn: accessLifetimeSeconds, algorithm: 'HS256'},
  );
}

function hash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function newRefreshToken() {
  return randomBytes(32).toString('base64url');
}

export function validRefreshToken(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(value);
}

function credentials(account: Account, secret: string, sessionId: string, refreshToken: string) {
  return {accessToken: accessToken(account, secret, sessionId), refreshToken, accessExpiresIn: accessLifetimeSeconds};
}

export async function startSession(account: Account, secret: string) {
  const refreshToken = newRefreshToken();
  const now = new Date();
  const lifetime = account.role === 'ADMIN' || account.role === 'SUPER_ADMIN' ? 12 * 3600_000 : 7 * 86400_000;
  const row = await prisma.$transaction(async tx => {
    await tx.authSession.deleteMany({
      where: {userId: account.id, OR: [{expiresAt: {lte: now}}, {sessionVersion: {not: account.sessionVersion}}]},
    });
    return tx.authSession.create({
      data: {userId: account.id, refreshHash: hash(refreshToken), sessionVersion: account.sessionVersion,
        expiresAt: new Date(now.getTime() + lifetime)},
      select: {id: true},
    });
  });
  return credentials(account, secret, row.id, refreshToken);
}

export async function renewSession(refreshToken: string, secret: string) {
  const refreshHash = hash(refreshToken);
  const row = await prisma.authSession.findUnique({where: {refreshHash}, select: {
    id: true, expiresAt: true, sessionVersion: true,
    user: {select: {id: true, role: true, status: true, sessionVersion: true}},
  }});
  const now = new Date();
  if (!row || row.expiresAt <= now || row.user.status !== 'ACTIVE' ||
      row.sessionVersion !== row.user.sessionVersion) return null;

  const nextToken = newRefreshToken();
  const result = await prisma.authSession.updateMany({
    where: {id: row.id, refreshHash, expiresAt: {gt: now}, user: {
      status: 'ACTIVE', sessionVersion: row.sessionVersion,
    }},
    data: {refreshHash: hash(nextToken)},
  });
  return result.count === 1 ? credentials(row.user, secret, row.id, nextToken) : null;
}

export async function revokeSession(refreshToken: string) {
  await prisma.authSession.deleteMany({where: {refreshHash: hash(refreshToken)}});
}
