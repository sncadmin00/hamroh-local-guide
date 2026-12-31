import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { useI18n, type Lang } from "@/lib/i18n";
import { longDate } from "@/components/hm/base";
import { Photo, type L } from "@/components/home/shared";

/* Texts and building blocks shared by the admin sections. */
export const A = {
  back: { ru: "Назад", uz: "Orqaga", en: "Back" },
  undo: { ru: "Вернуть", uz: "Qaytariş", en: "Undo" },
  open: { ru: "Открыть", uz: "Oçiş", en: "Open" },
  del: { ru: "Удалить", uz: "Öçiriş", en: "Delete" },
  failed: { ru: "Не удалось загрузить. Обновите страницу.", uz: "Yuklab bölmadi. Sahifani yangilang.", en: "Could not load. Please refresh the page." },
  changed: { ru: "Здесь уже всё изменилось", uz: "Bu yerda ma'lumot allaqaçon özgargan", en: "This has already changed" },
  soon: { ru: "Уже напомнили, подождите", uz: "Eslatma yuborilgan, kuting", en: "Already asked, please wait" },
  noAccount: { ru: "У гида нет аккаунта на сайте", uz: "Gidning saytda akkaunti yöq", en: "The guide has no account on the site" },
  notChecked: { ru: "Сначала отметьте все шесть пунктов", uz: "Avval oltita bandni belgilang", en: "Check all six points first" },
  noCity: { ru: "Нет такого города. Добавьте его в анкете.", uz: "Bunday şahar yöq. Uni anketada qöşing.", en: "No such city. Add it in the application." },
  noPlace: { ru: "Нет места встречи", uz: "Uçraşuv joyi yöq", en: "No meeting place" },
  needCity: { ru: "Нужен город", uz: "Şahar kerak", en: "A city is needed" },
  needPrice: { ru: "Нужна цена", uz: "Narx kerak", en: "A price is needed" },
  lastAdmin: { ru: "Это последний админ", uz: "Bu oxirgi admin", en: "This is the last admin" },
  more: { ru: "Показать ещё", uz: "Yana körsatiş", en: "Show more" },
  language: { ru: "Языки", uz: "Tillar", en: "Languages" },
} satisfies Record<string, L>;

const ERRORS: Array<[string, L]> = [
  ["NOT_CHANGED", A.changed], ["REVISION_CHANGED", A.changed], ["NOT_FOUND", A.changed], ["TOO_SOON", A.soon], ["NO_ACCOUNT", A.noAccount], ["NOT_CHECKED", A.notChecked],
  ["NO_CITY", A.noCity], ["NO_MEETING_POINT", A.noPlace], ["last admin", A.lastAdmin], ["tours_city_unless_draft", A.needCity], ["tours_price_unless_draft", A.needPrice],
];
export const errorText = (e: unknown, lang: Lang) => {
  const m = e instanceof Error ? e.message : String((e as { message?: unknown } | null)?.message ?? e);
  return ERRORS.find(([k]) => m.includes(k))?.[1][lang] ?? m;
};

/** Refetches one admin list, or all of them. */
export function useReload() {
  const client = useQueryClient();
  return (...names: string[]) =>
    names.length ? Promise.all(names.map((n) => client.invalidateQueries({ queryKey: ["admin", n] }))) : client.invalidateQueries({ queryKey: ["admin"] });
}

