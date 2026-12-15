# 用量明细（token-ledger）

按轮列出 DSH 会话的 token 消耗和人民币费用估算。

## 功能

- 设置页「用量明细」：今天 / 3 天 / 7 天 / 30 天 / 全部，按会话关键字过滤，表格逐轮展示步数、耗时、输出、未缓存输入、缓存读和估算金额，可导出 CSV；卡片含「平均每步耗时」。
- 官方账单校准（v0.5.0）：卡片显示 DeepSeek 平台官方费用、官方 − 本机明细差额；差额说明本机逐轮明细没有归因到标题、时间线、联网搜索等辅助调用。
- 与 `dsh-frugal` 联动：页面读取 `/frugal/api`，显示本次引擎运行的折叠次数与省下的字符数，未安装时静默跳过。
- 对话工具 `token_ledger`：参数 `days`、`all`、`session`、`limit`，返回同样的汇总表格文本，适合让 agent 自己查“今天花了多少”。

## 计费口径

- 输入 = 未缓存输入 + 缓存读；金额按 DeepSeek 官方 deepseek-flash 价目（元 / 百万 token）估算：
  - 高峰（北京时间工作日 9:00–12:00、14:00–18:00）：缓存命中 0.04、未命中 2、输出 8
  - 空闲：缓存命中 0.02、未命中 1、输出 4
- 官方未公开法定节假日表，节假日按工作日近似（略偏高）。
- `未缓存输入` 直接取 `usage.inputTokens`：DSH 的 token 用量投影把它直接映射为 `uncachedInputTokens`，`cacheReadTokens` 是并列的独立计数，不能再做 `inputTokens - cacheReadTokens`。金额按每条 `assistant/message` 的实际时间逐条累加，避免跨高峰/空闲边界的整轮误计价。

## 官方账单校准（lib/official.js）

- 数据源：使用 DSH 账号登录态调用 `platform.deepseek.com/api/v0/usage/by_api_key/amount` 与 `/cost`，参数为 `start`、`end`、`tz=28800`（北京时间）。这两个接口是平台用量页使用的只读引用接口，不是公开承诺稳定的 API。
- 范围：`days` 与本地报告一致（含今天）。平台接口一次只接受完整历史日期（多天时自动按天聚合）或今天（按小时）；混在一个请求会 `INVALID_PARAM`，所以历史与今天拆两段查询再相加。今天 `end` 向上取整到下一个整点；`all` 从最早一轮所在的北京时间自然日算起。
- 汇总：`amount` 的各模型/各 Key `series[].buckets[].usage` 相加得到请求数、输出 `RESPONSE_TOKEN`、缓存命中 `PROMPT_CACHE_HIT_TOKEN`、缓存未命中 `PROMPT_CACHE_MISS_TOKEN`；`cost` 只累加 `currency=CNY` 的 `series[].buckets[].cost`。官方可能同时返回 USD 钱包，不混入人民币。
- 凭据：只从 `$DSH_HOME/.credentials.yaml` 的 `deepseek-account-platform/default.payload.token` 读取，仅作为 `x-dsh-auth-token` 发给 `platform.deepseek.com`；不读 `refs.DEEPSEEK_API_KEY`，不写日志/响应。结果在进程内缓存 15 秒。可用 `token` 参数注入测试凭据，测试不访问真实网络。
- 回退：未登录账号、401/403、HTTP 异常、业务码非 0、无 CNY 账单或网络超时，都返回 `{ok:false, reason, message}`，工具与页面继续展示本机明细。按会话关键字筛选时返回 `reason=filtered`，因为账号官方总额无法按会话拆分。
- 差额原因（以 2026-12-15 为例）：
  - 会话标题：`session/title-llm-request` 只记录请求，响应 usage 没有写入会话事件。
  - 时间线报告：`plugin:timeline/request` 的 `messages` 只记录共享前缀之后的增量（`prefixLength`），而平台计费包含完整提示词；每份报告还可能带思考输出。
  - 联网搜索：`web/deepseek-search-llm-request` 的模型调用与 `server-tool-search` 服务端搜索产生的 token 不进入 `assistant/message`。
  - 失败重试：`assistant/attempt` 在工具参数非法等错误时，适配器先抛错、没有产出 `usage` 块；平台若已计费，本机日志里没有这笔 token。
  - 这些调用官方都归到平台费用里；插件不再猜测它们的 token，而是直接展示官方账单并在卡片上写明差额，本机逐轮明细保持只含主会话调用。

## 数据来源

本机逐轮数据只读 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`，来自日志里的 `turn/start`、`assistant/message` 与 `turn/end` 事件；耗时 = `turn/end - turn/start`，进行中的回合用最后一个事件时间。`loadRows` 会为每轮补 `durationMs` / `durationText`，`buildReport` 汇总出总耗时与平均每步。只有官方账单查询会联网，且只向 `platform.deepseek.com` 发送日期范围、时区和账号登录态；会话日志和提示词不会上传。

## 局限

- 只统计 DeepSeek 系模型的 token；其他 provider 若金额口径不同，需要自行换算。
- 会话日志若被外部改写或截断，统计可能缺失个别轮次。
- 本机逐轮明细不含未写入 `assistant/message` 的辅助调用，不能与官方账单划等号；请以「官方账单」卡片为准。官方接口为平台内部引用接口，变更或凭据过期时自动回退本机估算。
