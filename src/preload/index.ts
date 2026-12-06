import { contextBridge, ipcRenderer } from 'electron';
import type { CoreoApi, IpcArgs, IpcChannel, IpcResult } from '@shared/ipc';

function invoke<C extends IpcChannel>(channel: C, ...args: IpcArgs<C>): Promise<IpcResult<C>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<C>>;
}

const api: CoreoApi = {
  getAppInfo: () => invoke('app:getInfo'),
};

contextBridge.exposeInMainWorld('coreo', api);
