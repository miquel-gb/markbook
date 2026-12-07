/// <reference types="vite/client" />
import type { MarkbookApi } from '@shared/ipc';

declare global {
  interface Window {
    markbook: MarkbookApi;
  }
}

export {};
