# 实现计划：统一文档目录并启用提交前检查

- **Spec**：当前 feature 的 `spec.md`
- **日期**：`2026-12-13`
- **状态**：已审查

## 摘要

将原 `doc/` 的图片、硬件资料和 Git 规范迁入 `docs/`；使用 Node 内置 API、ESLint、Prettier 和 node:test 实现零新增依赖的项目 Git hooks。

## 现状与相关模块

- 根目录 README/README_EN 引用 `doc/` 图片及 Fritzing 文件；`electron-builder.yml` 排除旧目录。
- 当前 `package.json` 有 Prettier、ESLint、TypeScript 类型检查脚本，lint 使用 `--fix`；没有单测脚本或 Git hooks 安装命令。
- 已有 Spec Kit 在 `.specify/` 和 Codex skills 在 `.agents/skills/`，项目规范在 AGENTS、constitution 与 docs。

## 设计方案

- 统一 `docs/README.md` 为文档索引，分设 `development/`、`architecture/`、`hardware/`、`assets/`。
- `.githooks/` 使用跨平台 POSIX shell 作为轻量 Git 入口，实际逻辑在 `scripts/git/*.mjs`。
- 安装命令设置本地 `core.hooksPath=.githooks`；若现有有效配置不同，安全失败不覆盖。
- pre-commit 通过 Git 暂存文件清单选择检查；拒绝同名文件存在未暂存修改的情形。对代码以 Prettier 和 ESLint API 只读检查；有 TypeScript 时运行 `pnpm typecheck`，所有提交运行 `pnpm test`。
- 将原 `lint` 改为只读检查，并另设 `lint:fix`。commit-msg 使用纯函数校验提交标题。
- 使用 Node `node:test` 覆盖规则函数、路径分类、安装保护及 commit-msg；临时仓库测试完全本地运行。

## 影响范围

- **修改文件/模块**：`docs/`、中英文 README、`electron-builder.yml`、`package.json`、`.githooks/`、`scripts/git/` 与相关测试/规范。
- **兼容性、持久化或迁移影响**：启用操作仅写入本机仓库级 Git 配置；可通过 `git config --local --unset core.hooksPath` 撤销。
- **风险与缓解**：不覆盖已有自定义 hook 路径；只读 ESLint/Prettier API；临时 Git 仓库进行安装/拒绝路径测试。

## 验证方案

- `pnpm test`：Node 内置单测。
- `pnpm typecheck`：Node/Web TypeScript 检查。
- `pnpm exec prettier --check ...`：检查本次维护的源码/文档。
- 暂存本 feature 并运行 pre-commit/commit-msg，验证真实 Git 集成。

## 方案决策记录

- `2026-12-13`：不引入 Husky/lint-staged；Node 标准库实现安装和 Git 交互，复用项目已有工具。
- `2026-12-13`：不在 hook 中调用现有 fix 模式，避免隐式修改开发者文件。

## 复杂度例外

无。
