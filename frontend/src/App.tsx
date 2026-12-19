import { useEffect, useState, type FormEvent } from "react";
import { TOAST_API, ToastProvider, useToast } from "./ToastContext";

const ORDER_API = "http://localhost:8080";
type Status = "idle" | "run" | "ok" | "need" | "err";
type CreatedOrder = { id: string; item: string; quantity: number };

const CAPSULE: Record<Status, string> = {
    idle: "bg-glass text-text-2",
    run: "bg-accent/15 text-accent",
    need: "bg-needs-soft text-needs",
    err: "bg-failed-soft text-failed",
    ok: "bg-[color-mix(in_srgb,var(--accent)_22%,var(--glass))] text-text",
};
const INPUT = "min-h-11 w-full rounded-[6px] border border-line-strong bg-bg px-3 text-sm text-text placeholder:text-text-2/65 hover:border-text/45 focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus:outline-none";
const BTN = "btn-spring inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[10px] border px-[18px] text-sm font-semibold active:scale-[0.96] disabled:opacity-55";
const BTN_SM = "btn-spring inline-flex min-h-8 cursor-pointer items-center justify-center rounded-[6px] border border-line-strong px-2.5 text-xs font-semibold hover:border-text hover:bg-glass active:scale-[0.96]";

function WinBar({ title, state, label }: { title: string; state: Status; label: string }) {
    return (
        <div className="flex h-[38px] items-center gap-2.5 border-b border-line bg-[color-mix(in_srgb,var(--surface)_88%,var(--accent)_4%)] pl-3 font-win text-xs">
            <span className="truncate text-text-2"><b className="font-semibold text-text">{title}</b> — localhost:8080</span>
            <span className={`inline-flex h-[22px] items-center gap-1.5 rounded-full px-[9px] font-mono text-[11px] font-semibold whitespace-nowrap ${CAPSULE[state]}`}>
                <i className="size-1.5 rounded-full bg-current" />{label}
            </span>
            <span className="ml-auto flex self-stretch text-text-2" aria-hidden="true">
                <i className="grid w-8 place-items-center hover:bg-glass sm:w-[46px]">─</i>
                <i className="grid w-8 place-items-center hover:bg-glass sm:w-[46px]">□</i>
                <i className="grid w-8 place-items-center hover:bg-win-close hover:text-white sm:w-[46px]">×</i>
            </span>
        </div>
    );
}

