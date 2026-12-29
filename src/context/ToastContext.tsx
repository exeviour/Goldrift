import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ToastItem, ToastKind } from '../types';

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (message: string, kind?: ToastKind, amount?: number) => void;
  showWin: (message: string, amount: number) => void;
  showError: (message: string) => void;
  dismissToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, kind: ToastKind = 'info', amount?: number) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-3), { id, kind, message, amount }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const showWin = useCallback(
    (message: string, amount: number) => {
      showToast(message, 'win', amount);
    },
    [showToast]
  );

  const showError = useCallback(
    (message: string) => {
      showToast(message, 'error');
    },
    [showToast]
  );

  return (
    <ToastContext.Provider
      value={{ toasts, showToast, showWin, showError, dismissToast }}
    >
      {children}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
