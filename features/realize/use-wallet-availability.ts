import { useQuery } from '@tanstack/react-query'
import type { WalletAvailability } from '@solana-mobile/seeker-connect-react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'

/**
 * Asks the wallet transport which app a connection would reach, without opening
 * anything. `none` is the state that used to surface as "We can't find your
 * Seeker" with a single Close button.
 *
 * A transport that cannot answer (older native module, configure failure) leaves
 * `data` undefined, and the screen keeps its normal Connect button rather than
 * pretending no wallet exists.
 */
export function useWalletAvailability() {
  const { availability } = useSeekerWallet()
  return useQuery<WalletAvailability>({
    queryKey: ['wallet-availability'],
    queryFn: () => {
      if (typeof availability !== 'function') throw new Error('wallet transport cannot report availability')
      return availability()
    },
    retry: 0,
    // Installing a wallet is the one thing that changes this; the screen asks
    // again explicitly after the store.
    staleTime: 60_000,
  })
}
