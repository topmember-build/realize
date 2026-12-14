import { beforeEach, describe, expect, it, vi } from 'vitest'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent } from '@testing-library/react-native'
import { Alert, Text } from 'react-native'
import HomeScreen from '@/app/index'
import { DEMO_PAYLOAD } from '@/lib/realize/demo'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'

// `vi.mock` is hoisted above the imports, so the mock value lives in a mutable
// holder that each test reassigns before rendering.
const wallet = vi.hoisted(() => ({ current: null as ReturnType<typeof createSeekerWalletMock> | null }))
const router = vi.hoisted(() => ({ push: vi.fn() }))
const api = vi.hoisted(() => ({
  fetchPortfolio: vi.fn(),
  fetchWatches: vi.fn(),
}))

vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))

vi.mock('@/lib/realize/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/realize/api')>()),
  fetchPortfolio: api.fetchPortfolio,
  fetchWatches: api.fetchWatches,
}))

vi.mock('@/features/realize/use-push', () => ({ usePushRegistration: () => {} }))

vi.mock('expo-router', () => ({
  useRouter: () => ({ push: router.push }),
  Link: ({ children }: { children?: unknown }) => <Text>{children as never}</Text>,
}))

vi.mock('@solana-mobile/seeker-connect-react-native', () => ({
  // The real button is a native view; this stand-in keeps the press handler and
  // the testID the screen assigns to it.
  SeekerConnectButton: ({ onPress, testID }: { onPress?: () => void; testID?: string }) => (
    <Text testID={testID} onPress={onPress}>
      Connect with Seeker
    </Text>
  ),
}))

const DEMO = {
  wallet: 'DemoWallet',
  label: 'Demo data',
  asOf: new Date('2026-12-01T00:00:00Z').toISOString(),
  balances: [],
  tokens: [],
}

describe('HomeScreen', () => {
  beforeEach(async () => {
    wallet.current = createSeekerWalletMock()
    router.push.mockReset()
    api.fetchPortfolio.mockReset()
    api.fetchWatches.mockReset()
    api.fetchWatches.mockResolvedValue([])
    await AsyncStorage.clear()
  })

  // The app has never been rendered on a device. This is the cheapest check
  // that the screen mounts, reads the demo payload and prints both numbers.
  it('renders the demo wallet without a wallet app', async () => {
    wallet.current = createSeekerWalletMock({ account: null })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(await screen.findByText('This is a demo wallet')).toBeTruthy()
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

  // An empty connected wallet used to lose the demo with no way back. It can
  // now keep the wallet connected and explore the demo, which is also the only
  // way an empty wallet can reach the memo-signing flow.
  it('lets an empty connected wallet explore the demo with the wallet still connected', async () => {
    api.fetchPortfolio.mockResolvedValue({ payload: DEMO, source: 'live' })

    const screen = await renderWithProviders(<HomeScreen />)
    expect(await screen.findByText(/Nothing we can price in this wallet/)).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: /explore the demo with this wallet/i }))

    expect(await screen.findByText(/18,535/)).toBeTruthy()
    expect(screen.getByText(/Demo portfolio · wallet connected/)).toBeTruthy()
    expect(screen.getAllByText(new RegExp(TEST_ADDRESS.slice(0, 5))).length).toBeGreaterThan(0)
    expect(api.fetchPortfolio).toHaveBeenCalledTimes(1)

    // Opening a demo position must tell the token screen to stay on demo data,
    // otherwise an empty wallet gets "This token is not in the current wallet".
    const row = screen.getAllByRole('button', { name: /realizable/i })[0]
    await fireEvent.press(row)
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/\?demo=1$/))
  })

  // A failed read under a connected address used to show demo numbers, which
  // reads like the wallet owns them. Show the failure and keep both ways out.
  it('shows a retry, not demo numbers, when a connected wallet cannot be read', async () => {
    api.fetchPortfolio.mockResolvedValue({
      payload: DEMO,
      source: 'demo-fallback',
      error: 'Solana RPC unavailable',
    })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(await screen.findByText(/Couldn't read this wallet/)).toBeTruthy()
    expect(screen.getByText(/Solana RPC unavailable/)).toBeTruthy()
    expect(screen.queryByText(/18,535/)).toBeNull()
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy()
  })

  it('keeps the last real snapshot when the network fails', async () => {
    await AsyncStorage.setItem(
      `realize:portfolio:v1:${TEST_ADDRESS}`,
      JSON.stringify({ payload: { ...DEMO_PAYLOAD, wallet: TEST_ADDRESS }, savedAt: '2026-12-14T00:00:00.000Z' }),
    )
    api.fetchPortfolio.mockResolvedValue({
      payload: DEMO,
      source: 'demo-fallback',
      error: 'Network request failed',
    })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(await screen.findByText(/18,535/)).toBeTruthy()
    expect(screen.getByText(/Offline copy/)).toBeTruthy()
    expect(screen.queryByText(/Live data unavailable/)).toBeNull()
  })

  // A phone with no wallet app used to get the SDK's own sheet: "we can't find
  // your Seeker", one Close button, no way forward. That answer now comes back
  // as a card with both stores, and the demo wallet keeps running underneath.
  it('explains a phone with no wallet after a failed connect', async () => {
    wallet.current = createSeekerWalletMock({ account: null })
    wallet.current.connect.mockRejectedValue(Object.assign(new Error('none found'), { code: 'no-wallet-found' }))

    const screen = await renderWithProviders(<HomeScreen />)
    await fireEvent.press(await screen.findByTestId('connect-with-seeker'))

    expect(await screen.findByText('No wallet app on this phone')).toBeTruthy()
    expect(screen.getByText(/Get Phantom/)).toBeTruthy()
    expect(screen.getByText(/Get Solflare/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /check again/i })).toBeTruthy()
    expect(screen.queryByTestId('connect-with-seeker')).toBeNull()
  })

  it('turns a refused connect into the reason, not a console warning', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => {})
    wallet.current = createSeekerWalletMock({ account: null })
    wallet.current.connect.mockRejectedValue(
      Object.assign(new Error('user declined'), { code: 'authorization-declined' }),
    )

    const screen = await renderWithProviders(<HomeScreen />)
    await fireEvent.press(await screen.findByTestId('connect-with-seeker'))

    expect(alert).toHaveBeenCalledOnce()
    expect(alert.mock.calls[0][0]).toBe('Connection declined')
    expect(alert.mock.calls[0][1]).toMatch(/Nothing was signed/)
    alert.mockRestore()
  })

  it('ignores a second press while the first one is still opening the wallet', async () => {
    const mock = createSeekerWalletMock({ account: null })
    wallet.current = mock
    let finish: (value: Awaited<ReturnType<typeof mock.connect>>) => void = () => {}
    mock.connect.mockReturnValue(new Promise((resolve) => (finish = resolve)))

    const screen = await renderWithProviders(<HomeScreen />)
    const button = await screen.findByTestId('connect-with-seeker')
    await fireEvent.press(button)
    await fireEvent.press(button)

    expect(mock.connect).toHaveBeenCalledOnce()
    finish({ address: TEST_ADDRESS, label: 'Test Wallet' })
  })
})
