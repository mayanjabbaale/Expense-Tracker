"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import CashSummary from "./CashSummary";

type Expense = {
  id: number;
  amount: number;
  category: string;
  note: string;
  spent_on: string;
};

const CATEGORIES = ["Meals", "Transport", "Personal", "Bets", "Airtime & data", "Other"];

const COLORS: Record<string, string> = {
  Food: "#a94f33",
  Transport: "#3f6f8f",
  Personal: "#6b5b95",
  Bets: "#b0832a",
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

  const [open, setOpen] = useState(false);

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

  function reset() {
    setOpen(false);
    setAmount("");
    setCategory(CATEGORIES[0]);
    setNote("");
    setSpentOn(today());
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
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

  const focusAmount = () => setTimeout(() => document.getElementById("amount")?.focus(), 0);

  function addMore(date: string, name: string) {
    reset();
    setCategory(name);
    setSpentOn(date);
    setOpen(true);
    focusAmount();
  }

  function renderGroups(rows: Expense[]) {
    if (rows.length === 0) return <p className="py-3 text-muted">No expenses.</p>;
    const groups = new Map<string, Expense[]>();
    for (const x of rows) {
      const key = x.category;
      groups.set(key, [...(groups.get(key) ?? []), x]);
    }
    return (
      <ul className="divide-y divide-line">
        {[...groups].map(([key, items]) => {
          const name = key;
          return (
            <li key={key} className="flex items-start gap-3 py-3">
              <details className="min-w-0 flex-1">
                <summary className="flex cursor-pointer justify-between gap-3">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-serif text-lg">
                      <span className="h-2 w-2 rounded-full" style={{ background: color(name) }} />
                      {name}
                    </span>
                    <span className="text-sm text-muted">
                      {items.length} {items.length === 1 ? "entry" : "entries"}
                    </span>
                  </span>
                  <span className="shrink-0 font-serif text-lg tabular-nums">
                    {money.format(items.reduce((t, x) => t + x.amount, 0))}
                  </span>
                </summary>
                <ul className="mt-2 space-y-2 pl-4 text-sm">
                  {Object.entries(
                    items.reduce<Record<string, number>>((acc, x) => {
                      acc[x.spent_on] = (acc[x.spent_on] ?? 0) + x.amount;
                      return acc;
                    }, {}),
                  ).map(([date, sum]) => (
                    <li key={date} className="flex justify-between gap-3">
                      <span>{date}</span>
                      <span className="tabular-nums">{money.format(sum)}</span>
                    </li>
                  ))}
                </ul>
              </details>
              <button
                onClick={() => addMore(today(), name)}
                aria-label={`Add ${name} expense for today`}
                className="h-8 w-8 shrink-0 rounded-full border border-line text-lg"
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 className="mb-8 font-serif text-4xl">Expenses</h1>

      <CashSummary expenses={expenses} renderList={renderGroups} />

      {open ? (
        <form onSubmit={save} className="grid grid-cols-2 gap-3">
          <input
            className={field}
            id="amount"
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
            {saving ? "Saving…" : "Add expense"}
          </button>
          <button type="button" onClick={reset} className="col-span-2 py-1 text-muted">
            Cancel
          </button>
        </form>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="rounded-full bg-accent px-5 py-2 font-medium text-white"
        >
          + Add expense
        </button>
      )}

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
          {total === 0 ? (
            <p className="mt-4 text-muted">No expenses this month.</p>
          ) : (
            <div className="mt-6 flex flex-col items-center gap-5">
              <div
                aria-hidden="true"
                className="h-52 w-52 rounded-full"
                style={{
                  background: `conic-gradient(${byCategory
                    .map(([name, sum], i) => {
                      const from = byCategory.slice(0, i).reduce((t, c) => t + c[1], 0);
                      return `${color(name)} ${(from / total) * 100}% ${((from + sum) / total) * 100}%`;
                    })
                    .join(", ")})`,
                }}
              />
              <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                {byCategory.map(([name, sum]) => (
                  <li key={name} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: color(name) }} />
                    {name} {Math.round((sum / total) * 100)}%
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {loading && <p className="mt-8 text-muted">Loading…</p>}
    </main>
  );
}