import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { fetchWatches } from '@/lib/realize/api'
import { C, R, S, tabular } from '@/features/realize/theme'
import { relativeTime, usd } from '@/lib/realize/format'

/**
 * The loop the product promises: arm once, then leave the phone alone.
 *
 * A judge who arms a plan and goes back to the portfolio should see that the
 * plan still exists and what it is waiting for. Without this, arming looks like
 * a dead end that ends on the token screen.
 */
export function PlansCard({ wallet, onOpen }: { wallet?: string; onOpen: (mint: string) => void }) {
  const query = useQuery({
    queryKey: ['watches', wallet ?? 'none'],
    queryFn: () => fetchWatches(wallet!),
    enabled: Boolean(wallet),
    retry: 0,
    // The proxy checks every five minutes; a minute is soon enough to notice.
    refetchInterval: 60_000,
  })

  if (!wallet) return null
  const plans = [...(query.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3)
  if (!plans.length) return null

  const fired = plans.some((plan) => plan.lastFiredAt)

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Exit plans</Text>
        <Text style={styles.meta}>{query.isFetching ? 'updating…' : 'on the proxy'}</Text>
      </View>

      {plans.map((plan) => (
        <Pressable
          key={plan.id}
          accessibilityRole="button"
          accessibilityLabel={`Open the ${plan.symbol} exit plan`}
          onPress={() => onOpen(plan.mint)}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.left}>
            <Text style={styles.symbol}>{plan.symbol}</Text>
            <Text style={styles.target}>Target {usd(plan.targetRealUsd ?? 0)}</Text>
          </View>
          <Text style={plan.lastFiredAt ? styles.fired : styles.watching}>
            {plan.lastFiredAt ? `Triggered ${relativeTime(plan.lastFiredAt)}` : 'Watching'}
          </Text>
        </Pressable>
      ))}

      <Text style={styles.note}>
        {fired
          ? 'The plan stays armed; the proxy re-prices it every five minutes.'
          : 'Checked every five minutes. The plan lives on the proxy, not this phone.'}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    gap: S.xs,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
  },
  fired: { color: C.warn, fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  head: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  left: { flex: 1, gap: 1 },
  meta: { color: C.faint, fontSize: 10 },
  note: { color: C.faint, fontSize: 10, lineHeight: 14, marginTop: 2 },
  row: {
    alignItems: 'center',
    borderTopColor: C.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: S.sm,
  },
  symbol: { color: C.text, fontSize: 13, fontWeight: '800' },
  target: { color: C.muted, fontSize: 10, ...tabular },
  title: { color: C.text, fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  watching: { color: C.real, fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
})
