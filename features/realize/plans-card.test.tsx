import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent } from '@testing-library/react-native'
import { PlansCard } from './plans-card'
import { renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'

const api = vi.hoisted(() => ({ fetchWatches: vi.fn() }))

vi.mock('@/lib/realize/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/realize/api')>()),
  fetchWatches: api.fetchWatches,
}))

describe('PlansCard', () => {
  beforeEach(() => {
    api.fetchWatches.mockReset()
  })

  it('shows an armed plan with its target and state', async () => {
    api.fetchWatches.mockResolvedValue([
      {
        id: 'rule-1',
        wallet: TEST_ADDRESS,
        mint: 'Mint1111111111111111111111111111111111111111',
        symbol: 'TRLLN',
        targetGapPct: -0.25,
        targetRealUsd: 4100,
        amount: 1000,
        createdAt: '2026-12-14T00:00:00.000Z',
      },
    ])

    const screen = await renderWithProviders(<PlansCard wallet={TEST_ADDRESS} onOpen={() => {}} />)

    expect(await screen.findByText('Exit plans')).toBeTruthy()
    expect(screen.getByText('TRLLN')).toBeTruthy()
    expect(screen.getByText(/Target \$4,100/)).toBeTruthy()
    expect(screen.getByText('Watching')).toBeTruthy()
  })

  it('opens the token when the plan is tapped', async () => {
    api.fetchWatches.mockResolvedValue([
      {
        id: 'rule-1',
        wallet: TEST_ADDRESS,
        mint: 'Mint1111111111111111111111111111111111111111',
        symbol: 'TRLLN',
        targetGapPct: -0.25,
        targetRealUsd: 4100,
        amount: 1000,
        createdAt: '2026-12-14T00:00:00.000Z',
      },
    ])
    const onOpen = vi.fn()

    const screen = await renderWithProviders(<PlansCard wallet={TEST_ADDRESS} onOpen={onOpen} />)
    await fireEvent.press(await screen.findByRole('button', { name: /TRLLN exit plan/i }))

    expect(onOpen).toHaveBeenCalledWith('Mint1111111111111111111111111111111111111111')
  })

  it('renders nothing for a wallet with no plans', async () => {
    api.fetchWatches.mockResolvedValue([])
    const screen = await renderWithProviders(<PlansCard wallet={TEST_ADDRESS} onOpen={() => {}} />)
    expect(screen.toJSON()).toBeNull()
  })

  it('renders nothing without a wallet', async () => {
    const screen = await renderWithProviders(<PlansCard onOpen={() => {}} />)
    expect(screen.toJSON()).toBeNull()
    expect(api.fetchWatches).not.toHaveBeenCalled()
  })
})
