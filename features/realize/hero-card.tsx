import { StyleSheet, Text, View } from 'react-native'
import type { Portfolio, PortfolioSummary } from '@/lib/realize/types'
import { pct, usd } from '@/lib/realize/format'
import { C, R, S, tabular } from './theme'

/**
 * The one card that carries the argument: what the wallet says, and what you
 * could actually take out.
 *
 * Layout follows the dark fintech templates that price things plainly: one
 * dominant number, tiny tracked-out labels, hairline rules instead of nested
 * boxes, and a single accent colour that only the realizable value and the
 * losses are allowed to use.
 */
export function HeroCard({ summary, source }: { summary: PortfolioSummary; source: Portfolio['source'] }) {
  const ratio = summary.paperUsd > 0 ? Math.max(0, Math.min(1, summary.realUsd / summary.paperUsd)) : 0
  const missing = 1 - ratio

  return (
    <View style={styles.card}>
      {/* A wash instead of a gradient: one blurred accent circle costs no
          dependency and cannot band on a cheap panel. */}
      <View style={styles.wash} pointerEvents="none" />

      <View style={styles.row}>
        <Text style={styles.label}>THE WALLET SAYS</Text>
        {source !== 'live' ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>DEMO</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.paper}>{usd(summary.paperUsd)}</Text>

      <View style={styles.rule} />

      <Text style={styles.label}>YOU COULD EXIT WITH</Text>
      <View style={styles.realRow}>
        <Text style={styles.real} numberOfLines={1} adjustsFontSizeToFit>
          {usd(summary.realUsd)}
        </Text>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{pct(summary.gapPct)}</Text>
        </View>
      </View>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(2, ratio * 100)}%` }]} />
        <View style={[styles.marker, { left: `${ratio * 100}%` }]} />
      </View>

      <Text style={styles.verdict}>
        <Text style={styles.verdictStrong}>{pct(missing)} </Text>
        of this balance cannot be sold at today&apos;s prices.
      </Text>

      <View style={styles.footerRow}>
        <Metric label="Positions" value={String(summary.positionCount)} />
        <Divider />
        <Metric
          label="Overstated"
          value={String(summary.overstatedCount)}
          tone={summary.overstatedCount ? 'danger' : 'muted'}
        />
        <Divider />
        <Metric
          label="No exit at all"
          value={usd(summary.stuckUsd, 0)}
          tone={summary.stuckUsd > 0 ? 'danger' : 'muted'}
        />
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

function Divider() {
  return <View style={styles.metricDivider} />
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
  badgeText: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  card: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 20,
  },
  chip: {
    backgroundColor: C.dangerDim,
    borderColor: C.danger + '33',
    borderRadius: R.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { color: C.danger, fontSize: 13, fontWeight: '800', ...tabular },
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
    marginTop: 20,
    paddingTop: 14,
  },
  label: { color: C.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1.6 },
  marker: {
    backgroundColor: C.text,
    borderRadius: 2,
    bottom: -3,
    position: 'absolute',
    top: -3,
    width: 2,
  },
  metric: { flex: 1, gap: 2 },
  metricDivider: { backgroundColor: C.border, marginHorizontal: 10, width: 1 },
  metricLabel: { color: C.faint, fontSize: 10, letterSpacing: 0.2 },
  metricValue: { color: C.text, fontSize: 16, fontWeight: '700', ...tabular },
  paper: { color: C.paper, fontSize: 30, fontWeight: '700', letterSpacing: -1, marginTop: 4, ...tabular },
  real: { color: C.real, flexShrink: 1, fontSize: 54, fontWeight: '800', letterSpacing: -2.4, ...tabular },
  realRow: { alignItems: 'center', flexDirection: 'row', gap: S.sm, marginTop: 2 },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  rule: { backgroundColor: C.border, height: 1, marginBottom: 14, marginTop: 16 },
  track: {
    backgroundColor: C.surfaceAlt,
    borderRadius: R.pill,
    height: 6,
    marginTop: 16,
  },
  verdict: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 14 },
  verdictStrong: { color: C.text, fontWeight: '700' },
  wash: {
    backgroundColor: C.real,
    borderRadius: 999,
    height: 280,
    opacity: 0.06,
    position: 'absolute',
    right: -90,
    top: -120,
    width: 280,
  },
})
