import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import type { PositionRealization } from '@/lib/realize/types'
import { pct, usd } from '@/lib/realize/format'
import { C, R, S, tabular } from './theme'

export function PositionRow({ position, demo }: { position: PositionRealization; demo?: boolean }) {
  const router = useRouter()
  const ratio = position.paperUsd > 0 ? Math.max(0, Math.min(1, position.realUsd / position.paperUsd)) : 0
  const severe = ratio < 0.5

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${position.symbol}, ${usd(position.paperUsd)} on paper, ${usd(position.realUsd)} realizable`}
      onPress={() => router.push(demo ? `/token/${position.mint}?demo=1` : `/token/${position.mint}`)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.avatar}>
        {position.imageUrl ? (
          <Image source={{ uri: position.imageUrl }} style={styles.avatarImg} contentFit="cover" transition={120} />
        ) : (
          <Text style={styles.avatarText}>{position.symbol.slice(0, 2)}</Text>
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.line}>
          <Text style={styles.symbol} numberOfLines={1}>
            {position.symbol}
          </Text>
          <Text style={[styles.delta, severe ? { color: C.danger } : { color: C.muted }]}>
            {position.paperUsd > 0 ? pct(position.gapPct, 0) : '—'}
          </Text>
        </View>
        <View style={styles.line}>
          <Text style={styles.sub} numberOfLines={1}>
            {usd(position.paperUsd)} paper
          </Text>
          <Text style={styles.real}>{usd(position.realUsd)} real</Text>
        </View>
        <View style={styles.track}>
          <View
            style={[styles.fill, { width: `${Math.max(1.5, ratio * 100)}%` }, severe && { backgroundColor: C.danger }]}
          />
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 40,
  },
  avatarImg: { height: 40, width: 40 },
  avatarText: { color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  body: { flex: 1, gap: 4 },
  delta: { fontSize: 12, fontWeight: '700', ...tabular },
  fill: { backgroundColor: C.real, borderRadius: R.pill, bottom: 0, left: 0, position: 'absolute', top: 0 },
  line: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  real: { color: C.real, fontSize: 11, fontWeight: '600', ...tabular },
  row: { alignItems: 'center', flexDirection: 'row', gap: S.md, paddingVertical: S.sm },
  sub: { color: C.faint, fontSize: 11, ...tabular },
  symbol: { color: C.text, flex: 1, fontSize: 15, fontWeight: '700' },
  track: { backgroundColor: C.surfaceAlt, borderRadius: R.pill, height: 3, overflow: 'hidden' },
})
