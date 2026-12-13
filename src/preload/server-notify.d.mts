export declare const SERVER_NOTIFY_CHANNEL: 'server-notify'
export declare function sendServerNotify(
  webContents: { send: (channel: string, type: string) => void },
  type: string
): void
export declare function subscribeServerNotify<T extends string>(
  ipcRenderer: {
    removeAllListeners: (channel: string) => void
    on: (channel: string, listener: (event: unknown, type: T) => void) => void
  },
  callback: (type: T) => void
): void
