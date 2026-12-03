"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  dismissToast,
  enqueueToast,
  type ToastInput,
  type ToastItem,
  toastDuration,
} from "./toast-queue";
import "./toast.css";

type Toast = (input: ToastInput) => void;

// Outside a provider, such as in the setup guide, a toast does nothing.
const ToastContext = createContext<Toast>(() => {});

/** Shows a toast in the nearest ToastProvider's region. */
export function useToast(): Toast {
  return useContext(ToastContext);
}

/**
 * Provides `useToast` and renders the toast region (Figma 612:768). The
 * region is a polite live region that stays mounted, so a toast added to it
 * is announced. A toast pauses while the pointer or focus is inside the region.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<ToastItem[]>([]);
  const [paused, setPaused] = useState(false);
  const next = useRef(0);
  const toast = useCallback<Toast>((input) => {
    next.current += 1;
    const id = next.current;
    setQueue((current) => enqueueToast(current, input, id));
  }, []);
  const dismiss = useCallback(
    (id: number) => setQueue((current) => dismissToast(current, id)),
    [],
  );
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <section
        className="wb-toast-region"
        aria-label="Notifications"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <div aria-live="polite" role="status" className="wb-toast-list">
          {queue.map((item) => (
            <ToastView
              key={item.id}
              item={item}
              paused={paused}
              onDismiss={dismiss}
            />
          ))}
        </div>
      </section>
    </ToastContext.Provider>
  );
}

function ToastView({
  item,
  paused,
  onDismiss,
}: {
  item: ToastItem;
  paused: boolean;
  onDismiss(id: number): void;
}) {
  // A pause restarts the full duration when it ends.
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(item.id), toastDuration(item));
    return () => clearTimeout(timer);
  }, [paused, item, onDismiss]);
  const { action } = item;
  return (
    <div className="wb-toast" data-tone={item.tone}>
      <span className="wb-toast-status" aria-hidden="true" />
      <span className="wb-toast-message">{item.message}</span>
      {action && (
        <button
          type="button"
          className="wb-toast-action"
          onClick={() => {
            action.run();
            onDismiss(item.id);
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
