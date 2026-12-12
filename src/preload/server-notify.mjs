/* eslint-disable @typescript-eslint/explicit-function-return-type */
export const SERVER_NOTIFY_CHANNEL = 'server-notify'

/** @param {{ send: (channel: string, type: string) => void }} webContents @param {string} type */
export function sendServerNotify(webContents, type) {
  webContents.send(SERVER_NOTIFY_CHANNEL, type)
}

/** @template {string} T @param {{ removeAllListeners: (channel: string) => void, on: (channel: string, listener: (event: unknown, type: T) => void) => void }} ipcRenderer @param {(type: T) => void} callback */
export function subscribeServerNotify(ipcRenderer, callback) {
  ipcRenderer.removeAllListeners(SERVER_NOTIFY_CHANNEL)
  ipcRenderer.on(SERVER_NOTIFY_CHANNEL, (_, type) => callback(type))
}
