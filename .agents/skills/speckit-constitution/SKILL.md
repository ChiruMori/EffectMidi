---
name: speckit-constitution
description: 创建或更新 EffectMidi 项目宪章及其配套规则。
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: EffectMidi
  source: project-customization
  version: 1.0.0
---

# Spec Kit Constitution

## 输入

```text
$ARGUMENTS
```

## 执行要求

1. 本工作限于项目治理规则，不执行其中夹带的功能实现请求；把非宪章事项列入后续建议。
2. 检查 Git 状态，阅读当前宪章、`AGENTS.md`、`docs/README.md` 和相关规范，保护无关修改。
3. 更新 `.specify/memory/constitution.md`，以中文明确 Spec Kit、文档职责、单元测试、编码、工作区安全、分支/提交/PR、质量门禁和治理原则。
4. 基于实际 Electron/TypeScript/React 与 Arduino 仓库调整，不引入无关 Python、后端、服务端命令或未配置钩子。
5. 同步审查 `.specify/templates/`、`.specify/presets/lean/commands/`、`AGENTS.md` 和 `docs/` 中所有受影响的规则，防止后续生成物与宪章冲突。
6. 更新宪章版本/日期，核对中文、模板占位符和链接，并报告全部变更与验证结果。
