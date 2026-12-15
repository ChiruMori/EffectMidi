# 实现计划：Canvas 动画性能优化

- **Spec**：当前 feature 的 `spec.md`
- **日期**：2026-12-15
- **状态**：实施中

## 摘要

建立渲染端共享 `FrameScheduler`，让四类 Canvas 效果共享一个 RAF；所有粒子模型按 delta-time 更新并限制单步最大时间。优先使用低风险的 2D Canvas 优化，不先引入 PixiJS/WebGPU。

## 现状与相关模块

- `src/renderer/src/components/effects/Firefiles/`：背景光斑，原先独立 RAF 且按帧更新。
- `src/renderer/src/components/effects/ClickGranule/`：点击粒子，原先独立 RAF 且按帧更新。
- `src/renderer/src/components/Keyboard/Waterfall.tsx`：瀑布矩形和播放尾部粒子的组合入口。
- `src/renderer/src/components/Keyboard/Hanabi.tsx`：瀑布尾部粒子，已有部分 delta-time。
- `src/renderer/src/components/effects/Glow/`：光晕独立 RAF，作为共享调度迁移对象。
- `src/renderer/src/common/frameScheduler.ts`：共享 RAF 与 delta-time 边界。

## 设计方案

`FrameScheduler` 维护订阅集合和单个待处理 RAF。帧回调先计算并限制 delta，再通知各效果；订阅者在卸载或关闭时取消，集合为空时取消 RAF。动画绘制仍由各自 Canvas 完成，避免把不同特效强行耦合。播放 transport 继续使用自己的调度和单调时间，不依赖视觉帧。

候选方案评估：

| 方案                                | 优点                                            | 缺点/风险                                            | 当前结论           |
| ----------------------------------- | ----------------------------------------------- | ---------------------------------------------------- | ------------------ |
| 2D Canvas + 共享 RAF                | 改动小、兼容 Electron、保留现有效果、易回退     | 高密度粒子仍受 Canvas 逐粒子绘制限制                 | 第一阶段采用       |
| PixiJS v8 WebGL + ParticleContainer | 共享 ticker、批量精灵渲染，高密度粒子潜在收益大 | 新依赖、纹理/混合/HiDPI/打包与 GPU fallback 验证成本 | 完成基线后逐项原型 |
| PixiJS Canvas renderer              | API 统一                                        | 兼容能力和行为限制，不是可靠的未验证 fallback        | 不纳入生产方案     |
| WebGPU                              | 新 API、潜在性能上限高                          | Electron/GPU 兼容和开发成本高，时序敏感场景风险高    | 不作为当前候选     |

基线使用固定窗口尺寸、固定粒子数和固定 60 秒场景，记录 DevTools Performance 的帧耗时与长帧比例、CPU/GPU 使用及内存快照；单测只验证模型和调度器，不伪造 GPU 指标。

## 影响范围

- **修改文件/模块**：现有效果组件、共享帧调度器、配置开关行为、动画单测和 `docs/architecture/动画与性能.md`。
- **兼容性、持久化或迁移影响**：无；保留 2D Canvas 行为和现有配置。
- **风险与缓解**：统一调度不应成为 MIDI 时钟；delta 限制防止恢复时大步进；每个效果独立订阅便于回退。

## 验证方案

- 单元测试：`frameScheduler.test.ts`、现有 `waterfallModel.test.ts` 及组件测试。
- 其他检查：`pnpm test`、`pnpm typecheck`、`pnpm exec eslint`、`pnpm format:check`、`pnpm build`。
- 覆盖率：使用 `pnpm test:coverage` 作为参考，不设门槛。

## 方案决策记录

- `2026-12-15`：采用共享 RAF + delta-time；暂缓 PixiJS/WebGPU，等待固定场景基线数据。
- `2026-12-16`：完成五类 Canvas 效果的共享调度接入，并修正禁用效果的监听器清理；真实设备基线仍需人工采集。

## 复杂度例外

无。
