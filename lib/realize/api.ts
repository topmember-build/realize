import { Platform } from 'react-native'
import { DEMO_PAYLOAD } from '@/lib/realize/demo'
import type { AlertRule, Portfolio, PortfolioPayload, TokenSnapshot } from '@/lib/realize/types'

/**
 * The app never talks to CoinGecko directly: the API key lives in the proxy
 * (see `server/`). Point this at your deployed worker with
 * EXPO_PUBLIC_REALIZE_API, or at 10.0.2.2:8787 for the Android emulator.
 */
export const API_BASE =
  process.env.EXPO_PUBLIC_REALIZE_API ??
  Platform.select({ android: 'http://10.0.2.2:8787', default: 'http://localhost:8787' })

// A cold portfolio prices up to 14 tokens against CoinGecko: 8-10 s on a good
// day, 27 s from a Worker with an empty cache. Seven seconds looked safe on a
// warm dev server and would have dropped every judge to the demo wallet.
const TIMEOUT_MS = 30000

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    })
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

export interface PortfolioResult {
  payload: PortfolioPayload
  source: Portfolio['source']
  error?: string
}

/** Live portfolio, with the bundled demo as an honest, labelled fallback. */
export async function fetchPortfolio(wallet: string): Promise<PortfolioResult> {
  try {
    const payload = await request<PortfolioPayload>(`/v1/portfolio?wallet=${encodeURIComponent(wallet)}`)
    // An empty wallet is a real answer, not a failure: the screen says nothing
    // here can be priced. Only a malformed payload falls back to the demo.
    if (!Array.isArray(payload?.balances) || !Array.isArray(payload?.tokens)) {
      throw new Error('unexpected portfolio payload')
    }
    return { payload, source: 'live' }
  } catch (error) {
    return {
      payload: { ...DEMO_PAYLOAD, wallet, label: 'Demo data' },
      source: 'demo-fallback',
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export function demoPortfolio(): PortfolioResult {
  return { payload: DEMO_PAYLOAD, source: 'demo' }
}

export async function fetchToken(mint: string): Promise<TokenSnapshot> {
  return request<TokenSnapshot>(`/v1/token/${encodeURIComponent(mint)}`)
}

export interface ArmResult {
  rule: AlertRule
  synced: boolean
  error?: string
}

export async function armAlert(input: {
  wallet: string
  mint: string
  symbol: string
  targetGapPct: number
  targetRealUsd?: number
  amount?: number
  signature?: string
}): Promise<ArmResult> {
  const { signature, ...rest } = input
  const localRule: AlertRule = {
    id: `local-${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...rest,
    ...(signature ? { armedSignature: signature } : {}),
  }
  try {
    const rule = await request<AlertRule>('/v1/watch', { method: 'POST', body: JSON.stringify(input) })
    return { rule, synced: true }
  } catch (error) {
    return { rule: localRule, synced: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export async function registerPushToken(wallet: string, token: string): Promise<void> {
  await request('/v1/push/register', { method: 'POST', body: JSON.stringify({ wallet, token }) })
}

/** Rules the proxy holds for this wallet, including the last time one fired. */
export async function fetchWatches(wallet: string): Promise<AlertRule[]> {
  return request<AlertRule[]>(`/v1/watches?wallet=${encodeURIComponent(wallet)}`)
}
