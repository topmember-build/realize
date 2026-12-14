import React, { useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Link, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { usePortfolio } from '@/features/realize/use-portfolio'
import { usePushRegistration } from '@/features/realize/use-push'
import { HeroCard } from '@/features/realize/hero-card'
import { PositionRow } from '@/features/realize/position-row'
import { PlansCard } from '@/features/realize/plans-card'
import { Attribution } from '@/features/realize/attribution'
import { PrimaryButton, SectionLabel } from '@/features/realize/button'
import { C, R, S } from '@/features/realize/theme'
import { relativeTime, shortAddress } from '@/lib/realize/format'
import { describeWalletFailure, WALLET_STORES } from '@/lib/realize/wallet-connect'
import type { WalletFailure } from '@/lib/realize/wallet-connect'

export default function HomeScreen() {
  const router = useRouter()
  const { account, disconnect } = useSeekerWallet()
  // A connected wallet that holds nothing priceable used to be a dead end: the
  // demo numbers disappeared and there was no way back to the product or to the
  // signing flow. `demoFor` keeps the wallet connected while showing the demo
  // positions, so arming a plan can still ask the real wallet to sign. Storing
  // the address (not a boolean) means switching or disconnecting a wallet ends
  // the demo without an effect that writes state after render.
  const [demoFor, setDemoFor] = useState<string | null>(null)
  const demoMode = Boolean(account && demoFor === String(account.address))
  const showDemo = !account || demoMode
  const { portfolio, isLoading, isRefetching, refetch, source, error, fromCache, stale, cachedAt } = usePortfolio(
    showDemo ? undefined : account?.address,
  )
  usePushRegistration(account ? String(account.address) : undefined)
  // A live failure on a connected wallet must not masquerade as demo numbers
  // under a real address. Show the failure and keep both ways forward.
  const liveFailed = Boolean(account && source === 'demo-fallback' && error && !fromCache)

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={C.real} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.wordmark}>realize.</Text>
            <Text style={styles.tagline}>what your bags are actually worth</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push('/about')} hitSlop={8} style={styles.method}>
            <Text style={styles.methodText}>Method</Text>
          </Pressable>
        </View>

        {fromCache ? (
          <View style={[styles.cacheRow, stale && styles.cacheRowStale]}>
            <Text style={styles.cacheText}>
              {stale
                ? `Offline copy · updated ${cachedAt ? relativeTime(cachedAt) : 'recently'}`
                : 'Showing your last update · refreshing…'}
            </Text>
            {stale ? (
              <Pressable accessibilityRole="button" onPress={() => void refetch()} hitSlop={8}>
                <Text style={styles.cacheAction}>Retry</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {account && demoMode ? (
          <View style={styles.demoBanner}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.demoBannerTitle}>Demo portfolio · wallet connected</Text>
              <Text style={styles.demoBannerBody}>
                This wallet holds nothing we can price, so the positions below are demo data. Arming a plan still signs
                with {shortAddress(String(account.address), 5)}; nothing is broadcast.
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setDemoFor(null)} hitSlop={8}>
              <Text style={styles.demoBannerAction}>My wallet</Text>
            </Pressable>
          </View>
        ) : null}

        {source === 'demo-fallback' && error && !fromCache && !liveFailed ? (
          <View style={styles.warnCard}>
            <Text style={styles.warnTitle}>Live data unavailable</Text>
            <Text style={styles.warnBody}>
              {error}. Showing the demo wallet so you can still see the product.
              {__DEV__ ? ' Start the proxy with `npm run dev` in `server/`.' : ''}
            </Text>
          </View>
        ) : null}

        {isLoading || !portfolio ? (
          <View style={styles.loading}>
            <ActivityIndicator color={C.real} />
            <Text style={styles.loadingText}>Pricing every pool CoinGecko indexes…</Text>
          </View>
        ) : (
          <>
            {liveFailed ? (
              <>
                {account ? <WalletRow account={account.address} onDisconnect={disconnect} /> : null}
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Couldn&apos;t read this wallet</Text>
                  <Text style={styles.emptyBody}>
                    {error}. The wallet is connected and nothing was lost — the first read of a new wallet can take
                    longer than the phone waited.
                  </Text>
                  <PrimaryButton title="Try again" loading={isRefetching} onPress={() => void refetch()} />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => account && setDemoFor(String(account.address))}
                    hitSlop={8}
                  >
                    <Text style={styles.demoAction}>Or explore the demo with this wallet →</Text>
                  </Pressable>
                </View>
              </>
            ) : portfolio.positions.length === 0 ? (
              <>
                {!account ? <ConnectCard /> : <WalletRow account={account.address} onDisconnect={disconnect} />}
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Nothing we can price in this wallet</Text>
                  <Text style={styles.emptyBody}>
                    No SPL token balance above a cent. You can still walk through the product with this wallet
                    connected: the positions will be demo data, and arming a plan will ask this wallet to sign a memo
                    that is never broadcast.
                  </Text>
                  <PrimaryButton
                    title="Explore the demo with this wallet"
                    onPress={() => account && setDemoFor(String(account.address))}
                  />
                </View>
              </>
            ) : (
              <>
                <HeroCard summary={portfolio.summary} source={portfolio.source} />

                {!account ? <ConnectCard /> : <WalletRow account={account.address} onDisconnect={disconnect} />}

                <PlansCard
                  wallet={account ? String(account.address) : undefined}
                  onOpen={(mint) => router.push(demoMode && account ? `/token/${mint}?demo=1` : `/token/${mint}`)}
                />

                <SectionLabel right="largest gap first">WHERE THE MONEY GOES</SectionLabel>
                <View style={styles.list}>
                  {portfolio.positions.map((position) => (
                    <PositionRow key={position.mint} position={position} demo={demoMode && Boolean(account)} />
                  ))}
                </View>
              </>
            )}

            <Pressable style={styles.explainer} onPress={() => router.push('/about')} accessibilityRole="link">
              <Text style={styles.explainerTitle}>How we get this number</Text>
              <Text style={styles.explainerBody}>
                We price a full exit against the pools CoinGecko indexes on Solana, after slippage and fees. Not a
                quote, an honest estimate.
              </Text>
              <Text style={styles.explainerLink}>Read the method →</Text>
            </Pressable>

            <Attribution source={portfolio.source} asOf={portfolio.asOf} />

            <View style={styles.footer}>
              <Text style={styles.footerText}>
                Estimates only, not financial advice. Prices move; liquidity moves faster.
              </Text>
              <Link href="/about" style={styles.footerLink}>
                About Realize
              </Link>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function ConnectCard() {
  const { connect } = useSeekerWallet()
  const [failure, setFailure] = useState<WalletFailure | null>(null)
  const connecting = useRef(false)

  // The native button is left enabled on purpose. v1.0.7 disabled it while the
  // wallet was opening, which updated a Compose prop from inside the button's
  // own press; on a Nokia 2.3 (Android 11, 32-bit) the app closed instantly on
  // Connect. A ref guard does the same job without touching the native view.
  async function onConnect() {
    if (connecting.current) return
    connecting.current = true
    try {
      await connect()
      setFailure(null)
    } catch (error) {
      const next = describeWalletFailure(error)
      setFailure(next)
      if (!next.installWallet) Alert.alert(next.title, next.body)
    } finally {
      connecting.current = false
    }
  }

  // `no-wallet-found` is the transport's own answer after a failed attempt. The
  // SDK's sheet may appear first; once it closes, this card keeps the way out.
  if (failure?.installWallet) {
    return (
      <View style={styles.connectCard}>
        <Text style={styles.connectTitle}>{failure.title}</Text>
        <Text style={styles.connectBody}>{failure.body}</Text>
        <View style={styles.storeRow}>
          {WALLET_STORES.map((store) => (
            <Pressable
              key={store.name}
              accessibilityRole="link"
              accessibilityLabel={`Get ${store.name} on the Play Store`}
              onPress={() => void Linking.openURL(store.url)}
              style={({ pressed }) => [styles.storeButton, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.storeText}>Get {store.name} →</Text>
            </Pressable>
          ))}
        </View>
        <PrimaryButton title="I installed one — check again" onPress={() => void onConnect()} />
        <Text style={styles.connectHint}>
          Not a wallet? The demo wallet needs no wallet app, and the live numbers need the proxy.
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.connectCard}>
      <Text style={styles.connectTitle}>This is a demo wallet</Text>
      <Text style={styles.connectBody}>
        Connect yours and we will show the same two numbers for the tokens you actually hold.
      </Text>
      <SeekerConnectButton
        enabled
        onPress={() => void onConnect()}
        style={styles.connectButton}
        testID="connect-with-seeker"
      />
      <Text style={styles.connectHint}>
        Demo wallet works without a wallet app. Your wallet may warn that it cannot verify this build&apos;s identity —
        that is expected for a direct install outside the Play Store.
      </Text>
    </View>
  )
}

function WalletRow({ account, onDisconnect }: { account: string; onDisconnect: () => Promise<void> | void }) {
  return (
    <View style={styles.walletRow}>
      <View style={styles.walletPill}>
        <View style={styles.dot} />
        <Text style={styles.walletText}>{shortAddress(account, 5)}</Text>
      </View>
      <Pressable onPress={() => void onDisconnect()} accessibilityRole="button">
        <Text style={styles.disconnect}>Disconnect</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  cacheAction: { color: C.real, fontSize: 11, fontWeight: '800' },
  cacheRow: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
  },
  cacheRowStale: { borderColor: C.warn + '55', backgroundColor: C.warnDim },
  cacheText: { color: C.muted, flex: 1, fontSize: 11 },
  connectBody: { color: C.muted, fontSize: 13, lineHeight: 19 },
  connectButton: { height: 48, marginTop: S.xs },
  connectCard: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: S.sm,
    padding: 20,
  },
  connectHint: { color: C.faint, fontSize: 11, lineHeight: 16 },
  connectTitle: { color: C.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  content: { gap: S.md, paddingBottom: S.xxl, paddingHorizontal: 18 },
  demoBanner: {
    alignItems: 'center',
    backgroundColor: C.realDim,
    borderColor: C.real + '44',
    borderRadius: R.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: S.sm,
    padding: S.md,
  },
  demoBannerAction: { color: C.real, fontSize: 11, fontWeight: '800' },
  demoBannerBody: { color: C.muted, fontSize: 11, lineHeight: 16 },
  demoAction: { color: C.real, fontSize: 12, fontWeight: '700', paddingVertical: 4 },
  demoBannerTitle: { color: C.real, fontSize: 12, fontWeight: '800' },
  disconnect: { color: C.faint, fontSize: 12, textDecorationLine: 'underline' },
  dot: { backgroundColor: C.real, borderRadius: 3, height: 6, width: 6 },
  emptyBody: { color: C.muted, fontSize: 13, lineHeight: 19 },
  emptyCard: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    gap: S.sm,
    padding: S.lg,
  },
  emptyTitle: { color: C.text, fontSize: 15, fontWeight: '800' },
  explainer: {
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    gap: S.xs,
    marginTop: S.lg,
    padding: S.lg,
  },
  explainerBody: { color: C.muted, fontSize: 12, lineHeight: 18 },
  explainerLink: { color: C.real, fontSize: 12, fontWeight: '700', marginTop: S.xs },
  explainerTitle: { color: C.text, fontSize: 14, fontWeight: '700' },
  footer: { gap: S.sm, paddingBottom: S.lg },
  footerLink: { color: C.faint, fontSize: 11 },
  footerText: { color: C.faint, fontSize: 11, lineHeight: 16 },
  header: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between', paddingTop: S.sm },
  list: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    paddingHorizontal: S.md,
  },
  loading: { alignItems: 'center', gap: S.md, paddingVertical: S.xxl * 2 },
  loadingText: { color: C.muted, fontSize: 12 },
  method: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  methodText: { color: C.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  screen: { backgroundColor: C.bg, flex: 1 },
  storeButton: {
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
  },
  storeRow: { flexDirection: 'row', gap: S.sm },
  storeText: { color: C.real, fontSize: 12, fontWeight: '800' },
  tagline: { color: C.faint, fontSize: 12, letterSpacing: 0.1, marginTop: 3 },
  walletPill: {
    alignItems: 'center',
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: S.sm,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
  },
  walletRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  walletText: { color: C.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  warnBody: { color: C.muted, fontSize: 12, lineHeight: 17 },
  warnCard: {
    backgroundColor: C.dangerDim,
    borderColor: C.danger + '44',
    borderRadius: R.md,
    borderWidth: 1,
    gap: 2,
    padding: S.md,
  },
  warnTitle: { color: C.danger, fontSize: 12, fontWeight: '800' },
  wordmark: { color: C.text, fontSize: 28, fontWeight: '800', letterSpacing: -1.1 },
})
