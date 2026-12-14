import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { C, R, S } from './theme'

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  tone = 'real',
}: {
  title: string
  onPress: () => void
  loading?: boolean
  disabled?: boolean
  tone?: 'real' | 'neutral'
}) {
  const inactive = disabled || loading
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        tone === 'neutral' && styles.primaryNeutral,
        inactive && { opacity: 0.5 },
        pressed && { opacity: 0.85 },
      ]}
    >
      {loading ? (
        // Keep the label: on a phone the spinner alone read as an empty teal
        // pill, and the person could not tell what they had just pressed.
        <View style={styles.loadingRow}>
          <ActivityIndicator color={tone === 'real' ? C.bg : C.text} />
          <Text style={[styles.primaryText, tone === 'neutral' && { color: C.text }]}>{title}</Text>
        </View>
      ) : (
        <Text style={[styles.primaryText, tone === 'neutral' && { color: C.text }]}>{title}</Text>
      )}
    </Pressable>
  )
}

export function GhostButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.ghost, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.ghostText}>{title}</Text>
    </Pressable>
  )
}

export function SectionLabel({ children, right }: { children: string; right?: string }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionText}>{children}</Text>
      {right ? <Text style={styles.sectionRight}>{right}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  ghost: { alignItems: 'center', paddingVertical: S.md },
  ghostText: { color: C.muted, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  loadingRow: { alignItems: 'center', flexDirection: 'row', gap: S.sm, justifyContent: 'center' },
  primary: {
    alignItems: 'center',
    backgroundColor: C.real,
    borderRadius: R.md,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: S.lg,
  },
  primaryNeutral: { backgroundColor: C.surfaceAlt, borderColor: C.borderStrong, borderWidth: 1 },
  primaryText: { color: C.bg, fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  section: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: S.md },
  sectionRight: { color: C.faint, fontSize: 10, letterSpacing: 0.2 },
  sectionText: { color: C.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1.6 },
})
