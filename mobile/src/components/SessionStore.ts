import {getApiOrigin} from './api-origin';
import {Platform} from 'react-native';
import * as NativeStore from 'expo-secure-store';

const accessKey = 'motexa_access_token';
const nativeSessionKey = 'motexa_native_session';
const api = () => getApiOrigin();
type Session = {accessToken: string; refreshToken: string; accessExpiresAt: number};
let pending: Promise<unknown> = Promise.resolve();

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

async function nativeSession(): Promise<Session | null> {
  const value = await NativeStore.getItemAsync(nativeSessionKey);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Session | null;
    return parsed && typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string' &&
      Number.isFinite(parsed.accessExpiresAt) ? parsed : null;
  } catch {
    return null;
  }
}

async function sessionRequest(base: string, action: 'refresh' | 'revoke', refreshToken: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    return await fetch(base + '/api/auth/session/' + action, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({refreshToken}),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function parseCredentials(value: unknown): Session | null {
  if (!value || typeof value !== 'object') return null;
  const response = value as {accessToken?: unknown; refreshToken?: unknown; accessExpiresIn?: unknown};
  if (typeof response.accessToken !== 'string' || !response.accessToken ||
      typeof response.refreshToken !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(response.refreshToken) ||
      typeof response.accessExpiresIn !== 'number' || !Number.isFinite(response.accessExpiresIn) ||
      response.accessExpiresIn <= 0) return null;
  return {accessToken: response.accessToken, refreshToken: response.refreshToken,
    accessExpiresAt: Date.now() + response.accessExpiresIn * 1000};
}

export class SessionConnectionError extends Error {}

async function renew(session: Session, base: string): Promise<string | null> {
  try {
    const response = await sessionRequest(base, 'refresh', session.refreshToken);
    if (response.status === 401 || response.status === 403) {
      await NativeStore.deleteItemAsync(nativeSessionKey);
      return null;
    }
    if (!response.ok) throw new Error('Session refresh failed.');
    const next = parseCredentials(await response.json());
    if (!next) throw new Error('Invalid session refresh response.');
    await NativeStore.setItemAsync(nativeSessionKey, JSON.stringify(next));
    return next.accessToken;
  } catch {
    if (session.accessExpiresAt > Date.now()) return session.accessToken;
    throw new SessionConnectionError('Could not renew the session. Check your connection and retry.');
  }
}

export async function saveSignIn(accessToken: string, credentials: unknown) {
  const session = Platform.OS !== 'web' ? parseCredentials(credentials) : null;
  if (!session) return setItemAsync(accessKey, accessToken);
  await serialize(async () => {
    await NativeStore.setItemAsync(nativeSessionKey, JSON.stringify(session));
    await NativeStore.deleteItemAsync(accessKey);
  });
}

export async function getItemAsync(key: string) {
  if (Platform.OS === 'web') {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key);
  }
  if (key !== accessKey) return NativeStore.getItemAsync(key);

  return serialize(async () => {
    const session = await nativeSession();
    if (!session) return NativeStore.getItemAsync(accessKey);
    const base = api();
    if (!base || session.accessExpiresAt > Date.now() + 60_000) return session.accessToken;
    return renew(session, base);
  });
}

export async function setItemAsync(key: string, value: string) {
  if (Platform.OS === 'web') {
    if (typeof sessionStorage === 'undefined') throw new Error('Browser session unavailable');
    return sessionStorage.setItem(key, value);
  }
  if (key !== accessKey) return NativeStore.setItemAsync(key, value);
  await serialize(async () => {
    await NativeStore.setItemAsync(key, value);
    await NativeStore.deleteItemAsync(nativeSessionKey);
  });
}

export async function deleteItemAsync(key: string) {
  if (Platform.OS === 'web') {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key);
    return;
  }
  if (key !== accessKey) return NativeStore.deleteItemAsync(key);
  await serialize(async () => {
    const session = await nativeSession();
    await NativeStore.deleteItemAsync(nativeSessionKey);
    await NativeStore.deleteItemAsync(accessKey);
    const base = api();
    if (session && base) {
      await sessionRequest(base, 'revoke', session.refreshToken).catch(() => {});
    }
  });
}
