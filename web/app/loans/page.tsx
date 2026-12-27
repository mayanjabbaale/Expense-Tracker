"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Loan = {
  id: number;
  direction: "lent" | "borrowed";
  person: string;
  amount: number;
  paid: number;
  due_on: string;
};

const money = new Intl.NumberFormat("en-UG", {
  style: "currency",
  currency: "UGX",
  maximumFractionDigits: 0,
});
const today = () => new Date().toLocaleDateString("en-CA");
const field = "w-full rounded-lg border border-line bg-card px-3 py-2 placeholder:text-muted";
const json = { "Content-Type": "application/json" };

export default function Loans() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [direction, setDirection] = useState("lent");
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [payments, setPayments] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/loans");
    if (!res.ok) throw new Error();
    setLoans(await res.json());
  }, []);

  useEffect(() => {
    load().catch(() => setError("Couldn't load loans. Reload to try again."));
  }, [load]);

  async function send(url: string, method: string, body?: object) {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: json, body: body && JSON.stringify(body) });
      if (!res.ok) throw new Error();
      await load();
      setError("");
      return true;
    } catch {
      setError("That didn't work. Reload and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const ok = await send("/api/loans", "POST", {
      direction,
      person,
      amount: Number(amount),
      due_on: date,
    });
    if (ok) {
      setPerson("");
      setAmount("");
      setDate("");
    }
  }

  async function pay(e: FormEvent, id: number) {
    e.preventDefault();
    const ok = await send(`/api/loans/${id}/payments`, "POST", {
      amount: Number(payments[id]),
      paid_on: today(),
    });
    if (ok) setPayments((p) => ({ ...p, [id]: "" }));
  }

  const owed = (d: Loan["direction"]) =>
    loans.filter((l) => l.direction === d).reduce((t, l) => t + l.amount - l.paid, 0);

  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <h1 className="mb-6 font-serif text-4xl">Loans</h1>

      <div className="mb-8 grid grid-cols-2 gap-3">
        <div>
          <p className="text-sm text-muted">Owed to you</p>
          <p className="font-serif text-2xl tabular-nums">{money.format(owed("lent"))}</p>
        </div>
        <div>
          <p className="text-sm text-muted">You owe</p>
          <p className="font-serif text-2xl tabular-nums">{money.format(owed("borrowed"))}</p>
        </div>
      </div>

      <form onSubmit={add} className="grid grid-cols-2 gap-3">
        <select className={field} aria-label="Type" value={direction}
          onChange={(e) => setDirection(e.target.value)}>
          <option value="lent">I lent</option>
          <option value="borrowed">I borrowed</option>
        </select>
        <input className={field} required aria-label="Person or lender" placeholder="Person or lender"
          value={person} onChange={(e) => setPerson(e.target.value)} />
        <input className={field} type="text" inputMode="numeric" pattern="0*[1-9][0-9]*" required
          aria-label="Amount in UGX" placeholder="Amount (UGX)"
          value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
        <label className="flex items-center gap-2 text-sm text-muted">
          Due
          <input className={field} type="date" required
            value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button disabled={busy}
          className="col-span-2 rounded-lg bg-accent py-2 font-medium text-white disabled:opacity-50">
          Add loan
        </button>
      </form>

      {error && <p role="alert" className="mt-4 text-accent">{error}</p>}

      <ul className="mt-8 divide-y divide-line">
        {loans.map((l) => {
          const left = l.amount - l.paid;
          const overdue = left > 0 && l.due_on !== "" && l.due_on < today();
          return (
            <li key={l.id}
              className={`py-4 ${overdue ? "border-l-4 border-l-red-700 bg-red-50 px-3" : ""}`}>
              <div className="flex justify-between gap-4">
                <div className="min-w-0">
                  <p className="break-words font-serif text-lg">{l.person}</p>
                  <p className="text-sm text-muted">
                    {l.direction === "lent" ? "You lent" : "You borrowed"}{" "}
                    {money.format(l.amount)}
                  </p>
                  {l.due_on ? (
                    <p className={`text-sm ${overdue ? "font-medium text-red-700" : "text-muted"}`}>
                      {overdue ? "Overdue, was due " : "Due "}{l.due_on}
                    </p>
                  ) : (
                    <label className="text-sm text-muted">
                      Set due date{" "}
                      <input type="date" disabled={busy}
                        onBlur={(e) => e.target.value &&
                          send(`/api/loans/${l.id}/due`, "PUT", { due_on: e.target.value })} />
                    </label>
                  )}
                </div>
                <p className="shrink-0 font-serif text-xl tabular-nums">
                  {left === 0 ? "Settled" : money.format(left)}
                </p>
              </div>
              {left > 0 && (
                <form onSubmit={(e) => pay(e, l.id)} className="mt-2 flex gap-2">
                  <input className={field} type="text" inputMode="numeric" pattern="0*[1-9][0-9]*"
                    required aria-label={`Payment for ${l.person}`} placeholder="Payment amount"
                    value={payments[l.id] ?? ""}
                    onChange={(e) => setPayments((p) => ({ ...p, [l.id]: e.target.value.replace(/\D/g, "") }))} />
                  <button disabled={busy} className="shrink-0 rounded-lg border border-line px-3">
                    Record
                  </button>
                </form>
              )}
              <div className="mt-2 flex justify-end gap-3 text-sm text-muted">
                {l.paid > 0 && (
                  <button disabled={busy}
                    onClick={() => send(`/api/loans/${l.id}/payments/last`, "DELETE")}>
                    Undo last payment
                  </button>
                )}
                <button disabled={busy}
                  onClick={() =>
                    window.confirm(`Delete the loan with ${l.person}?`) &&
                    send(`/api/loans/${l.id}`, "DELETE")
                  }>
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}