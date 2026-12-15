import type { AlertRule } from '../../lib/realize/types'
import type { Env } from './env'

const LEGACY_WATCHES_KEY = 'watches:v1'
const RULE_PREFIX = 'rule:'
const MAX_RULES = 2000
const pushKey = (wallet: string) => `push:${wallet}`
const ruleKey = (id: string) => `${RULE_PREFIX}${id}`

const byCreatedAt = (a: AlertRule, b: AlertRule) => a.createdAt.localeCompare(b.createdAt)

async function legacyWatches(env: Env): Promise<AlertRule[]> {
  if (!env.WATCH) return []
  const rules = await env.WATCH.get<AlertRule[]>(LEGACY_WATCHES_KEY, 'json')
  return Array.isArray(rules) ? rules : []
}

async function listRuleKeys(env: Env): Promise<string[]> {
  const kv = env.WATCH
  if (!kv?.list) return []
  const names: string[] = []
  let cursor: string | undefined
  do {
    const page = await kv.list({ prefix: RULE_PREFIX, cursor, limit: 1000 })
    for (const key of page.keys) names.push(key.name)
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return names
}

/**
 * Rules live under one KV key each, so the watcher writing `lastFiredAt` cannot
 * overwrite a plan being armed at the same moment. Deployments before this
 * layout may still have rules in `watches:v1`; copy them across on first read.
 * Hosts without KV list/delete keep the legacy single-key behaviour.
 */
export async function listWatches(env: Env): Promise<AlertRule[]> {
  const kv = env.WATCH
  if (!kv) return []

  const rules = new Map<string, AlertRule>()
  const legacy = await legacyWatches(env)

  if (!kv.list) {
    for (const rule of legacy) if (rule?.id) rules.set(rule.id, rule)
    return [...rules.values()].sort(byCreatedAt)
  }

  const keys = await listRuleKeys(env)
  const stored = await Promise.all(keys.map((key) => kv.get<AlertRule>(key, 'json')))
  for (const rule of stored) if (rule?.id) rules.set(rule.id, rule)

  if (legacy.length) {
    const missing = legacy.filter((rule) => rule?.id && !rules.has(rule.id))
    for (const rule of missing) rules.set(rule.id, rule)
    if (missing.length) await Promise.all(missing.map((rule) => saveWatch(env, rule)))
    if (kv.delete) {
      await kv.delete(LEGACY_WATCHES_KEY).catch((error) => console.warn('legacy watches cleanup failed', error))
    }
  }

  return [...rules.values()].sort(byCreatedAt)
}

export async function saveWatch(env: Env, rule: AlertRule): Promise<void> {
  if (!env.WATCH) return
  if (!env.WATCH.list) {
    const rules = await legacyWatches(env)
    const next = rules.filter((item) => item.id !== rule.id)
    next.push(rule)
    await env.WATCH.put(LEGACY_WATCHES_KEY, JSON.stringify(next.slice(-MAX_RULES)))
    return
  }
  // armedSignature is not verified by the server and is never returned to the
  // app, so there is no reason to persist it.
  const stored: AlertRule = { ...rule }
  delete stored.armedSignature
  await env.WATCH.put(ruleKey(rule.id), JSON.stringify(stored))
}

export async function addWatch(env: Env, rule: AlertRule): Promise<AlertRule> {
  const rules = await listWatches(env)
  if (env.WATCH?.list && env.WATCH.delete && rules.length >= MAX_RULES) {
    const drop = rules.slice(0, rules.length - MAX_RULES + 1)
    await Promise.all(drop.map((item) => env.WATCH!.delete!(ruleKey(item.id))))
  }
  await saveWatch(env, rule)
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
  // Cloudflare KV rejects an expirationTtl below its 60 second floor, and a
  // failed cache write must never fail the response it was caching.
  try {
    await env.WATCH.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSeconds) })
  } catch (error) {
    console.warn(`cache write failed for ${key}`, error)
  }
}
