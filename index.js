// dsh-token-ledger —— 宿主半边：token_ledger 工具 + /token-ledger/api 路由
import { buildReport, renderTable } from './lib/ledger.js'
import { jsonRoute, sendJson, urlOf } from './lib/kit.js'
import { attachOfficial, fetchOfficialUsage } from './lib/official.js'

export const name = 'token-ledger'
export const inject = ['tools', 'webServer']

const RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    message: { type: 'string' },
    turns: { type: 'integer' },
    cost: { type: 'number' },
  },
  required: ['message', 'turns', 'cost'],
}

async function officialForReport(report, { days, all, session }) {
  if (session) {
    return { ok: false, reason: 'filtered', message: '按会话筛选时只显示本机逐轮明细，不对比账号官方账单' }
  }
  try {
    const fromMs = all ? (report.rows[0]?.time ?? report.range.to) : report.range.from
    const raw = await fetchOfficialUsage({ days, fromMs })
    return attachOfficial(report, raw)
  } catch (error) {
    return { ok: false, reason: 'internal', message: String((error && error.message) || error) }
  }
}

function officialLine(official) {
  if (official && official.ok) {
    const sign = official.diff >= 0 ? '+' : '−'
    const gap = Math.abs(official.diff) >= 0.005
      ? `（差额来自会话标题、时间线报告、联网搜索等未写入 assistant/message 的调用）`
      : ''
    return `官方账单：¥${official.cost.toFixed(4)}（CNY，平台截至 ${official.fetchedAtText}，${official.requests} 次请求；官方 − 本机明细 = ${sign}¥${Math.abs(official.diff).toFixed(4)}）${gap}`
  }
  return official && official.message ? `官方账单未取到：${official.message}` : ''
}

export function apply(ctx) {
  ctx.tools.register({
    name: 'token_ledger',
    description: '查询用量：已登录 DeepSeek 账号时优先给出与平台一致的官方账单金额，同时给出本机逐轮 token 与费用估算（deepseek-flash，含高峰/空闲），并说明两者差额。默认只返回汇总和按会话 Top 5，省 token；传 detail=true 才有逐轮表格。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        days: { type: 'integer', description: '最近几天（含今天），默认 1' },
        all: { type: 'boolean', description: '统计全部历史' },
        session: { type: 'string', description: '只保留会话 id 包含该关键字的记录' },
        detail: { type: 'boolean', description: 'true 时返回逐轮明细表（更费 token），默认 false' },
        limit: { type: 'integer', description: 'detail=true 时最多列出多少轮，默认 40' },
      },
    },
    timeoutMs: 60000,
    isConcurrencySafe: () => true,
    output: {
      schema: RESULT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: value.message }],
    },
    async execute(args) {
      const report = await buildReport({
        days: args?.days && args.days > 0 ? args.days : 1,
        all: args?.all === true,
        session: typeof args?.session === 'string' ? args.session : '',
      })
      const query = {
        days: args?.days && args.days > 0 ? args.days : 1,
        all: args?.all === true,
        session: typeof args?.session === 'string' ? args.session : '',
      }
      const official = await officialForReport(report, query)
      const bill = officialLine(official)
      const limit = args?.limit && args.limit > 0 ? args.limit : 40
      const summary = `${bill ? `${bill}\n` : ''}本机逐轮明细：共 ${report.rows.length} 轮；总耗时 ${report.totals.durationText}，平均每步 ${report.totals.avgStepText}；输出 ${report.totals.output}，未缓存输入 ${report.totals.uncached}，缓存读 ${report.totals.cacheRead}，约 ¥${report.totals.cost}`
      let message
      if (args?.detail === true) {
        message = `${summary}\n\n${renderTable(report.rows.slice(-limit), report.totals)}`
      } else {
        const top = report.bySession.slice(0, 5).map((s) =>
          `  ${s.title || s.session}  ${s.turns} 轮  输出 ${s.output}  未缓存 ${s.uncached}  约 ¥${s.cost.toFixed(4)}`)
        message = `${summary}\n\n按会话 Top ${top.length}：\n${top.join('\n')}\n（要逐轮明细，传 detail=true）`
      }
      return { message, turns: report.rows.length, cost: official && official.ok ? official.cost : report.totals.cost }
    },
  })

  jsonRoute(ctx, 'token-ledger: /token-ledger/api', {
    path: '/token-ledger',
    handler: async (req, res) => {
      const url = urlOf(req)
      if (url.pathname !== '/token-ledger/api') return sendJson(res, 404, { ok: false, message: 'not found' })
      const rawDays = Number(url.searchParams.get('days') || 1)
      const days = Number.isFinite(rawDays) && rawDays > 0 ? rawDays : 1
      const all = url.searchParams.get('all') === '1'
      const session = url.searchParams.get('session') || ''
      const report = await buildReport({
        days,
        all,
        session,
      })
      const official = await officialForReport(report, { days, all, session })
      // summary=1 只给汇总（totals/bySession），不带逐轮 rows：面板轮询省流量。
      const summary = url.searchParams.get('summary') === '1'
      sendJson(res, 200, {
        ok: true,
        range: report.range,
        totals: report.totals,
        bySession: report.bySession,
        daily: report.daily,
        official,
        rows: summary ? [] : report.rows,
      })
    },
  })
}
