export interface EphemeralEntry {
  value: string;
  expiresAtMs: number | null;
}

/**
 * Abstraction for ephemeral room sync state, caching, and rate limiting (AD-002).
 * Supports single-node in-memory adapter in local dev / single-instance free tiers
 * and staged Redis-compatible store for horizontal scaling.
 */
export interface IEphemeralStore {
  readonly driverName: 'memory' | 'redis';
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  ping(): Promise<boolean>;
}

const MAX_MEMORY_ENTRIES = 10_000;

export class InMemoryEphemeralStore implements IEphemeralStore {
  public readonly driverName = 'memory' as const;
  private readonly store = new Map<string, EphemeralEntry>();

  private pruneExpired(): void {
    const now = Date.now();
    for (const [k, entry] of this.store.entries()) {
      if (entry.expiresAtMs !== null && now >= entry.expiresAtMs) {
        this.store.delete(k);
      }
    }
    if (this.store.size > MAX_MEMORY_ENTRIES) {
      const overflow = this.store.size - MAX_MEMORY_ENTRIES;
      let removed = 0;
      for (const key of this.store.keys()) {
        this.store.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  public async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAtMs !== null && Date.now() >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  public async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.store.size >= MAX_MEMORY_ENTRIES) {
      this.pruneExpired();
    }
    const expiresAtMs =
      typeof ttlSeconds === 'number' && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value, expiresAtMs });
  }

  public async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  public async ping(): Promise<boolean> {
    return true;
  }
}

export function createEphemeralStore(driver: 'memory' | 'redis'): IEphemeralStore {
  if (driver === 'redis') {
    throw new Error('Redis ephemeral store driver is not yet provisioned; use EPHEMERAL_STORE_DRIVER=memory for single-instance $0 deployments.');
  }
  return new InMemoryEphemeralStore();
}
