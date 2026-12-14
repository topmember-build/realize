import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { C, R, S } from '@/features/realize/theme'

interface State {
  error?: Error
}

/**
 * Last line of defence. A release build with no boundary shows a blank screen
 * when one screen throws, which reads as "the app is broken" and cannot be
 * recovered without reinstalling. This keeps the failure legible and retryable.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = {}

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('screen crashed', error)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <View style={styles.screen}>
        <Text style={styles.kicker}>REALIZE</Text>
        <Text style={styles.title}>This screen hit a bug.</Text>
        <Text style={styles.body}>
          Your wallet was not touched. Go back and try again — your balances and plans are safe.
        </Text>
        <Pressable accessibilityRole="button" onPress={() => this.setState({ error: undefined })} style={styles.button}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    )
  }
}

const styles = StyleSheet.create({
  body: { color: C.muted, fontSize: 14, lineHeight: 21, maxWidth: 320, textAlign: 'center' },
  button: {
    backgroundColor: C.realDim,
    borderColor: C.real + '66',
    borderRadius: R.pill,
    borderWidth: 1,
    marginTop: S.lg,
    paddingHorizontal: S.xl,
    paddingVertical: S.md,
  },
  buttonText: { color: C.real, fontSize: 13, fontWeight: '800' },
  kicker: { color: C.faint, fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  screen: {
    alignItems: 'center',
    backgroundColor: C.bg,
    flex: 1,
    gap: S.sm,
    justifyContent: 'center',
    padding: S.xl,
  },
  title: { color: C.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center' },
})
