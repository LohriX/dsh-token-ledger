# Changelog

## 0.4.3

- 修复「未缓存输入」被重复扣减缓存命中导致费用少算：DSH 的 `usage.inputTokens` 已是未缓存输入，直接使用，不再减 `cacheReadTokens`
- 金额改为按每条 `assistant/message` 的实际时间逐条累加，跨高峰/空闲边界的回合按实际时段计费
- 高峰/空闲判定固定按北京时间（UTC+8），不受宿主机时区影响
- 增加回归测试：未缓存输入口径、北京时间高峰边界

## 0.4.1

- 路由声明 `auth: 'required'`，接入 DSH 宿主准入层（`webServer` 原生鉴权）
- `engines.dsh` 限定为 `>=0.2.3`，与路由鉴权能力对齐

## 0.4.0

- 新增逐轮「耗时」列：`turn/start` 到 `turn/end` 的墙钟时间，进行中回合按最后一个事件算
- 新增卡片「平均每步」，汇总里同时显示总耗时与平均每步
- `token_ledger` 工具汇总行加入总耗时与平均每步；`renderTable` 增加耗时列
- 与 `dsh-frugal` 联动：页面显示本次运行的折叠次数与省下字符数（未安装时静默跳过）
- 新增 `test/ledger.test.mjs`：覆盖耗时格式化与两个回合的耗时计算

## 0.3.0

- 会话列可在「会话名字」和「会话 ID」之间切换（选择会记住）
- 会话名字取自 `$DSH_HOME/storages/session_projcache/sessions/<id>.json` 的 `record.rows.title.val`；没有标题的旧会话自动回退显示 ID
- 会话过滤框同时匹配名字和 ID
- 导出 CSV 同时包含「会话名」和「会话ID」两列
- `token_ledger` 工具的按会话汇总也改为显示名字

## 0.2.0

- 表格改为可拖动列宽（宽度保存在 localStorage，可一键重置）
- 表格支持横向滚动，时间列吸附在左侧，窄窗口也能看到全部字段
- 新增「展开」全屏宽表格视图（Esc 关闭）
- 导出 CSV、柱状图与卡片统计保持不变

## 0.1.0

- 首个版本：设置页「用量明细」+ `token_ledger` 工具 + `/token-ledger/api` 路由
- 按轮统计输出 / 未缓存输入 / 缓存读与人民币估算，支持导出 CSV
