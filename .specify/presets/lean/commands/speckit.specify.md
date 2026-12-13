---
description: 根据需求创建中文功能规格并保存到 spec.md。
---

## 输入

```text
$ARGUMENTS
```

## 执行步骤

1. 检查 Git 工作区，阅读 `.specify/memory/constitution.md`、`AGENTS.md` 和 `docs/README.md`，并按需读取相关专题。保护既有修改。
2. 使用项目既有 Spec Kit 编号与 feature 目录机制创建 `specs/<编号>-<简短名称>/spec.md`。不要要求用户重复指定目录；除非现有工具确实无法判定路径。
3. 使用中文填写 `.specify/templates/spec-template.md` 规定的结构；描述可观察、可测试的用户场景与验收条件，并明确范围、边界、假设。不要在 spec 中复制长期架构规范。
4. 只记录需求与迭代决策，不提前虚构实现细节。需求存在关键歧义时列为待澄清事项，必要时使用 clarify。
5. 校验需求可验证性和文档链接，报告创建路径及需要澄清的事项。
