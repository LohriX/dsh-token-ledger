import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import zlib from 'node:zlib'
import { fmtDuration, loadRows } from '../lib/ledger.js'

const home = mkdtempSync(join(tmpdir(), 'tl-test-'))
process.env.DSH_HOME = home

test('fmtDuration formats seconds and minutes', () => {
  assert.equal(fmtDuration(0), '—')
  assert.equal(fmtDuration(-5), '—')
  assert.equal(fmtDuration(4000), '4.0s')
  assert.equal(fmtDuration(65000), '1m05s')
  assert.equal(fmtDuration(125000), '2m05s')
  assert.equal(fmtDuration(3_600_000), '1h00m')
})

test('loadRows computes turn wall-clock duration', async () => {
  const dir = join(home, 'sessions', 's1')
  mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id: 's1', time: 0 },
    { type: 'turn/start', time: 1000, data: { turn: 1 } },
    { type: 'assistant/message', time: 2500, data: { turn: 1, usage: { inputTokens: 100, cacheReadTokens: 80, outputTokens: 20 } } },
    { type: 'tool/result', time: 3000, data: { turn: 1 } },
    { type: 'turn/end', time: 5000, data: { turn: 1 } },
    { type: 'turn/start', time: 6000, data: { turn: 2 } },
    { type: 'assistant/message', time: 7000, data: { turn: 2, usage: { inputTokens: 50, cacheReadTokens: 0, outputTokens: 10 } } },
    { type: 'tool/result', time: 9000, data: { turn: 2 } },
  ]
  const text = events.map((event) => JSON.stringify(event)).join('\n')
  writeFileSync(join(dir, 'session.v1.jsonl.zstd'), zlib.zstdCompressSync(Buffer.from(text, 'utf8')))

  const rows = await loadRows({})
  assert.equal(rows.length, 2)
  assert.equal(rows[0].turn, 1)
  assert.equal(rows[0].durationMs, 4000)
  assert.equal(rows[0].durationText, '4.0s')
  // 第二个回合没有 turn/end，用最后一个事件时间（9000 - 6000）。
  assert.equal(rows[1].durationMs, 3000)
  assert.equal(rows[1].durationText, '3.0s')
  assert.equal(rows[0].session, 's1')
})

test.after(() => {
  rmSync(home, { recursive: true, force: true })
})
