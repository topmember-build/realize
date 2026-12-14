import { describe, expect, it, vi } from 'vitest'
import { Text } from 'react-native'
import type { ReactElement } from 'react'
import { ErrorBoundary } from './error-boundary'
import { renderWithProviders } from '@/test/test-utils'

function Bomb(): ReactElement {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  it('shows a recoverable screen instead of a blank release build', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const screen = await renderWithProviders(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(await screen.findByText(/hit a bug/)).toBeTruthy()
    expect(screen.getByText(/wallet was not touched/)).toBeTruthy()
    expect(screen.getByText('Try again')).toBeTruthy()
    consoleError.mockRestore()
  })

  it('renders children when nothing throws', async () => {
    const screen = await renderWithProviders(
      <ErrorBoundary>
        <Text>all good</Text>
      </ErrorBoundary>,
    )
    expect(screen.getByText('all good')).toBeTruthy()
  })
})
