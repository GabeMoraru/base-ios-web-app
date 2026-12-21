/* Short messages at the foot of the screen, with an optional action (Undo). kit/ui/ToastHost.svelte shows them; each
   slides up, waits TOAST_MS of app time (kit/pace) and slides away. A new toast replaces the one showing. */
import {afterPaced} from './pace.svelte.ts';

export const TOAST_MS = 4000;
export interface Toast {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}
export const toasts = $state({current: null as Toast | null});
let nextToastId = 1;
let cancelTimer = () => {};

export function toast(message: string, action?: {actionLabel: string; onAction: () => void}) {
  cancelTimer();
  const shown: Toast = {id: nextToastId++, message, ...action};
  toasts.current = shown;
  cancelTimer = afterPaced(TOAST_MS, () => dismissToast(shown.id));
}
export function dismissToast(id = toasts.current?.id) {
  if (toasts.current && toasts.current.id === id) toasts.current = null;
}
