# dsh-token-ledger

DSH（DeepSeek Harness）用量明细插件：在设置页按轮查看 token 消耗与人民币费用估算，并提供一个 `token_ledger` 对话工具让 agent 自己查账。

## 功能

- **设置页 → 用量明细**：按今天 / 最近 3 / 7 / 30 天或全部统计，支持按会话名称或 ID 关键字过滤
- **会话列可切换**：显示会话名字（DSH 侧边栏里的那个标题）或原始会话 ID，选择会记住
- **逐轮明细表**：时间、会话、轮次、步数、**耗时**、输出 token、未缓存输入、缓存读、估算金额
- **耗时口径**：`turn/start` 到 `turn/end` 的墙钟时间（含模型与工具），卡片里另有「平均每步」
- **与节俭纪律联动**：页面读取 `dsh-frugal` 的统计，显示本次运行折叠了多少次、省下多少字符
- **可调列宽**：拖动表头右边缘调整列宽（会自动记住），时间列横向滚动时吸附在左侧
- **展开视图**：点「展开」用全屏宽表格查看，Esc 关闭
- **每日费用柱状图**：按天汇总
- **导出 CSV**：一键导出当前筛选结果
- **对话工具 `token_ledger`**：`days` / `all` / `session` / `limit` / `detail`，默认只返回汇总和按会话 Top 5，省 token

## 计费口径

金额按 DeepSeek 官方 deepseek-flash 价目（元 / 百万 token）估算：

| 时段 | 缓存命中 | 未命中 | 输出 |
| --- | --- | --- | --- |
| 高峰（工作日 9:00–12:00、14:00–18:00） | 0.04 | 2 | 8 |
| 空闲 | 0.02 | 1 | 4 |

官方未公开法定节假日表，节假日按工作日近似（略偏高）。

`未缓存输入` 直接取会话事件里的 `usage.inputTokens`（DSH 已把缓存命中单列为 `cacheReadTokens`，不会重复包含在 `inputTokens` 里），金额按每条消息的实际时间逐条累加。

## 数据来源

只读本机 `$DSH_HOME/sessions/**/session.v*.jsonl.zstd`，不上传、不联网。逐轮数据来自日志里的 `turn/start`、`assistant/message` 与 `turn/end` 事件；耗时用 `turn/end - turn/start`，进行中的回合按最后一个事件时间算。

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
locale/             界面文案
docs/DETAIL.md      实现细节与局限
```

## 局限

- 只统计 DeepSeek 系模型的 token；其他 provider 金额口径不同需自行换算
- 会话日志被外部改写或截断时，个别轮次可能统计缺失

## License

MIT
