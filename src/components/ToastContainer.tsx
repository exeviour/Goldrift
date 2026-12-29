import { CheckCircle2, AlertCircle, Info, Trophy, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../lib/gameEngine';

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:right-5 sm:top-5"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isWin = toast.kind === 'win';
        const isError = toast.kind === 'error';
        const isSuccess = toast.kind === 'success';

        const accent = isWin
          ? 'border-[#F5B731]/50 bg-[#15202E]/95 text-amber-50'
          : isError
            ? 'border-red-500/45 bg-[#15202E]/95 text-red-50'
            : isSuccess
              ? 'border-emerald-500/45 bg-[#15202E]/95 text-emerald-50'
              : 'border-white/15 bg-[#15202E]/95 text-slate-100';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto animate-gobet-slide-in flex items-start gap-3 rounded-xl border px-4 py-3 shadow-2xl backdrop-blur-md ${accent}`}
          >
            <span className="mt-0.5 shrink-0">
              {isWin ? (
                <Trophy className="h-4.5 w-4.5 text-[#F5B731]" />
              ) : isError ? (
                <AlertCircle className="h-4.5 w-4.5 text-red-400" />
              ) : isSuccess ? (
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
              ) : (
                <Info className="h-4.5 w-4.5 text-sky-400" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">{toast.message}</p>
              {isWin && typeof toast.amount === 'number' && (
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#F5B731]">
                  +{formatCurrency(toast.amount)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
