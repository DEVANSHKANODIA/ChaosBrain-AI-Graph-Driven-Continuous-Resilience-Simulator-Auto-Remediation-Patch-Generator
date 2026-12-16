import { createContext } from "react";

export type ToastKind = "success" | "error" | "warning" | "info";
export type ToastInput = { kind: ToastKind; title: string; description?: string; duration?: number };
export type ToastItem = ToastInput & { id: number };
export type ToastContextValue = { notify: (toast: ToastInput) => void; dismiss: (id: number) => void };

export const ToastContext = createContext<ToastContextValue | null>(null);
