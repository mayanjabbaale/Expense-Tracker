"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Expense = {
  id: number;
  amount: number;
  category: string;
  note: string;
  spent_on: string;
};

const CATEGORIES = ["Food", "Transport", "Betting site", "Airtime & data", "Other"];

const COLORS: Record<string, string> = {
  Food: "#a94f33",
  Transport: "#3f6f8f",
  Rent: "#6b5b95",
  Utilities: "#b0832a",
  "Airtime & data": "#4f7d5c",
  Other: "#8a8578",
};
const color = (c: string) => COLORS[c] ?? COLORS.Other;

const money = new Intl.NumberFormat("en-UG", {
  style: "currency",
  currency: "UGX",
  maximumFractionDigits: 0,
});

// YYYY-MM-DD in the browser's own time zone
const today = () => new Date().toLocaleDateString("en-CA");

const monthName = (m: string) =>
  new Date(`${m}-01T00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

const field = "w-full rounded-lg border border-line bg-card px-3 py-2 placeholder:text-muted";

export default function Home() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/expenses");
      if (!res.ok) throw new Error();
      setExpenses(await res.json());
      setError("");
    } catch {
      setError("Couldn't load expenses. Check that the API is running, then reload.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSpentOn(today());
    load();
  }, [load]);

  const [editingId, setEditingId] = useState<number | null>(null);

  const [month, setMonth] = useState("");
  const thisMonth = spentOn ? today().slice(0, 7) : "";
  const selected = month || thisMonth;
  const months = [...new Set([thisMonth, selected, ...expenses.map((x) => x.spent_on.slice(0, 7))])]
    .filter(Boolean)
    .sort()
    .reverse();
  const shown = expenses.filter((x) => x.spent_on.startsWith(selected));
  const total = shown.reduce((sum, x) => sum + x.amount, 0);
  const byCategory = Object.entries(
    shown.reduce<Record<string, number>>((acc, x) => {
      acc[x.category] = (acc[x.category] ?? 0) + x.amount;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const trend = selected
    ? Array.from({ length: 6 }, (_, i) => {
        const [y, m] = selected.split("-").map(Number);
        const key = new Date(y, m - 6 + i, 1).toLocaleDateString("en-CA").slice(0, 7);
        const inMonth = expenses.filter((x) => x.spent_on.startsWith(key));
        const sum = inMonth.reduce((t, x) => t + x.amount, 0);
        const parts = [...new Set(inMonth.map((x) => x.category))].sort().map((name) => ({
          name,
          sum: inMonth.filter((x) => x.category === name).reduce((t, x) => t + x.amount, 0),
        }));
        return { key, sum, parts };
      })
    : [];
  const peak = Math.max(1, ...trend.map((t) => t.sum));

  function reset() {
    setEditingId(null);
    setAmount("");
    setCategory(CATEGORIES[0]);
    setNote("");
    setSpentOn(today());
  }

  function edit(x: Expense) {
    setEditingId(x.id);
    setAmount(String(x.amount));
    setCategory(x.category);
    setNote(x.note);
    setSpentOn(x.spent_on);
    window.scrollTo({ top: 0 });
  }

  async function remove(x: Expense) {
    if (!window.confirm(`Delete ${x.note || x.category}, ${money.format(x.amount)}?`)) return;
    try {
      const res = await fetch(`/api/expenses/${x.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      if (editingId === x.id) reset();
      await load();
    } catch {
      setError("Couldn't delete the expense. Reload and try again.");
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId === null ? "/api/expenses" : `/api/expenses/${editingId}`;
      const res = await fetch(url, {
        method: editingId === null ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(amount),
          category,
          note: note.trim(),
          spent_on: spentOn,
        }),
      });
      if (!res.ok) throw new Error();
      setMonth(spentOn.slice(0, 7));
      reset();
      await load();
    } catch {
      setError("Couldn't save the expense. Check the API and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 className="mb-8 font-serif text-4xl">Expenses</h1>

      <form onSubmit={save} className="grid grid-cols-2 gap-3">
        <input
          className={field}
          type="text"
          inputMode="numeric"
          pattern="0*[1-9][0-9]*"
          required
          aria-label="Amount in UGX"
          placeholder="Amount (UGX)"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
        />
        <select
          className={field}
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          className={field}
          aria-label="Note"
          placeholder="Note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <input
          className={field}
          type="date"
          required
          aria-label="Date"
          value={spentOn}
          onChange={(e) => setSpentOn(e.target.value)}
        />
        <button
          className="col-span-2 rounded-lg bg-accent py-2 font-medium text-white hover:brightness-95 disabled:opacity-50"
          disabled={saving}
        >
          {saving ? "Saving…" : editingId === null ? "Add expense" : "Save changes"}
        </button>
        {editingId !== null && (
          <button type="button" onClick={reset} className="col-span-2 py-1 text-muted">
            Cancel
          </button>
        )}
      </form>

      {error && <p role="alert" className="mt-4 text-accent">{error}</p>}

      {selected && !loading && (
        <section className="mt-10">
          <select
            className="bg-transparent text-muted"
            aria-label="Month"
            value={selected}
            onChange={(e) => setMonth(e.target.value)}
          >
            {months.map((m) => (
              <option key={m} value={m}>{monthName(m)}</option>
            ))}
          </select>
          <p className="mt-1 font-serif text-4xl tabular-nums">{money.format(total)}</p>
          <div className="my-6 flex gap-3">
            {trend.map((t) => (
              <button
                key={t.key}
                onClick={() => setMonth(t.key)}
                aria-label={`${monthName(t.key)}: ${money.format(t.sum)}`}
                aria-pressed={t.key === selected}
                className="flex-1 text-center text-xs text-muted"
              >
                <span className="block">
                  {new Intl.NumberFormat("en", { notation: "compact" }).format(t.sum)}
                </span>
                <span className="my-1 flex h-32 items-end border-b border-line">
                  <span
                    className={`flex w-full flex-col-reverse overflow-hidden rounded-t ${
                      t.key === selected ? "" : "opacity-40"
                    }`}
                    style={{ height: `${(t.sum / peak) * 100}%` }}
                  >
                    {t.parts.map((p) => (
                      <span
                        key={p.name}
                        style={{ height: `${(p.sum / t.sum) * 100}%`, background: color(p.name) }}
                      />
                    ))}
                  </span>
                </span>
                {new Date(`${t.key}-01T00:00`).toLocaleDateString("en-GB", { month: "short" })}
              </button>
            ))}
          </div>
          <ul className="mt-4 space-y-3">
            {byCategory.map(([name, sum]) => (
              <li key={name}>
                <div className="flex justify-between gap-4 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: color(name) }} />
                    {name}
                  </span>
                  <span className="tabular-nums">{money.format(sum)}</span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-line">
                  <div
                    className="h-1 rounded-full"
                    style={{ width: `${(sum / total) * 100}%`, background: color(name) }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loading ? (
        <p className="mt-8 font-serif text-lg text-muted">Loading…</p>
      ) : shown.length === 0 && !error ? (
        <p className="mt-8 font-serif text-lg text-muted">No expenses this month. Add one above.</p>
      ) : (
        <ul className="mt-8 divide-y divide-line">
          {shown.map((x) => (
            <li key={x.id} className="flex items-baseline justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="break-words font-serif text-lg">{x.note || x.category}</p>
                <p className="text-sm text-muted">
                  <span
                    className="mr-2 inline-block h-2 w-2 rounded-full"
                    style={{ background: color(x.category) }}
                  />
                  {x.note ? `${x.category}, ${x.spent_on}` : x.spent_on}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-serif text-xl tabular-nums">{money.format(x.amount)}</p>
                <div className="flex justify-end gap-3 text-sm text-muted">
                  <button onClick={() => edit(x)} className="hover:text-accent">Edit</button>
                  <button onClick={() => remove(x)} className="hover:text-accent">Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}