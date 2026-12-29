import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { approxUsd } from "@/lib/money";
import { getUsdRate } from "@/lib/usd-rate.functions";
import { digits, first, Icon, money, Obj, todayIso, useWords, word, type IconName } from "./base";
import { useCabWords } from "./cab-words";
import type { Room } from "./Cabinet";
import { isPast } from "./MyTrips";

const KINDS = [["food", "eat"], ["transport", "car"], ["accommodation", "bed"], ["souvenirs", "gift"], ["other", "oth"]] as const satisfies readonly (readonly [string, IconName])[];
type Kind = (typeof KINDS)[number][0];
type Spent = { id: string; category: Kind; amount: number; note: string | null; currency: string; spent_on: string; created_at: string };

/** Expenses stay in the currency they were typed in: one wallet per currency, like in the app. */
export function WalletPage({ uid, data: { mine } }: Room) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const client = useQueryClient(), key = ["my-wallet", uid];
  const rate = useQuery({ queryKey: ["usd-rate"], queryFn: () => getUsdRate(), staleTime: 3600000 }).data;
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [a, b] = await Promise.all([
        supabase.from("trip_wallets").select("id,currency").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("wallet_expenses").select("id,wallet_id,category,amount,note,spent_on,created_at").eq("user_id", uid).order("spent_on", { ascending: false }).order("created_at", { ascending: false }),
      ]);
      if (a.error ?? b.error) throw a.error ?? b.error;
      return { wallets: a.data ?? [], spent: (b.data ?? []).map((x) => ({ ...x, amount: Number(x.amount), currency: a.data?.find((k) => k.id === x.wallet_id)?.currency ?? "UZS" })) as (Spent & { wallet_id: string })[] };
    },
  });
  const [kind, setKind] = useState<Kind>("food"), [usd, setUsd] = useState(false), [amount, setAmount] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);

  const spent = q.data?.spent ?? [], tours = mine.all.filter((b) => isPast(b) && b.total);
  const sums = (x: { amount: number; currency: string }) => (x.currency === "UZS" ? x.amount : x.currency === "USD" && rate ? x.amount * rate : null);
  const show = (n: number, cur: string) => (cur === "UZS" ? money(n, lang) : cur === "USD" ? `$${n % 1 ? n.toFixed(2) : digits(n, lang)}` : `${digits(n, lang)}\u00a0${cur}`);
  const total = spent.reduce((n, x) => n + (sums(x) ?? 0), tours.reduce((n, b) => n + b.total!, 0));
  // Without a rate a foreign amount is shown next to the total instead of being guessed.
  const rest = spent.reduce<Record<string, number>>((o, x) => { if (sums(x) == null) o[x.currency] = (o[x.currency] ?? 0) + x.amount; return o; }, {});
  const bars: { k: string; icon: IconName; text: string; n: number }[] = [
    { k: "tours", icon: "tk" as const, text: c("tours"), n: tours.reduce((n, b) => n + b.total!, 0) },
    ...KINDS.map(([k, icon]) => ({ k, icon, text: c(k), n: spent.filter((x) => x.category === k).reduce((n, x) => n + (sums(x) ?? 0), 0) })),
  ].filter((x) => x.n > 0);

  const save = async (row: { category: Kind; amount: number; note: string | null; spent_on: string }, currency: string, wallet?: string) => {
    let id = wallet ?? q.data?.wallets.find((x) => x.currency === currency)?.id;
    if (!id) {
      const made = await supabase.from("trip_wallets").insert({ user_id: uid, title: c("uz"), start_date: row.spent_on, end_date: row.spent_on, currency }).select("id").single();
      if (made.error) throw made.error;
      id = made.data.id;
    }
    const { error } = await supabase.from("wallet_expenses").insert({ ...row, wallet_id: id, user_id: uid });
    if (error) throw error;
    await client.invalidateQueries({ queryKey: key });
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount.replace(/\s/g, "").replace(",", "."));
    if (!(n > 0) || n >= 1e10) { toast.error(c("badAmount")); return; }
    if (busy) return;
    setBusy(true);
    try { await save({ category: kind, amount: usd ? Math.round(n * 100) / 100 : Math.round(n), note: note.trim() || null, spent_on: todayIso() }, usd ? "USD" : "UZS"); setAmount(""); setNote(""); }
    catch { toast.error(c("failed")); }
    finally { setBusy(false); }
  };
  const drop = async (x: Spent & { wallet_id: string }) => {
    const { error } = await supabase.from("wallet_expenses").delete().eq("id", x.id);
    if (error) { toast.error(c("failed")); return; }
    await client.invalidateQueries({ queryKey: key });
    toast(c("expenseGone"), { action: { label: c("undo"), onClick: () => void save({ category: x.category, amount: x.amount, note: x.note, spent_on: x.spent_on }, x.currency, x.wallet_id).catch(() => toast.error(c("failed"))) } });
  };
  return (
    <div className="scr"><div className="in c2">
      <h2>{w("wallet")}</h2>
      <div className="cL">
        <div className="uH"><Obj n="koshelek" /><span><b>{[total || !Object.keys(rest).length ? money(total, lang) : "", ...Object.entries(rest).map(([k, n]) => show(n, k))].filter(Boolean).join(" + ")}</b><small>{approxUsd(total, rate)}</small></span></div>
        <form className="fm uF" onSubmit={add}>
          <div className="uC" role="radiogroup" aria-label={w("category")}>{KINDS.map(([k, icon]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><i><Icon n={icon} /></i>{c(k)}</label>)}</div>
          <div className="am"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, "").slice(0, 14))} placeholder={c("amount")} aria-label={c("amount")} />
            {[false, true].map((v) => <label key={String(v)}><input type="radio" name="currency" checked={usd === v} aria-label={`${c("currency")}: ${v ? "$" : word(lang, "sum")}`} onChange={() => setUsd(v)} />{v ? "$" : word(lang, "sum")}</label>)}</div>
          <input maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} placeholder={c("remark")} aria-label={c("remark")} />
          <button className="bt" disabled={busy || q.isPending}>{c("addExpense")}</button>
        </form>
      </div>
      <div className="cR">
        {q.isError ? <p className="nt" role="alert">{w("loadError")}</p> : null}
        {bars.length ? <div className="uB">{bars.map((x) => <div key={x.k}><i><Icon n={x.icon} /></i><span>{x.text}</span><b>{money(x.n, lang)}</b><u><s style={{ width: `${Math.max(3, Math.round((x.n / total) * 100))}%` }} /></u></div>)}</div> : null}
        <div className="uL">
          {spent.map((x) => { const k = KINDS.find((y) => y[0] === x.category) ?? KINDS[4]; return <div key={x.id}><i><Icon n={k[1]} /></i><span><b>{x.note || c(k[0])}</b>{x.note ? <small>{c(k[0])}</small> : null}</span><b>{show(x.amount, x.currency)}</b><button type="button" aria-label={c("drop", x.note || c(k[0]))} onClick={() => void drop(x)}><Icon n="x" /></button></div>; })}
          {tours.map((b) => <div key={b.id} className="hm-tour"><i><Icon n="tk" /></i><span><b>{c("tourWith", first(b.guide.name))}</b><small>{c("tours")}</small></span><b>{money(b.total!, lang)}</b></div>)}
        </div>
      </div>
    </div></div>
  );
}
