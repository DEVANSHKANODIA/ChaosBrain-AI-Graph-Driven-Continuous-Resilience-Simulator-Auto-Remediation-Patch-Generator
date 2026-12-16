import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { ToastContext } from "./toastContext";
import type { ToastInput, ToastItem } from "./toastContext";

const toastVisuals = {
  success: { Icon: CheckCircle2, className: "toast-success" },
  error: { Icon: AlertCircle, className: "toast-error" },
  warning: { Icon: TriangleAlert, className: "toast-warning" },
  info: { Icon: Info, className: "toast-info" },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback((toast: ToastInput) => {
    const id = ++nextId.current;
    setToasts((current) => [...current, { ...toast, id }]);
    if (toast.duration !== 0) {
      const duration = toast.duration ?? (toast.kind === "error" ? 7000 : 4500);
      timers.current.set(id, window.setTimeout(() => dismiss(id), duration));
    }
  }, [dismiss]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  return (
    <ToastContext.Provider value={{ notify, dismiss }}>
      {children}
      <div className="toast-stack" aria-label="Notifications">
        {toasts.map((toast) => {
          const { Icon, className } = toastVisuals[toast.kind];
          return (
            <div
              key={toast.id}
              className={`toast-item ${className}`}
              role={toast.kind === "error" ? "alert" : "status"}
              aria-live={toast.kind === "error" ? "assertive" : "polite"}
            >
              <Icon size={17} aria-hidden="true" />
              <div className="toast-copy">
                <strong>{toast.title}</strong>
                {toast.description && <span>{toast.description}</span>}
              </div>
              <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
