/// <reference types="vite/client" />
import type { CoreoApi } from '@shared/ipc';

declare global {
  interface Window {
    coreo: CoreoApi;
  }
}

export {};