function OrderDesk() {
    const toast = useToast();
    const [dark, setDark] = useState(true);
    const [item, setItem] = useState("");
    const [qty, setQty] = useState("1");
    const [cState, setCState] = useState<Status>("idle");
    const [created, setCreated] = useState<CreatedOrder | null>(null);
    const [cErr, setCErr] = useState("");
    const [searchId, setSearchId] = useState("");
    const [sState, setSState] = useState<Status>("idle");
    const [found, setFound] = useState<Record<string, unknown> | null>(null);
    const [sErr, setSErr] = useState("");

    useEffect(() => {
        dark ? document.documentElement.removeAttribute("data-theme") : document.documentElement.setAttribute("data-theme", "light");
    }, [dark]);

    async function onCreate(e: FormEvent) {
        e.preventDefault();
        setCErr("");
        setCreated(null);
        const name = item.trim(), n = Number(qty);
        if (!name || !Number.isInteger(n) || n < 1) {
            setCState("need");
            return toast.warning("Invalid input", !name ? "Enter an item name." : "Quantity must be an integer ≥ 1.");
        }
        setCState("run");
        try {
            const res = await fetch(`${ORDER_API}/orders`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ item: name, quantity: n }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
            const id = String(data?.order_id ?? data?.orderId ?? data?.id ?? "");
            if (!id) throw new Error("Missing order_id in response");
            setCreated({ id, item: name, quantity: n });
            setCState("ok");
            setItem("");
            setQty("1");
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to reach :8080";
            setCErr(msg); setCState("err"); toast.error("Order failed", msg);
        }
    }

    async function onSearch(e?: FormEvent, idOverride?: string) {
        e?.preventDefault();
        setSErr(""); setFound(null);
        const id = (idOverride ?? searchId).trim();
        if (!id) { setSState("need"); return toast.warning("Missing order_id", "Enter an order_id."); }
        setSState("run");
        try {
            const res = await fetch(`${ORDER_API}/orders/${encodeURIComponent(id)}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new Error(data?.error || data?.message || `Not found (HTTP ${res.status})`);
            setFound(data); setSState("ok"); toast.success("Order found", `Loaded ${id}`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Lookup failed";
            setSErr(msg); setSState("err"); toast.error("Lookup failed", msg);
        }
    }

    const cLabels: Record<Status, string> = { idle: "ready", run: "sending", ok: "created", need: "check input", err: "failed" };
    const sLabels: Record<Status, string> = { idle: "ready", run: "fetching", ok: "found", need: "check id", err: "not found" };

    return (
        <>
            <div className="grid-bg pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
            <div className="relative z-10 mx-auto max-w-[1120px] px-[clamp(20px,4vw,48px)] pb-20">
                <header className="flex items-center justify-between pt-5 pb-8">
                    <div className="flex items-center gap-2.5"><span className="size-2.5 rounded-[2px] bg-accent" /><span className="font-pix text-[1.05rem] tracking-[0.04em]">ORDERS</span></div>
                    <button onClick={() => setDark((d) => !d)} aria-label="Toggle theme" className="btn-spring grid size-10 cursor-pointer place-items-center rounded-[10px] border border-line-strong hover:border-text hover:bg-glass">{dark ? "☀" : "☾"}</button>
                </header>

                <section className="mb-8">
                    <span className="mb-2 block text-[13px] text-accent">/ local services · :8080 &amp; :8081</span>
                    <h1 className="text-[clamp(1.4rem,2.6vw,2rem)] font-semibold tracking-[-0.035em]">
                        Create &amp; trace orders<span className="ml-[0.12em] inline-block h-[0.78em] w-[0.45ch] animate-blink bg-accent align-[-0.06em]" />
                    </h1>
                </section>

                <div className="grid grid-cols-1 items-start gap-6 min-[821px]:grid-cols-2">
                    <section className="overflow-hidden rounded-[8px] border border-line-strong bg-surface shadow-float">
                        <WinBar title="order-create" state={cState} label={cLabels[cState]} />
                        <div className="flex flex-col gap-4 p-6">
                            <form className="flex flex-col gap-4" onSubmit={onCreate} noValidate>
                                <label className="flex flex-col gap-1.5 text-xs text-text-2">
                                    <span className="flex justify-between">item <code className="text-[11px] text-accent">string</code></span>
                                    <input className={INPUT} placeholder="Book" value={item} onChange={(e) => setItem(e.target.value)} autoComplete="off" />
                                </label>
                                <label className="flex flex-col gap-1.5 text-xs text-text-2">
                                    <span className="flex justify-between">quantity <code className="text-[11px] text-accent">int ≥ 1</code></span>
                                    <input type="number" min="1" step="1" className={INPUT} value={qty} onChange={(e) => setQty(e.target.value)} />
                                </label>
                                <button disabled={cState === "run"} className={`${BTN} border-accent bg-accent text-on-accent hover:brightness-[1.08]`}>
                                    {cState === "run" ? "Submitting…" : "Submit order"}
                                </button>
                            </form>
                            {cErr && <div className="rounded-[6px] border border-failed/55 bg-failed-soft px-3 py-2.5 text-xs text-failed">{cErr}</div>}
                            {created && (
                                <div role="status" aria-live="polite" className="flex animate-slide-up flex-col gap-3 rounded-[10px] border border-accent/45 bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface-2))] p-3.5 text-[13px]">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-on-accent">✓</span>
                                            <div>
                                                <p className="font-semibold text-text">Order created</p>
                                                <p className="text-xs text-text-2">{created.item} × {created.quantity}</p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            aria-label="Dismiss confirmation"
                                            className="cursor-pointer rounded px-1.5 py-0.5 text-xs text-text-2 hover:bg-glass hover:text-text"
                                            onClick={() => { setCreated(null); setCState("idle"); }}
                                        >
                                            ×
                                        </button>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
                                        <div className="min-w-0">
                                            <small className="block text-[11px] text-text-2">order_id</small>
                                            <code className="font-semibold break-all text-accent">{created.id}</code>
                                        </div>
                                        <div className="flex shrink-0 gap-1.5">
                                            <button type="button" className={BTN_SM} onClick={() => navigator.clipboard.writeText(created.id).then(() => toast.success("Copied", created.id))}>Copy</button>
                                            <button type="button" className={BTN_SM} onClick={() => { setSearchId(created.id); void onSearch(undefined, created.id); }}>Lookup</button>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-line pt-3 text-[11px] text-text-2"><code>POST {ORDER_API}/orders</code><code>toast → {TOAST_API}</code></div>
                        </div>
                    </section>

                    <section className="overflow-hidden rounded-[8px] border border-line-strong bg-surface shadow-float">
                        <WinBar title="order-search" state={sState} label={sLabels[sState]} />
                        <div className="flex flex-col gap-4 p-6">
                            <form className="flex flex-col gap-4" onSubmit={onSearch} noValidate>
                                <label className="flex flex-col gap-1.5 text-xs text-text-2">
                                    <span className="flex justify-between">order_id <code className="text-[11px] text-accent">lookup key</code></span>
                                    <input className={INPUT} placeholder="Paste order_id" value={searchId} onChange={(e) => setSearchId(e.target.value)} autoComplete="off" />
                                </label>
                                <button disabled={sState === "run"} className={`${BTN} border-line-strong hover:border-text hover:bg-glass`}>
                                    {sState === "run" ? "Searching…" : "Search order"}
                                </button>
                            </form>
                            {sErr && <div className="rounded-[6px] border border-failed/55 bg-failed-soft px-3 py-2.5 text-xs text-failed">{sErr}</div>}
                            {found && (
                                <table className="w-full animate-slide-up border-collapse overflow-hidden rounded-[8px] border border-line-strong bg-bg text-[13px] tabular-nums">
                                    <tbody>
                                    {Object.entries(found).map(([k, v]) => (
                                        <tr key={k} className="border-b border-line last:border-b-0">
                                            <th className="w-[38%] px-3 py-2 text-left text-xs font-normal text-text-2">{k}</th>
                                            <td className="px-3 py-2 break-words text-text">{typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}</td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            )}
                            <div className="flex items-center justify-between border-t border-line pt-3 text-[11px] text-text-2">
                                <code>GET {ORDER_API}/orders/:id</code>
                                <button type="button" className={BTN_SM} onClick={() => toast.show("Toast service", "UI check passed.")}>Test toast</button>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </>
    );
}

export default () => <ToastProvider><OrderDesk /></ToastProvider>;