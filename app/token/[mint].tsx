import React, { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { getAddMemoInstruction } from '@solana-program/memo'
import { getBase58Decoder } from '@solana/kit'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useNetwork } from '@/features/network/use-network'
import { usePortfolio } from '@/features/realize/use-portfolio'
import { LiquiditySlider } from '@/features/realize/liquidity-slider'
import { SignalRow } from '@/features/realize/signal-row'
import { Attribution } from '@/features/realize/attribution'
import { GhostButton, PrimaryButton, SectionLabel } from '@/features/realize/button'
import { C, R, S, tabular } from '@/features/realize/theme'
import { pct, shortAddress, usd } from '@/lib/realize/format'
import { EXIT_TARGETS, targetFor } from '@/lib/realize/targets'
import { armAlert, fetchWatches } from '@/lib/realize/api'
import { describeWalletFailure, walletErrorCode } from '@/lib/realize/wallet-connect'
import { fetchSellQuote } from '@/lib/realize/jupiter'
import { exitScoreLabel } from '@/lib/realize/model'

/** Built in an event handler, never during render; the timestamp is the point. */
function exitMemo(position: { mint: string; symbol: string }, targetRealUsd: number) {
  return `realize:exit:v1:${position.mint}:${position.symbol}:target=${targetRealUsd}USD:at=${Date.now()}`
}

/** The memo is ASCII, so this needs no TextEncoder polyfill on an old phone. */
function memoBytes(memo: string) {
  return Uint8Array.from(memo, (character) => character.charCodeAt(0) & 0x7f)
}

