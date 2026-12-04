import { useEffect, useRef, useState } from "react";
import {
  Plus,
  ShoppingCart,
  Trash2,
  Printer,
  ShieldCheck,
  Pencil,
  Camera,
  Loader2,
} from "lucide-react";
import api, { errMsg } from "../api";
import { rs, toMinor, ymd, shrinkImage } from "../utils";
import { useToast } from "../components/DataPage";
import PageHeading from "../components/PageHeading";
import { SkeletonRows } from "../components/LoadingSkeleton";
const Lbl = ({ t, children, cls = "" }) => (
  <label className={`block ${cls}`}>
    <span className="lbl">{t}</span>
    {children}
  </label>
);
const groupSaleLines = (lines) => {
  const grouped = new Map();
  for (const line of lines) {
    const key = String(line.product);
    const existing = grouped.get(key);
    if (existing) existing.qty += line.qty;
    else grouped.set(key, { ...line });
  }
  return [...grouped.values()];
};
// kind = 'sales' | 'purchases'. Sales choose the price per line; the product's default price is only a suggestion.
export default function TradePage({ kind, staff = false, cashier = false }) {
  const sale = kind === "sales";
  const [rows, setRows] = useState([]);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [prods, setProds] = useState([]);
  const [parties, setParties] = useState([]);
  const [accts, setAccts] = useState([]);
  const [f, setF] = useState(null);
  const [ed, setEd] = useState(null);
  const [toast, show] = useToast();
  const [pay, setPay] = useState(null);
  const [cfg, setCfg] = useState({});
  const [rt, setRt] = useState(null);
  const [showDel, setShowDel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const saveKeyRef = useRef(null);
  const load = () => {
    setRowsLoading(true);
    return api
      .get(`/${kind}${!sale && showDel ? "?include=deleted" : ""}`)
      .then((r) => setRows(r.data))
      .catch((e) => show(errMsg(e), true))
      .finally(() => setRowsLoading(false));
  };
  useEffect(() => {
    load();
    api.get("/products?limit=500").then((r) => setProds(r.data.items));
    api.get(sale ? "/customers" : "/suppliers").then((r) => setParties(r.data));
    api.get("/accounts").then((r) => setAccts(r.data));
    api.get("/settings").then((r) => setCfg(r.data));
  }, [kind, showDel]);
  const channels = cfg.salesChannels?.length ? cfg.salesChannels : ["Direct"];
  const methods = cfg.paymentMethods?.length ? cfg.paymentMethods : ["Cash"];
  const blank = () => ({
    lines: [{ product: "", qty: 1, price: "" }],
    discount: "",
    extra: "",
    paid: "",
    account: accts[0]?._id || "",
    party: "",
    name: "",
    phone: "",
    channel: "Direct",
    due: "",
    method: "Cash",
    date: ymd(new Date()),
    notes: "",
    billTotal: null,
    billNumber: "",
    billFile: null,
    dup: null,
  });
  const total = f
    ? f.lines.reduce((a, l) => a + l.qty * toMinor(l.price), 0) -
      toMinor(f.discount) +
      toMinor(f.extra)
    : 0;
  const setLine = (i, p) =>
    setF({
      ...f,
      lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)),
    });
  const scanBill = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const small = await shrinkImage(file);
      const fd = new FormData();
      fd.append("bill", small);
      const { data } = await api.post("/purchases/scan-bill", fd, {
        timeout: 120000, // AI bill reading can be slow
      });
      setF((p) => ({
        ...p,
        party: data.supplier?.id || p.party,
        date: data.billDate || p.date,
        discount: data.discount ? String(data.discount / 100) : p.discount,
        extra: data.extraCosts ? String(data.extraCosts / 100) : p.extra,
        billNumber: data.billNumber || p.billNumber,
        notes:
          data.supplierName && !data.supplier
            ? `Supplier on bill: ${data.supplierName}`
            : p.notes,
        billTotal: data.grandTotal,
        billFile: small,
        dup: data.duplicateOf || null,
        lines: data.items.map((it) => ({
          product: it.product?.id || "",
          qty: it.qty,
          price: it.unitPrice ? String(it.unitPrice / 100) : "",
          hint: it.name,
          confidence: it.product?.confidence ?? 0,
          avg: it.product?.avgCost ?? null,
        })),
      }));
      show(
        `Read ${data.items.length} item${data.items.length === 1 ? "" : "s"} from the bill. Please check everything before saving.`,
      );
    } catch (er) {
      show(errMsg(er), true);
    } finally {
      setBusy(false);
    }
  };
  const createFromHint = async (i, l) => {
    const sku = window.prompt(
      `New product "${l.hint}"\nSKU / product code:`,
      `NEW-${Date.now().toString().slice(-6)}`,
    );
    if (!sku) return;
    const price = window.prompt("Selling price (Rs.):");
    if (price == null || price === "") return;
    try {
        const r = await api.post(
          "/products",
          {
            name: l.hint,
            sku,
            sellingPrice: toMinor(price),
          },
          { headers: { "Idempotency-Key": crypto.randomUUID() } },
        );
      const n = await api.get("/products?limit=500");
      setProds(n.data.items);
      setLine(i, { product: r.data._id, confidence: 1 });
      show("Product created");
    } catch (er) {
      show(errMsg(er), true);
    }
  };
  const act = async (fn, msg) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await fn();
      show(msg);
      setPay(null);
      setEd(null);
      load();
    } catch (er) {
      show(errMsg(er), true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    const lines = f.lines.map((l) => ({
      product: l.product,
      qty: Number(l.qty),
      unitPrice: toMinor(l.price),
    }));
    const paid = toMinor(f.paid);
    const body = sale
      ? {
          lines,
          customer: f.party || undefined,
          customerName: f.name || undefined,
          customerPhone: f.phone || undefined,
          channel: f.channel,
          date: f.date || undefined,
          notes: f.notes || undefined,
          discount: toMinor(f.discount),
          charges: toMinor(f.extra),
          paid,
          account: paid ? f.account : undefined,
          method: f.method,
        }
      : {
          lines,
          supplier: f.party,
          billNumber: f.billNumber || undefined,
          date: f.date || undefined,
          notes: f.notes || undefined,
          discount: toMinor(f.discount),
          extraCosts: toMinor(f.extra),
          paid,
          account: paid ? f.account : undefined,
          method: f.method,
          dueDate: f.due || undefined,
        };
    act(async () => {
      const send = (extra) =>
        api.post(
          `/${kind}`,
          { ...body, ...extra },
          { headers: { "Idempotency-Key": saveKeyRef.current } },
        );
      let r;
      try {
        r = await send();
      } catch (er) {
        if (
          er.response?.status === 409 &&
          window.confirm(`${er.response.data.error}\n\nSave it again anyway?`)
        )
          r = await send({ allowDuplicate: true });
        else throw er;
      }
      if (!sale && f.billFile) {
        const fd = new FormData();
        fd.append("bill", f.billFile);
        try {
          await api.post(`/purchases/${r.data._id}/bill`, fd);
        } catch {
          show("Saved, but the bill photo could not be attached", true);
        }
      }
      setF(null);
    }, "Saved");
  };
  const saveEdit = (e) => {
    e.preventDefault();
    const b = sale
      ? {
          customerName: ed.name,
          customerPhone: ed.phone,
          channel: ed.channel,
          notes: ed.notes || "",
          date: ed.date,
        }
      : { notes: ed.notes || "", dueDate: ed.due || undefined, date: ed.date };
    Object.keys(b).forEach(
      (k) =>
        (b[k] === undefined || (b[k] === "" && k !== "notes")) && delete b[k],
    );
    act(() => api.put(`/${kind}/${ed.id}`, b), "Changes saved");
  };
  const heads = [
    "No.",
    "Date",
    sale ? "Customer" : "Supplier",
    "Total",
    "Paid",
    "Outstanding",
    "Status",
    "Actions",
  ];
  return (
    <div>
      {toast}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <PageHeading
          title={cashier ? "Cashier" : sale ? "Sales" : "Purchases"}
          subtitle={
            cashier
              ? "Create a sale and record customer payments."
              : sale
                ? "Review sales, payments and customer balances."
                : "Manage supplier purchases and stock intake."
          }
          icon={ShoppingCart}
          className="mr-auto"
        />
        <div className="flex items-center gap-3">
          {!sale && (
            <label className="text-sm flex items-center gap-1 text-slate-600">
              <input
                type="checkbox"
                checked={showDel}
                onChange={(e) => setShowDel(e.target.checked)}
              />
              Show deleted
            </label>
          )}
          <button
            className="btn"
            onClick={() => {
              saveKeyRef.current = crypto.randomUUID();
              setF(blank());
            }}
          >
            <Plus size={16} />
            New {sale ? "sale" : "purchase"}
          </button>
        </div>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead>
            <tr>
              {heads.map((h) => (
                <th
                  key={h}
                  className={`th ${["Total", "Paid", "Outstanding", "Actions"].includes(h) ? "text-right" : ""}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowsLoading ? (
              <SkeletonRows columns={heads.length} rows={6} />
            ) : !rows.length ? (
              <tr>
                <td className="td text-slate-500 text-center py-8" colSpan={8}>
                  No records yet.
                </td>
              </tr>
            ) : null}
            {!rowsLoading && rows.map((r) => (
              <tr
                key={r._id}
                className={`hover:bg-slate-50 ${r.deleted ? "opacity-50 line-through" : ""}`}
              >
                <td className="td font-medium">{r.invoice || r.number}</td>
                <td className="td whitespace-nowrap">{ymd(r.date)}</td>
                <td className="td">
                  {sale ? r.customerName || "—" : r.supplier?.name}
                </td>
                <td className="td num">{rs(r.total)}</td>
                <td className="td num">{rs(r.paid)}</td>
                <td className="td num">{rs(r.total - r.paid)}</td>
                <td className="td capitalize">
                  {r.status === "cancelled"
                    ? "cancelled"
                    : r.paymentStatus || r.status}
                </td>
                <td className="td">
                  <div className="flex flex-wrap justify-end gap-1">
                    {r.status !== "cancelled" && !r.deleted && (
                      <button
                        className="btn-ghost"
                        onClick={() =>
                          setEd({
                            id: r._id,
                            name: r.customerName || "",
                            phone: r.customerPhone || "",
                            channel: r.channel || "Direct",
                            notes: r.notes || "",
                            due: r.dueDate ? ymd(r.dueDate) : "",
                            date: ymd(r.date),
                          })
                        }
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                    )}
                    {!sale && r.billFile && (
                      <button
                        className="btn-ghost"
                        onClick={async () => {
                          const opened = window.open("", "_blank");
                          try {
                            const x = await api.get(
                              `/purchases/${r._id}/bill`,
                              { responseType: "blob" },
                            );
                            const url = URL.createObjectURL(x.data);
                            if (opened) {
                              opened.location.href = url;
                              window.setTimeout(() => URL.revokeObjectURL(url), 60000);
                            } else {
                              const a = document.createElement("a");
                              a.href = url;
                              a.target = "_blank";
                              a.rel = "noopener";
                              a.click();
                              window.setTimeout(() => URL.revokeObjectURL(url), 60000);
                            }
                          } catch (er) {
                            opened?.close();
                            show(
                              er.response?.status === 404
                                ? "Bill file is missing from storage"
                                : errMsg(er),
                              true,
                            );
                          }
                        }}
                      >
                        View bill
                      </button>
                    )}
                    {r.status !== "cancelled" &&
                      !r.deleted &&
                      r.total > r.paid && (
                        <button
                          className="btn-ghost"
                          onClick={() =>
                            setPay({
                              id: r._id,
                              amount: "",
                              account: accts[0]?._id,
                              method: methods[0],
                              key: crypto.randomUUID(),
                            })
                          }
                        >
                          Add payment
                        </button>
                      )}
                    {!sale && !r.deleted && (
                      <button
                        className="btn-ghost text-red-600"
                        onClick={() =>
                          window.confirm(
                            `Delete purchase ${r.number}?\n\nThe stock it added will be removed, any payments you made will be recorded as supplier refunds in your accounts, and it will no longer count in totals. A record is kept for auditing.`,
                          ) &&
                          act(
                            () => api.delete(`/purchases/${r._id}`),
                            "Purchase deleted",
                          )
                        }
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    )}
                    {sale && !staff && r.status !== "cancelled" && (
                      <button
                        className="btn-ghost"
                        onClick={() =>
                          setRt({
                            s: { ...r, lines: groupSaleLines(r.lines) },
                            q: {},
                            restock: true,
                            account: accts[0]?._id,
                            reason: "",
                            key: crypto.randomUUID(),
                          })
                        }
                      >
                        Return
                      </button>
                    )}
                    {sale && !staff && r.status !== "cancelled" && (
                      <button
                        className="btn-ghost"
                        onClick={() =>
                          window.confirm(
                            "Cancel this sale? Stock is restored and receipts are refunded in the ledger.",
                          ) &&
                          act(
                            () => api.post(`/sales/${r._id}/cancel`),
                            "Cancelled",
                          )
                        }
                      >
                        Cancel
                      </button>
                    )}
                    {sale && (
                      <button
                        className="btn-ghost"
                        title="Invoice"
                        onClick={() =>
                          window.open(`/invoice/${r._id}`, "_blank")
                        }
                      >
                        <Printer size={14} />
                      </button>
                    )}
                    {sale && (
                      <button
                        className="btn-ghost"
                        title="Warranty certificate"
                        onClick={() =>
                          window.open(`/warranty/${r._id}`, "_blank")
                        }
                      >
                        <ShieldCheck size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {(() => {
            const live = rows.filter(
              (r) => r.status !== "cancelled" && !r.deleted,
            );
            const sum = (k) => live.reduce((a, r) => a + (r[k] || 0), 0);
            return (
              live.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-50 font-semibold text-navy">
                    <td className="td border-t-2 border-slate-300" colSpan={3}>
                      Total ({live.length} active)
                    </td>
                    <td className="td num border-t-2 border-slate-300">
                      {rs(sum("total"))}
                    </td>
                    <td className="td num border-t-2 border-slate-300">
                      {rs(sum("paid"))}
                    </td>
                    <td className="td num border-t-2 border-slate-300">
                      {rs(sum("total") - sum("paid"))}
                    </td>
                    <td
                      className="td border-t-2 border-slate-300"
                      colSpan={2}
                    />
                  </tr>
                </tfoot>
              )
            );
          })()}
        </table>
      </div>
      {ed && (
        <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4">
          <form className="card w-full max-w-md space-y-3" onSubmit={saveEdit}>
            <h2 className="font-bold text-navy">
              Edit {sale ? "sale" : "purchase"} details
            </h2>
            <Lbl t="Date">
              <input
                className="input"
                type="date"
                value={ed.date}
                onChange={(e) => setEd({ ...ed, date: e.target.value })}
              />
            </Lbl>
            {sale ? (
              <>
                <Lbl t="Customer name">
                  <input
                    className="input"
                    value={ed.name}
                    onChange={(e) => setEd({ ...ed, name: e.target.value })}
                  />
                </Lbl>
                <Lbl t="Phone">
                  <input
                    className="input"
                    value={ed.phone}
                    onChange={(e) => setEd({ ...ed, phone: e.target.value })}
                  />
                </Lbl>
                <Lbl t="Sales channel">
                  <select
                    className="input"
                    value={ed.channel}
                    onChange={(e) => setEd({ ...ed, channel: e.target.value })}
                  >
                    {channels.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Lbl>
              </>
            ) : (
              <Lbl t="Payment due date">
                <input
                  className="input"
                  type="date"
                  value={ed.due}
                  onChange={(e) => setEd({ ...ed, due: e.target.value })}
                />
              </Lbl>
            )}
            <Lbl t="Notes">
              <textarea
                className="input"
                value={ed.notes}
                onChange={(e) => setEd({ ...ed, notes: e.target.value })}
              />
            </Lbl>
            <p className="text-xs text-slate-500">
              Items, prices and payments are locked to protect stock and money
              records. To change them,{" "}
              {sale
                ? "cancel or return this sale"
                : "record a correcting purchase"}{" "}
              and enter it again.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setEd(null)}
              >
                Cancel
              </button>
              <button className="btn" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}
      {rt && (
        <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4">
          <form
            className="card w-full max-w-lg space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const lines = Object.entries(rt.q)
                .filter(([, n]) => Number(n) > 0)
                .map(([product, n]) => ({ product, qty: Number(n) }));
              if (!lines.length)
                return show("Enter a quantity to return", true);
              act(async () => {
                await api.post(`/sales/${rt.s._id}/returns`, {
                  lines,
                  restock: rt.restock,
                  account: rt.account,
                  reason: rt.reason || undefined,
                }, { headers: { "Idempotency-Key": rt.key } });
                setRt(null);
              }, "Return processed");
            }}
          >
            <h2 className="font-bold text-navy">
              Return items — {rt.s.invoice}
            </h2>
            {rt.s.lines.map((l) => (
              <div
                key={l.product}
                className="grid grid-cols-12 gap-2 items-center text-sm"
              >
                <span className="col-span-8">
                  {prods.find((p) => p._id === l.product)?.name || "Product"}{" "}
                  <span className="text-slate-400">
                    (sold {l.qty} @ {rs(l.unitPrice)})
                  </span>
                </span>
                <input
                  className="input col-span-4"
                  type="number"
                  min="0"
                  max={l.qty}
                  placeholder="Qty back"
                  value={rt.q[l.product] ?? ""}
                  onChange={(e) =>
                    setRt({
                      ...rt,
                      q: { ...rt.q, [l.product]: e.target.value },
                    })
                  }
                />
              </div>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={rt.restock}
                onChange={(e) => setRt({ ...rt, restock: e.target.checked })}
              />
              Put items back in stock (untick if damaged)
            </label>
            <Lbl t="Refund paid from">
              <select
                className="input"
                value={rt.account}
                onChange={(e) => setRt({ ...rt, account: e.target.value })}
              >
                {accts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Lbl>
            <Lbl t="Reason">
              <input
                className="input"
                value={rt.reason}
                onChange={(e) => setRt({ ...rt, reason: e.target.value })}
              />
            </Lbl>
            <p className="text-xs text-slate-500">
              A return reduces the sale total and customer balance. Cash is
              refunded only if payments received exceed the revised sale total;
              unpaid returns simply reduce the amount still owed.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setRt(null)}
              >
                Cancel
              </button>
              <button className="btn" disabled={saving}>
                {saving ? "Saving…" : "Process return"}
              </button>
            </div>
          </form>
        </div>
      )}
      {pay && (
        <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4">
          <form
            className="card w-full max-w-sm space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              act(
                () =>
                  api.post(
                    sale
                      ? `/sales/${pay.id}/payments`
                      : `/suppliers/purchases/${pay.id}/payments`,
                    {
                      amount: toMinor(pay.amount),
                      account: pay.account,
                      method: pay.method,
                    },
                    { headers: { "Idempotency-Key": pay.key } },
                  ),
                "Payment recorded",
              );
            }}
          >
            <h2 className="font-bold text-navy">Record payment</h2>
            <Lbl t="Amount (Rs.)">
              <input
                className="input"
                type="number"
                step="0.01"
                min="0.01"
                value={pay.amount}
                onChange={(e) => setPay({ ...pay, amount: e.target.value })}
                required
              />
            </Lbl>
            <Lbl t="Payment method">
              <select
                className="input"
                value={pay.method}
                onChange={(e) => setPay({ ...pay, method: e.target.value })}
              >
                {methods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Lbl>
            <Lbl t="Account">
              <select
                className="input"
                value={pay.account}
                onChange={(e) => setPay({ ...pay, account: e.target.value })}
              >
                {accts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Lbl>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setPay(null)}
              >
                Cancel
              </button>
              <button className="btn" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
      {f && (
        <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4">
          <form
            onSubmit={submit}
            className="card w-full max-w-3xl max-h-[92vh] overflow-y-auto space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-navy">
                New {sale ? "sale" : "purchase"}
              </h2>
              {!sale && (
                <label
                  className={`btn-ghost cursor-pointer ${busy ? "opacity-60 pointer-events-none" : ""}`}
                >
                  {busy ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Camera size={16} />
                  )}
                  {busy ? "Reading bill…" : "Scan bill (photo or PDF)"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    capture="environment"
                    className="hidden"
                    onChange={scanBill}
                    disabled={busy}
                  />
                </label>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Lbl t={sale ? "Customer (saved)" : "Supplier"}>
                <select
                  className="input"
                  required={!sale}
                  value={f.party}
                  onChange={(e) => setF({ ...f, party: e.target.value })}
                >
                  <option value="">{sale ? "None" : "Select supplier"}</option>
                  {parties.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Lbl>
              {sale ? (
                <>
                  <Lbl t="Customer name">
                    <input
                      className="input"
                      value={f.name}
                      onChange={(e) => setF({ ...f, name: e.target.value })}
                    />
                  </Lbl>
                  <Lbl t="Phone">
                    <input
                      className="input"
                      value={f.phone}
                      onChange={(e) => setF({ ...f, phone: e.target.value })}
                    />
                  </Lbl>
                  <Lbl t="Sales channel">
                    <select
                      className="input"
                      value={f.channel}
                      onChange={(e) => setF({ ...f, channel: e.target.value })}
                    >
                      {channels.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Lbl>
                </>
              ) : (
                <Lbl t="Payment due date">
                  <input
                    className="input"
                    type="date"
                    value={f.due}
                    onChange={(e) => setF({ ...f, due: e.target.value })}
                  />
                </Lbl>
              )}
            </div>
            {f.dup && (
              <div className="text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 text-sm">
                This bill number was already recorded as <b>{f.dup.number}</b> (
                {ymd(f.dup.date)}). Check you are not entering the same bill
                twice.
              </div>
            )}
            {f.billFile && (
              <div className="text-xs text-slate-500">
                The bill photo will be saved with this purchase.
              </div>
            )}
            <div className="grid sm:grid-cols-3 gap-3">
              <Lbl t={sale ? "Sale date" : "Purchase date"}>
                <input
                  className="input"
                  type="date"
                  value={f.date}
                  onChange={(e) => setF({ ...f, date: e.target.value })}
                />
              </Lbl>
              {!sale && (
                <Lbl t="Bill / invoice no.">
                  <input
                    className="input"
                    value={f.billNumber}
                    onChange={(e) => setF({ ...f, billNumber: e.target.value })}
                  />
                </Lbl>
              )}
              <Lbl t="Notes" cls={sale ? "sm:col-span-2" : ""}>
                <input
                  className="input"
                  value={f.notes}
                  onChange={(e) => setF({ ...f, notes: e.target.value })}
                />
              </Lbl>
            </div>
            <div>
              <div className="grid grid-cols-12 gap-2 mb-1 text-xs font-medium text-slate-500">
                <span className="col-span-6">Product</span>
                <span className="col-span-2">Qty</span>
                <span className="col-span-3">Unit price (Rs.)</span>
                <span className="col-span-1" />
              </div>
              {f.lines.map((l, i) => (
                <div
                  key={i}
                  className="grid grid-cols-12 gap-2 items-center mb-2"
                >
                  <select
                    className="input col-span-6"
                    required
                    value={l.product}
                    onChange={(e) => {
                      const p = prods.find((x) => x._id === e.target.value);
                      setLine(i, {
                        product: e.target.value,
                        avg: p?.avgCost ?? null,
                        price: p
                          ? (
                              (sale ? p.sellingPrice : p.avgCost) / 100
                            ).toString()
                          : "",
                      });
                    }}
                  >
                    <option value="">Select product</option>
                    {prods.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.qty} in stock)
                      </option>
                    ))}
                  </select>
                  <input
                    className="input col-span-2"
                    type="number"
                    min="1"
                    value={l.qty}
                    onChange={(e) => setLine(i, { qty: e.target.value })}
                  />
                  <input
                    className="input col-span-3"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={l.price}
                    onChange={(e) => setLine(i, { price: e.target.value })}
                  />
                  <button
                    type="button"
                    className="col-span-1 flex justify-center text-slate-500 disabled:opacity-30"
                    onClick={() =>
                      setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })
                    }
                    disabled={f.lines.length < 2}
                  >
                    <Trash2 size={16} />
                  </button>
                  {!sale &&
                    l.product &&
                    l.avg > 0 &&
                    l.price &&
                    Math.abs(toMinor(l.price) - l.avg) / l.avg >= 0.1 && (
                      <div className="col-span-12 text-xs text-amber-600 font-medium -mt-1">
                        Cost {toMinor(l.price) > l.avg ? "up" : "down"}{" "}
                        {Math.round(
                          (Math.abs(toMinor(l.price) - l.avg) / l.avg) * 100,
                        )}
                        % compared with your average {rs(l.avg)}. Check the
                        price.
                      </div>
                    )}
                  {l.hint && (
                    <div className="col-span-12 text-xs flex flex-wrap items-center gap-2 -mt-1">
                      <span className="text-slate-500">
                        Bill says: “{l.hint}”
                      </span>
                      {!l.product ? (
                        <>
                          <span className="text-red-600 font-medium">
                            No matching product — pick one above or
                          </span>
                          <button
                            type="button"
                            className="text-brand underline"
                            onClick={() => createFromHint(i, l)}
                          >
                            create it
                          </button>
                        </>
                      ) : (
                        l.confidence < 0.8 && (
                          <span className="text-amber-600 font-medium">
                            Check this match
                          </span>
                        )
                      )}
                      {!l.price && (
                        <span className="text-red-600 font-medium">
                          Price not read — enter it
                        </span>
                      )}
                    </div>
                  )}
                  {sale &&
                    prods.find((x) => x._id === l.product)?.studentPrice && (
                      <button
                        type="button"
                        className="col-span-12 text-xs text-brand text-left"
                        onClick={() =>
                          setLine(i, {
                            price: (
                              prods.find((x) => x._id === l.product)
                                .studentPrice / 100
                            ).toString(),
                          })
                        }
                      >
                        Use student price
                      </button>
                    )}
                </div>
              ))}
              <button
                type="button"
                className="btn-ghost"
                onClick={() =>
                  setF({
                    ...f,
                    lines: [...f.lines, { product: "", qty: 1, price: "" }],
                  })
                }
              >
                <Plus size={14} />
                Add line
              </button>
            </div>
            <div className="grid sm:grid-cols-5 gap-3">
              <Lbl t="Discount (Rs.)">
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={f.discount}
                  onChange={(e) => setF({ ...f, discount: e.target.value })}
                />
              </Lbl>
              <Lbl
                t={
                  sale ? "Delivery / extra charges" : "Transport & other costs"
                }
              >
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={f.extra}
                  onChange={(e) => setF({ ...f, extra: e.target.value })}
                />
              </Lbl>
              <Lbl t="Paid now (Rs.)">
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={f.paid}
                  onChange={(e) => setF({ ...f, paid: e.target.value })}
                />
              </Lbl>
              <Lbl t="Account">
                <select
                  className="input"
                  value={f.account}
                  onChange={(e) => setF({ ...f, account: e.target.value })}
                >
                  {accts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Lbl>
              <Lbl t="Payment method">
                <select
                  className="input"
                  value={f.method}
                  onChange={(e) => setF({ ...f, method: e.target.value })}
                >
                  {methods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Lbl>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <div className="text-sm">
                Total <b>{rs(total)}</b> · Outstanding{" "}
                <b>{rs(total - toMinor(f.paid))}</b>
                {f.billTotal != null && Math.abs(f.billTotal - total) > 100 && (
                  <div className="text-amber-600 text-xs mt-1">
                    Bill total read as {rs(f.billTotal)} — differs from this
                    form. Check quantities, prices, discount and transport.
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setF(null)}
                >
                  Cancel
                </button>
                <button className="btn" disabled={saving || busy}>
                  {saving ? "Saving…" : `Save ${sale ? "sale" : "purchase"}`}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
