# 实现计划：MIDI 音频表现优化

## 设计

解析器保留 Note On velocity 并将其复制到播放事件。采样器以单独 GainNode 设置平方曲线振幅；Note Off 将 BufferSource 的 loop 关闭，由采样自然播放到末尾。声部结束由 `onended` 清理，播放 transport 在采样器与键盘视觉均 drained 后才自然完成。显式 stop/allNotesOff 仍直接停止并释放所有节点。

## 影响范围

- `playback/midi.ts`：力度字段与事件传播。
- `playback/sampler.ts`：GainNode、自然释音、声部排空。
- `playback/session.ts`：音源尾音参与自然结束条件。
- 对应 MIDI、采样器、会话隔离单测和 MIDI 播放架构文档。

## 验证

运行播放相关 Vitest、全量 `pnpm test`、`pnpm typecheck`、增量 ESLint、`pnpm format:check`、`pnpm build` 与 `git diff --check`。真实音色效果需在应用中试听，不以模拟测试替代。
