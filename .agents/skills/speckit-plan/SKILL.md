---
name: speckit-plan
description: 为 EffectMidi feature 制定贴合现有架构的中文实现计划。
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: EffectMidi
  source: project-customization
  version: 1.0.0
---

# Spec Kit Plan

## 用户输入

```text
$ARGUMENTS
```

## 必须遵循

1. 检查 Git 状态；读取 `.specify/memory/constitution.md`、当前 feature 的 `spec.md`、`AGENTS.md`、`docs/README.md` 与相关专题。
2. 根据现有代码和 `package.json` 制定中文计划，使用真实模块、文件路径和已配置工具；不套用 Python 后端、Web 服务或仓库不存在的目录/命令。
3. 按 `.specify/templates/plan-template.md` 说明设计、模块职责、数据流、风险、影响范围及验证策略。设计满足需求即可，避免过度抽象。
4. 新增/修改业务行为必须计划对应的独立单元测试；测试不得依赖数据库、Docker、网络或真实设备。TDD 依据改动范围和风险安排；覆盖率不作门槛。
5. 仅将 feature 决策写入 plan，不复制长期规范；完成后检查与 spec、宪章的一致性并列出待确认风险。
