import type { Database } from "./schema.js";

export async function cached<T>(
  db: Database,
  key: string,
  tags: string[],
  ttlSeconds: number,
  enabled: boolean,
  producer: () => Promise<T>
): Promise<T> {
  if (enabled) {
    const cachedValue = await db.getRpcCache<T>(key);
    if (cachedValue !== null) return cachedValue;
  }
  const value = await producer();
  if (enabled) await db.setRpcCache(key, value, tags, ttlSeconds);
  return value;
}
