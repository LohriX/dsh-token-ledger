// Token 明细：读取本机会话日志，按轮聚合 token 与费用
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import zlib from 'node:zlib'

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

// deepseek-flash 官方价（元 / 百万 token）
const PEAK = { hit: 0.04, miss: 2.0, out: 8.0 }
const OFFPEAK = { hit: 0.02, miss: 1.0, out: 4.0 }

export function dshHome() {
  return process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh')
}

async function walk(dir, out = []) {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    const p = join(dir, e.name)
    if (e.isDirectory()) await walk(p, out)
    else if (/^session\.v\d+\.jsonl\.zstd$/.test(e.name)) out.push(p)
  }
  return out
}

function decompress(buf) {
  const offsets = []
  let i = buf.indexOf(MAGIC)
  while (i >= 0) {
    offsets.push(i)
    i = buf.indexOf(MAGIC, i + 1)
  }
  if (!offsets.length) return ''
  const parts = []
  let start = offsets[0]
  for (let k = 0; k < offsets.length; k += 1) {
    const end = k + 1 < offsets.length ? offsets[k + 1] : buf.length
    try {
      parts.push(zlib.zstdDecompressSync(buf.subarray(start, end)))
      start = end
    } catch {
      // 帧头里的魔数可能是数据里的巧合：扩大范围重试
    }
  }
  return Buffer.concat(parts).toString('utf8')
}

function usageOf(data) {
  const u = data && typeof data === 'object' ? data.usage : null
  if (!u || typeof u !== 'object') return null
  const input = Number(u.inputTokens) || 0
  const cache = Number(u.cacheReadTokens) || 0
  return {
    input,
    cache,
    // DSH 的 usage.inputTokens 已经是未缓存输入（tokenUsage 投影直接映射为 uncachedInputTokens），
    // cacheReadTokens 是另外单列的缓存命中，不能再从 inputTokens 里减。
    uncached: input,
    output: Number(u.outputTokens) || 0,
    cacheWrite: Number(u.cacheWriteTokens) || 0,
  }
}

function isPeak(ms) {
  // 官方高峰时段按北京时间（UTC+8）判定，不依赖本机时区。
  const d = new Date(ms + 8 * 3600 * 1000)
  const day = d.getUTCDay()
  if (day === 0 || day === 6) return false
  const h = d.getUTCHours()
  return (h >= 9 && h < 12) || (h >= 14 && h < 18)
}

export function costOf(row) {
  const p = isPeak(row.time) ? PEAK : OFFPEAK
  return (row.cacheRead * p.hit + row.uncached * p.miss + row.output * p.out) / 1_000_000
}

function shortName(name, width = 34) {
  return name.length <= width ? name : name.slice(0, width - 1) + '…'
}

