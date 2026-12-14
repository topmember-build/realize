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
  useRouter: () => ({ push: () => {} }),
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
  // your Seeker", one Close button, no way forward.
  it('explains a phone with no wallet instead of opening a dead end', async () => {
    wallet.current = createSeekerWalletMock({ account: null, availability: 'none' })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(await screen.findByText('No wallet app on this phone')).toBeTruthy()
    expect(screen.getByText(/Get Phantom/)).toBeTruthy()
    expect(screen.getByText(/Get Solflare/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /check again/i })).toBeTruthy()
    expect(screen.queryByTestId('connect-with-seeker')).toBeNull()
  })

  it('keeps the normal connect button when the transport cannot answer', async () => {
    wallet.current = createSeekerWalletMock({
      account: null,
      availability: () => Promise.reject(new Error('native module missing')),
    })

    const screen = await renderWithProviders(<HomeScreen />)

    expect(await screen.findByText('This is a demo wallet')).toBeTruthy()
    expect(screen.getByTestId('connect-with-seeker')).toBeTruthy()
  })

  it('turns a refused connect into the reason and the fix', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => {})
    wallet.current = createSeekerWalletMock({ account: null })
    wallet.current.connect.mockRejectedValue(Object.assign(new Error('none found'), { code: 'no-wallet-found' }))

    const screen = await renderWithProviders(<HomeScreen />)
    await fireEvent.press(await screen.findByTestId('connect-with-seeker'))

    expect(alert).toHaveBeenCalledOnce()
    const [title, body, buttons] = alert.mock.calls[0]
    expect(title).toBe('No wallet app on this phone')
    expect(body).toMatch(/Phantom/)
    expect((buttons ?? []).map((b) => b.text)).toContain('Get Phantom')
    alert.mockRestore()
  })
})
