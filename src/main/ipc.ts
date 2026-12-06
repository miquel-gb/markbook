import { app, ipcMain } from 'electron';
import type { IpcArgs, IpcChannel, IpcResult } from '@shared/ipc';

function handle<C extends IpcChannel>(
  channel: C,
  handler: (...args: IpcArgs<C>) => IpcResult<C> | Promise<IpcResult<C>>,
): void {
  ipcMain.handle(channel, (_event, ...args: unknown[]) => handler(...(args as IpcArgs<C>)));
}

export function registerIpcHandlers(): void {
  handle('app:getInfo', () => ({ version: app.getVersion(), platform: process.platform }));
}
