# 用量明细（token-ledger）

按轮列出 DSH 会话的 token 消耗和人民币费用估算。

## 功能

- 设置页「用量明细」：今天 / 3 天 / 7 天 / 30 天 / 全部，按会话关键字过滤，表格逐轮展示步数、耗时、输出、未缓存输入、缓存读和估算金额，可导出 CSV；卡片含「平均每步耗时」。
- 与 `dsh-frugal` 联动：页面读取 `/frugal/api`，显示本次引擎运行的折叠次数与省下的字符数，未安装时静默跳过。
- 对话工具 `token_ledger`：参数 `days`、`all`、`session`、`limit`，返回同样的汇总表格文本，适合让 agent 自己查“今天花了多少”。

## 计费口径

- 输入 = 未缓存输入 + 缓存读；金额按 DeepSeek 官方 deepseek-flash 价目（元 / 百万 token）估算：
  - 高峰（北京时间工作日 9:00–12:00、14:00–18:00）：缓存命中 0.04、未命中 2、输出 8
  - 空闲：缓存命中 0.02、未命中 1、输出 4
- 官方未公开法定节假日表，节假日按工作日近似（略偏高）。
- `未缓存输入` 直接取 `usage.inputTokens`：DSH 的 token 用量投影把它直接映射为 `uncachedInputTokens`，`cacheReadTokens` 是并列的独立计数，不能再做 `inputTokens - cacheReadTokens`。金额按每条 `assistant/message` 的实际时间逐条累加，避免跨高峰/空闲边界的整轮误计价。

## 数据来源

只读本机 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`，不上传、不联网。逐轮数据来自日志里的 `turn/start`、`assistant/message` 与 `turn/end` 事件；耗时 = `turn/end - turn/start`，进行中的回合用最后一个事件时间。`loadRows` 会为每轮补 `durationMs` / `durationText`，`buildReport` 汇总出总耗时与平均每步。

## 局限

- 只统计 DeepSeek 系模型的 token；其他 provider 若金额口径不同，需要自行换算。
- 会话日志若被外部改写或截断，统计可能缺失个别轮次。
