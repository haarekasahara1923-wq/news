import { Redis } from "@upstash/redis";

let redisClient: Redis | null = null;

export function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    return null;
  }
  redisClient = new Redis({ url, token });
  return redisClient;
}

const memoryAttempts = new Map<string, { count: number; expiresAt: number }>();

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_WINDOW_SEC = 15 * 60; // 15 minutes

/**
 * Checks whether a mobile/IP key is currently locked out due to failed logins.
 */
export async function isLoginLocked(key: string): Promise<boolean> {
  const redis = getRedis();
  const lockKey = `auth:lock:${key}`;
  if (redis) {
    const locked = await redis.get<number>(lockKey);
    return locked !== null && locked >= MAX_LOGIN_ATTEMPTS;
  }
  const entry = memoryAttempts.get(lockKey);
  if (!entry || entry.expiresAt < Date.now()) {
    memoryAttempts.delete(lockKey);
    return false;
  }
  return entry.count >= MAX_LOGIN_ATTEMPTS;
}

/**
 * Records a failed login attempt and returns remaining attempts before lockout.
 */
export async function recordFailedLogin(key: string): Promise<number> {
  const redis = getRedis();
  const lockKey = `auth:lock:${key}`;
  if (redis) {
    const count = await redis.incr(lockKey);
    if (count === 1) {
      await redis.expire(lockKey, LOCKOUT_WINDOW_SEC);
    }
    return Math.max(0, MAX_LOGIN_ATTEMPTS - count);
  }
  const now = Date.now();
  const existing = memoryAttempts.get(lockKey);
  if (!existing || existing.expiresAt < now) {
    memoryAttempts.set(lockKey, { count: 1, expiresAt: now + LOCKOUT_WINDOW_SEC * 1000 });
    return MAX_LOGIN_ATTEMPTS - 1;
  }
  existing.count += 1;
  return Math.max(0, MAX_LOGIN_ATTEMPTS - existing.count);
}

/**
 * Clears failed login attempts on successful authentication.
 */
export async function clearFailedLogins(key: string): Promise<void> {
  const redis = getRedis();
  const lockKey = `auth:lock:${key}`;
  if (redis) {
    await redis.del(lockKey);
    return;
  }
  memoryAttempts.delete(lockKey);
}
