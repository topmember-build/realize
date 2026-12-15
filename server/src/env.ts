/**
 * The minimum KV surface Realize uses. Cloudflare's `KVNamespace` and the KV
 * adapter in `server/edge/main.ts` both satisfy it.
 */
export interface KVListPage {
  keys: Array<{ name: string }>
  list_complete: boolean
  cursor?: string
}

export interface KVStore {
  get<T>(key: string, type: 'json'): Promise<T | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
  list?(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<KVListPage>
  delete?(key: string): Promise<void>
}

export interface Env {
  /** CoinGecko key. Lives here, never in the APK. */
  CG_KEY: string
  CG_BASE?: string
  CG_KEY_HEADER?: string
  SOLANA_RPC_URL?: string
  WATCH?: KVStore
  /** Optional comma-separated browser origins. Native clients send no Origin. */
  ALLOWED_ORIGINS?: string
  /**
   * Push is off unless explicitly enabled. The v1.0.14 APK cannot send the
   * shared secret or a wallet-bound registration proof, so the deployed Worker
   * keeps registration closed while the token screen's /v1/watches poll still
   * surfaces triggered plans.
   */
  PUSH_ENABLED?: string
  PUSH_SECRET?: string
  EXPO_PUSH_URL?: string
}
