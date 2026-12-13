---
name: speckit-tasks
description: 为 EffectMidi feature 生成中文、可验证的实施任务。
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: EffectMidi
  source: project-customization
  version: 1.0.0
---

# Spec Kit Tasks

## 用户输入

```text
$ARGUMENTS
```

## 必须遵循

1. 检查 Git 状态并读取宪章、feature 的 `spec.md`、`plan.md`、`AGENTS.md` 与相关 docs。
2. 按 `.specify/templates/tasks-template.md` 在当前 feature 创建中文任务清单。任务须依赖清楚、包含实际文件路径和可验证结果，并映射需求与验收条件。
3. 每项新增或修改的业务行为都列出相应隔离单测任务；可同步测试和实现，高风险改动先设计测试。单测不得依赖外部环境。
4. 仅列本 feature 所需工作，不复制 Python、后端、Docker、数据库迁移等不适用的样例任务。按交付价值划分阶段，大型阶段可独立提交。
5. 生成后检查任务与计划、需求的一致性，不创建无关文件。
