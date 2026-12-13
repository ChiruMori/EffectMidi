/* eslint-disable @typescript-eslint/explicit-function-return-type */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStatisticsBatcher } from './statisticsBatcher.mjs'

function createFakeScheduler() {
  let nextId = 1
  const callbacks = new Map()
  return {
    schedule(callback, delay) {
      const id = nextId++
      callbacks.set(id, { callback, delay })
      return id
    },
    cancel(id) {
      callbacks.delete(id)
    },
    runNext() {
      const [id, scheduled] = callbacks.entries().next().value
      callbacks.delete(id)
      scheduled.callback()
      return scheduled.delay
    },
    get size() {
      return callbacks.size
    }
  }
}

test('flushes repeated pedal events and later note events', () => {
  const scheduler = createFakeScheduler()
  const batches = []
  const batcher = createStatisticsBatcher({
    addScores: (count) => batches.push(['score', count]),
    addPaddles: (count) => batches.push(['paddle', count]),
    schedule: scheduler.schedule,
    cancel: scheduler.cancel
  })

  batcher.addPaddle()
  batcher.addPaddle()
  assert.equal(scheduler.size, 1)
  assert.equal(scheduler.runNext(), 1000)
  assert.deepEqual(batches, [['paddle', 2]])

  batcher.addPaddle()
  batcher.addScore()
  batcher.addScore()
  assert.equal(scheduler.runNext(), 1000)
  assert.deepEqual(batches, [
    ['paddle', 2],
    ['score', 2],
    ['paddle', 1]
  ])
  assert.equal(scheduler.size, 0)
})

test('clears pending counts when disposed', () => {
  const scheduler = createFakeScheduler()
  const batches = []
  const batcher = createStatisticsBatcher({
    addScores: (count) => batches.push(['score', count]),
    addPaddles: (count) => batches.push(['paddle', count]),
    schedule: scheduler.schedule,
    cancel: scheduler.cancel
  })

  batcher.addPaddle()
  batcher.dispose()
  assert.equal(scheduler.size, 0)
  assert.deepEqual(batches, [])
})
