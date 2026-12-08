# Changelog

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
