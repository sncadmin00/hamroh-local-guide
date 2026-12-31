import { useEffect, useState, type ReactNode, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type Lang } from "@/lib/i18n";
import { adminRecentRequests } from "@/lib/admin-desk.functions";
import { listPendingTours, listTourRevisions } from "@/lib/admin-portal.functions";
import { adminListVerifications } from "@/lib/guide-verification.functions";
import { listAppUsers } from "@/lib/admin-users.functions";
import type { L } from "@/components/home/shared";
import { A } from "@/components/admin/admin-parts";
import { useApplicationRows, useBookingRows, useCategoryRows, useCityRows, useCounts } from "@/components/admin/admin-data";
import { BookingsDesk, isWaiting } from "@/components/admin/BookingsDesk";
import { docWaits, GuidesDesk } from "@/components/admin/GuidesDesk";
import { TourModerationPanel } from "@/components/admin/TourModerationPanel";
import { UsersPanel } from "@/components/admin/UsersPanel";
import { StatementsAdminPanel } from "@/components/admin/StatementsAdminPanel";
import { SupportPanel, useSupport } from "@/components/admin/SupportPanel";
import { BookPanel } from "@/components/admin/BookPanel";
import { Catalog, CATALOG, type CatalogKey } from "@/components/admin/Catalog";
import { ReportsPanel, useReports, useVoices, VoicesPanel } from "@/components/admin/ReportsPanel";
import { ReviewsPanel } from "@/components/admin/ReviewsPanel";
import { LettersPanel, useLetters } from "@/components/admin/LettersPanel";
import "@/components/home/home-page.css";
import "@/components/admin/admin.css";

const MAIN = ["bookings", "applications", "moderation", "support", "users", "book", "more"] as const;
type Main = (typeof MAIN)[number];
const WORK = ["letters", "reviews", "reports", "voices", "statements"] as const;
type Sub = CatalogKey | (typeof WORK)[number];
const SUB: readonly string[] = [...CATALOG, ...WORK];
type Tab = Main | Sub | "invitations";
/** Addresses of the old admin keep working. */
const OLD: Record<string, Tab> = { verifications: "applications", suggestions: "places" };
const tabOf = (v: unknown): Tab | undefined => {
  if (typeof v !== "string") return undefined;
  if (Object.hasOwn(OLD, v)) return OLD[v];
  return v === "invitations" || (MAIN as readonly string[]).includes(v) || SUB.includes(v) ? (v as Tab) : undefined;
};

export const Route = createFileRoute("/admin")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; booking?: string } => { const tab = tabOf(s.tab); return { ...(tab && { tab }), ...(typeof s.booking === "string" && { booking: s.booking }) }; },
  head: () => ({
    meta: [{ title: "Hamroh, admin" }, { name: "robots", content: "noindex" }],
    links: [{ rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Forum&family=Onest:wght@400;500;600;700&display=swap" }],
  }),
  component: AdminPage,
});

