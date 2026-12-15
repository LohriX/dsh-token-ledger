window.__ModuleLoader__.load({
  id: 'dsh-token-ledger',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React

    const CSS = `
[data-tl-page]{display:flex;flex-direction:column;gap:12px;padding:2px 2px 12px;max-width:980px}
[data-tl-root]{display:flex;flex-direction:column;gap:12px}
[data-tl-top]{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
[data-tl-title]{font-size:14px;font-weight:600}
[data-tl-sel],[data-tl-in]{font-size:12.5px;padding:5px 8px;border-radius:8px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit}
[data-tl-btn]{font-size:12.5px;padding:5px 12px;border-radius:8px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;cursor:pointer}
[data-tl-btn]:disabled{opacity:.45;cursor:not-allowed}
[data-tl-btn][data-primary]{background:var(--dsh-accent,#4b6bfb);border-color:transparent;color:#fff}
[data-tl-btn][data-ghost]{border-color:transparent;opacity:.75;padding:5px 8px}
[data-tl-note]{font-size:12px;opacity:.65;line-height:1.7}
[data-tl-help]{font-size:12px;opacity:.7;line-height:1.7}
[data-tl-help]>summary{display:inline-flex;align-items:center;gap:5px;width:fit-content;padding:2px 0;list-style:none;cursor:pointer;user-select:none}
[data-tl-help]>summary::-webkit-details-marker{display:none}
[data-tl-help]>summary:before{content:'▸';font-size:10px;opacity:.8}
[data-tl-help][open]>summary:before{content:'▾'}
[data-tl-help]>summary:hover{color:var(--dsh-accent,#4b6bfb);opacity:1}
[data-tl-help-body]{display:flex;flex-direction:column;gap:3px;margin-top:4px;padding-left:12px;border-left:2px solid rgba(128,128,128,.2)}
[data-tl-help-body] [data-tl-note]{opacity:1}
[data-tl-cards]{display:flex;gap:10px;flex-wrap:wrap}
[data-tl-card]{border:1px solid rgba(128,128,128,.22);border-radius:10px;padding:8px 12px;min-width:120px}
[data-tl-card] b{display:block;font-size:16px;margin-top:2px}
[data-tl-hint]{font-size:11.5px;opacity:.5}
[data-tl-wrap]{overflow:auto;border:1px solid rgba(128,128,128,.22);border-radius:10px;max-height:72vh;overscroll-behavior:contain}
[data-tl-table]{width:100%;border-collapse:separate;border-spacing:0;font-size:12.5px;table-layout:fixed}
[data-tl-table] th,[data-tl-table] td{padding:5px 8px;border-bottom:1px solid rgba(128,128,128,.18);text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-tl-table] th:first-child,[data-tl-table] td:first-child{text-align:left}
[data-tl-table] td[data-s]{color:inherit}
[data-tl-table] thead th{position:sticky;top:0;z-index:3;background:var(--tl-bg,var(--dsh-surface,#fff));font-weight:600;border-bottom:1px solid rgba(128,128,128,.35)}
[data-tl-table] th:first-child,[data-tl-table] td:first-child{position:sticky;left:0;z-index:2;background:var(--tl-bg,var(--dsh-surface,#fff))}
[data-tl-table] thead th:first-child{z-index:4}
[data-tl-table] tbody tr:hover td{background:rgba(128,128,128,.08)}
[data-tl-table] tbody tr:hover td:first-child{background:var(--tl-bg,var(--dsh-surface,#fff))}
[data-tl-table] thead th{padding-right:12px}
[data-tl-grip]{position:absolute;top:0;right:0;width:8px;height:100%;cursor:col-resize;z-index:5}
[data-tl-grip]:hover{background:rgba(120,140,255,.45)}
[data-tl-grip]:after{content:'';position:absolute;left:3px;top:22%;height:56%;width:1px;background:rgba(128,128,128,.35)}
[data-tl-th]{position:relative}
[data-tl-chart]{border:1px solid rgba(128,128,128,.22);border-radius:10px;padding:10px 12px}
[data-tl-chart-title]{font-size:12.5px;font-weight:600;margin-bottom:8px}
[data-tl-bars]{display:flex;align-items:flex-end;gap:8px;height:110px}
[data-tl-bar-wrap]{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;gap:4px}
[data-tl-bar]{width:100%;background:var(--dsh-accent,#4b6bfb);border-radius:4px 4px 0 0;min-height:2px;opacity:.85}
[data-tl-bar-lbl]{font-size:10px;opacity:.6;white-space:nowrap}
[data-tl-bad]{color:#c05555}
[data-tl-modal]{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.5)}
[data-tl-modal-box]{width:min(1500px,97vw);max-height:92vh;display:flex;flex-direction:column;gap:10px;border-radius:14px;padding:14px 16px;box-shadow:0 24px 70px rgba(0,0,0,.4);border:1px solid rgba(128,128,128,.25)}
[data-tl-modal-head]{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
[data-tl-modal-title]{font-size:13.5px;font-weight:600;margin-right:auto}
[data-tl-modal-body]{overflow:auto;min-height:0;flex:1}
`

    const fmt = (n) => Number(n || 0).toLocaleString('zh-CN')

    // 列定义：key 用于取数，w 是默认宽度（px），min 是最小可拖宽度
    const COLS = [
      { key: 'timeText', label: '时间', align: 'left', w: 148, min: 90 },
      { key: 'session', label: '会话', align: 'left', w: 240, min: 100 },
      { key: 'turn', label: '轮', align: 'right', w: 52, min: 40 },
      { key: 'steps', label: '步', align: 'right', w: 52, min: 40 },
      { key: 'duration', label: '耗时', align: 'right', w: 84, min: 56 },
      { key: 'output', label: '输出', align: 'right', w: 96, min: 56 },
      { key: 'uncached', label: '未缓存', align: 'right', w: 104, min: 56 },
      { key: 'cacheRead', label: '缓存读', align: 'right', w: 108, min: 56 },
      { key: 'cost', label: '约(元)', align: 'right', w: 92, min: 56 },
    ]

    const STORE_KEY = 'dsh-token-ledger:col-widths'
    const LABEL_KEY = 'dsh-token-ledger:session-label'

    function loadWidths() {
      try {
        const raw = window.localStorage.getItem(STORE_KEY)
        if (!raw) return {}
        const obj = JSON.parse(raw)
        const out = {}
        for (let i = 0; i < COLS.length; i++) {
          const v = Number(obj[i])
          if (Number.isFinite(v) && v >= COLS[i].min) out[i] = Math.round(v)
        }
        return out
      } catch { return {} }
    }

    function cellValue(r, key, showName) {
      if (key === 'output' || key === 'uncached' || key === 'cacheRead') return fmt(r[key])
      if (key === 'cost') return Number(r.cost || 0).toFixed(4)
      if (key === 'turn') return r.turn
      if (key === 'steps') return r.steps
      if (key === 'duration') return r.durationText
      if (key === 'session') return showName ? (r.title || r.session) : r.session
      return r[key]
    }

    function sessionHint(r) {
      return r.title ? r.title + ' · ' + r.session : String(r.session)
    }

    function useThemeBg() {
      const [bg, setBg] = useState('#fff')
      useEffect(() => {
        const pick = () => {
          const body = getComputedStyle(document.body)
          let c = body.backgroundColor
          if (!c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)') c = getComputedStyle(document.documentElement).backgroundColor
          if (!c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)') c = '#ffffff'
          setBg(c)
        }
        pick()
        const mo = new MutationObserver(pick)
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
        return () => mo.disconnect()
      }, [])
      return bg
    }

    // 表格本体：拖列宽 + 横向滚动 + 首列吸附
    function LedgerTable({ rows, widths, setWidth, onCommit, bg, showName }) {
      const dragging = useRef(null)

      const startResize = (i) => (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        const th = e.currentTarget.closest('th')
        const startX = e.clientX
        const startW = th ? th.getBoundingClientRect().width : (widths[i] || COLS[i].w)
        dragging.current = i
        const move = (ev) => {
          const w = Math.max(COLS[i].min, Math.round(startW + (ev.clientX - startX)))
          setWidth(i, w)
        }
        const up = () => {
          dragging.current = null
          window.removeEventListener('mousemove', move)
          window.removeEventListener('mouseup', up)
          document.body.style.cursor = ''
          document.body.style.userSelect = ''
          if (onCommit) onCommit()
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', up)
        document.body.style.cursor = 'col-resize'
        document.body.style.userSelect = 'none'
      }

      const totalPx = COLS.reduce((sum, c, i) => sum + (widths[i] || c.w), 0)

      return h('div', { 'data-tl-wrap': '', style: { '--tl-bg': bg } },
        h('table', { 'data-tl-table': '', style: { width: '100%', minWidth: totalPx + 'px' } },
          h('colgroup', null, COLS.map((c, i) => h('col', { key: i, style: { width: (widths[i] || c.w) + 'px' } }))),
          h('thead', null, h('tr', null, COLS.map((c, i) => h('th', {
            key: i,
            'data-tl-th': '',
            'data-right': c.align === 'right' ? '' : undefined,
            title: c.label + '（拖动右边缘调宽度）',
            style: { textAlign: c.align },
          },
            c.label,
            h('span', { 'data-tl-grip': '', onMouseDown: startResize(i) }),
          )))),
          h('tbody', null, rows.slice().reverse().map((r, i) => h('tr', { key: i },
            COLS.map((c) => h('td', {
              key: c.key,
              'data-s': c.key === 'session' ? '' : undefined,
              title: c.key === 'session' ? sessionHint(r) : undefined,
              style: { textAlign: c.align },
            }, cellValue(r, c.key, showName))),
          ))),
        ))
    }

    function Panel() {
      const [days, setDays] = useState(1)
      const [all, setAll] = useState(false)
      const [session, setSession] = useState('')
      const [data, setData] = useState(null)
      const [frugal, setFrugal] = useState(null)
      const [err, setErr] = useState('')
      const [busy, setBusy] = useState(false)
      const [widths, setWidths] = useState(loadWidths)
      const widthsRef = useRef(widths)
      const [showName, setShowName] = useState(() => {
        try { return window.localStorage.getItem(LABEL_KEY) !== 'id' } catch { return true }
      })
      const [expanded, setExpanded] = useState(false)
      const bg = useThemeBg()

      useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') setExpanded(false) }
        if (expanded) window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [expanded])

      const setWidth = useCallback((i, w) => {
        setWidths((prev) => {
          const next = { ...prev, [i]: w }
          widthsRef.current = next
          return next
        })
      }, [])

      const commitWidths = useCallback(() => {
        try { window.localStorage.setItem(STORE_KEY, JSON.stringify(widthsRef.current)) } catch { /* ignore */ }
      }, [])

      const resetWidths = useCallback(() => {
        setWidths({})
        widthsRef.current = {}
        try { window.localStorage.removeItem(STORE_KEY) } catch { /* ignore */ }
      }, [])

      const load = useCallback(async () => {
        setBusy(true)
        setErr('')
        try {
          const q = new URLSearchParams()
          if (all) q.set('all', '1')
          else q.set('days', String(days))
          if (session.trim()) q.set('session', session.trim())
          const res = await fetch('/token-ledger/api?' + q.toString(), { credentials: 'same-origin' })
          const json = await res.json()
          if (!res.ok || !json.ok) throw new Error(json.message || ('HTTP ' + res.status))
          setData(json)
          fetch('/frugal/api', { credentials: 'same-origin' })
            .then((res2) => (res2.ok ? res2.json() : null))
            .then((j) => setFrugal(j && j.ok ? j : null))
            .catch(() => setFrugal(null))
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }, [days, all, session])

      useEffect(() => { load() }, [load])

      const rows = (data && data.rows) || []
      const totals = (data && data.totals) || { output: 0, uncached: 0, cacheRead: 0, cost: 0, durationText: '—', avgStepText: '—' }
      const official = (data && data.official) || null
      const officialOk = !!(official && official.ok)

      const changeLabel = useCallback((v) => {
        const name = v !== 'id'
        setShowName(name)
        try { window.localStorage.setItem(LABEL_KEY, name ? 'name' : 'id') } catch { /* ignore */ }
      }, [])

      const exportCsv = () => {
        const head = ['时间', '会话名', '会话ID', '轮次', '步数', '耗时', '输出token', '未缓存输入', '缓存读token', '估算元']
        const lines = [head.join(',')]
        for (const r of rows) {
          lines.push([r.timeText, '"' + String(r.title || '').replace(/"/g, '""') + '"', '"' + String(r.session).replace(/"/g, '""') + '"', r.turn, r.steps, r.durationText, r.output, r.uncached, r.cacheRead, r.cost].join(','))
        }
        const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'dsh-token-ledger.csv'
        a.click()
        URL.revokeObjectURL(a.href)
      }

      return h('div', { 'data-tl-page': '' },
        h('div', { 'data-tl-root': '', style: { '--tl-bg': bg } },
          h('div', { 'data-tl-top': '' },
            h('span', { 'data-tl-title': '' }, '用量明细'),
            h('span', { 'data-tl-hint': '' }, 'v0.5.1'),
            h('select', { 'data-tl-sel': '', value: all ? 'all' : String(days), disabled: busy,
              onChange: (e) => { const v = e.target.value; if (v === 'all') { setAll(true) } else { setAll(false); setDays(Number(v)) } } },
              h('option', { value: '1' }, '今天'),
              h('option', { value: '3' }, '最近 3 天'),
              h('option', { value: '7' }, '最近 7 天'),
              h('option', { value: '30' }, '最近 30 天'),
              h('option', { value: 'all' }, '全部')),
            h('input', { 'data-tl-in': '', placeholder: '过滤（会话名或 id 关键字）', value: session,
              onChange: (e) => setSession(e.target.value), style: { width: 180 } }),
            h('select', { 'data-tl-sel': '', value: showName ? 'name' : 'id', title: '会话列显示什么',
              onChange: (e) => changeLabel(e.target.value) },
              h('option', { value: 'name' }, '会话列：名字'),
              h('option', { value: 'id' }, '会话列：会话 ID')),
            h('button', { 'data-tl-btn': '', 'data-primary': '', disabled: busy, onClick: load }, busy ? '读取中…' : '刷新'),
            h('button', { 'data-tl-btn': '', disabled: busy || !rows.length, onClick: exportCsv }, '导出 CSV'),
            h('button', { 'data-tl-btn': '', disabled: !rows.length, onClick: () => setExpanded(true), title: '全屏宽表格' }, '展开'),
            h('button', { 'data-tl-btn': '', 'data-ghost': '', onClick: resetWidths, title: '恢复默认列宽' }, '重置列宽')),
          official && !official.ok
            ? h('div', { 'data-tl-note': '' }, '官方账单未取到：' + official.message + '。当前只显示本机逐轮明细估算。')
            : null,
          h('details', { 'data-tl-help': '' },
            h('summary', { 'data-tl-help-toggle': '' }, '说明与计价口径'),
            h('div', { 'data-tl-help-body': '' },
              h('div', { 'data-tl-note': '' },
                '本机逐轮明细按 deepseek-flash 官方价估算：高峰（工作日 9-12、14-18）缓存命中 0.04 / 未命中 2 / 输出 8 元每百万 token，空闲减半。'),
              officialOk
                ? h('div', { 'data-tl-note': '' },
                  '官方账单来自 DeepSeek 平台用量接口（只读本机 DSH 登录账号，不向页面返回凭据）。平台截至 ' + official.fetchedAtText + '，共 ' + fmt(official.requests) + ' 次请求。逐轮表格与柱状图只含已写入 assistant/message 的主会话调用，不含会话标题、时间线报告、联网搜索等辅助调用，因此本机明细正常会低于官方。')
                : null,
              h('div', { 'data-tl-note': '' },
                '耗时 = turn/start 到 turn/end 的墙钟时间（含模型与工具），进行中的回合按最后一个事件算。'),
              frugal && frugal.stats
                ? h('div', { 'data-tl-note': '' },
                  '节俭纪律：本次引擎运行折叠 ' + (frugal.stats.folds || 0) + ' 次、省下 ' + Number(frugal.stats.chars || 0).toLocaleString('zh-CN') + ' 字符（设置 → 节俭纪律）。')
                : null,
              h('div', { 'data-tl-hint': '' }, '拖动表头右边缘可调列宽；会话列可在「名字 / 会话 ID」之间切换；表格可横向滚动，时间列会吸附在左侧。'))),
          err ? h('div', { 'data-tl-bad': '' }, '读取失败：' + err) : null,
          h('div', { 'data-tl-cards': '' },
            h('div', { 'data-tl-card': '' }, '轮数', h('b', null, fmt(rows.length))),
            h('div', { 'data-tl-card': '' }, '输出 token', h('b', null, fmt(totals.output))),
            h('div', { 'data-tl-card': '' }, '平均每步', h('b', null, totals.avgStepText || '—')),
            h('div', { 'data-tl-card': '' }, '未缓存输入', h('b', null, fmt(totals.uncached))),
            h('div', { 'data-tl-card': '' }, '缓存读', h('b', null, fmt(totals.cacheRead))),
            officialOk
              ? h('div', { 'data-tl-card': '' }, '官方账单（元）', h('b', { title: '官方精确值 ¥' + Number(official.cost).toFixed(4) + ' · ' + official.models.join('/') }, '¥ ' + Number(official.cost || 0).toFixed(2)))
              : null,
            officialOk
              ? h('div', { 'data-tl-card': '' }, '官方 − 本机（元）', h('b', null, (official.diff >= 0 ? '+¥' : '−¥') + Math.abs(official.diff).toFixed(2)))
              : null,
            h('div', { 'data-tl-card': '' }, officialOk ? '本机明细估算（元）' : '本机估算（元）', h('b', null, '≈ ' + Number(totals.cost || 0).toFixed(2)))),
          (data && data.daily && data.daily.length)
            ? h('div', { 'data-tl-chart': '' },
              h('div', { 'data-tl-chart-title': '' }, '每日本机明细估算（元）'),
              h('div', { 'data-tl-bars': '' },
                (() => {
                  const max = Math.max(...data.daily.map((d) => d.cost), 0.0001)
                  return data.daily.map((d) => h('div', { 'data-tl-bar-wrap': '', key: d.day, title: `${d.day}  ${d.turns} 轮  ¥${d.cost.toFixed(4)}` },
                    h('div', { 'data-tl-bar': '', style: { height: Math.max(2, (d.cost / max) * 100) + '%' } }),
                    h('div', { 'data-tl-bar-lbl': '' }, d.day.slice(5) + ' ¥' + d.cost.toFixed(2))))
                })()))
            : null,
          rows.length
            ? h(LedgerTable, { rows, widths, setWidth, onCommit: commitWidths, bg, showName })
            : h('div', { 'data-tl-note': '' }, busy ? '读取中…' : '这个范围内没有调用记录。')),
        expanded ? h('div', { 'data-tl-modal': '', onClick: () => setExpanded(false) },
          h('div', { 'data-tl-modal-box': '', onClick: (e) => e.stopPropagation(), style: { background: bg, color: 'inherit' } },
            h('div', { 'data-tl-modal-head': '' },
              h('span', { 'data-tl-modal-title': '' }, '用量明细 · ' + rows.length + ' 轮 · 本机明细约 ¥' + Number(totals.cost || 0).toFixed(2)),
              h('button', { 'data-tl-btn': '', 'data-ghost': '', onClick: resetWidths }, '重置列宽'),
              h('button', { 'data-tl-btn': '', onClick: () => setExpanded(false) }, '关闭')),
            h('div', { 'data-tl-modal-body': '' }, h(LedgerTable, { rows, widths, setWidth, onCommit: commitWidths, bg, showName }))))
          : null,
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const style = document.createElement('style')
        style.setAttribute('data-plugin-css', 'dsh-token-ledger')
        style.textContent = CSS
        document.head.appendChild(style)
        try { ctx.effect(() => () => style.remove(), 'dsh-token-ledger: 样式') } catch { /* ignore */ }
        const slots = (typeof ctx.get === 'function' ? ctx.get('slots') : undefined) || ctx.slots
        if (!slots) return
        slots.inject('settings.section', () => slots.register(
          { name: 'settings.section', id: 'token-ledger', order: 36, label: '用量明细' },
          () => h(Panel),
        ))
      },
    }
  },
})
