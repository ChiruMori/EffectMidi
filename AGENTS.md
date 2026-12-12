# EffectMidi 开发指南

## 协作入口

- Codex 是项目主要 AI 工具；开发者、AI Agent 与审查者默认使用中文沟通。新增或修改的 `specs/`、`docs/` 文档使用中文。
- 开始工作前检查 `git status`、本宪章、[`docs/README.md`](docs/README.md) 以及相关代码/文档。保护已有工作区修改，不覆盖、重置、暂存或提交无关文件。
- Spec Kit 研发阶段、文档维护职责见[`docs/development/研发流程.md`](docs/development/研发流程.md)。较大功能与跨模块改动按 `specify → clarify（需要时）→ plan → tasks → implement → review` 推进；明确的小修复可适当简化。
- 测试、编码和 Git 操作遵循 `docs/development/测试规范.md`、`docs/development/编码规范.md` 和 `docs/development/git协作规范.md`。

## 质量底线

- 新增或修改业务行为必须有对应的快速、独立单元测试；未改动的旧代码不要求补测。测试不得依赖数据库、Docker、真实请求、硬件或其他外部环境；必要时使用 mock、stub 或内存替身。
- 优先 TDD；允许测试与实现同步。大型或高风险改动应先设计测试。覆盖率可报告，不作硬性门槛。
- 代码和文件职责清晰，方法以 50 行以内为佳。复杂逻辑与必要抽象提供中文说明；避免过度封装、重复/不可能的校验、无依据的未来扩展。
- `specs/` 以中文增量记录迭代历史；`docs/` 以中文维护当前状态。新增当前态文档时更新文档索引，避免职责重叠与大段重复。
- 交付时准确报告执行的验证命令、结果、可获得的增量覆盖率和已知限制；不把未执行的检查说成通过。
