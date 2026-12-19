import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export const TOAST_API = "http://localhost:8081";
const ENABLE_TOAST_SSE = true;

type ToastType = "info" | "success" | "warning" | "error";
interface Toast { id: string; type: ToastType; title: string; message?: string }
interface ToastCtx {
    show: (title: string, message?: string, type?: ToastType, duration?: number) => void;
    success: (title: string, message?: string) => void;
    warning: (title: string, message?: string) => void;
    error: (title: string, message?: string) => void;
}

const STYLES: Record<ToastType, [string, string, string]> = {
    info: ["border-line-strong bg-surface", "bg-accent", "text-text"],
    success: ["border-accent/50 bg-surface", "bg-accent", "text-text"],
    warning: ["border-needs/55 bg-[color-mix(in_srgb,var(--surface)_86%,var(--needs)_14%)]", "bg-needs", "text-needs"],
    error: ["border-failed/55 bg-[color-mix(in_srgb,var(--surface)_88%,var(--failed)_12%)]", "bg-failed", "text-failed"],
};

const Ctx = createContext<ToastCtx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const timers = useRef(new Map());

    const dismiss = useCallback((id: string) => {
        clearTimeout(timers.current.get(id));
        timers.current.delete(id);
        setToasts((p) => p.filter((t) => t.id !== id));
    }, []);

    const show = useCallback((title: string, message = "", type: ToastType = "info", duration = 4500) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setToasts((p) => [...p.slice(-4), { id, type, title, message }]);
        if (duration > 0) timers.current.set(id, setTimeout(() => dismiss(id), duration));
    }, [dismiss]);


    useEffect(() => {
        if (!ENABLE_TOAST_SSE || typeof EventSource === "undefined") return;
        const es = new EventSource(`${TOAST_API}/events`);
        es.onmessage = (e) => {
            try {
                const d = JSON.parse(e.data);
                show(d.title ?? "Notification", d.message ?? "", d.type ?? "info");
            } catch { show("Notification", e.data); }
        };
        return () => es.close();
    }, [show]);

    useEffect(() => {
        const active = timers.current;
        return () => {
            active?.forEach((t) => clearTimeout(t));
            active?.clear();
        };
    }, []);

    const api = useMemo<ToastCtx>(() => ({
        show,
        success: (t, m) => show(t, m, "success"),
        warning: (t, m) => show(t, m, "warning"),
        error: (t, m) => show(t, m, "error", 6000),
    }), [show]);

    return (
        <Ctx.Provider value={api}>
            {children}
            <div className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2.5" aria-live="polite">
                {toasts.map((t) => {
                    const [box, dot, title] = STYLES[t.type];
                    return (
                        <div key={t.id} role={t.type === "error" ? "alert" : "status"}
                             className={`pointer-events-auto grid grid-cols-[8px_minmax(0,1fr)_auto] items-start gap-2.5 rounded-[8px] border py-3 pr-3 pl-3.5 text-xs leading-[1.45] shadow-float animate-slide-up motion-reduce:animate-none ${box}`}>
                            <span className={`mt-1 size-2 rounded-full ${dot}`} />
                            <div className="min-w-0">
                                <span className={`block font-semibold ${title}`}>{t.title}</span>
                                {t.message && <span className="block break-words text-text-2">{t.message}</span>}
                            </div>
                            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="cursor-pointer rounded-[6px] px-1.5 py-0.5 leading-none text-text-2 hover:bg-glass hover:text-text">×</button>
                        </div>
                    );
                })}
            </div>
        </Ctx.Provider>
    );
}

export const useToast = () => {
    const ctx = useContext(Ctx);
    if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
    return ctx;
};