---
description: 从中文规格和计划生成可追踪、依赖有序的实施任务。
---

## 输入

```text
$ARGUMENTS
```

## 执行步骤

1. 确定当前 feature 目录，读取项目宪章、`spec.md`、`plan.md`、AGENTS.md 与相关 docs。
2. 按 `.specify/templates/tasks-template.md` 创建中文、依赖有序的任务清单；每个任务给出实际文件路径和可验证结果。
3. 新增或修改每项业务行为时，列出对应的独立单元测试任务。测试可与实现同步；高风险改动先测试。测试任务需说明外部依赖隔离。
4. 仅列该 feature 必需的工作，不复制模板示例中的无关框架、Python 后端、数据库、部署或测试阶段。
5. 按可交付、可验证的阶段分组，保持与 spec 验收条件和计划文件一一对应。将结果写入当前 feature 的 `tasks.md`。
