# dsh-token-ledger

DSH（DeepSeek Harness）用量明细插件：在设置页按轮查看 token 消耗与人民币费用估算，并提供一个 `token_ledger` 对话工具让 agent 自己查账。

## 功能

- **设置页 → 用量明细**：按今天 / 最近 3 / 7 / 30 天或全部统计，支持按会话名称或 ID 关键字过滤
- **官方账单校准（v0.5.0）**：自动读取本机 DSH 的 DeepSeek 账号登录态，查询平台用量接口，卡片直接显示官方账单金额、请求次数以及「官方 − 本机明细」差额；未登录账号或接口不可用时自动回退到本地估算
- **会话列可切换**：显示会话名字（DSH 侧边栏里的那个标题）或原始会话 ID，选择会记住
- **逐轮明细表**：时间、会话、轮次、步数、**耗时**、输出 token、未缓存输入、缓存读、估算金额
- **耗时口径**：`turn/start` 到 `turn/end` 的墙钟时间（含模型与工具），卡片里另有「平均每步」
- **与节俭纪律联动**：页面读取 `dsh-frugal` 的统计，显示本次运行折叠了多少次、省下多少字符
- **可折叠说明（v0.5.1）**：计价规则、官方账单来源、耗时口径、节俭纪律与操作提示统一收进默认折叠的「说明与计价口径」面板
- **可调列宽**：拖动表头右边缘调整列宽（会自动记住），时间列横向滚动时吸附在左侧
- **展开视图**：点「展开」用全屏宽表格查看，Esc 关闭
- **每日费用柱状图**：按天汇总本机逐轮明细估算
- **导出 CSV**：一键导出当前筛选结果
- **对话工具 `token_ledger`**：`days` / `all` / `session` / `limit` / `detail`，默认只返回汇总和按会话 Top 5，省 token

## 计费口径

### 官方账单与本机明细

- **官方账单**：来自 `platform.deepseek.com` 用量页同一套只读接口（`/api/v0/usage/by_api_key/amount` 与 `/cost`），包含该账号下所有实际计费的模型请求。只要在 DSH 里用 DeepSeek 账号登录，插件就会显示它，金额与平台用量页一致（平台入库通常有几十秒延迟）。
- **本机逐轮明细**：按会话日志里的 `assistant/message` 事件估算，用于按轮、按会话归因；它不包含没有写入 `assistant/message` 的辅助调用，所以正常会低于官方：
  - 会话标题生成（`session/title-llm-request`）
  - 时间线报告（`plugin:timeline/request`，其共享的会话前缀不会完整记录在事件里）
  - 联网搜索模型调用（`web/deepseek-search-llm-request`）
  - 工具参数无效等被重试的失败尝试（DSH 在抛出错误前没有持久化 usage）
- 按会话关键字筛选时只显示本机明细，不拿账号总额来对比某个会话。

本机明细金额按 DeepSeek 官方 deepseek-flash 价目（元 / 百万 token）估算：

| 时段 | 缓存命中 | 未命中 | 输出 |
| --- | --- | --- | --- |
| 高峰（工作日 9:00–12:00、14:00–18:00） | 0.04 | 2 | 8 |
| 空闲 | 0.02 | 1 | 4 |

官方未公开法定节假日表，节假日按工作日近似（略偏高）。

`未缓存输入` 直接取会话事件里的 `usage.inputTokens`（DSH 已把缓存命中单列为 `cacheReadTokens`，不会重复包含在 `inputTokens` 里），金额按每条消息的实际时间逐条累加。

## 数据来源

- **本机明细**：只读 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd` 和会话标题投影缓存，逐轮数据来自 `turn/start`、`assistant/message`、`turn/end`；耗时用 `turn/end - turn/start`，进行中的回合按最后一个事件时间算。绝不会把会话、提示词或日志上传到任何地方。
- **官方账单**：仅从 `$DSH_HOME/.credentials.yaml` 读取 `deepseek-account-platform/default` 这一条账号登录凭据，只发送给 `https://platform.deepseek.com` 作为鉴权头，用于查询用量与费用；不读取 `refs` 里的 `DEEPSEEK_API_KEY`，不把凭据写入日志、返回给页面或保存到别处。请求只带日期范围、时区和账号登录态，不带任何会话内容。官方结果在内存缓存 15 秒。
- 使用 API Key 直连等非 `deepseek-account` 登录方式、平台接口临时不可用或按会话筛选时，官方校准自动跳过，插件仍可离线估算本机明细。

## 安装

```bash
# 在 DSH profile 目录下
pnpm add /path/to/dsh-token-ledger
```

或在 profile 的 `package.json` 中依赖本包，并在 `cordis.patch.yml` 中启用（包内已带 `cordis.patch.yml` 补丁）。

要求 Node.js >= 22 与支持客户端插件的 DSH 版本。

## 目录结构

```
index.js            宿主侧：token_ledger 工具 + /token-ledger/api 路由
client.js           设置页 UI（Web 客户端插件）
lib/ledger.js       会话日志解析与计费
lib/official.js     官方账单查询、解析与缓存
locale/             界面文案
docs/DETAIL.md      实现细节与局限
```

## 局限

- 只统计 DeepSeek 系模型的 token；其他 provider 金额口径不同需自行换算
- 本机逐轮明细天然不含标题、时间线、联网搜索等辅助调用，不能把它当官方账单；请看独立的「官方账单」卡片
- 官方账单依赖 DeepSeek 平台的非公开引用接口，平台改接口或登录过期时会自动回退本机估算
- 会话日志被外部改写或截断时，个别轮次可能统计缺失

## License

MIT
