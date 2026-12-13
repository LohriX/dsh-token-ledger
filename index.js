// dsh-token-ledger —— 宿主半边：token_ledger 工具 + /token-ledger/api 路由
import { buildReport, fmtDuration, renderTable } from './lib/ledger.js'

export const name = 'token-ledger'
export const inject = ['tools', 'webServer']

function sendJson(res, code, data) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(data))
}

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

export function apply(ctx) {
  ctx.tools.register({
    name: 'token_ledger',
    description: '查询本机 DSH 会话的 token 消耗与费用估算（deepseek-flash 官方价，含高峰/空闲）。默认只返回汇总和按会话 Top 5，省 token；传 detail=true 才有逐轮表格。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        days: { type: 'integer', description: '最近几天（含今天），默认 1' },
        all: { type: 'boolean', description: '统计全部历史' },
        session: { type: 'string', description: '只保留会话 id 包含该关键字的记录' },
        detail: { type: 'boolean', description: 'true 时返回逐轮明细表格（更费 token），默认 false' },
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
      const limit = args?.limit && args.limit > 0 ? args.limit : 40
      const summary = `共 ${report.rows.length} 轮；总耗时 ${report.totals.durationText}，平均每步 ${report.totals.avgStepText}；输出 ${report.totals.output}，未缓存输入 ${report.totals.uncached}，缓存读 ${report.totals.cacheRead}，约 ¥${report.totals.cost}`
      let message
      if (args?.detail === true) {
        message = `${summary}\n\n${renderTable(report.rows.slice(-limit), report.totals)}`
      } else {
        const top = report.bySession.slice(0, 5).map((s) =>
          `  ${s.title || s.session}  ${s.turns} 轮  输出 ${s.output}  未缓存 ${s.uncached}  约 ¥${s.cost.toFixed(4)}`)
        message = `${summary}\n\n按会话 Top ${top.length}：\n${top.join('\n')}\n（要逐轮明细，传 detail=true）`
      }
      return { message, turns: report.rows.length, cost: report.totals.cost }
    },
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/token-ledger',
    // DSH >= 0.2.3 gates this route at the host admission layer.
    auth: 'required',
    handler: async (req, res) => {
      try {
        const base = `http://${String(req.headers?.host || '127.0.0.1')}`
        const url = new URL(String(req.url || '/'), base)
        if (url.pathname !== '/token-ledger/api') {
          sendJson(res, 404, { ok: false, message: 'not found' })
          return
        }
        const rawDays = Number(url.searchParams.get('days') || 1)
        const report = await buildReport({
          days: Number.isFinite(rawDays) && rawDays > 0 ? rawDays : 1,
          all: url.searchParams.get('all') === '1',
          session: url.searchParams.get('session') || '',
        })
        sendJson(res, 200, {
          ok: true,
          range: report.range,
          totals: report.totals,
          bySession: report.bySession,
          daily: report.daily,
          rows: report.rows,
        })
      } catch (error) {
        sendJson(res, 500, { ok: false, message: String(error?.message || error) })
      }
    },
  }), 'token-ledger: /token-ledger/api')
}
