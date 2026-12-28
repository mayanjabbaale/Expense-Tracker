"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Props<T> = {
  expenses: T[];
  renderList: (rows: T[]) => React.ReactNode;
};

const money = new Intl.NumberFormat("en-UG", {
  style: "currency",
  currency: "UGX",
  maximumFractionDigits: 0,
});

export default function CashSummary<T extends { amount: number; spent_on: string }>({
  expenses,
  renderList,
}: Props<T>) {
  const [period, setPeriod] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/cash");
      if (!res.ok) throw new Error();
      setLeft((await res.json()).left);
      setError("");
    } catch {
      setError("Couldn't load your cash balance.");
    }
  }, []);

  // Reload whenever expenses change.
  useEffect(() => {
    load();
  }, [load, expenses]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const amount = button?.value === "set" ? Number(input) : (left ?? 0) + Number(input);
    const res = await fetch("/api/cash", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount }),
    }).catch(() => null);
    if (!res?.ok) return setError("Couldn't save your cash.");
    setInput("");
    setOpen(false);
    await load();
  }

  const now = new Date();
  const today = now.toLocaleDateString("en-CA");
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const weekStart = monday.toLocaleDateString("en-CA");
  const rows = (from: string) =>
    expenses.filter((x) => x.spent_on >= from && x.spent_on <= today);
  const spent = (from: string) => rows(from).reduce((t, x) => t + x.amount, 0);
  const periods = [
    ["Today", today],
    ["This week", weekStart],
    ["This month", `${today.slice(0, 7)}-01`],
  ];
  const shownPeriod = periods.find(([label]) => label === period);

  return (
    <section className="mb-8">
      <p className="text-sm text-muted">Cash left</p>
      <p className={`font-serif text-4xl tabular-nums ${left !== null && left < 0 ? "text-red-700" : ""}`}>
        {left === null ? "Not set" : money.format(left)}
      </p>

      {open ? (
        <form onSubmit={save} className="mt-3 flex flex-wrap gap-2">
          <input
            className="w-full rounded-lg border border-line bg-card px-3 py-2"
            type="text"
            inputMode="numeric"
            required
            autoFocus
            aria-label="Cash amount"
            placeholder="Amount (UGX)"
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))}
          />
          <button value="add" className="rounded-full bg-accent px-5 py-2 text-white">Add</button>
          <button value="set" className="rounded-full border border-line px-4 py-2">Set as total</button>
          <button type="button" onClick={() => setOpen(false)} className="px-2 text-muted">
            Cancel
          </button>
        </form>
      ) : (
        <button onClick={() => setOpen(true)} className="mt-3 rounded-full border border-line px-4 py-1">
          + Add cash
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-accent">{error}</p>}

      <div className="mt-4 grid grid-cols-3 gap-2">
        {periods.map(([label, from]) => (
          <button
            key={label}
            onClick={() => setPeriod(period === label ? "" : label)}
            aria-expanded={period === label}
            className={`rounded-lg border p-2 text-left ${
              period === label ? "border-accent bg-card" : "border-line"
            }`}
          >
            <span className="block text-sm text-muted">
              {label} {period === label ? "▴" : "▾"}
            </span>
            <span className="block font-serif tabular-nums">{money.format(spent(from))}</span>
          </button>
        ))}
      </div>
      {shownPeriod && renderList(rows(shownPeriod[1]))}
    </section>
  );
}