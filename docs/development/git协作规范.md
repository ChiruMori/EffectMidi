# Git 协作规范

本文规定分支、提交、PR 与提交前检查。项目原则见[项目宪章](../../.specify/memory/constitution.md)，研发与测试细则见[`../README.md`](../README.md)。本项目为 Electron/TypeScript/React 桌面应用及 Arduino 固件仓库；所有命令必须对应仓库中真实配置的能力。

## 分支

- `master` 为主分支。默认在功能分支开发，不直接向 `master` 推送；仅在用户明确要求时例外。
- 每个 Spec 可以使用自己的独立短期分支，建议 `feat/<topic>`、`fix/<topic>`、`docs/<topic>`。分支与 `specs/` 编号不必同名；本项目未启用 Spec Kit Git 分支扩展。
- 准备 PR 前，检查当前用户未关闭 PR 是否已有匹配项；存在时优先更新，不创建冗余 PR。只有没有合适 PR 或范围确实独立时再创建。
- 不对共享分支强制推送。除非用户要求，不自动推送或创建 PR。

## 提交边界

- 每次提交聚焦于一个可说明、可审查、可验证的目标。较大改动可按可验证阶段分次提交，但不要留下不可构建或明显不完整的状态。
- 代码行为变化与对应单元测试同一提交；相关当前态文档随实现维护。Spec、plan、tasks 与实现保持可追溯，完成后的历史文档原则上冻结，明显错误除外。
- 提交前审阅暂存差异，仅纳入本次任务文件；排除本地配置、数据库、日志、缓存、构建产物、调试输出、凭据和密钥。保护其他工作区修改，不擅自覆盖、重置或提交。

## 提交信息

首行格式为 `<type>(<scope>): <summary>`，scope 可省略，摘要可中文，不以句号结尾；破坏性变更在冒号前加 `!`。

| 类型       | 用途                 |
| ---------- | -------------------- |
| `feat`     | 新增用户可见能力     |
| `fix`      | 修复缺陷             |
| `docs`     | 仅文档变更           |
| `refactor` | 不改变外部行为的重构 |
| `perf`     | 性能改进             |
| `test`     | 仅测试变更           |
| `build`    | 依赖、构建或打包变更 |
| `ci`       | CI/CD 配置变更       |
| `chore`    | 其他工程维护         |

示例：`feat(keyboard): 增加瀑布显示选项`、`fix(serial): 修复设备断开后的状态清理`、`docs: 完善研发协作规范`。

## 本地提交钩子

安装项目钩子：

```powershell
pnpm hooks:install
```

钩子使用 Node.js 实现，Prettier、ESLint、TypeScript 和单元测试复用项目依赖；不依赖 Python、Ruff、Pyright、数据库、网络或硬件。pre-commit 对暂存代码执行只读质量检查，commit-msg 校验提交标题。失败时修复问题后重试；不得用 `--no-verify` 绕过。钩子安装器不覆盖已有的自定义 `core.hooksPath`。

如需关闭，执行 `git config --local --unset core.hooksPath`。安装前后的 Git 配置和用户已有文件均不得由工具擅自覆盖。

## 提交前检查

自动钩子按文件类型选择检查。也可手动运行：

```powershell
pnpm test
pnpm typecheck
pnpm lint
pnpm format:check
```

这些脚本应为纯检查，不自动改写文件。确需格式化时显式运行 `pnpm format`，审阅并重新暂存修改。固件源码变更还应按可用 Arduino 工具链执行编译/硬件验证，并如实记录无法执行的部分。提交前使用 `git diff --cached` 检查内容，并以 `git status --short` 确认无意外文件。
