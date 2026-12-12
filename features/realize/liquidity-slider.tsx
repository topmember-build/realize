import { useMemo, useRef, useState } from 'react'
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import type { PositionRealization } from '@/lib/realize/types'
import { sellProceeds } from '@/lib/realize/model'
import { pct, usd } from '@/lib/realize/format'
import { C, R, S, tabular } from './theme'

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * The hero interaction: drag how much you would sell and watch the dollars
 * disappear. This is the part that does not work in a screenshot.
 */
export function LiquiditySlider({ position, onChange }: { position: PositionRealization; onChange?: (fraction: number) => void }) {
  const [fraction, setFraction] = useState(1)
  const widthRef = useRef(1)
  const fractionRef = useRef(1)
  const startRef = useRef(1)
  const tickRef = useRef(10)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const apply = (next: number) => {
    const snapped = Math.round(clamp(next, 0.01, 1) * 100) / 100
    if (snapped === fractionRef.current) return
    fractionRef.current = snapped
    setFraction(snapped)
    onChangeRef.current?.(snapped)
    if (snapped * 100 >= tickRef.current + 10) {
      tickRef.current = Math.floor(snapped * 10) * 10
      void Haptics.selectionAsync().catch(() => undefined)
    }
  }

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          startRef.current = clamp(event.nativeEvent.locationX / widthRef.current, 0.01, 1)
          apply(startRef.current)
        },
        onPanResponderMove: (_event, gesture) => apply(startRef.current + gesture.dx / widthRef.current),
      }),
    [],
  )

  const slicePaper = position.amount * position.priceUsd * fraction
  const proceeds = position.hasPools
    ? Math.min(sellProceeds(position.amount * fraction, position.pools), slicePaper)
    : 0
  const impact = slicePaper > 0 ? clamp(1 - proceeds / slicePaper, 0, 1) : 1
  const safePct = position.safeExitPct

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <Text style={styles.label}>IF YOU SELL</Text>
        <Text style={styles.fraction}>{Math.round(fraction * 100)}%</Text>
      </View>

      <Text style={styles.amount}>{usd(proceeds)}</Text>
      <Text style={styles.sub}>
        out of {usd(slicePaper)} on paper · {pct(impact, 1)} impact
      </Text>

      <View
        style={styles.hitArea}
        onLayout={(event: LayoutChangeEvent) => {
          widthRef.current = Math.max(1, event.nativeEvent.layout.width)
        }}
        {...responder.panHandlers}
      >
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((tick) => (
            <View key={tick} style={[styles.tick, { left: `${tick}%` }]} />
          ))}
        </View>
        <View style={[styles.thumb, { left: `${fraction * 100}%` }]} />
      </View>

      <View style={styles.footRow}>
        <Text style={styles.footText}>10%</Text>
        <View style={styles.safePill}>
          <Text style={styles.safeText}>
            {safePct > 0 ? `Under 2% impact up to ${Math.round(safePct * 100)}%` : 'No size keeps impact under 2%'}
          </Text>
        </View>
        <Text style={styles.footText}>ALL</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  amount: { color: C.real, fontSize: 34, fontWeight: '800', letterSpacing: -0.8, ...tabular },
  fill: { backgroundColor: C.real, borderRadius: R.pill, bottom: 0, left: 0, position: 'absolute', top: 0 },
  footRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: S.md },
  footText: { color: C.faint, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  fraction: { color: C.text, fontSize: 16, fontWeight: '800', ...tabular },
  headRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  hitArea: { justifyContent: 'center', marginTop: S.xl, paddingVertical: S.md },
  label: { color: C.faint, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  safePill: { backgroundColor: C.surfaceAlt, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: S.xs },
  safeText: { color: C.muted, fontSize: 10, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 12, marginTop: 2, ...tabular },
  thumb: {
    backgroundColor: C.text,
    borderColor: C.bg,
    borderRadius: 11,
    borderWidth: 3,
    height: 22,
    marginLeft: -11,
    position: 'absolute',
    width: 22,
  },
  tick: { backgroundColor: C.border, height: 6, position: 'absolute', top: 0, width: 1 },
  track: { backgroundColor: C.surfaceAlt, borderRadius: R.pill, height: 6 },
  wrap: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    padding: S.lg,
  },
})
