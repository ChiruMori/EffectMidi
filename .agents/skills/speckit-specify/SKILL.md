---
name: speckit-specify
description: 为 EffectMidi 创建中文功能规格。
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: EffectMidi
  source: project-customization
  version: 1.0.0
---

# Spec Kit Specify

## 用户输入

```text
$ARGUMENTS
```

## 必须遵循

1. 使用中文沟通并阅读 `.specify/memory/constitution.md`、`AGENTS.md` 与 `docs/README.md`；保护已有工作区修改。
2. 使用 Spec Kit 已有编号和 feature 目录机制建立 `specs/<编号>-<名称>/spec.md`，不要重复要求用户提供 CLI 可自动生成的信息。
3. 使用中文，按 `.specify/templates/spec-template.md` 写需求。规格要说明问题、用户场景、范围、可观察验收条件、边界与假设，需求应可测试。
4. 记录迭代事实，不重复当前态 docs，不提前杜撰实现方案。只在关键需求歧义影响实现或验收时请求澄清。
5. 小型简单修复可建议简化 Spec Kit 阶段；不得为了流程形式制造无关文档。
6. 完成后报告路径、待确认事项和检查结果。
