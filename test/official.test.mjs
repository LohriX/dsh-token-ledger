import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchOfficialUsage, parseAccountToken, summarizeOfficialUsage } from '../lib/official.js'

const amountJson = {
  code: 0,
  msg: '',
  data: {
    biz_code: 0,
    biz_data: {
      start: 1797264000,
      end: 1797339600,
      series: [
        {
          api_key: { tracking_id: 'key-1', name: 'Harness' },
          model: 'deepseek-flash',
          buckets: [
            { time: 1797264000, usage: { REQUEST: 2, RESPONSE_TOKEN: 100, PROMPT_CACHE_HIT_TOKEN: 1000, PROMPT_CACHE_MISS_TOKEN: 50 } },
            { time: 1797267600, usage: { REQUEST: 1, RESPONSE_TOKEN: 25, PROMPT_CACHE_HIT_TOKEN: 200, PROMPT_CACHE_MISS_TOKEN: 10 } },
          ],
        },
        {
          api_key: { tracking_id: 'key-2', name: 'Other' },
          model: 'deepseek-v4-pro',
          buckets: [{ time: 1797264000, usage: { REQUEST: 1, RESPONSE_TOKEN: 10, PROMPT_CACHE_HIT_TOKEN: 0, PROMPT_CACHE_MISS_TOKEN: 20 } }],
        },
      ],
    },
  },
}

const costJson = {
  code: 0,
  msg: '',
  data: {
    biz_code: 0,
    biz_data: {
      start: 1797264000,
      end: 1797339600,
      data: [
        { currency: 'USD', series: [{ model: 'deepseek-flash', buckets: [{ time: 1797264000, cost: '999' }] }] },
        {
          currency: 'CNY',
          series: [
            { model: 'deepseek-flash', buckets: [{ time: 1797264000, cost: '0.12345678' }, { time: 1797267600, cost: '0.01' }] },
            { model: 'deepseek-v4-pro', buckets: [{ time: 1797264000, cost: '0.02' }] },
          ],
        },
      ],
    },
  },
}

test('parseAccountToken reads only the deepseek-account-platform/default grant', () => {
  const yaml = [
    'version: 1',
    'records:',
    '  deepseek-account-platform/default:',
    '    kind: grant',
    '    payload:',
    '      version: 1',
    '      token: abc-DEF_123',
    '      issuer: https://platform.deepseek.com',
    '  client-remote-connection/browser-session:',
    '    payload:',
    '      token: should-not-be-read',
    'refs:',
    '  DEEPSEEK_API_KEY: sk-should-not-be-read',
  ].join('\n')
  assert.equal(parseAccountToken(yaml), 'abc-DEF_123')
  assert.equal(parseAccountToken("version: 1\nrecords:\n  deepseek-account-platform/default:\n    kind: grant\n    payload:\n      token: 'quoted-token'\n"), 'quoted-token')
  assert.equal(parseAccountToken(yaml.replace('deepseek-account-platform/default', 'some-other-record')), null)
  assert.equal(parseAccountToken(''), null)
  assert.equal(parseAccountToken(null), null)
})

test('summarizeOfficialUsage adds all model/key series and only sums CNY cost', () => {
  const total = summarizeOfficialUsage(amountJson, costJson)
  assert.equal(total.requests, 4)
  assert.equal(total.output, 135)
  assert.equal(total.cacheRead, 1200)
  assert.equal(total.uncached, 80)
  assert.equal(total.cost, 0.15345678)
  assert.equal(total.currency, 'CNY')
  assert.deepEqual(total.models.sort(), ['deepseek-flash', 'deepseek-v4-pro'])
  assert.deepEqual(total.apiKeys.sort(), ['Harness', 'Other'])
})

test('fetchOfficialUsage calls both official endpoints with hour-aligned Beijing range', async () => {
  const calls = []
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers })
    return { ok: true, status: 200, json: async () => (url.includes('/amount?') ? amountJson : costJson) }
  }
  const now = Date.parse('2026-12-15T12:38:36Z') // 北京时间 20:38:36
  const result = await fetchOfficialUsage({ token: 'secret-grant', now, fetchImpl: fakeFetch, cache: false })
  assert.equal(result.ok, true)
  assert.equal(result.requests, 4)
  assert.equal(result.cost, 0.15345678)
  assert.equal(result.fetchedAtText, '2026-12-15 20:38:36')
  assert.equal(calls.length, 2)
  for (const call of calls) {
    assert.match(call.url, /^https:\/\/platform\.deepseek\.com\/api\/v0\/usage\/by_api_key\/(amount|cost)\?start=1797264000&end=1797339600&tz=28800$/)
    assert.equal(call.headers['x-dsh-auth-token'], 'secret-grant')
  }
  assert.equal(JSON.stringify(result).includes('secret-grant'), false)
})

test('fetchOfficialUsage reports missing grant and platform errors without throwing', async () => {
  const missing = await fetchOfficialUsage({ token: null, cache: false })
  assert.equal(missing.ok, false)
  assert.equal(missing.reason, 'not-signed-in')

  const errorJson = { code: 0, msg: '', data: { biz_code: 1, biz_msg: 'INVALID_PARAM', biz_data: null, biz_toast: { content: '查询参数无效' } } }
  const fakeFetch = async () => ({ ok: true, status: 200, json: async () => errorJson })
  const invalid = await fetchOfficialUsage({ token: 'grant', now: Date.parse('2026-12-15T12:00:00Z'), fetchImpl: fakeFetch, cache: false })
  assert.equal(invalid.ok, false)
  assert.equal(invalid.reason, 'api')
  assert.match(invalid.message, /INVALID_PARAM/)
})

test('fetchOfficialUsage splits multi-day history and today into separate platform ranges', async () => {
  const urls = []
  const fakeFetch = async (url) => {
    urls.push(url)
    return { ok: true, status: 200, json: async () => (url.includes('/amount?') ? amountJson : costJson) }
  }
  const now = Date.parse('2026-12-15T12:38:36Z') // 北京时间 20:38:36
  const result = await fetchOfficialUsage({ days: 3, token: 'grant', now, fetchImpl: fakeFetch, cache: false })
  assert.equal(result.ok, true)
  assert.equal(urls.length, 4)
  const ranges = urls.map((url) => /start=(\d+)&end=(\d+)&tz=28800/.exec(url).slice(1))
  assert.deepEqual(ranges.slice(0, 2), [['1797091200', '1797264000'], ['1797091200', '1797264000']])
  assert.deepEqual(ranges.slice(2), [['1797264000', '1797339600'], ['1797264000', '1797339600']])
  assert.equal(result.requests, 8)
  assert.equal(result.output, 270)
  assert.equal(result.cost, 0.30691356)
})
