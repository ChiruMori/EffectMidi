---
description: 基于功能规格制定适用于本项目的实现计划并保存到 plan.md。
---

## 输入

```text
$ARGUMENTS
```

## 执行步骤

1. 从 Spec Kit 当前 feature 状态确定目录；阅读项目宪章、feature 的 `spec.md`、`AGENTS.md` 及相关 `docs/` 专题。
2. 检查真实源码和 `package.json`，按 `.specify/templates/plan-template.md` 使用中文记录当前模块、实现方案、影响范围、风险与验证策略。
3. 只引用仓库中实际存在的脚本、工具和目录。不要输出 Python、服务端、数据库迁移或通用项目结构，除非该 feature 的真实范围确实需要。
4. 说明如何为新增/修改行为编写隔离的单元测试；TDD 按改动风险采用。覆盖率仅在可获得时报告，不设门槛。
5. 用简单充分的设计满足需求，说明重要取舍；计划写入当前 feature 的 `plan.md`，不覆盖 spec 或无关文件。
6. 完成后核对计划与规格一致，列出待确认的技术风险和验证命令。
