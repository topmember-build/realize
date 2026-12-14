/**
 * Wallet failures are the one moment a judge meets a dead end: a native sheet
 * that says "we can't find your Seeker" and offers only Close. The transport
 * reports a typed code, so every failure can say what happened and what to do
 * next instead of leaking a raw message to a person holding a phone.
 */
export interface WalletFailure {
  title: string
  body: string
  /** True when the fix is installing a wallet app, so the UI can offer stores. */
  installWallet: boolean
}

/** Play Store searches rather than package ids: a search always resolves. */
export const WALLET_STORES = [
  { name: 'Phantom', url: 'https://play.google.com/store/search?q=phantom%20wallet&c=apps' },
  { name: 'Solflare', url: 'https://play.google.com/store/search?q=solflare&c=apps' },
] as const

export const NO_WALLET_MESSAGE: WalletFailure = {
  title: 'No wallet app on this phone',
  body: 'Realize signs through any Solana Mobile Wallet Adapter wallet; Phantom and Solflare both work. Install one, open it once, then tap Connect again. The demo wallet keeps working until you do.',
  installWallet: true,
}

/** The code the Seeker Connect SDK rejects with, if this is one of its errors. */
export function walletErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

export function isNoWallet(error: unknown): boolean {
  return walletErrorCode(error) === 'no-wallet-found'
}

export function describeWalletFailure(error: unknown): WalletFailure {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  switch (walletErrorCode(error)) {
    case 'no-wallet-found':
      return NO_WALLET_MESSAGE
    case 'authorization-declined':
      return {
        title: 'Connection declined',
        body: 'Your wallet said no. Nothing was signed and nothing left this phone. Tap Connect when you are ready.',
        installWallet: false,
      }
    case 'request-declined':
      return {
        title: 'Signature declined',
        body: 'The wallet refused the request, so nothing was signed and nothing was armed. Nothing was sent.',
        installWallet: false,
      }
    case 'association-failed':
      return {
        title: 'The wallet did not answer',
        body: 'The wallet app opened but did not finish in 30 seconds. Open the wallet once by hand, then tap Connect again.',
        installWallet: false,
      }
    case 'session-closed':
      return {
        title: 'The wallet closed the session',
        body: 'Bring the wallet app back to the front and tap Connect again. Nothing was signed.',
        installWallet: false,
      }
    case 'cancelled':
      return { title: 'Cancelled', body: 'Nothing was signed.', installWallet: false }
    case 'no-activity':
      return {
        title: 'Android would not open a wallet',
        body: 'The wallet has to open over this screen. Open Realize from the home screen and tap Connect again.',
        installWallet: false,
      }
    case 'wallet-error':
      return {
        title: 'The wallet reported an error',
        body: message || 'The wallet app failed the request. Nothing was signed.',
        installWallet: false,
      }
    case 'not-configured':
    case 'invalid-argument':
      return {
        title: 'Realize could not start the wallet request',
        body: 'This build has a wallet configuration problem. The version is on the About screen; report it with that.',
        installWallet: false,
      }
    default:
      return {
        title: 'Could not reach a wallet',
        body: message || 'The wallet request failed. Nothing was signed.',
        installWallet: false,
      }
  }
}
