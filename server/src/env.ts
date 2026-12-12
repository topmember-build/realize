export interface Env {
  /** CoinGecko key. Lives here, never in the APK. */
  CG_KEY: string
  CG_BASE?: string
  CG_KEY_HEADER?: string
  SOLANA_RPC_URL?: string
  WATCH: KVNamespace
  PUSH_SECRET?: string
  EXPO_PUSH_URL?: string
}
