import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { MarkbookApi, IpcArgs, IpcChannel, IpcEvent, IpcEvents, IpcResult } from '@shared/ipc';

function invoke<C extends IpcChannel>(channel: C, ...args: IpcArgs<C>): Promise<IpcResult<C>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<C>>;
}

function subscribe<E extends IpcEvent>(event: E, listener: (...args: IpcEvents[E]) => void): () => void {
  const wrapped = (_e: Electron.IpcRendererEvent, ...args: unknown[]): void =>
    listener(...(args as IpcEvents[E]));
  ipcRenderer.on(event, wrapped);
  return () => ipcRenderer.removeListener(event, wrapped);
}

const api: MarkbookApi = {
  getAppInfo: () => invoke('app:getInfo'),
  getStartupFile: () => invoke('app:getStartupFile'),
  openSong: (path) => (path === undefined ? invoke('file:open') : invoke('file:open', path)),
  saveSong: (request) => invoke('file:save', request),
  listRecent: () => invoke('recent:list'),
  removeRecent: (path) => invoke('recent:remove', path),
  writeRecovery: (snapshot) => invoke('recovery:write', snapshot),
  readRecovery: () => invoke('recovery:read'),
  clearRecovery: () => invoke('recovery:clear'),
  setDocumentState: (state) => invoke('window:setDocumentState', state),
  confirmClose: () => invoke('window:confirmClose'),
  pickImage: (path) => (path === undefined ? invoke('image:pick') : invoke('image:pick', path)),
  readLibrary: () => invoke('library:read'),
  writeLibrary: (people) => invoke('library:write', people),
  pickCsv: () => invoke('csv:pick'),
  pickSongForCast: () => invoke('song:pickForCast'),
  savePdf: (data, fileName) => invoke('export:savePdf', data, fileName),
  saveImages: (files, folderName) => invoke('export:saveImages', files, folderName),
  openPath: (path) => invoke('shell:openPath', path),
  setFullScreen: (fullScreen) => invoke('window:setFullScreen', fullScreen),
  openManual: () => invoke('manual:open'),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  onCloseRequested: (listener) => subscribe('app:closeRequested', listener),
  onOpenFile: (listener) => subscribe('app:openFile', listener),
  onMenuCommand: (listener) => subscribe('app:menuCommand', listener),
};

contextBridge.exposeInMainWorld('markbook', api);
