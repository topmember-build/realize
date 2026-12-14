import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { demoPortfolio, fetchPortfolio, type PortfolioResult } from '@/lib/realize/api'
import { readCachedPortfolio, writeCachedPortfolio } from '@/lib/realize/cache'
import { realizePortfolio } from '@/lib/realize/model'
import type { Portfolio } from '@/lib/realize/types'

/**
 * Loads a portfolio. With no address it returns the labelled demo wallet, which
 * is what a judge sees the first time they open the APK.
 *
 * With an address it returns the last live payload from disk immediately, then
 * refreshes. A failed refresh never replaces real numbers with the fictional
 * demo wallet: the reader sees the last real snapshot and its age instead.
 */
export function usePortfolio(address?: string) {
  const [cached, setCached] = useState<PortfolioResult | null>(null)

  useEffect(() => {
    let alive = true
    setCached(null)
    if (!address) {
      return () => {
        alive = false
      }
    }
    void readCachedPortfolio(address).then((entry) => {
      if (!alive || !entry) return
      setCached({ payload: entry.payload, source: 'live' })
    })
    return () => {
      alive = false
    }
  }, [address])

  const query = useQuery({
    queryKey: ['portfolio', address ?? 'demo'],
    queryFn: () => (address ? fetchPortfolio(address) : Promise.resolve(demoPortfolio())),
    staleTime: 45_000,
    // No retry: a cold portfolio can take ten seconds on the Worker, and a
    // second attempt would leave the reader staring at a spinner for half a
    // minute. Pull to refresh is one gesture.
    retry: 0,
  })

  useEffect(() => {
    if (address && query.data?.source === 'live') {
      void writeCachedPortfolio(address, query.data.payload)
    }
  }, [address, query.data])

  const live = query.data?.source === 'live' ? query.data : undefined
  const fallback = query.data?.source === 'demo-fallback' ? query.data : undefined
  const data: PortfolioResult | undefined = live ?? cached ?? fallback ?? query.data
  const fromCache = Boolean(cached && !live)

  // "Offline copy" is a claim, not a state: only say it once the refresh has
  // actually failed. A second launch that is still fetching reads "refreshing".
  const stale = fromCache && !query.isFetching && query.data?.source === 'demo-fallback'

  const portfolio: Portfolio | undefined = useMemo(
    () => (data ? realizePortfolio(data.payload, data.source) : undefined),
    [data],
  )

  return {
    portfolio,
    isLoading: query.isLoading && !data,
    isRefetching: query.isRefetching,
    refetch: query.refetch,
    source: portfolio?.source,
    error: fromCache ? undefined : data?.error,
    /** True while the screen is showing disk data instead of a fresh response. */
    fromCache,
    /** True when the last refresh failed, so the copy can say "offline copy". */
    stale,
    cachedAt: fromCache ? cached?.payload.asOf : undefined,
  }
}
