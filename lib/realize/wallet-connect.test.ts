import { describe, expect, it } from 'vitest'
import { describeWalletFailure, isNoWallet, NO_WALLET_MESSAGE, walletErrorCode } from './wallet-connect'

/** The SDK rejects with a class carrying `code`; the shape is all this module reads. */
function sdkError(code: string, message = 'wallet failed') {
  return Object.assign(new Error(message), { code })
}

describe('describeWalletFailure', () => {
  it('turns a missing wallet into a fix, not a dead end', () => {
    const failure = describeWalletFailure(sdkError('no-wallet-found'))
    expect(failure).toEqual(NO_WALLET_MESSAGE)
    expect(failure.installWallet).toBe(true)
    expect(failure.body).toMatch(/Phantom/)
  })

  it('says nothing was signed when the reader says no', () => {
    expect(describeWalletFailure(sdkError('authorization-declined')).body).toMatch(/Nothing was signed/)
    expect(describeWalletFailure(sdkError('request-declined')).body).toMatch(/nothing was armed/i)
    expect(describeWalletFailure(sdkError('cancelled'))).toEqual({
      title: 'Cancelled',
      body: 'Nothing was signed.',
      installWallet: false,
    })
  })

  it('names every documented code distinctly', () => {
    const codes = [
      'no-wallet-found',
      'association-failed',
      'authorization-declined',
      'request-declined',
      'session-closed',
      'cancelled',
      'wallet-error',
      'not-configured',
      'no-activity',
      'invalid-argument',
    ]
    const titles = codes.map((code) => describeWalletFailure(sdkError(code)).title)
    expect(titles.every(Boolean)).toBe(true)
    expect(new Set(titles).size).toBe(codes.length - 1) // not-configured and invalid-argument share one
  })

  it('keeps the wallet message for a wallet-reported error', () => {
    expect(describeWalletFailure(sdkError('wallet-error', 'insufficient SOL')).body).toBe('insufficient SOL')
  })

  it('still says something useful for an unknown error', () => {
    expect(describeWalletFailure(new Error('boom'))).toMatchObject({
      title: 'Could not reach a wallet',
      body: 'boom',
      installWallet: false,
    })
    expect(describeWalletFailure(undefined).body).toMatch(/Nothing was signed/)
  })
})

describe('walletErrorCode', () => {
  it('reads a code off any object and ignores everything else', () => {
    expect(walletErrorCode(sdkError('session-closed'))).toBe('session-closed')
    expect(walletErrorCode({ code: 42 })).toBeUndefined()
    expect(walletErrorCode('nope')).toBeUndefined()
    expect(walletErrorCode(null)).toBeUndefined()
  })

  it('separates the one failure a screen can pre-empt', () => {
    expect(isNoWallet(sdkError('no-wallet-found'))).toBe(true)
    expect(isNoWallet(sdkError('cancelled'))).toBe(false)
  })
})
