import AsyncStorage from '@react-native-async-storage/async-storage'
import { beforeEach, describe, expect, it } from 'vitest'
import { readCachedPortfolio, writeCachedPortfolio } from './cache'
import type { PortfolioPayload } from './types'

const payload: PortfolioPayload = {
  wallet: 'TestWallet1111111111111111111111111111111',
  asOf: '2026-12-14T00:00:00.000Z',
  balances: [{ mint: 'So11111111111111111111111111111111111111112', amount: 1 }],
  tokens: [],
}

describe('portfolio cache', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
  })

  it('returns the last live payload for the same wallet', async () => {
    await writeCachedPortfolio(payload.wallet, payload)
    const cached = await readCachedPortfolio(payload.wallet)
    expect(cached?.payload.wallet).toBe(payload.wallet)
    expect(cached?.payload.balances).toHaveLength(1)
    expect(cached?.savedAt).toBeTruthy()
  })

  it('never returns another wallet’s balance', async () => {
    await writeCachedPortfolio(payload.wallet, payload)
    expect(await readCachedPortfolio('OtherWallet11111111111111111111111111111')).toBeNull()
  })

  it('ignores a corrupt entry instead of crashing the screen', async () => {
    await AsyncStorage.setItem('realize:portfolio:v1:BrokenWallet', '{not json')
    expect(await readCachedPortfolio('BrokenWallet')).toBeNull()
  })
})
