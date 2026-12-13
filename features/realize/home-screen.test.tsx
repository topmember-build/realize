import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Text } from 'react-native'
import HomeScreen from '@/app/index'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'

// `vi.mock` is hoisted above the imports, so the mock value lives in a mutable
// holder that each test reassigns before rendering.
const wallet = vi.hoisted(() => ({ current: null as ReturnType<typeof createSeekerWalletMock> | null }))
const api = vi.hoisted(() => ({
  fetchPortfolio: vi.fn(),
}))

vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))

vi.mock('@/lib/realize/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/realize/api')>()),
  fetchPortfolio: api.fetchPortfolio,
}))

vi.mock('@/features/realize/use-push', () => ({ usePushRegistration: () => {} }))

vi.mock('expo-router', () => ({
  useRouter: () => ({ push: () => {} }),
  Link: ({ children }: { children?: unknown }) => <Text>{children as never}</Text>,
}))

vi.mock('@solana-mobile/seeker-connect-react-native', () => ({
  SeekerConnectButton: () => null,
}))

const DEMO = {
  wallet: 'DemoWallet',
  label: 'Demo data',
  asOf: new Date('2026-12-01T00:00:00Z').toISOString(),
  balances: [],
  tokens: [],
}

describe('HomeScreen', () => {
  beforeEach(() => {
    wallet.current = createSeekerWalletMock()
    api.fetchPortfolio.mockReset()
  })

  // The app has never been rendered on a device. This is the cheapest check
  // that the screen mounts, reads the demo payload and prints both numbers.
  it('renders the demo wallet without a wallet app', async () => {
    wallet.current = createSeekerWalletMock({ account: null })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(screen.getByText('This is a demo wallet')).toBeTruthy()
    expect(await screen.findByText(/18,535/)).toBeTruthy()
    expect(screen.getByText(/6,065/)).toBeTruthy()
    expect(api.fetchPortfolio).not.toHaveBeenCalled()
  })

  it('asks the proxy for a connected wallet', async () => {
    api.fetchPortfolio.mockResolvedValue({ payload: DEMO, source: 'live' })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(api.fetchPortfolio).toHaveBeenCalledWith(TEST_ADDRESS)
    // An empty live answer is not an error: it means nothing here can be priced.
    expect(await screen.findByText(/Nothing we can price in this wallet/)).toBeTruthy()
  })

  it('says live data is unavailable instead of pretending it is empty', async () => {
    api.fetchPortfolio.mockResolvedValue({
      payload: DEMO,
      source: 'demo-fallback',
      error: 'Solana RPC unavailable',
    })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(await screen.findByText(/Live data unavailable/)).toBeTruthy()
    expect(screen.getByText(/Solana RPC unavailable/)).toBeTruthy()
  })
})
