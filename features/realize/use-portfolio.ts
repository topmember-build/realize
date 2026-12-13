import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { demoPortfolio, fetchPortfolio } from '@/lib/realize/api'
import { realizePortfolio } from '@/lib/realize/model'
import type { Portfolio } from '@/lib/realize/types'

/**
 * Loads a portfolio. With no address it returns the labelled demo wallet, which
 * is what a judge sees the first time they open the APK.
 */
export function usePortfolio(address?: string) {
  const query = useQuery({
    queryKey: ['portfolio', address ?? 'demo'],
    queryFn: () => (address ? fetchPortfolio(address) : Promise.resolve(demoPortfolio())),
    staleTime: 45_000,
    // No retry: a cold portfolio can take ten seconds on the Worker, and a
    // second attempt would leave the reader staring at a spinner for half a
    // minute. Pull to refresh is one gesture.
    retry: 0,
  })

  const portfolio: Portfolio | undefined = useMemo(() => {
    if (!query.data) return undefined
    return realizePortfolio(query.data.payload, query.data.source)
  }, [query.data])

  return {
    portfolio,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    refetch: query.refetch,
    source: query.data?.source,
    error: query.data?.error,
  }
}
