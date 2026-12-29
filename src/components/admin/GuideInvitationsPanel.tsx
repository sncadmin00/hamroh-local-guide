import { useEffect, useState, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Search, Loader2, Send, Plus, Trash2, RefreshCw, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n, type Lang } from "@/lib/i18n";
import {
  searchExistingGuides,
  createGuideInvitations,
  listGuideInvitations,
  resendGuideInvitation,
} from "@/lib/guide-invitations.functions";

type InviteLocale = "ru" | "uz" | "en";

const INVITE: Record<string, Record<Lang, string>> = {
  sent: { ru: "отправлено", uz: "yuborilgan", en: "sent" }, opened: { ru: "открыто", uz: "oçilgan", en: "opened" }, registered: { ru: "зарегистрирован", uz: "röyxatdan ötgan", en: "registered" },
  bounced: { ru: "не дошло", uz: "yetib bormadi", en: "bounced" }, pending: { ru: "ждёт", uz: "kutmoqda", en: "pending" },
};

type Invitation = {
  id: string;
  email: string;
  name: string | null;
  city: string | null;
  source: string;
  source_url: string | null;
  status: string;
  sent_at: string | null;
  opened_at: string | null;
  registered_at: string | null;
  created_at: string;
};

type SearchResult = {
  title: string;
  url: string;
  content: string;
  emails: string[];
};

type Draft = {
  email: string;
  name: string;
  city: string;
  source: "manual" | "web";
  source_url: string;
  locale: InviteLocale;
};

const toInviteLocale = (l: Lang): InviteLocale => (l === "uz" || l === "en" ? l : "ru");
const makeEmptyDraft = (locale: InviteLocale): Draft => ({
  email: "", name: "", city: "", source: "manual", source_url: "", locale,
});

