"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";

/* ---------- Toasts ---------- */

interface ToastItem {
  id: number;
  text: string;
  error: boolean;
}
const ToastContext = createContext<{ show: (text: string, error?: boolean) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const show = useCallback((text: string, error = false) => {
    const id = ++counter.current;
    setItems((prev) => [...prev, { id, text, error }]);
    window.setTimeout(() => setItems((prev) => prev.filter((item) => item.id !== id)), error ? 6000 : 3200);
  }, []);
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="toasts no-print" role="status" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`toast ${item.error ? "error" : ""}`}>
            {!item.error && <CheckCircle2 size={16} />}
            {item.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast outside provider");
  return value;
}

