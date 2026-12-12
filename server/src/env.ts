/**
 * The minimum KV surface Realize uses. Cloudflare's `KVNamespace` and the Deno
 * KV adapter in `server/deno/main.ts` both satisfy it.
 */
export interface KVStore {
  get<T>(key: string, type: 'json'): Promise<T | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

export interface Env {
  /** CoinGecko key. Lives here, never in the APK. */
  CG_KEY: string
  CG_BASE?: string
  CG_KEY_HEADER?: string
  SOLANA_RPC_URL?: string
  WATCH?: KVStore
  PUSH_SECRET?: string
  EXPO_PUSH_URL?: string
}
