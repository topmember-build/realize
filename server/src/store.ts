import type { AlertRule } from '../../lib/realize/types'
import type { Env } from './env'

const WATCHES_KEY = 'watches:v1'
const pushKey = (wallet: string) => `push:${wallet}`

export async function listWatches(env: Env): Promise<AlertRule[]> {
  if (!env.WATCH) return []
  return (await env.WATCH.get<AlertRule[]>(WATCHES_KEY, 'json')) ?? []
}

export async function saveWatches(env: Env, rules: AlertRule[]): Promise<void> {
  if (!env.WATCH) return
  await env.WATCH.put(WATCHES_KEY, JSON.stringify(rules.slice(0, 2000)))
}

export async function addWatch(env: Env, rule: AlertRule): Promise<AlertRule> {
  const rules = await listWatches(env)
  rules.push(rule)
  await saveWatches(env, rules)
  return rule
}

export async function listPushTokens(env: Env, wallet: string): Promise<string[]> {
  if (!env.WATCH) return []
  return (await env.WATCH.get<string[]>(pushKey(wallet), 'json')) ?? []
}

export async function addPushToken(env: Env, wallet: string, token: string): Promise<void> {
  if (!env.WATCH) return
  const tokens = await listPushTokens(env, wallet)
  if (!tokens.includes(token)) tokens.push(token)
  await env.WATCH.put(pushKey(wallet), JSON.stringify(tokens.slice(-10)))
}

export async function getCached<T>(env: Env, key: string): Promise<T | undefined> {
  if (!env.WATCH) return undefined
  return (await env.WATCH.get<T>(key, 'json')) ?? undefined
}

export async function putCached(env: Env, key: string, value: unknown, ttlSeconds: number): Promise<void> {
  if (!env.WATCH) return
  // Cloudflare KV rejects an expirationTtl below 60 seconds outright, and a
  // failed cache write must never fail the response it was caching.
  try {
    await env.WATCH.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSeconds) })
  } catch (error) {
    console.warn(`cache write failed for ${key}`, error)
  }
}
