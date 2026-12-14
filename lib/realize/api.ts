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
// day, 27 s from a Worker with an empty cache, and longer on a phone that has
// just come back from a wallet. The first read of a new wallet was aborting at
// 30 s on the Nokia and falling back to demo numbers while the wallet was
// connected. Sixty seconds plus one short retry fixes the slow case; a retry is
// usually warm because the first request still finished on the proxy.
const TIMEOUT_MS = 60000
const RETRY_TIMEOUT_MS = 25000

async function request<T>(path: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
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

function wasTransient(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  // A canceled request is usually our own timeout behind the wallet; a phone on
  // a moving network also fails to resolve the host for a second at a time. Both
  // are worth one retry, and both fail fast when the phone is truly offline.
  return /cancel|abort|timed?\s?out|unknownhost|unable to resolve|no address associated|network request failed|failed to connect/i.test(
    message,
  )
}

export interface PortfolioResult {
  payload: PortfolioPayload
  source: Portfolio['source']
  error?: string
}

/** Live portfolio, with the bundled demo as an honest, labelled fallback. */
export async function fetchPortfolio(wallet: string): Promise<PortfolioResult> {
  const path = `/v1/portfolio?wallet=${encodeURIComponent(wallet)}`
  const read = async (timeoutMs: number) => {
    const payload = await request<PortfolioPayload>(path, undefined, timeoutMs)
    // An empty wallet is a real answer, not a failure: the screen says nothing
    // here can be priced. Only a malformed payload falls back to the demo.
    if (!Array.isArray(payload?.balances) || !Array.isArray(payload?.tokens)) {
      throw new Error('unexpected portfolio payload')
    }
    return payload
  }

  try {
    return { payload: await read(TIMEOUT_MS), source: 'live' }
  } catch (error) {
    // A timeout while the app was behind the wallet is the common case. The
    // proxy has usually finished by now, so one short retry is warm.
    if (wasTransient(error)) {
      try {
        return { payload: await read(RETRY_TIMEOUT_MS), source: 'live' }
      } catch {
        // fall through to the labelled fallback with the first error
      }
    }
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