export function fmtTime(ms) {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// 一轮的墙钟耗时：turn/start 到 turn/end（进行中的回合用最后一个事件时间）。
export function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)}s`
  const m = Math.floor(s / 60)
  const rest = Math.round(s - m * 60)
  if (m < 60) return `${m}m${String(rest).padStart(2, '0')}s`
  const h = Math.floor(m / 60)
  return `${h}h${String(m % 60).padStart(2, '0')}m`
}

// 会话标题：DSH 把每个会话的投影缓存在 storages/session_projcache/sessions/<id>.json，
// 用户可见的名字在 record.rows.title.val；没有标题的老会话返回空，由调用方回退成 id。
export async function loadTitles() {
  const dir = join(dshHome(), 'storages', 'session_projcache', 'sessions')
  const map = new Map()
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return map
  }
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.json')) continue
    try {
      const rec = JSON.parse(await readFile(join(dir, e.name), 'utf8'))?.record
      const title = rec?.rows?.title?.val
      if (typeof title !== 'string' || !title.trim()) continue
      const clean = title.trim()
      map.set(e.name.slice(0, -'.json'.length), clean)
      const agentId = rec?.rows?.agentTeam?.val?.id
      if (typeof agentId === 'string' && agentId) map.set(agentId, clean)
    } catch {
      // 缓存文件损坏就跳过，缺标题只是显示回退成 id
    }
  }
  return map
}

export async function loadRows({ lo, hi, session = '', titles = new Map() } = {}) {
  const logs = await walk(join(dshHome(), 'sessions'))
  const rows = []
  for (const path of logs) {
    let text
    try {
      text = decompress(await readFile(path))
    } catch {
      continue
    }
    if (!text) continue
    let sid = ''
    const turns = new Map()
    let current = null
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue
      let ev
      try {
        ev = JSON.parse(line)
      } catch {
        continue
      }
      if (ev.type === 'session' && ev.id) { sid = ev.id; continue }
      const data = ev.data || {}
      if (ev.type === 'turn/start') {
        if (data.turn == null) continue
        current = data.turn
        if (!turns.has(current)) {
          turns.set(current, { turn: current, time: ev.time, start: ev.time, end: null, last: ev.time, output: 0, uncached: 0, cacheRead: 0, steps: 0, cost: 0 })
        }
        continue
      }
      if (ev.type === 'turn/end') {
        const turn = data.turn != null ? data.turn : current
        const row = turn == null ? null : turns.get(turn)
        if (row) row.end = ev.time
        continue
      }
      if (ev.type === 'assistant/message') {
        const u = usageOf(data)
        if (!u) continue
        const turn = data.turn != null ? data.turn : current
        if (turn == null) continue
        if (!turns.has(turn)) {
          turns.set(turn, { turn, time: ev.time, start: ev.time, end: null, last: ev.time, output: 0, uncached: 0, cacheRead: 0, steps: 0, cost: 0 })
        }
        const row = turns.get(turn)
        row.output += u.output
        row.uncached += u.uncached
        row.cacheRead += u.cache
        row.steps += 1
        // 官方按每次请求的实际时间计费；跨高峰/空闲边界的回合要逐条消息累加费用。
        row.cost += costOf({ time: ev.time, cacheRead: u.cache, uncached: u.uncached, output: u.output })
      }
      // 任何属于当前回合的事件都推进"最后活动时间"，用于没有 turn/end 的进行中回合。
      if (current != null && Number.isFinite(ev.time)) {
        const row = turns.get(current)
        if (row) row.last = Math.max(row.last || 0, ev.time)
      }
    }
    for (const row of turns.values()) {
      if (!row.time) continue
      if (row.output === 0 && row.uncached === 0 && row.cacheRead === 0) continue
      if (lo != null && row.time < lo) continue
      if (hi != null && row.time > hi) continue
      const sessionId = sid || path.split(/[\\/]/).slice(-2)[0]
      const title = titles.get(sessionId) || ''
      if (session) {
        const q = session.toLowerCase()
        const hit = sessionId.toLowerCase().includes(q) || title.toLowerCase().includes(q)
        if (!hit) continue
      }
      const durationMs = Math.max(0, (row.end != null ? row.end : row.last || row.start || row.time) - (row.start || row.time))
      rows.push({
        time: row.time,
        timeText: fmtTime(row.time),
        session: sessionId,
        title,
        turn: row.turn,
        steps: row.steps,
        durationMs,
        durationText: fmtDuration(durationMs),
        output: row.output,
        uncached: row.uncached,
        cacheRead: row.cacheRead,
        cost: Number((row.cost ?? costOf(row)).toFixed(6)),
        peak: isPeak(row.time),
      })
    }
  }
  rows.sort((a, b) => a.time - b.time)
  return rows
}

export function groupDaily(rows) {
  const map = new Map()
  for (const r of rows) {
    const d = new Date(r.time)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const s = map.get(key) || (map.set(key, { day: key, turns: 0, output: 0, uncached: 0, cacheRead: 0, cost: 0 }), map.get(key))
    s.turns += 1
    s.output += r.output
    s.uncached += r.uncached
    s.cacheRead += r.cacheRead
    s.cost += r.cost
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day))
}

const CACHE_TTL_MS = 30000
const cache = new Map()

export async function buildReport({ days = 1, all = false, session = '' } = {}) {
  const key = `${days}|${all}|${session}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value
  const now = Date.now()
  let lo
  if (all) lo = 0
  else if (days && days > 1) {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    lo = d.getTime() - (days - 1) * 86400000
  } else {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    lo = d.getTime()
  }
  const titles = await loadTitles()
  const rows = await loadRows({ lo, hi: now, session, titles })
  const totals = rows.reduce((acc, r) => {
    acc.output += r.output
    acc.uncached += r.uncached
    acc.cacheRead += r.cacheRead
    acc.cost += r.cost
    acc.durationMs += r.durationMs
    acc.steps += r.steps
    return acc
  }, { output: 0, uncached: 0, cacheRead: 0, cost: 0, durationMs: 0, steps: 0 })
  totals.avgStepMs = totals.steps > 0 ? totals.durationMs / totals.steps : 0
  totals.durationText = fmtDuration(totals.durationMs)
  totals.avgStepText = fmtDuration(totals.avgStepMs)
  const bySession = {}
  for (const r of rows) {
    const s = bySession[r.session] || (bySession[r.session] = { session: r.session, title: r.title || '', turns: 0, output: 0, uncached: 0, cacheRead: 0, cost: 0 })
    if (!s.title && r.title) s.title = r.title
    s.turns += 1
    s.output += r.output
    s.uncached += r.uncached
    s.cacheRead += r.cacheRead
    s.cost += r.cost
  }
  totals.cost = Number(totals.cost.toFixed(4))
  const result = {
    rows,
    totals,
    bySession: Object.values(bySession).sort((a, b) => (b.output + b.uncached) - (a.output + a.uncached)),
    daily: groupDaily(rows),
    range: { from: lo, to: now, days: all ? 'all' : days },
  }
  cache.set(key, { at: Date.now(), value: result })
  return result
}

export function renderTable(rows, totals) {
  const head = ['时间', '会话', '轮', '步', '耗时', '输出', '未缓存', '缓存读', '约(元)']
  const lines = [head.join('\t')]
  for (const r of rows) {
    lines.push([r.timeText, shortName(r.title || r.session, 40), r.turn, r.steps, r.durationText, r.output, r.uncached, r.cacheRead, r.cost.toFixed(4)].join('\t'))
  }
  lines.push(['合计', '', '', '', totals.durationText, totals.output, totals.uncached, totals.cacheRead, totals.cost.toFixed(4)].join('\t'))
  return lines.join('\n')
}