/** One action at a time: runs it, refetches, then says what happened. */
export function useRun(lang: Lang, ...lists: string[]) {
  const [busy, setBusy] = useState(false);
  const reload = useReload();
  const run = async (fn: () => Promise<unknown>, done?: string, undo?: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      await reload(...lists);
      if (done) say(done, lang, undo ? () => void Promise.resolve(undo()).then(async () => { await reload(...lists); }).catch((e) => toast.error(errorText(e, lang))) : undefined);
      return true;
    } catch (e) {
      toast.error(errorText(e, lang));
      void reload(...lists);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** One message at a time: an older «undo» must not bring back rows changed since. */
export const say = (text: string, lang: Lang, undo?: () => void) => {
  toast.dismiss();
  toast(text, undo ? { duration: 6000, action: { label: A.undo[lang], onClick: undo } } : { duration: 3000 });
};

export function Row({ open, toggle, title, sub, em, hot, img, face, plain, children }: {
  open: boolean; toggle: () => void; title: string; sub: string; em?: string; hot?: boolean; img?: string | null; face?: boolean; plain?: boolean; children: ReactNode;
}) {
  const seen = useRef(false);
  return (
    <div className="ha-li" ref={(x) => { if (x && open && !seen.current) { seen.current = true; setTimeout(() => { if (x.getBoundingClientRect().top > innerHeight - 120) x.scrollIntoView({ block: "center" }); }, 120); } }}>
      <button type="button" className={plain ? "ha-row n" : "ha-row"} aria-expanded={open} onClick={toggle}>
        {plain ? null : <Photo src={img} name={title} className={face ? "p" : undefined} />}
        <span><b>{title}</b><span>{sub}</span></span>
        {em ? <em className={hot ? "h" : undefined}>{em}</em> : null}
      </button>
      {open ? children : null}
    </div>
  );
}

export const R = ({ k, children }: { k: ReactNode; children: ReactNode }) => (
  <div className="ha-r"><span>{k}</span>{typeof children === "string" || typeof children === "number" ? <b>{children}</b> : children}</div>
);

/** Opens the Hamroh chat with this person, also when they have not written yet. */
export function WriteTo({ id, wide }: { id: string; wide?: boolean }) {
  const { lang } = useI18n(), navigate = useNavigate();
  return <button type="button" className={wide ? "hc-ln w" : "hc-ln"} onClick={() => void navigate({ to: "/admin", search: { tab: "support", person: id } })}>{{ ru: "Написать", uz: "Yoziş", en: "Write" }[lang]}</button>;
}

/** A refusal always needs a written reason. */
export function Why({ label, button, busy, send, back, lang }: { label: string; button: string; busy: boolean; send: (reason: string) => void; back: () => void; lang: Lang }) {
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); if (reason.trim().length >= 3) send(reason.trim()); };
  return (
    <form className="ha-f" onSubmit={submit}>
      <label>{label}<textarea rows={2} required minLength={3} maxLength={500} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <div className="ha-two">
        <button className="hc-no" disabled={busy || reason.trim().length < 3}>{button}</button>
        <button type="button" className="hc-ln" onClick={back}>{A.back[lang]}</button>
      </div>
    </form>
  );
}

export function Sure({ text, busy, yes, back, lang }: { text: string; busy: boolean; yes: () => void; back: () => void; lang: Lang }) {
  return (
    <div className="ha-f">
      <p><b>{text}</b></p>
      <div className="ha-two" style={{ marginTop: 14 }}>
        <button type="button" className="hc-no" disabled={busy} onClick={yes}>{A.del[lang]}</button>
        <button type="button" className="hc-ln" autoFocus onClick={back}>{A.back[lang]}</button>
      </div>
    </div>
  );
}

export const Empty = ({ text }: { text: string }) => <div className="ha-e"><h2>{text}</h2></div>;

export function Tabs<K extends string>({ items, value, pick }: { items: Array<readonly [K, string]>; value: K; pick: (k: K) => void }) {
  return <div className="ha-fl">{items.map(([k, t]) => <button type="button" key={k} aria-pressed={k === value} onClick={() => pick(k)}>{t}</button>)}</div>;
}

/** Opens one row at a time; `form` is the open question inside it. */
export function useOpen(start: string | null = null) {
  const [open, setOpen] = useState<string | null>(start);
  const [form, setForm] = useState(false);
  return { open, form, setForm, toggle: (id: string) => { setOpen((o) => (o === id ? null : id)); setForm(false); }, close: () => { setOpen(null); setForm(false); } };
}

/** "29 декабря, 21:25" in Tashkent. Not every browser knows the Uzbek months. */
export const stamp = (iso: string, lang: Lang) => {
  const [day, time] = new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Tashkent" }).split(" ");
  return `${longDate(day!, lang)}, ${time!.slice(0, 5)}`;
};

/** The first filled text: own language, then the main one. */
export const own = (row: object, field: string, lang: Lang): string => {
  const r = row as Record<string, unknown>;
  for (const k of [`${field}_${lang}`, field, `${field}_ru`, `${field}_en`, `${field}_uz`]) if (typeof r[k] === "string" && (r[k] as string).trim()) return (r[k] as string).trim();
  return "";
};
export const ownList = (row: object, field: string, lang: Lang): string[] => {
  const r = row as Record<string, unknown>;
  for (const k of [`${field}_${lang}`, field, `${field}_ru`, `${field}_en`, `${field}_uz`]) if (Array.isArray(r[k]) && (r[k] as unknown[]).length) return (r[k] as unknown[]).map(String).map((s) => s.replace(/^[\s\-\u2013\u2022]+/, "")).filter(Boolean);
  return [];
};

/** Russian needs three forms, the others get by with one or two. */
export const count = (n: number, lang: Lang, ru: [string, string, string], uz: string, en: [string, string]) => {
  if (lang === "uz") return `${n} ${uz}`;
  if (lang === "en") return `${n} ${n === 1 ? en[0] : en[1]}`;
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? ru[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? ru[1] : ru[2]}`;
};
