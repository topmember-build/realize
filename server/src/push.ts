import type { Env } from './env'

interface ExpoMessage {
  to: string
  title: string
  body: string
  data?: Record<string, unknown>
  sound?: 'default'
}

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send'

/** Batched Expo push. Failures are logged, never thrown into the cron loop. */
export async function sendPush(
  env: Env,
  tokens: string[],
  message: { title: string; body: string; data?: Record<string, unknown> },
): Promise<void> {
  const valid = tokens.filter((token) => token.startsWith('ExponentPushToken') || token.startsWith('ExpoPushToken'))
  if (!valid.length) return

  const url = env.EXPO_PUSH_URL || EXPO_PUSH
  for (let i = 0; i < valid.length; i += 100) {
    const batch: ExpoMessage[] = valid.slice(i, i + 100).map((to) => ({
      to,
      title: message.title,
      body: message.body,
      data: message.data,
      sound: 'default',
    }))
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(batch),
      })
      if (!response.ok) {
        console.warn('push failed', response.status, await response.text())
      }
    } catch (error) {
      console.warn('push failed', error)
    }
  }
}
