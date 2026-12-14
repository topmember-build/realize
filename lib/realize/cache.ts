import AsyncStorage from '@react-native-async-storage/async-storage'
import type { PortfolioPayload } from './types'

/**
 * Last-known-good portfolio, kept on the phone.
 *
 * A judge who opens the app twice should not wait on a cold Worker twice, and
 * a connected wallet with no network should see its last real numbers with an
 * honest age, not a fictional demo wallet. The cache is keyed by address, so
 * switching wallets never shows someone else's balance.
 */
const KEY = (wallet: string) => `realize:portfolio:v1:${wallet}`

export interface CachedPortfolio {
  payload: PortfolioPayload
  savedAt: string
}

export async function readCachedPortfolio(wallet: string): Promise<CachedPortfolio | null> {
  if (!wallet) return null
  try {
    const raw = await AsyncStorage.getItem(KEY(wallet))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<CachedPortfolio>
    const payload = value?.payload
    if (
      !payload ||
      typeof payload.wallet !== 'string' ||
      typeof payload.asOf !== 'string' ||
      !Array.isArray(payload.balances) ||
      !Array.isArray(payload.tokens)
    ) {
      return null
    }
    return {
      payload,
      savedAt: typeof value.savedAt === 'string' ? value.savedAt : payload.asOf,
    }
  } catch {
    // A corrupt cache is not an error the reader can act on. Fall through to
    // the network; the next successful response replaces it.
    return null
  }
}

export async function writeCachedPortfolio(wallet: string, payload: PortfolioPayload): Promise<void> {
  if (!wallet) return
  try {
    await AsyncStorage.setItem(KEY(wallet), JSON.stringify({ payload, savedAt: new Date().toISOString() }))
  } catch {
    // Storage full or unavailable: the live response is still on screen.
  }
}

export async function clearCachedPortfolio(wallet: string): Promise<void> {
  if (!wallet) return
  try {
    await AsyncStorage.removeItem(KEY(wallet))
  } catch {
    // Nothing to do; the key expires with the app install.
  }
}
