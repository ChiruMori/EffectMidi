# Lean 工作流

Lean preset 为 Spec Kit 提供精简的需求规格、实现计划、任务、实施及宪章命令，减少与项目无关的模板仪式。

## 命令

| 命令 | 输出 | 用途 |
| --- | --- | --- |
| `speckit.specify` | `spec.md` | 根据需求编写可验证的功能规格 |
| `speckit.plan` | `plan.md` | 结合项目现状规划实现与验证 |
| `speckit.tasks` | `tasks.md` | 生成依赖清晰的实现、测试与文档任务 |
| `speckit.implement` | 代码与任务进度 | 执行任务并验证结果 |
| `speckit.constitution` | `constitution.md` | 创建或维护项目级研发原则 |

## 本项目使用方式

Codex 是主要 AI 工具。命令提示和生成的 `specs/` 文档使用中文，遵循仓库 `.specify/memory/constitution.md` 与根目录 `AGENTS.md`。输出须适配 EffectMidi 实际 Electron/TypeScript/React 和 Arduino 架构，不套用 Python/Web 后端样板。测试、代码、文档及 Git 规则分别见 `docs/README.md` 与 `docs/development/git协作规范.md`。

本目录 preset 命令用于覆盖通用流程；`.specify/templates/` 提供项目结构模板。两者应与项目宪章保持一致。
