// 官方账单校准：只读 DSH 已登录的 DeepSeek 账号，查询平台用量页同一套接口。
// 平台账单包含会话标题、时间线报告、联网搜索等不写入 assistant/message 的辅助调用；
// 本地逐轮明细继续保留用于按轮/按会话归因，两者分开展示，不混为一个口径。
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { dshHome } from './ledger.js'

const ORIGIN = 'https://platform.deepseek.com'
const TZ_SEC = 8 * 3600
const HOUR_MS = 3600 * 1000
const CACHE_TTL_MS = 15000
const cache = new Map()

/** 从 DSH 凭据文件里取出 deepseek-account-platform/default 的 token；只看这一个记录，绝不读 refs 里的 API Key。 */
export function parseAccountToken(yaml) {
  if (typeof yaml !== 'string') return null
  const lines = yaml.split(/\r?\n/)
  let inRecord = false
  let inPayload = false
  for (const line of lines) {
    if (/^\s{2}deepseek-account-platform\/default:\s*$/.test(line)) { inRecord = true; inPayload = false; continue }
    if (!inRecord) continue
    if (/^\s{0,2}\S/.test(line)) break // 下一条顶层/同级记录
    if (/^\s{4}payload:\s*$/.test(line)) { inPayload = true; continue }
    if (!inPayload) continue
    const match = /^\s+token:\s*(.+?)\s*$/.exec(line)
    if (match) {
      const value = match[1].replace(/^(['"])(.*)\1$/, '$2').trim()
      return value || null
    }
  }
  return null
}

export async function readAccountToken(home = dshHome()) {
  try {
    return parseAccountToken(await readFile(join(home, '.credentials.yaml'), 'utf8'))
  } catch {
    return null
  }
}

function beijingNow(ms = Date.now()) {
  return new Date(ms + TZ_SEC * 1000).toISOString().slice(0, 19).replace('T', ' ')
}

function fail(reason, message) {
  return { ok: false, reason, message }
}

function apiError(label, json) {
  if (json && json.code === 0 && json.data && json.data.biz_code === 0) return null
  const code = json && json.code
  const biz = json && json.data ? json.data.biz_code : undefined
  const msg = (json && (json.msg || (json.data && (json.data.biz_msg || (json.data.biz_toast && json.data.biz_toast.content))))) || ''
  return `${label}接口返回 code=${code ?? '?'}${biz !== undefined ? `, biz_code=${biz}` : ''}${msg ? `：${String(msg).slice(0, 120)}` : ''}`
}

/** 把官方 amount + cost 两个响应合成一个总额；只做解析，不发请求，方便单测。 */
export function summarizeOfficialUsage(amountJson, costJson) {
  const amountErr = apiError('用量', amountJson)
  if (amountErr) throw new Error(amountErr)
  const costErr = apiError('费用', costJson)
  if (costErr) throw new Error(costErr)
  const amount = amountJson.data.biz_data
  const cost = costJson.data.biz_data
  const tokens = { requests: 0, output: 0, cacheRead: 0, uncached: 0 }
  const models = new Set()
  const apiKeys = new Set()
  for (const series of amount.series || []) {
    if (series.model) models.add(series.model)
    if (series.api_key && series.api_key.name) apiKeys.add(series.api_key.name)
    for (const bucket of series.buckets || []) {
      const u = bucket.usage || {}
      tokens.requests += Number(u.REQUEST) || 0
      tokens.output += Number(u.RESPONSE_TOKEN) || 0
      tokens.cacheRead += Number(u.PROMPT_CACHE_HIT_TOKEN) || 0
      tokens.uncached += Number(u.PROMPT_CACHE_MISS_TOKEN) || 0
    }
  }
  const currencies = Array.isArray(cost.data) ? cost.data : []
  const cny = currencies.find((entry) => entry.currency === 'CNY')
  if (!cny) throw new Error('官方费用接口没有返回 CNY 账单')
  let costYuan = 0
  for (const series of cny.series || []) {
    for (const bucket of series.buckets || []) costYuan += Number(bucket.cost) || 0
  }
  return {
    ...tokens,
    cost: Number(costYuan.toFixed(8)),
    currency: 'CNY',
    models: [...models],
    apiKeys: [...apiKeys],
    start: amount.start,
    end: amount.end,
  }
}

/**
 * 查询官方平台用量。days / fromMs 与本地报告同范围。平台接口一次只接受
 * 「完整历史日期（可多天，自动按天聚合）」或「今天（按整点，end 向上取整）」，
 * 历史 + 今天混在一个请求里会返回 INVALID_PARAM，所以拆成两段再相加。
 */
export async function fetchOfficialUsage({
  days = 1,
  fromMs,
  now = Date.now(),
  token,
  home = dshHome(),
  fetchImpl = globalThis.fetch,
  cache: useCache = true,
  timeoutMs = 15000,
} = {}) {
  const localMidnight = Math.floor((now + TZ_SEC * 1000) / 86400000) * 86400000 - TZ_SEC * 1000
  const localMidnightMs = localMidnight
  const requestedStart = Number.isFinite(fromMs) ? fromMs : localMidnightMs - (Math.max(1, days) - 1) * 86400000
  const startDay = Math.floor((requestedStart + TZ_SEC * 1000) / 86400000) * 86400000 - TZ_SEC * 1000
  const segments = []
  if (startDay < localMidnightMs) {
    segments.push({ start: startDay / 1000, end: localMidnightMs / 1000 })
  }
  const startOfTodayHour = Math.max(localMidnightMs, Math.floor(requestedStart / 3600000) * 3600000)
  const endSec = Math.ceil(now / HOUR_MS) * 3600
  segments.push({ start: startOfTodayHour / 1000, end: endSec })
  const cacheKey = segments.map((s) => `${s.start}-${s.end}`).join('|')
  if (useCache) {
    const hit = cache.get(cacheKey)
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value
  }
  let grant = token
  if (grant === undefined) grant = await readAccountToken(home)
  if (!grant) return fail('not-signed-in', '未找到 DSH 的 DeepSeek 账号登录凭据（仅支持 deepseek-account 登录方式）')
  if (typeof fetchImpl !== 'function') return fail('network', '当前 Node 环境没有 fetch')
  const headers = {
    'x-dsh-auth-token': grant,
    'x-client-platform': 'desktop-win',
    'x-client-version': '0.2.3',
    'x-client-bundle-id': '',
    'x-client-locale': 'zh_CN',
    'x-client-timezone-offset': String(TZ_SEC),
    accept: 'application/json',
  }
  const fetchSegment = async ({ start, end }) => {
    const query = `start=${start}&end=${end}&tz=${TZ_SEC}`
    const signal = AbortSignal.timeout(timeoutMs)
    const [amountRes, costRes] = await Promise.all([
      fetchImpl(`${ORIGIN}/api/v0/usage/by_api_key/amount?${query}`, { headers, signal }),
      fetchImpl(`${ORIGIN}/api/v0/usage/by_api_key/cost?${query}`, { headers, signal }),
    ])
    if (amountRes.status === 401 || costRes.status === 401 || amountRes.status === 403 || costRes.status === 403) {
      return fail('unauthorized', `DeepSeek 平台拒绝了账户凭据（HTTP ${amountRes.status}/${costRes.status}），请在 DSH 里重新登录账号`)
    }
    if (!amountRes.ok || !costRes.ok) return fail('http', `官方用量接口请求失败（HTTP ${amountRes.status}/${costRes.status}）`)
    const [amountJson, costJson] = await Promise.all([amountRes.json(), costRes.json()])
    try {
      return { ok: true, value: summarizeOfficialUsage(amountJson, costJson) }
    } catch (error) {
      return fail('api', String((error && error.message) || error))
    }
  }
  try {
    const parts = await Promise.all(segments.map(fetchSegment))
    const failed = parts.find((part) => !part.ok)
    if (failed) return failed
    const values = parts.map((part) => part.value)
    const models = new Set()
    const apiKeys = new Set()
    const merged = { requests: 0, output: 0, cacheRead: 0, uncached: 0, cost: 0 }
    for (const part of values) {
      merged.requests += part.requests
      merged.output += part.output
      merged.cacheRead += part.cacheRead
      merged.uncached += part.uncached
      merged.cost += part.cost
      for (const model of part.models) models.add(model)
      for (const key of part.apiKeys) apiKeys.add(key)
    }
    const value = {
      ok: true,
      ...merged,
      cost: Number(merged.cost.toFixed(8)),
      currency: 'CNY',
      models: [...models],
      apiKeys: [...apiKeys],
      start: values[0].start,
      end: values[values.length - 1].end,
      fetchedAt: now,
      fetchedAtText: beijingNow(now),
    }
    if (useCache) cache.set(cacheKey, { at: Date.now(), value })
    return value
  } catch (error) {
    const detail = error && error.name === 'TimeoutError' ? '请求超时' : String((error && error.message) || error)
    return fail('network', `无法读取官方账单：${detail.slice(0, 160)}`)
  }
}

/** 给报告附上官方口径与差额；本地 cost 保留不动，供逐轮/会话明细使用。 */
export function attachOfficial(report, official) {
  if (!official || !official.ok) return official || null
  const localCost = Number(report.totals.cost.toFixed(4))
  return { ...official, localCost, diff: Number((official.cost - localCost).toFixed(4)) }
}
