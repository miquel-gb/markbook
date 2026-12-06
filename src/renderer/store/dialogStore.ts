import { create } from 'zustand';
import type { ID } from '@shared/model/types';

export type ChoiceVariant = 'primary' | 'secondary' | 'danger';

export interface Choice<T extends string> {
  id: T;
  label: string;
  variant?: ChoiceVariant;
}

export interface ChoiceOptions<T extends string> {
  title: string;
  message: string;
  /** Optional technical details, shown collapsed. */
  details?: string;
  /** Buttons from left to right; the last one is the default (focused) action. */
  choices: Choice<T>[];
}

export interface TextPromptOptions {
  title: string;
  label: string;
  initialValue: string;
  confirmLabel: string;
}

type DialogRequest =
  | { kind: 'choice'; options: ChoiceOptions<string>; resolve: (id: string | null) => void }
  | { kind: 'text'; options: TextPromptOptions; resolve: (value: string | null) => void };

export type ExportFormat = 'pdf' | 'png';

export type PersonDialogState = { mode: 'create' } | { mode: 'edit'; personId: ID };

interface DialogState {
  request: DialogRequest | null;
  personDialog: PersonDialogState | null;
  newSongDialog: boolean;
  /** Page whose own background is being edited. */
  pageBackgroundDialog: ID | null;
  exportDialog: ExportFormat | null;
  setExportDialog: (format: ExportFormat | null) => void;
  /** Full-screen presentation mode (F5). */
  presenting: boolean;
  setPresenting: (presenting: boolean) => void;
  manualOpen: boolean;
  setManualOpen: (open: boolean) => void;
  setPageBackgroundDialog: (pageId: ID | null) => void;
  openPersonDialog: (state: PersonDialogState) => void;
  closePersonDialog: () => void;
  setNewSongDialog: (open: boolean) => void;
  /** Answers the pending choice / text prompt (null = dismissed). */
  resolveRequest: (value: string | null) => void;
}

export const useDialogStore = create<DialogState>()((set, get) => ({
  request: null,
  personDialog: null,
  newSongDialog: false,
  pageBackgroundDialog: null,
  exportDialog: null,
  setExportDialog: (exportDialog) => set({ exportDialog }),
  presenting: false,
  setPresenting: (presenting) => set({ presenting }),
  manualOpen: false,
  setManualOpen: (manualOpen) => set({ manualOpen }),
  setPageBackgroundDialog: (pageBackgroundDialog) => set({ pageBackgroundDialog }),
  openPersonDialog: (personDialog) => set({ personDialog }),
  closePersonDialog: () => set({ personDialog: null }),
  setNewSongDialog: (newSongDialog) => set({ newSongDialog }),
  resolveRequest: (value) => {
    const request = get().request;
    set({ request: null });
    request?.resolve(value);
  },
}));

function replaceRequest(request: DialogRequest): void {
  // A new request dismisses any pending one.
  useDialogStore.getState().request?.resolve(null);
  useDialogStore.setState({ request });
}

/** Shows a dialog with several buttons; resolves to the chosen id, or null if dismissed. */
export function askChoice<T extends string>(options: ChoiceOptions<T>): Promise<T | null> {
  return new Promise((resolve) => {
    replaceRequest({
      kind: 'choice',
      options,
      resolve: (id) => resolve(id as T | null),
    });
  });
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
}

/** Two-button confirmation; resolves to true if confirmed. */
export async function askConfirm(options: ConfirmOptions): Promise<boolean> {
  const answer = await askChoice({
    title: options.title,
    message: options.message,
    choices: [
      { id: 'cancel', label: options.cancelLabel },
      { id: 'ok', label: options.confirmLabel, variant: options.danger ? 'danger' : 'primary' },
    ],
  });
  return answer === 'ok';
}

/** Single-button message (errors, information). */
export async function showMessage(options: {
  title: string;
  message: string;
  details?: string;
  okLabel: string;
}) {
  await askChoice({
    title: options.title,
    message: options.message,
    ...(options.details ? { details: options.details } : {}),
    choices: [{ id: 'ok', label: options.okLabel, variant: 'primary' }],
  });
}

/** Asks for a line of text; resolves to the text, or null if cancelled. */
export function askText(options: TextPromptOptions): Promise<string | null> {
  return new Promise((resolve) => replaceRequest({ kind: 'text', options, resolve }));
}

/** True while any modal dialog is open (keyboard shortcuts are then disabled). */
export function isAnyDialogOpen(): boolean {
  const s = useDialogStore.getState();
  return (
    s.request !== null ||
    s.personDialog !== null ||
    s.newSongDialog ||
    s.pageBackgroundDialog !== null ||
    s.exportDialog !== null ||
    s.presenting ||
    s.manualOpen
  );
}