export function GuideInvitationsPanel() {
  const { lang } = useI18n();
  const x = (ru: string, uz: string, en: string) => ({ ru, uz, en })[lang];
  const defaultLocale = toInviteLocale(lang);
  const search = useServerFn(searchExistingGuides);
  const create = useServerFn(createGuideInvitations);
  const list = useServerFn(listGuideInvitations);
  const resend = useServerFn(resendGuideInvitation);

  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(false);

  // Search
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);

  // Drafts (items queued to send)
  const [drafts, setDrafts] = useState<Draft[]>([makeEmptyDraft(defaultLocale)]);
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await list();
      setInvitations(res.invitations as Invitation[]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : x("Не удалось загрузить", "Yuklab bo'lmadi", "Could not load"));
    } finally {
      setLoading(false);
    }
  }, [list]);

  useEffect(() => { reload(); }, [reload]);

  const runSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setResults([]);
    try {
      const res = await search({ data: { query: query.trim() } });
      setResults(res.results);
      if (res.results.length === 0) toast.info(x("Ничего не найдено", "Hech narsa topilmadi", "Nothing found"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : x("Поиск не удался", "Qidirib bo'lmadi", "Search failed"));
    } finally {
      setSearching(false);
    }
  };

  const addFromSearch = (email: string, title: string, url: string) => {
    setDrafts((d) => [
      ...d.filter((x) => x.email.trim()),
      { email, name: title.slice(0, 100), city: "", source: "web", source_url: url, locale: defaultLocale },
    ]);
    toast.success(`${x("Добавлено", "Qo'shildi", "Added")}: ${email}`);
  };

  const updateDraft = (i: number, patch: Partial<Draft>) => {
    setDrafts((d) => d.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  };
  const removeDraft = (i: number) => setDrafts((d) => d.filter((_, idx) => idx !== i));
  const addDraft = () => setDrafts((d) => [...d, makeEmptyDraft(defaultLocale)]);

  const sendAll = async () => {
    const items = drafts.filter((d) => d.email.trim() && /.+@.+\..+/.test(d.email));
    if (items.length === 0) {
      toast.error(x("Добавьте хотя бы один email", "Kamida bitta email kiriting", "Add at least one email"));
      return;
    }
    setSending(true);
    try {
      const res = await create({ data: { items } });
      toast.success(`${x("Отправлено", "Yuborildi", "Sent")}: ${res.sent}, ${x("уже приглашены", "allaqachon taklif qilingan", "already invited")}: ${res.skipped}`);
      if (res.errors.length) console.warn("Invite errors:", res.errors);
      setDrafts([makeEmptyDraft(defaultLocale)]);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : x("Не удалось отправить", "Yuborib bo'lmadi", "Could not send"));
    } finally {
      setSending(false);
    }
  };

  const doResend = async (id: string, locale: InviteLocale = defaultLocale) => {
    try {
      const res = await resend({ data: { id, locale } });
      if (res.ok) toast.success(x("Письмо отправлено повторно", "Xat qayta yuborildi", "Email sent again"));
      else toast.error(x("Не удалось отправить (возможно, email в списке отписавшихся)", "Yuborib bo'lmadi, ehtimol obunadan chiqqan", "Could not send, the address may have unsubscribed"));
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : x("Ошибка", "Xatolik", "Error"));
    }
  };

  const statusBadge = (s: string) => {
    const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium";
    if (s === "registered") return `${base} bg-green-100 text-green-700`;
    if (s === "opened") return `${base} bg-blue-100 text-blue-700`;
    if (s === "bounced") return `${base} bg-red-100 text-red-700`;
    return `${base} bg-secondary text-muted-foreground`;
  };

  return (
    <div className="mt-6 space-y-8">
      {/* Tavily search */}
      <section className="rounded-2xl bg-card p-5 ring-1 ring-border/60">
        <h2 className="font-medium mb-3 flex items-center gap-2">
          <Search className="h-4 w-4" /> {x("Поиск гидов в интернете", "Internetdan hamroh qidirish", "Find guides online")}
        </h2>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") runSearch(); }}
            placeholder={x("например: tour guides Samarkand", "masalan: tour guides Samarkand", "for example: tour guides Samarkand")}
            className="flex-1 h-10 rounded-md border border-border px-3 text-sm"
          />
          <Button onClick={runSearch} disabled={searching} className="rounded-md">
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : x("Искать", "Qidirish", "Search")}
          </Button>
        </div>
        {results.length > 0 && (
          <div className="mt-4 space-y-3">
            {results.map((r, idx) => (
              <div key={idx} className="rounded-lg border border-border p-3">
                <a href={r.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary hover:underline">
                  {r.title || r.url}
                </a>
                <p className="text-xs text-muted-foreground mt-1">{r.content}</p>
                {r.emails.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {r.emails.map((em) => (
                      <button
                        key={em}
                        onClick={() => addFromSearch(em, r.title, r.url)}
                        className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs hover:bg-primary hover:text-primary-foreground"
                      >
                        <Plus className="h-3 w-3" /> {em}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground mt-2 italic">{x("email не найден на странице", "sahifada email topilmadi", "no email on the page")}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Drafts to send */}
      <section className="rounded-2xl bg-card p-5 ring-1 ring-border/60">
        <h2 className="font-medium mb-3 flex items-center gap-2">
          <Mail className="h-4 w-4" /> {x("Кому отправить приглашение", "Kimga taklif yuborish", "Who to invite")}
        </h2>
        <div className="space-y-2">
          {drafts.map((d, i) => (
            <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_90px_auto] gap-2">
              <input
                type="email"
                placeholder="email@example.com"
                value={d.email}
                onChange={(e) => updateDraft(i, { email: e.target.value })}
                className="h-9 rounded-md border border-border px-2 text-sm"
              />
              <input
                placeholder={x("Имя (необязательно)", "Ism (ixtiyoriy)", "Name (optional)")}
                value={d.name}
                onChange={(e) => updateDraft(i, { name: e.target.value })}
                className="h-9 rounded-md border border-border px-2 text-sm"
              />
              <input
                placeholder={x("Город (необязательно)", "Shahar (ixtiyoriy)", "City (optional)")}
                value={d.city}
                onChange={(e) => updateDraft(i, { city: e.target.value })}
                className="h-9 rounded-md border border-border px-2 text-sm"
              />
              <select
                value={d.locale}
                onChange={(e) => updateDraft(i, { locale: e.target.value as InviteLocale })}
                className="h-9 rounded-md border border-border px-2 text-sm bg-background"
                title={x("Язык письма", "Xat tili", "Email language")}
              >
                <option value="ru">RU</option>
                <option value="uz">UZ</option>
                <option value="en">EN</option>
              </select>
              <button
                onClick={() => removeDraft(i)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive"
                title={x("Удалить", "O'chirish", "Remove")}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={addDraft} className="rounded-md">
            <Plus className="h-4 w-4 mr-1" /> {x("Ещё одного", "Yana bitta", "Add another")}
          </Button>
          <Button onClick={sendAll} disabled={sending} className="rounded-md">
            {sending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
            {x("Отправить приглашения", "Taklif yuborish", "Send invitations")}
          </Button>
        </div>
      </section>

      {/* Sent invitations */}
      <section className="rounded-2xl bg-card p-5 ring-1 ring-border/60">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-medium">{x("Отправленные приглашения", "Yuborilgan takliflar", "Sent invitations")} ({invitations.length})</h2>
          <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
        {invitations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{x("Пока никого не приглашали.", "Hali hech kim taklif qilinmagan.", "No invitations yet.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b border-border">
                  <th className="py-2 pr-2">Email</th>
                  <th className="py-2 pr-2">{x("Имя", "Ism", "Name")}</th>
                  <th className="py-2 pr-2">{x("Город", "Shahar", "City")}</th>
                  <th className="py-2 pr-2">{x("Источник", "Manba", "Source")}</th>
                  <th className="py-2 pr-2">{x("Статус", "Holat", "Status")}</th>
                  <th className="py-2 pr-2">{x("Отправлено", "Yuborilgan", "Sent")}</th>
                  <th className="py-2 pr-2"></th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv.id} className="border-b border-border/60">
                    <td className="py-2 pr-2 font-medium">{inv.email}</td>
                    <td className="py-2 pr-2">{inv.name ?? ""}</td>
                    <td className="py-2 pr-2">{inv.city ?? ""}</td>
                    <td className="py-2 pr-2 text-xs text-muted-foreground">{inv.source}</td>
                    <td className="py-2 pr-2"><span className={statusBadge(inv.status)}>{INVITE[inv.status]?.[lang] ?? inv.status}</span></td>
                    <td className="py-2 pr-2 text-xs text-muted-foreground">
                      {inv.sent_at ? new Date(inv.sent_at).toLocaleDateString("ru-RU") : ""}
                    </td>
                    <td className="py-2 pr-2">
                      <button
                        onClick={() => doResend(inv.id)}
                        className="text-xs text-primary hover:underline"
                      >
                        {x("Повторно", "Qayta", "Resend")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
