import { useMemo, useRef, useState } from 'react'
import { LayoutChangeEvent, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native'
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
export function LiquiditySlider({
  position,
  onChange,
}: {
  position: PositionRealization
  onChange?: (fraction: number) => void
}) {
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
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Amount of this position to sell"
        accessibilityValue={{
          min: 1,
          max: 100,
          now: Math.round(fraction * 100),
          text: `${Math.round(fraction * 100)} percent`,
        }}
        accessibilityActions={[
          { name: 'increment', label: 'Sell more' },
          { name: 'decrement', label: 'Sell less' },
        ]}
        onAccessibilityAction={(event) => {
          apply(fractionRef.current + (event.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))
        }}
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

      {/* Sizes, not just a slider: a screenshot has to explain the product
          without a thumb on it. */}
      <View style={styles.ladder}>
        {[0.1, 0.25, 0.5, 1].map((step) => {
          const selected = Math.abs(fraction - step) < 0.005
          const stepPaper = position.amount * position.priceUsd * step
          const stepValue = position.hasPools
            ? Math.min(sellProceeds(position.amount * step, position.pools), stepPaper)
            : 0
          return (
            <Pressable
              key={step}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Sell ${Math.round(step * 100)} percent for ${usd(stepValue)}`}
              onPress={() => apply(step)}
              style={[styles.step, selected && styles.stepOn]}
            >
              <Text style={[styles.stepPct, selected && styles.stepPctOn]}>
                {step === 1 ? 'ALL' : `${Math.round(step * 100)}%`}
              </Text>
              <Text style={[styles.stepUsd, selected && styles.stepUsdOn]} numberOfLines={1} adjustsFontSizeToFit>
                {usd(stepValue)}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <Text style={styles.ladderNote}>Tap a size or drag the bar.</Text>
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
  ladder: { flexDirection: 'row', gap: S.sm, marginTop: S.md },
  ladderNote: { color: C.faint, fontSize: 10, marginTop: 6 },
  safePill: { backgroundColor: C.surfaceAlt, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: S.xs },
  safeText: { color: C.muted, fontSize: 10, fontWeight: '600' },
  step: {
    alignItems: 'center',
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 7,
  },
  stepOn: { backgroundColor: C.realDim, borderColor: C.real + '66' },
  stepPct: { color: C.faint, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  stepPctOn: { color: C.real },
  stepUsd: { color: C.muted, fontSize: 11, fontWeight: '700', ...tabular },
  stepUsdOn: { color: C.real },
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
