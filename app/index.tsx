import React, { useState } from 'react'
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
import { useWalletAvailability } from '@/features/realize/use-wallet-availability'
import { HeroCard } from '@/features/realize/hero-card'
import { PositionRow } from '@/features/realize/position-row'
import { PlansCard } from '@/features/realize/plans-card'
import { Attribution } from '@/features/realize/attribution'
import { PrimaryButton, SectionLabel } from '@/features/realize/button'
import { C, R, S } from '@/features/realize/theme'
import { relativeTime, shortAddress } from '@/lib/realize/format'
import { describeWalletFailure, NO_WALLET_MESSAGE, WALLET_STORES } from '@/lib/realize/wallet-connect'

export default function HomeScreen() {
  const router = useRouter()
  const { account, disconnect } = useSeekerWallet()
  const { portfolio, isLoading, isRefetching, refetch, source, error, fromCache, stale, cachedAt } = usePortfolio(
    account?.address,
  )
  usePushRegistration(account ? String(account.address) : undefined)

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

        {source === 'demo-fallback' && error && !fromCache ? (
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
            {portfolio.positions.length === 0 ? (
              <>
                {!account ? <ConnectCard /> : <WalletRow account={account.address} onDisconnect={disconnect} />}
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Nothing we can price in this wallet</Text>
                  <Text style={styles.emptyBody}>
                    No SPL token balance above a cent. Connect a different wallet, or open this app without connecting
                    to see the demo wallet.
                  </Text>
                </View>
              </>
            ) : (
              <>
                <HeroCard summary={portfolio.summary} source={portfolio.source} />

                {!account ? <ConnectCard /> : <WalletRow account={account.address} onDisconnect={disconnect} />}

                <PlansCard
                  wallet={account ? String(account.address) : undefined}
                  onOpen={(mint) => router.push(`/token/${mint}`)}
                />

                <SectionLabel right="largest gap first">WHERE THE MONEY GOES</SectionLabel>
                <View style={styles.list}>
                  {portfolio.positions.map((position) => (
                    <PositionRow key={position.mint} position={position} />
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
  const availability = useWalletAvailability()
  const [busy, setBusy] = useState(false)

  // `none` is knowable before the wallet sheet ever opens, so the phone that
  // cannot connect says why instead of showing a sealed bottom sheet.
  if (availability.data === 'none') {
    return (
      <View style={styles.connectCard}>
        <Text style={styles.connectTitle}>{NO_WALLET_MESSAGE.title}</Text>
        <Text style={styles.connectBody}>{NO_WALLET_MESSAGE.body}</Text>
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
        <PrimaryButton
          title="I installed one — check again"
          loading={availability.isFetching}
          onPress={() => void availability.refetch()}
        />
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void onConnect()}>
          <Text style={styles.connectAlt}>Connect anyway</Text>
        </Pressable>
        <Text style={styles.connectHint}>
          Not a wallet? The demo wallet needs no wallet app, and the live numbers need the proxy.
        </Text>
      </View>
    )
  }

  async function onConnect() {
    setBusy(true)
    try {
      await connect()
    } catch (error) {
      const failure = describeWalletFailure(error)
      Alert.alert(
        failure.title,
        failure.body,
        failure.installWallet
          ? [
              ...WALLET_STORES.map((store) => ({
                text: `Get ${store.name}`,
                onPress: () => void Linking.openURL(store.url),
              })),
              { text: 'Close', style: 'cancel' as const },
            ]
          : [{ text: 'OK' }],
      )
      // The wallet may have been installed while the app was open.
      void availability.refetch()
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.connectCard}>
      <Text style={styles.connectTitle}>This is a demo wallet</Text>
      <Text style={styles.connectBody}>
        Connect yours and we will show the same two numbers for the tokens you actually hold.
      </Text>
      <SeekerConnectButton
        enabled={!busy}
        onPress={() => void onConnect()}
        style={styles.connectButton}
        testID="connect-with-seeker"
      />
      <Text style={styles.connectHint}>
        {availability.data === 'other'
          ? 'Signs through the wallet on this phone. Nothing is sent; arming a plan only signs.'
          : 'Demo wallet works without a wallet app. Live data needs the proxy.'}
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
  connectAlt: { color: C.faint, fontSize: 11, textDecorationLine: 'underline' },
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
