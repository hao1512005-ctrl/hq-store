import { useEffect, useState } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import {
  resolveConfirmDialog,
  subscribeConfirmDialog,
  type ConfirmDialogRequest,
} from "../utils/notify";

export default function HqConfirmDialogHost() {
  const [request, setRequest] = useState<ConfirmDialogRequest | null>(null);

  useEffect(() => {
    return subscribeConfirmDialog(setRequest);
  }, []);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        resolveConfirmDialog(request.id, false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [request]);

  if (!request) return null;

  const isDanger = request.variant === "danger";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hq-confirm-title"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={() => resolveConfirmDialog(request.id, false)}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#EAE8E3] bg-[#FFFFFF] p-6 text-[#141414] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                isDanger
                  ? "border-red-200 bg-red-50 text-red-600"
                  : "border-[#EAE8E3] bg-[#FAF9F6] text-[#141414]"
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Check className="h-4 w-4" />
              )}
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400">
                H&amp;Q STORE • XÁC NHẬN
              </p>
              <h3
                id="hq-confirm-title"
                className="text-base font-extrabold tracking-tight text-[#141414]"
              >
                {request.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => resolveConfirmDialog(request.id, false)}
            aria-label="Đóng hộp thoại"
            className="rounded-full p-1.5 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          {request.message}
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => resolveConfirmDialog(request.id, false)}
            className="rounded-full border border-[#EAE8E3] bg-[#FAF9F6] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-neutral-700 transition hover:border-[#141414] hover:text-[#141414]"
          >
            {request.cancelText}
          </button>

          <button
            type="button"
            onClick={() => resolveConfirmDialog(request.id, true)}
            className={`rounded-full px-6 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-white transition ${
              isDanger
                ? "bg-red-600 hover:bg-red-700"
                : "bg-[#141414] hover:bg-black"
            }`}
          >
            {request.confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
