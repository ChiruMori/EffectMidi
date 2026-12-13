export interface StatisticsBatcherOptions {
  addScores: (count: number) => void
  addPaddles: (count: number) => void
  schedule?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>
  cancel?: (timer: ReturnType<typeof setTimeout>) => void
}

export interface StatisticsBatcher {
  addScore: () => void
  addPaddle: () => void
  dispose: () => void
}

export declare function createStatisticsBatcher(
  options: StatisticsBatcherOptions
): StatisticsBatcher