const NAV: Record<Main, { long: L; short: L; icon: string }> = {
  bookings: { long: { ru: "Заявки туристов", uz: "Sayyohlar sörovlari", en: "Traveller requests" }, short: { ru: "Заявки", uz: "Sörovlar", en: "Requests" }, icon: "M4 8h16v12H4zM9 8V5h6v3M4 13h16" },
  applications: { long: { ru: "Новые гиды", uz: "Yangi gidlar", en: "New guides" }, short: { ru: "Гиды", uz: "Gidlar", en: "Guides" }, icon: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20a7.5 7.5 0 0115 0" },
  moderation: { long: { ru: "Туры на проверку", uz: "Tekşiruvdagi turlar", en: "Tours to review" }, short: { ru: "Туры", uz: "Turlar", en: "Tours" }, icon: "M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14" },
  users: { long: { ru: "Пользователи", uz: "Foydalanuvçilar", en: "Users" }, short: { ru: "Люди", uz: "Odamlar", en: "People" }, icon: "M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20a6.500 6.500 0 0113 0M16 4.500a3.500 3.500 0 010 6.500M18 14.500a6.500 6.500 0 013.500 5.500" },
  support: { long: { ru: "Поддержка", uz: "Yordam", en: "Support" }, short: { ru: "Чат", uz: "Çat", en: "Chat" }, icon: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5" },
  book: { long: { ru: "Путеводитель", uz: "Yöl körsatkiç", en: "Guidebook" }, short: { ru: "Путеводитель", uz: "Yöl körsatkiç", en: "Guidebook" }, icon: "M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" },
  more: { long: { ru: "Ещё", uz: "Yana", en: "More" }, short: { ru: "Ещё", uz: "Yana", en: "More" }, icon: "M5 12h.01M12 12h.01M19 12h.01" },
};
const NAME: Record<Sub, L> = {
  guides: { ru: "Гиды", uz: "Gidlar", en: "Guides" }, tours: { ru: "Туры", uz: "Turlar", en: "Tours" }, cities: { ru: "Города", uz: "Şaharlar", en: "Cities" },
  places: { ru: "Места", uz: "Joylar", en: "Places" }, categories: { ru: "Категории", uz: "Toifalar", en: "Categories" }, languages: A.language,
  spotlights: { ru: "Подборки", uz: "Töplamlar", en: "Spotlights" }, articles: { ru: "Статьи", uz: "Maqolalar", en: "Articles" },
  social: { ru: "Соцсети", uz: "Ijtimoiy tarmoqlar", en: "Social media" }, statements: { ru: "Расчёты с гидами", uz: "Gidlar bilan hisob-kitob", en: "Guide payments" }, letters: { ru: "Письма с сайта", uz: "Saytdan xatlar", en: "Letters from the site" }, reviews: { ru: "Отзывы", uz: "Şarhlar", en: "Reviews" }, reports: { ru: "Жалобы", uz: "Şikoyatlar", en: "Reports" }, voices: { ru: "Голоса гидов", uz: "Gidlar ovozi", en: "Guide voices" }, emergency: { ru: "Экстренные контакты", uz: "Favqulodda kontaktlar", en: "Emergency contacts" },
};
const GROUPS: Array<[L, Array<Sub | "users" | "book">]> = [
  [{ ru: "Каталог", uz: "Katalog", en: "Catalogue" }, ["guides", "tours", "cities", "places", "categories", "languages"]],
  [{ ru: "Главная страница", uz: "Boş sahifa", en: "Home page" }, ["spotlights", "articles", "social"]],
  [{ ru: "Работа", uz: "Iş", en: "Work" }, ["letters", "reviews", "reports", "voices", "statements", "users", "book", "emergency"]],
];
const NAV_LABEL: L = { ru: "Разделы админки", uz: "Admin bölimlari", en: "Admin sections" };

function AdminPage() {
  const { lang } = useI18n();
  const navigate = useNavigate();
  const { tab = "bookings", booking } = Route.useSearch();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return void navigate({ to: "/login", replace: true });
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
      if (!(roles ?? []).some((r) => r.role === "admin")) {
        toast.error({ ru: "Нужны права администратора", uz: "Administrator huquqi kerak", en: "Admin access required" }[lang]);
        return void navigate({ to: "/", replace: true });
      }
      setAllowed(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const recentFn = useServerFn(adminRecentRequests), toursFn = useServerFn(listPendingTours), editsFn = useServerFn(listTourRevisions), usersFn = useServerFn(listAppUsers);
  const sub = SUB.includes(tab) ? (tab as Sub) : undefined;
  const main: Main = sub ? "more" : tab === "invitations" ? "applications" : (tab as Main);
  const bookings = useBookingRows(allowed), applications = useApplicationRows(allowed);
  const tours = useQuery({ queryKey: ["admin", "moderation"], enabled: allowed, queryFn: () => toursFn() });
  const edits = useQuery({ queryKey: ["admin", "edits"], enabled: allowed, queryFn: () => editsFn() });
  const recent = useQuery({ queryKey: ["admin", "recent"], enabled: allowed, queryFn: () => recentFn() });
  const users = useQuery({ queryKey: ["admin", "users"], enabled: allowed && main === "users", queryFn: () => usersFn() });
  const cities = useCityRows(allowed), categories = useCategoryRows(allowed);
  const support = useSupport(allowed);
  const reports = useReports(allowed), voices = useVoices(allowed), mail = useLetters(allowed), docsFn = useServerFn(adminListVerifications);
  const docs = useQuery({ queryKey: ["admin", "verifications"], enabled: allowed, queryFn: () => docsFn() });
  const counts = useCounts(allowed && main === "more");

  const go = (t: Tab, id?: string) => { toast.dismiss(); void navigate({ to: "/admin", search: { tab: t, ...(id && { booking: id }) } }); };
  const letters = support.data?.reduce((n, t) => n + t.fresh, 0);
  const complaints = reports.data?.filter((r) => r.status === "new").length ?? 0;
  const fresh = mail.data?.filter((x) => !x.closed_at).length ?? 0;
  const badge: Partial<Record<Main, number>> = {
    support: letters, more: fresh + complaints + (voices.data?.length ?? 0),
    bookings: bookings.data?.filter(isWaiting).length,
    applications: (applications.data?.filter((a) => a.status === "pending").length ?? 0) + (docs.data?.filter(docWaits).length ?? 0),
    moderation: (tours.data?.filter((t) => t.moderation_status === "pending_review").length ?? 0) + (edits.data?.filter((e) => e.status === "pending").length ?? 0),
  };
  const number: Partial<Record<Sub, number>> = { ...counts.data, letters: fresh, reports: complaints, voices: voices.data?.length, cities: cities.data?.length, categories: categories.data?.length };

  const marks = Object.values(badge).join();
  // On a tablet the sections do not all fit, the open one is always in sight.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const n = nav.current, b = n?.querySelector<HTMLElement>("[aria-current]");
    if (n && b) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2;
  }, [main, allowed, lang, marks]);

  const title = sub ? NAME[sub][lang] : NAV[main].long[lang];
  return (
    <div className="hh hd ha-page">
      <main className={`ha at-${main}`}>
        <header className="ha-top">
          <a className="ha-logo" href="/"><img src="/hm/logo-t.svg" alt="Hamroh" width="104" height="28" /></a>
          <h1>{title}</h1>
          {allowed ? (
            <nav className="ha-nav" ref={nav} aria-label={NAV_LABEL[lang]}>
              {MAIN.map((k) => (
                <button type="button" key={k} data-tab={k} aria-current={k === main ? "page" : undefined} onClick={() => go(k)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={NAV[k].icon} /></svg>
                  <span className="ha-l">{NAV[k].long[lang]}</span><span className="ha-s">{NAV[k].short[lang]}</span>
                  {badge[k] ? <i>{badge[k]}</i> : null}
                </button>
              ))}
            </nav>
          ) : null}
        </header>
        <div className="hc" aria-busy={!allowed}>
          {!allowed ? null
            : sub ? <Section key={sub} sub={sub} lang={lang} back={<button type="button" className="ha-up" onClick={() => go("more")}>{NAV.more.long[lang]}</button>} invite={() => go("invitations")} />
            : main === "bookings" ? <Ready q={bookings} lang={lang}>{(b) => <BookingsDesk key={booking} bookings={b} reminded={recent.data?.reminded ?? []} start={booking} />}</Ready>
            : main === "applications" ? <Ready q={applications} lang={lang}>{(a) => <GuidesDesk applications={a} cities={cities.data ?? []} categories={categories.data ?? []} asked={recent.data?.asked ?? []} inviting={tab === "invitations"} setInviting={(v) => go(v ? "invitations" : "applications")} />}</Ready>
            : main === "moderation" ? <Ready q={tours} lang={lang}>{(t) => <Ready q={edits} lang={lang}>{(e) => <TourModerationPanel tours={t} edits={e} cities={cities.data ?? []} categories={categories.data ?? []} />}</Ready>}</Ready>
            : main === "support" ? <SupportPanel bookings={bookings.data ?? []} toBooking={(id) => go("bookings", id)} />
            : main === "users" ? <Ready q={users} lang={lang}>{(u) => <UsersPanel data={u} />}</Ready>
            : main === "book" ? <BookPanel />
            : (
              <div className="ha-mg">
                {GROUPS.map(([name, items]) => (
                  <section key={name.en}>
                    <h2>{name[lang]}</h2>
                    {items.map((s) => <button type="button" className={s === "users" || s === "book" ? "ha-sm ph" : "ha-sm"} key={s} onClick={() => go(s)}>{(s === "users" || s === "book" ? NAV[s].long : NAME[s])[lang]}<span>{(s === "users" || s === "book" ? "" : number[s]) || ""}</span></button>)}
                  </section>
                ))}
              </div>
            )}
        </div>
      </main>
    </div>
  );
}

function Ready<T>({ q, lang, children }: { q: { data?: T; isError: boolean }; lang: Lang; children: (data: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p className="ha-hint" role="status">{{ ru: "Загрузка", uz: "Yuklanmoqda", en: "Loading" }[lang]}</p>;
}

function Section({ sub, lang, back, invite }: { sub: Sub; lang: Lang; back: ReactNode; invite: () => void }) {
  if ((WORK as readonly string[]).includes(sub)) return <><div className="ha-hh ch">{back}</div>{sub === "letters" ? <LettersPanel /> : sub === "reviews" ? <ReviewsPanel /> : sub === "reports" ? <ReportsPanel /> : sub === "voices" ? <VoicesPanel /> : <StatementsAdminPanel />}</>;
  return <Catalog sub={sub as CatalogKey} back={back} invite={invite} />;
}
