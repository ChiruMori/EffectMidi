---
name: speckit-implement
description: 按 EffectMidi 任务清单实施并验证 feature。
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: EffectMidi
  source: project-customization
  version: 1.0.0
---

# Spec Kit Implement

## 用户输入

```text
$ARGUMENTS
```

## 必须遵循

1. 检查 Git 状态并保护既有改动。读取宪章、当前 feature 的 spec/plan/tasks、AGENTS.md 和相关 docs。
2. 按依赖完成任务，新增或修改业务行为时补齐快速、独立单测。优先 TDD；允许同步实现与测试；高风险改动测试先行。通过 mock、stub 或内存替身隔离外部依赖。
3. 只做满足需求的改动，遵循项目代码与文档规范；复杂逻辑用中文注释。同步更新当前态 docs，不回写无关历史 spec。
4. 完成任务后更新当前 `tasks.md` 勾选状态；如发现需求/计划不符，先澄清并增量记录决策，不静默偏离。
5. 只运行仓库真实存在且与改动相关的测试、类型检查、lint 或构建。报告真实命令和结果；覆盖率若可得则输出，不设硬性门槛。
6. 最终检查验收覆盖和 Git 差异；不要擅自推送或创建 PR。
