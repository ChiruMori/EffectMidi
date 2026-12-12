/* eslint-disable @typescript-eslint/explicit-function-return-type */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendServerNotify, subscribeServerNotify, SERVER_NOTIFY_CHANNEL } from './server-notify.mjs'

test('server notifications use one channel in both directions', () => {
  const sent = []
  sendServerNotify({ send: (...args) => sent.push(args) }, 'no-usb')
  assert.deepEqual(sent, [[SERVER_NOTIFY_CHANNEL, 'no-usb']])

  const registrations = []
  const removed = []
  const received = []
  const ipcRenderer = {
    removeAllListeners: (channel) => removed.push(channel),
    on: (channel, listener) => registrations.push({ channel, listener })
  }

  subscribeServerNotify(ipcRenderer, (type) => received.push(type))
  assert.deepEqual(removed, [SERVER_NOTIFY_CHANNEL])
  assert.equal(registrations[0].channel, SERVER_NOTIFY_CHANNEL)
  registrations[0].listener({}, 'no-usb')
  assert.deepEqual(received, ['no-usb'])
})
