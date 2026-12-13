/* eslint-disable @typescript-eslint/explicit-function-return-type */
export function createStatisticsBatcher({
  addScores,
  addPaddles,
  schedule = setTimeout,
  cancel = clearTimeout
}) {
  let pendingScores = 0
  let pendingPaddles = 0
  let timer = null

  const flush = () => {
    timer = null
    const scores = pendingScores
    const paddles = pendingPaddles
    pendingScores = 0
    pendingPaddles = 0

    if (scores > 0) addScores(scores)
    if (paddles > 0) addPaddles(paddles)
  }

  const scheduleFlush = () => {
    if (timer === null) timer = schedule(flush, 1000)
  }

  return {
    addScore() {
      pendingScores += 1
      scheduleFlush()
    },
    addPaddle() {
      pendingPaddles += 1
      scheduleFlush()
    },
    dispose() {
      if (timer !== null) cancel(timer)
      timer = null
      pendingScores = 0
      pendingPaddles = 0
    }
  }
}
