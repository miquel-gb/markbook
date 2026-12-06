import { create } from 'zustand';
import type { ID } from '@shared/model/types';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}

interface ConfirmRequest extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

export type PersonDialogState = { mode: 'create' } | { mode: 'edit'; personId: ID };

interface DialogState {
  confirm: ConfirmRequest | null;
  personDialog: PersonDialogState | null;
  openPersonDialog: (state: PersonDialogState) => void;
  closePersonDialog: () => void;
  resolveConfirm: (ok: boolean) => void;
}

export const useDialogStore = create<DialogState>()((set, get) => ({
  confirm: null,
  personDialog: null,
  openPersonDialog: (personDialog) => set({ personDialog }),
  closePersonDialog: () => set({ personDialog: null }),
  resolveConfirm: (ok) => {
    get().confirm?.resolve(ok);
    set({ confirm: null });
  },
}));

/** Shows the app's confirmation dialog; resolves to true if the user confirms. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    useDialogStore.getState().confirm?.resolve(false);
    useDialogStore.setState({ confirm: { ...options, resolve } });
  });
}

/** True while any modal dialog is open (keyboard shortcuts are then disabled). */
export function isAnyDialogOpen(): boolean {
  const s = useDialogStore.getState();
  return s.confirm !== null || s.personDialog !== null;
}