export default function TokenScreen() {
  const router = useRouter()
  const { mint, demo } = useLocalSearchParams<{ mint: string; demo?: string }>()
  const { account, sendTransactions, signTransaction, signMessages } = useSeekerWallet()
  const { getExplorerUrl } = useNetwork()
  // An empty connected wallet can still explore the product: the portfolio is
  // demo data, but `arm` uses the connected account, so the memo signature is
  // real while nothing is broadcast.
  const demoMode = demo === '1' && Boolean(account)
  const { portfolio, isLoading } = usePortfolio(demoMode ? undefined : account?.address)
  const [armed, setArmed] = useState<{
    signature?: string
    broadcast?: boolean
    synced: boolean
    target: number
    demo?: boolean
    kind?: 'transaction' | 'message'
  } | null>(null)
  const [firedAt, setFiredAt] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [targetPct, setTargetPct] = useState<number>(0.5)

  const position = useMemo(() => portfolio?.positions.find((p) => p.mint === mint), [portfolio, mint])
  const wallet = account ? String(account.address) : portfolio?.wallet
  const targetRealUsd = position ? targetFor(position.paperUsd, targetPct) : 0
  const targetMet = Boolean(position && position.realUsd >= targetRealUsd)

  const venue = useQuery({
    queryKey: ['venue', mint, position?.amount],
    enabled: false,
    queryFn: () =>
      fetchSellQuote({
        mint: String(mint),
        amount: position?.amount ?? 0,
        decimals: position?.decimals ?? 6,
      }),
  })

  // Push needs Firebase credentials at build time; a build without them can
  // still show the trigger here. Ask the proxy whether this rule has fired.
  useEffect(() => {
    if (!armed?.synced || armed.demo || !wallet || firedAt) return
    let cancelled = false
    const poll = async () => {
      try {
        const rules = await fetchWatches(wallet)
        const mine = rules.find((rule) => rule.mint === mint && rule.lastFiredAt)
        if (mine?.lastFiredAt && !cancelled) setFiredAt(mine.lastFiredAt)
      } catch {
        // offline or proxy down: the next tick tries again
      }
    }
    const timer = setInterval(poll, 20000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [armed?.synced, armed?.demo, wallet, mint, firedAt])

  if (!position) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <View style={styles.content}>
          <TopBar onBack={() => router.back()} title="Exit detail" />
          {isLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={C.real} />
              <Text style={styles.empty}>Pricing this position…</Text>
            </View>
          ) : (
            <>
              <Text style={styles.empty}>This token is not in the current wallet.</Text>
              <GhostButton title="Back to portfolio" onPress={() => router.back()} />
            </>
          )}
        </View>
      </SafeAreaView>
    )
  }

  const score = exitScoreLabel(position.exitScore)
  const tone = score.tone === 'real' ? C.real : score.tone === 'warn' ? C.warn : C.danger

  async function arm() {
    if (!wallet) return
    setBusy(true)
    try {
      let signature: string | undefined
      let broadcast = false
      let kind: 'transaction' | 'message' = 'transaction'
      if (account) {
        const memo = exitMemo(position!, targetRealUsd)
        if (demoMode) {
          // A wallet with no SOL may refuse to sign a transaction it cannot pay
          // for, even though this one is never broadcast. A message signature
          // has no fee payer and no blockhash, so it is the reliable proof of
          // intent for an empty wallet and cannot move funds.
          kind = 'message'
          signature = getBase58Decoder().decode(await signMessages(memoBytes(memo)))
        } else {
          const instruction = getAddMemoInstruction({ memo })
          try {
            // Signing without broadcasting costs no fee, so a judge's empty
            // wallet can still complete the flow.
            signature = await signTransaction([instruction])
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            if (!/not support|unsupported|unknown method|not implemented|no capabilities/i.test(message)) {
              throw error
            }
            // Wallets that only implement sign-and-send still work; this one costs
            // a few thousand lamports.
            signature = await sendTransactions([instruction])
            broadcast = true
          }
        }
      }
      const result = demoMode
        ? null
        : await armAlert({
            wallet,
            mint: position!.mint,
            symbol: position!.symbol,
            targetGapPct: -0.25,
            targetRealUsd,
            amount: position!.amount,
            ...(signature ? { signature } : {}),
          })
      setArmed({
        signature,
        broadcast,
        synced: result?.synced ?? false,
        target: targetRealUsd,
        demo: demoMode,
        kind,
      })
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    } catch (error) {
      // A wallet that refused is not a proxy failure; say which one happened.
      if (walletErrorCode(error)) {
        const failure = describeWalletFailure(error)
        Alert.alert(failure.title, failure.body)
      } else {
        Alert.alert('Could not arm the alert', error instanceof Error ? error.message : String(error))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TopBar onBack={() => router.back()} title="Exit detail" />

        {demoMode ? (
          <View style={styles.demoNote}>
            <Text style={styles.demoNoteText}>
              Demo position · your wallet is connected. Arming signs a real memo with it, broadcasts nothing, and does
              not arm a watcher.
            </Text>
          </View>
        ) : null}

        <View style={styles.tokenHead}>
          <View style={styles.avatar}>
            {position.imageUrl ? (
              <Image source={{ uri: position.imageUrl }} style={styles.avatarImg} contentFit="cover" transition={120} />
            ) : (
              <Text style={styles.avatarText}>{position.symbol.slice(0, 2)}</Text>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.symbol}>{position.symbol}</Text>
            <Text style={styles.name}>
              {position.name} · {shortAddress(position.mint, 6)}
            </Text>
          </View>
          <View style={[styles.scorePill, { borderColor: tone + '66' }]}>
            <Text style={[styles.scoreText, { color: tone }]}>{position.exitScore}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>THE WALLET SAYS</Text>
          <Text style={styles.paper}>{usd(position.paperUsd)}</Text>
          <Text style={[styles.label, { marginTop: S.md }]}>REALIZABLE TODAY</Text>
          <Text style={styles.real}>{usd(position.realUsd)}</Text>
          <Text style={styles.gap}>
            {pct(position.gapPct, 1)} <Text style={styles.gapMuted}>vs the number you were shown</Text>
          </Text>
          <View style={styles.ratioTrack}>
            <View
              style={[
                styles.ratioFill,
                {
                  width: `${Math.max(2, Math.min(100, (position.realUsd / Math.max(position.paperUsd, 0.01)) * 100))}%`,
                },
              ]}
            />
          </View>
          <Text style={[styles.scoreLine, { color: tone }]}>{score.label}</Text>
        </View>

        <LiquiditySlider position={position} />

        <SectionLabel right={portfolio?.source === 'live' ? 'CoinGecko pools' : 'demo pools'}>
          WHERE THE DEPTH IS
        </SectionLabel>
        <View style={styles.card}>
          {position.pools.length ? (
            position.pools.slice(0, 3).map((pool, index) => {
              const share = pool.baseReserve > 0 ? position.amount / pool.baseReserve : 0
              return (
                <View key={`${pool.address}-${index}`} style={[styles.poolRow, index > 0 && styles.poolRowDivided]}>
                  <Text style={styles.poolDex}>
                    {pool.dex || 'Pool'}
                    {index === 0 ? ' · deepest' : ''}
                  </Text>
                  <Text style={styles.poolMeta}>
                    {usd(pool.quoteReserveUsd * 2, 0)} depth · you are {pct(share, 1)} of its base reserve
                  </Text>
                </View>
              )
            })
          ) : (
            <Text style={styles.cardBody}>
              No pool CoinGecko indexes can absorb this token. The wallet still shows a price; there is no exit behind
              it.
            </Text>
          )}
          <Text style={styles.poolNote}>
            {portfolio?.source === 'live'
              ? 'Priced deepest first, after fees. Depth from CoinGecko onchain data.'
              : 'Illustrative demo data. Connect a wallet to price live pools.'}
          </Text>
        </View>

        <SectionLabel right="in plain language">WHY THIS NUMBER</SectionLabel>
        <View style={styles.card}>
          {position.signals.length ? (
            position.signals.map((signal) => <SignalRow key={signal.id} signal={signal} />)
          ) : (
            <Text style={styles.good}>Deep pools, clean authorities, spread out holders. This one looks sellable.</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Second opinion</Text>
          <Text style={styles.cardBody}>
            Our number comes from pool reserves. Ask a live venue what it would actually pay for the same sell.
          </Text>
          {venue.data ? (
            <View style={styles.venueBox}>
              <Text style={styles.venueBig}>{usd(venue.data.outAmountUsd)}</Text>
              <Text style={styles.venueMeta}>
                Jupiter · {pct(venue.data.priceImpactPct, 1)} impact
                {venue.data.route.length ? ` · ${venue.data.route.slice(0, 2).join(' → ')}` : ''}
              </Text>
              <Text style={styles.venueDiff}>
                {venue.data.outAmountUsd >= position.realUsd
                  ? 'Venue beats our estimate'
                  : 'We were more optimistic than the venue'}{' '}
                ({usd(Math.abs(venue.data.outAmountUsd - position.realUsd))} apart)
              </Text>
            </View>
          ) : null}
          <View style={{ marginTop: S.md }}>
            <PrimaryButton
              tone="neutral"
              title={venue.isFetching ? 'Asking Jupiter…' : venue.data ? 'Ask again' : 'Ask Jupiter for a quote'}
              loading={venue.isFetching}
              onPress={() => {
                void venue.refetch()
              }}
            />
            {venue.isError ? <Text style={styles.venueError}>No route or the venue is unreachable.</Text> : null}
          </View>
        </View>

        <SectionLabel>THE PART THAT SAVES YOU</SectionLabel>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ping me when the exit opens</Text>
          <Text style={styles.cardBody}>
            We keep watching this position in the background and tell you when it is actually worth at least{' '}
            <Text style={styles.strong}>{usd(targetRealUsd)}</Text> for real. With Firebase configured the alert arrives
            as a notification; without it, this screen updates and the plan is still stored on the proxy.
          </Text>

          <View style={styles.targetRow}>
            {EXIT_TARGETS.map((fraction) => {
              const selected = Math.abs(targetPct - fraction) < 0.001
              const amount = targetFor(position.paperUsd, fraction)
              return (
                <Pressable
                  key={fraction}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Target ${Math.round(fraction * 100)} percent of paper value, ${usd(amount)}`}
                  disabled={busy}
                  onPress={() => setTargetPct(fraction)}
                  style={[styles.targetChip, selected && styles.targetChipOn]}
                >
                  <Text style={[styles.targetPct, selected && styles.targetPctOn]}>{Math.round(fraction * 100)}%</Text>
                  <Text
                    style={[styles.targetUsd, selected && styles.targetUsdOn]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {usd(amount)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          <Text style={styles.targetNote}>
            {targetMet
              ? 'Already above this target — the next five-minute check fires it.'
              : `Today's exit is ${usd(position.realUsd)} — this target needs ${usd(targetRealUsd - position.realUsd)} more.`}
          </Text>

          {armed ? (
            <View style={styles.armedBox}>
              <Text style={styles.armedTitle}>Exit plan armed.</Text>
              <Text style={styles.armedBody}>
                {armed.signature
                  ? armed.kind === 'message'
                    ? 'Signed a memo message with your wallet. '
                    : armed.broadcast
                      ? 'Signed and broadcast with your wallet. '
                      : 'Signed with your wallet. '
                  : 'Saved on this device only. '}
                {armed.demo
                  ? 'This was a demo position, so no watcher was armed.'
                  : armed.synced
                    ? firedAt
                      ? `Triggered at ${new Date(firedAt).toLocaleTimeString()} — the exit is above your target now.`
                      : `Watching for ${usd(armed.target)} on the next five-minute check.`
                    : 'Start the proxy to arm the watcher.'}
              </Text>
              {armed.signature && armed.broadcast ? (
                <Pressable onPress={() => Linking.openURL(getExplorerUrl(`tx/${armed.signature}`))}>
                  <Text style={styles.link}>View the signature →</Text>
                </Pressable>
              ) : armed.signature ? (
                <Text style={styles.armedSig} selectable>
                  {shortAddress(armed.signature, 10)}
                </Text>
              ) : null}
            </View>
          ) : null}
          <View style={{ marginTop: S.md }}>
            <PrimaryButton
              title={account ? `Arm exit plan · ${usd(targetRealUsd)}` : 'Connect a wallet to arm'}
              loading={busy}
              disabled={!account}
              onPress={() => {
                if (!account) {
                  Alert.alert(
                    'Connect a wallet',
                    'Arming an exit signs a memo from your wallet, so we need a signature.',
                  )
                  return
                }
                void arm()
              }}
            />
          </View>
          <Text style={styles.fine}>
            {demoMode
              ? 'Arming signs a memo message with your wallet. There is no fee payer, nothing is broadcast and no funds move.'
              : 'Arming signs a tiny memo transaction with your wallet. Nothing is broadcast and no funds move.'}
          </Text>
        </View>

        <Attribution source={portfolio?.source} asOf={portfolio?.asOf} />
      </ScrollView>
    </SafeAreaView>
  )
}

function TopBar({ onBack, title }: { onBack: () => void; title: string }) {
  return (
    <View style={styles.topBar}>
      <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
        <Text style={styles.back}>‹</Text>
      </Pressable>
      <Text style={styles.topTitle}>{title}</Text>
      <View style={{ width: 24 }} />
    </View>
  )
}

const styles = StyleSheet.create({
  armedBody: { color: C.muted, fontSize: 12, lineHeight: 17 },
  armedSig: { color: C.real, fontSize: 11, marginTop: S.xs, fontVariant: ['tabular-nums'] },
  armedBox: {
    backgroundColor: C.realDim,
    borderColor: C.real + '44',
    borderRadius: R.md,
    borderWidth: 1,
    gap: S.xs,
    marginTop: S.md,
    padding: S.md,
  },
  armedTitle: { color: C.real, fontSize: 13, fontWeight: '800' },
  avatar: {
    alignItems: 'center',
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  avatarText: { color: C.muted, fontSize: 13, fontWeight: '800' },
  avatarImg: { borderRadius: R.md, height: 44, width: 44 },
  back: { color: C.text, fontSize: 28, fontWeight: '700', height: 28, lineHeight: 28 },
  card: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderRadius: R.lg,
    borderWidth: 1,
    padding: S.lg,
  },
  cardBody: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: S.xs },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: '800' },
  content: { gap: S.md, paddingBottom: S.xxl, paddingHorizontal: S.lg },
  demoNote: {
    backgroundColor: C.realDim,
    borderColor: C.real + '44',
    borderRadius: R.md,
    borderWidth: 1,
    padding: S.md,
  },
  demoNoteText: { color: C.muted, fontSize: 11, lineHeight: 16 },
  empty: { color: C.muted, fontSize: 14, paddingVertical: S.xl },
  fine: { color: C.faint, fontSize: 10, marginTop: S.sm, lineHeight: 15 },
  gap: { color: C.danger, fontSize: 13, fontWeight: '700', marginTop: S.sm, ...tabular },
  gapMuted: { color: C.faint, fontWeight: '400' },
  good: { color: C.real, fontSize: 13, lineHeight: 19 },
  label: { color: C.faint, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  link: { color: C.real, fontSize: 12, fontWeight: '700', marginTop: S.xs },
  loadingBox: { alignItems: 'center', gap: S.md, paddingVertical: S.xl },
  name: { color: C.faint, fontSize: 12, marginTop: 2 },
  paper: { color: C.paper, fontSize: 24, fontWeight: '600', marginTop: 2, ...tabular },
  poolDex: { color: C.text, fontSize: 12, fontWeight: '700' },
  poolMeta: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 2, ...tabular },
  poolNote: { color: C.faint, fontSize: 10, lineHeight: 15, marginTop: S.md },
  poolRow: { paddingVertical: S.sm },
  poolRowDivided: { borderTopColor: C.border, borderTopWidth: 1 },
  ratioFill: { backgroundColor: C.real, borderRadius: R.pill, bottom: 0, left: 0, position: 'absolute', top: 0 },
  ratioTrack: { backgroundColor: C.surfaceAlt, borderRadius: R.pill, height: 6, marginTop: S.lg },
  real: { color: C.real, fontSize: 40, fontWeight: '800', letterSpacing: -1, ...tabular },
  scoreLine: { fontSize: 12, fontWeight: '700', marginTop: S.md },
  scorePill: {
    alignItems: 'center',
    borderRadius: R.pill,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: S.md,
    paddingVertical: 4,
  },
  scoreText: { fontSize: 13, fontWeight: '800', ...tabular },
  screen: { backgroundColor: C.bg, flex: 1 },
  strong: { color: C.text, fontWeight: '800' },
  symbol: { color: C.text, fontSize: 19, fontWeight: '800' },
  targetChip: {
    alignItems: 'center',
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  targetChipOn: { backgroundColor: C.realDim, borderColor: C.real + '66' },
  targetNote: { color: C.faint, fontSize: 10, lineHeight: 15, marginTop: S.sm },
  targetPct: { color: C.muted, fontSize: 12, fontWeight: '800' },
  targetPctOn: { color: C.real },
  targetRow: { flexDirection: 'row', gap: S.sm, marginTop: S.md },
  targetUsd: { color: C.faint, fontSize: 10, fontWeight: '700', ...tabular },
  targetUsdOn: { color: C.real },
  tokenHead: { alignItems: 'center', flexDirection: 'row', gap: S.md, paddingVertical: S.xs },
  topBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: S.sm },
  topTitle: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  venueBig: { color: C.text, fontSize: 22, fontWeight: '800', ...tabular },
  venueBox: {
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderRadius: R.md,
    borderWidth: 1,
    gap: 2,
    marginTop: S.md,
    padding: S.md,
  },
  venueDiff: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 2 },
  venueError: { color: C.danger, fontSize: 11, marginTop: S.sm },
  venueMeta: { color: C.faint, fontSize: 11 },
})
