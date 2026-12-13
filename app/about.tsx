import React, { useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { C, R, S } from '@/features/realize/theme'
import { Attribution } from '@/features/realize/attribution'
import { API_BASE } from '@/lib/realize/api'

/**
 * The proxy URL is baked into the APK, so when live data fails the first
 * question is whether the phone can reach it at all. Answer that here, on the
 * device, instead of asking someone to open a terminal.
 */
function ProxyCheck() {
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false })

  async function check() {
    setState({ busy: true })
    const started = Date.now()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    try {
      const response = await fetch(`${API_BASE}/health`, { signal: controller.signal })
      const body = (await response.json()) as { ok?: boolean; rpc?: string; coinGeckoKey?: boolean }
      setState({
        busy: false,
        ok: response.ok && body.ok === true,
        text: `${response.status} in ${Date.now() - started} ms · key ${body.coinGeckoKey ? 'set' : 'missing'} · rpc ${body.rpc ?? 'unknown'}`,
      })
    } catch (error) {
      setState({ busy: false, ok: false, text: error instanceof Error ? error.message : String(error) })
    } finally {
      clearTimeout(timer)
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>Is the proxy reachable?</Text>
      <Text style={styles.boxBody}>{API_BASE}</Text>
      <Pressable onPress={check} disabled={state.busy} accessibilityRole="button" accessibilityLabel="Check the proxy">
        <Text style={styles.link}>{state.busy ? 'Checking…' : 'Check it now'}</Text>
      </Pressable>
      {state.text ? <Text style={[styles.boxBody, state.ok ? styles.good : styles.bad]}>{state.text}</Text> : null}
    </View>
  )
}

export default function AboutScreen() {
  const router = useRouter()

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <Text style={styles.topTitle}>About</Text>
          <View style={{ width: 24 }} />
        </View>

        <Text style={styles.h1}>The number is not the money.</Text>
        <Text style={styles.body}>
          A wallet can only show you a price. It cannot show you what happens when you try to sell. For the top hundred
          assets that difference is a rounding error. For the long tail — the other 51 million tokens — it is the whole
          story.
        </Text>

        <Text style={styles.h2}>The method</Text>
        <Text style={styles.body}>
          We take your balance, the CoinGecko price, and every Solana pool CoinGecko indexes for that token. Then we sell
          your position into those pools deepest-first using the constant product formula, subtract the pool fee, and
          report what comes out. The slider shows the same maths at every size.
        </Text>
        <Text style={styles.body}>
          We cap a sale at 99.9% of the deepest pool base reserve, because draining a pool is not a real exit. Anything the pools
          cannot absorb is reported as unsold, not as money.
        </Text>

        <Text style={styles.h2}>What this is not</Text>
        <Text style={styles.body}>
          Not a quote, not financial advice, and not a promise that the pools will be there in an hour. Liquidity
          moves faster than price. We show the risk signals we can verify — mint and freeze authorities, holder
          concentration, pool age, buy and sell pressure — and we say when we cannot see an exit at all.
        </Text>

        <Text style={styles.h2}>The wallet flow</Text>
        <Text style={styles.body}>
          Arming an exit plan signs a memo transaction through Seeker Connect or Mobile Wallet Adapter. Nothing is
          broadcast and no funds move; the signature is your proof of intent. Push alerts are sent by the proxy,
          which is also where the CoinGecko key lives so it never ships inside the APK.
        </Text>

        <Text style={styles.h2}>Data</Text>
        <Text style={styles.body}>
          Prices, pools, holders, trades and token authorities come from the CoinGecko API. Fiat values are quoted in
          USD. Where we show a second opinion, it comes from a live Jupiter route quote.
        </Text>
        <Pressable onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>
          <Text style={styles.link}>coingecko.com/en/api</Text>
        </Pressable>

        <View style={styles.box}>
          <Text style={styles.boxTitle}>Built for the Long Tail hackathon</Text>
          <Text style={styles.boxBody}>
            Solana Mobile track. Native Android, Seeker Connect, CoinGecko onchain data, and a proxy that keeps the key
            out of the APK.
          </Text>
        </View>

        <ProxyCheck />

        <Attribution />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  back: { color: C.text, fontSize: 28, fontWeight: '700', height: 28, lineHeight: 28 },  body: { color: C.muted, fontSize: 14, lineHeight: 21 },
  box: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    gap: S.xs,
    marginTop: S.lg,
    padding: S.lg,
  },
  boxBody: { color: C.muted, fontSize: 12, lineHeight: 18 },
  boxTitle: { color: C.text, fontSize: 13, fontWeight: '800' },
  content: { gap: S.md, paddingBottom: S.xxl, paddingHorizontal: S.lg },
  good: { color: C.real },
  bad: { color: C.danger },
  h1: { color: C.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.6, lineHeight: 32, marginTop: S.sm },
  h2: { color: C.text, fontSize: 14, fontWeight: '800', marginTop: S.md },
  link: { color: C.real, fontSize: 13, fontWeight: '700' },
  screen: { backgroundColor: C.bg, flex: 1 },
  topBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: S.sm },
  topTitle: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
})
