export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "danger";
}

export interface ConfirmDialogRequest extends ConfirmDialogOptions {
  id: number;
  resolve: (confirmed: boolean) => void;
}

type ConfirmListener = (request: ConfirmDialogRequest | null) => void;

let listener: ConfirmListener | null = null;
let nextRequestId = 1;
const queue: ConfirmDialogRequest[] = [];
let activeRequest: ConfirmDialogRequest | null = null;

function dispatchNext() {
  if (activeRequest || queue.length === 0) return;
  activeRequest = queue.shift() || null;
  listener?.(activeRequest);
}

export function subscribeConfirmDialog(nextListener: ConfirmListener): () => void {
  listener = nextListener;
  nextListener(activeRequest);
  return () => {
    if (listener === nextListener) {
      listener = null;
    }
  };
}

export function resolveConfirmDialog(id: number, confirmed: boolean) {
  if (!activeRequest || activeRequest.id !== id) return;
  const resolved = activeRequest;
  activeRequest = null;
  listener?.(null);
  resolved.resolve(confirmed);
  dispatchNext();
}

export function confirmDialog(options: ConfirmDialogOptions | string): Promise<boolean> {
  const normalized: ConfirmDialogOptions =
    typeof options === "string" ? { message: options } : options;

  return new Promise<boolean>((resolve) => {
    queue.push({
      id: nextRequestId++,
      title: normalized.title || "Xác nhận thao tác",
      message: normalized.message,
      confirmText: normalized.confirmText || "Xác nhận",
      cancelText: normalized.cancelText || "Hủy",
      variant: normalized.variant || "default",
      resolve,
    });
    dispatchNext();
  });
}
