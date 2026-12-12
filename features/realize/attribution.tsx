import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { relativeTime } from '@/lib/realize/format'
import type { Portfolio } from '@/lib/realize/types'
import { C, S } from './theme'

/** CoinGecko attribution. Required wherever their data is shown. */
export function Attribution({ source, asOf }: { source?: Portfolio['source']; asOf?: string }) {
  const demo = source !== 'live'
  return (
    <View style={styles.row}>
      <Pressable onPress={() => Linking.openURL('https://www.coingecko.com/en/api')} accessibilityRole="link">
        <Text style={styles.link}>Market data by CoinGecko</Text>
      </Pressable>
      <Text style={styles.meta}>
        {demo ? 'illustrative demo data' : asOf ? `as of ${relativeTime(asOf)}` : 'live'}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  link: { color: C.muted, fontSize: 11, fontWeight: '600', textDecorationLine: 'underline' },
  meta: { color: C.faint, fontSize: 11 },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: S.sm,
    justifyContent: 'space-between',
    paddingVertical: S.lg,
  },
})
