import { StyleSheet, Text, View } from 'react-native'
import type { Portfolio, PortfolioSummary } from '@/lib/realize/types'
import { pct, usd } from '@/lib/realize/format'
import { C, R, S, tabular } from './theme'

/**
 * The one card that carries the argument: what the wallet says, and what you
 * could actually take out.
 */
export function HeroCard({ summary, source }: { summary: PortfolioSummary; source: Portfolio['source'] }) {
  const ratio = summary.paperUsd > 0 ? Math.max(0, Math.min(1, summary.realUsd / summary.paperUsd)) : 0
  const missing = 1 - ratio

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.label}>THE WALLET SAYS</Text>
        {source !== 'live' ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>DEMO DATA</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.paper}>{usd(summary.paperUsd)}</Text>

      <Text style={[styles.label, styles.realLabel]}>YOU COULD EXIT WITH</Text>
      <Text style={styles.real}>{usd(summary.realUsd)}</Text>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(2, ratio * 100)}%` }]} />
        <View style={[styles.marker, { left: `${ratio * 100}%` }]} />
      </View>

      <Text style={styles.verdict}>
        <Text style={styles.verdictStrong}>{pct(missing)} </Text>
        of this balance is not liquidity.
      </Text>

      <View style={styles.footerRow}>
        <Metric label="Positions" value={String(summary.positionCount)} />
        <Metric label="Overstated" value={String(summary.overstatedCount)} tone={summary.overstatedCount ? 'danger' : 'muted'} />
        <Metric label="No exit at all" value={usd(summary.stuckUsd, 0)} tone={summary.stuckUsd > 0 ? 'danger' : 'muted'} />
      </View>
    </View>
  )
}

function Metric({ label, value, tone = 'muted' }: { label: string; value: string; tone?: 'muted' | 'danger' }) {
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricValue, tone === 'danger' && { color: C.danger }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: C.surfaceAlt,
    borderColor: C.borderStrong,
    borderRadius: R.pill,
    borderWidth: 1,
    paddingHorizontal: S.sm,
    paddingVertical: 3,
  },
  badgeText: { color: C.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  card: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    padding: S.lg,
  },
  fill: {
    backgroundColor: C.real,
    borderRadius: R.pill,
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
  },
  footerRow: {
    borderTopColor: C.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: S.md,
    justifyContent: 'space-between',
    marginTop: S.lg,
    paddingTop: S.md,
  },
  label: { color: C.faint, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  marker: {
    backgroundColor: C.text,
    borderRadius: 2,
    bottom: -3,
    position: 'absolute',
    top: -3,
    width: 2,
  },
  metric: { flex: 1, gap: 2 },
  metricLabel: { color: C.faint, fontSize: 11 },
  metricValue: { color: C.muted, fontSize: 15, fontWeight: '700', ...tabular },
  paper: { color: C.paper, fontSize: 26, fontWeight: '600', marginTop: 2, ...tabular },
  real: { color: C.real, fontSize: 44, fontWeight: '800', letterSpacing: -1.2, ...tabular },
  realLabel: { marginTop: S.md },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  track: {
    backgroundColor: C.surfaceAlt,
    borderRadius: R.pill,
    height: 6,
    marginTop: S.md,
    overflow: 'visible',
  },
  verdict: { color: C.muted, fontSize: 14, marginTop: S.md },
  verdictStrong: { color: C.text, fontWeight: '700' },
})
