import { StyleSheet, Text, View } from 'react-native'
import type { RiskSignal } from '@/lib/realize/types'
import { C, R, S, severityColor } from './theme'

export function SignalRow({ signal }: { signal: RiskSignal }) {
  const color = severityColor(signal.severity)
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: color.fg }]} />
      <View style={styles.text}>
        <Text style={[styles.label, { color: color.fg }]}>{signal.label}</Text>
        <Text style={styles.detail}>{signal.detail}</Text>
      </View>
    </View>
  )
}

export function SignalPill({ signal }: { signal: RiskSignal }) {
  const color = severityColor(signal.severity)
  return (
    <View style={[styles.pill, { backgroundColor: color.bg, borderColor: color.fg + '55' }]}>
      <Text style={[styles.pillText, { color: color.fg }]}>{signal.label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  detail: { color: C.muted, fontSize: 12, lineHeight: 17 },
  dot: { borderRadius: 4, height: 8, marginTop: 5, width: 8 },
  label: { fontSize: 13, fontWeight: '700' },
  pill: { borderRadius: R.pill, borderWidth: 1, paddingHorizontal: S.sm + 2, paddingVertical: 4 },
  pillText: { fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', gap: S.md, paddingVertical: S.sm },
  text: { flex: 1, gap: 1 },
})
