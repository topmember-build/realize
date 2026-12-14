import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent } from '@testing-library/react-native'
import TokenScreen from '@/app/token/[mint]'
import { DEMO_PAYLOAD } from '@/lib/realize/demo'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'

const wallet = vi.hoisted(() => ({ current: null as ReturnType<typeof createSeekerWalletMock> | null }))
const route = vi.hoisted(() => ({ demo: undefined as string | undefined }))
const api = vi.hoisted(() => ({
  fetchPortfolio: vi.fn(),
  armAlert: vi.fn(),
  fetchWatches: vi.fn(),
}))

vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))

vi.mock('@/lib/realize/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/realize/api')>()),
  fetchPortfolio: api.fetchPortfolio,
  armAlert: api.armAlert,
  fetchWatches: api.fetchWatches,
}))

vi.mock('expo-router', () => ({
  useRouter: () => ({ push: () => {}, back: () => {} }),
  useLocalSearchParams: () => ({
    mint: 'DEMOtrlln1111111111111111111111111111111111',
    ...(route.demo ? { demo: route.demo } : {}),
  }),
}))

vi.mock('expo-haptics', () => ({
  notificationAsync: () => Promise.resolve(),
  NotificationFeedbackType: { Success: 'success' },
}))

describe('TokenScreen', () => {
  beforeEach(() => {
    route.demo = undefined
    wallet.current = createSeekerWalletMock()
    api.fetchPortfolio.mockResolvedValue({ payload: { ...DEMO_PAYLOAD, wallet: TEST_ADDRESS }, source: 'live' })
    api.armAlert.mockResolvedValue({ rule: { id: 'rule-1' }, synced: true })
    api.fetchWatches.mockResolvedValue([])
  })

  it('shows the paper and real numbers for the position', async () => {
    const screen = await renderWithProviders(<TokenScreen />)

    expect(await screen.findByText(/TRLLN/)).toBeTruthy()
    expect(screen.getAllByText(/\$/).length).toBeGreaterThan(0)
  })

  it('arms the plan by signing a memo, without sending a transaction', async () => {
    const screen = await renderWithProviders(<TokenScreen />)

    const arm = await screen.findByRole('button', { name: /arm exit plan/i })
    await fireEvent.press(arm)

    expect(wallet.current!.signTransaction).toHaveBeenCalledTimes(1)
    expect(wallet.current!.sendTransactions).not.toHaveBeenCalled()
    expect(api.armAlert).toHaveBeenCalledOnce()
    expect(api.armAlert.mock.calls[0][0]).toMatchObject({ symbol: 'TRLLN', wallet: TEST_ADDRESS })
    expect(await screen.findByText(/Exit plan armed/)).toBeTruthy()
  })

  // With no priceable balance, the only way to prove signing is a demo
  // position: the memo is signed by the connected wallet, nothing is broadcast
  // and no watcher is stored for a position the wallet does not hold.
  it('signs a demo position with the connected wallet and arms no watcher', async () => {
    route.demo = '1'
    wallet.current = createSeekerWalletMock({ account: { address: TEST_ADDRESS, label: 'Empty wallet' } })

    const screen = await renderWithProviders(<TokenScreen />)

    expect(await screen.findByText(/Demo position · your wallet is connected/)).toBeTruthy()
    expect(api.fetchPortfolio).not.toHaveBeenCalled()
    await fireEvent.press(await screen.findByRole('button', { name: /arm exit plan/i }))

    expect(wallet.current!.signMessages).toHaveBeenCalledTimes(1)
    expect(wallet.current!.signTransaction).not.toHaveBeenCalled()
    expect(wallet.current!.sendTransactions).not.toHaveBeenCalled()
    expect(api.armAlert).not.toHaveBeenCalled()
    expect(await screen.findByText(/Signed a memo message with your wallet/)).toBeTruthy()
    expect(await screen.findByText(/no watcher was armed/)).toBeTruthy()
  })

  it('lets the reader pick the exit target instead of guessing one', async () => {
    const screen = await renderWithProviders(<TokenScreen />)

    // 25% of $8,200 paper value, not a multiple of today's estimate.
    await fireEvent.press(await screen.findByRole('button', { name: /Target 25 percent/i }))

    const arm = await screen.findByRole('button', { name: /Arm exit plan · \$2,050/ })
    await fireEvent.press(arm)

    expect(api.armAlert.mock.calls[0][0]).toMatchObject({ targetRealUsd: 2050 })
  })
})
