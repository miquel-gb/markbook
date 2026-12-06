/**
 * Typed IPC contract between the renderer (via preload) and the main process.
 * Every channel lists its argument tuple and its resolved result.
 */

export interface AppInfo {
  version: string;
  /** Node's process.platform: "win32", "darwin", "linux"… */
  platform: string;
}

export interface IpcContract {
  'app:getInfo': { args: []; result: AppInfo };
}

export type IpcChannel = keyof IpcContract;
export type IpcArgs<C extends IpcChannel> = IpcContract[C]['args'];
export type IpcResult<C extends IpcChannel> = IpcContract[C]['result'];

/** API exposed on `window.coreo` by the preload script. */
export interface CoreoApi {
  getAppInfo(): Promise<AppInfo>;
}
