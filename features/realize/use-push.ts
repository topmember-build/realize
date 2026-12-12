import { useEffect } from 'react'
import { Platform } from 'react-native'
import { useRouter } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { registerPushToken } from '@/lib/realize/api'

/**
 * Push is best-effort by design.
 *
 * Android needs Firebase credentials (`google-services.json`) for Expo push to
 * hand out a token. Without them everything else still works: the app saves the
 * plan locally and the token screen says so. We never block the UI on this.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export function usePushRegistration(wallet?: string) {
  const router = useRouter()

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const mint = response.notification.request.content.data?.mint
      if (typeof mint === 'string') router.push(`/token/${mint}`)
    })
    return () => subscription.remove()
  }, [router])

  useEffect(() => {
    if (!wallet) return
    let cancelled = false

    void (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('exits', {
            name: 'Exit alerts',
            importance: Notifications.AndroidImportance.HIGH,
            lightColor: '#5EEAD4',
          })
        }

        const current = await Notifications.getPermissionsAsync()
        const status = current.granted ? 'granted' : (await Notifications.requestPermissionsAsync()).status
        if (status !== 'granted' || cancelled) return

        const { data } = await Notifications.getExpoPushTokenAsync()
        if (!cancelled) await registerPushToken(wallet, data)
      } catch (error) {
        // No FCM project, emulator without Play services, proxy offline: all fine.
        console.warn('push registration skipped', error)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [wallet])
}
