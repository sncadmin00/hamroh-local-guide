import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useI18n, type Lang } from "@/lib/i18n";
import { deleteAppUser, inviteAdminUser, listAppUsers, setAdminRole } from "@/lib/admin-users.functions";
import { dayName, local, today } from "@/components/home/cabinet-parts";
import type { L } from "@/components/home/shared";
import { A, Empty, errorText, R, Row, Sure, Tabs, useOpen, useReload, useRun } from "./admin-parts";

type List = Awaited<ReturnType<typeof listAppUsers>>;
type User = List["users"][number];
type Role = "all" | "tourist" | "guide" | "admin";

const T = {
  search: { ru: "Имя или почта", uz: "Ism yoki poçta", en: "Name or email" },
  none: { ru: "Никого не нашли", uz: "Heç kim topilmadi", en: "Nobody found" },
  joined: { ru: "Зарегистрирован", uz: "Röyxatdan ötgan", en: "Registered" },
  seen: { ru: "Был на сайте", uz: "Saytda bölgan", en: "Last visit" },
  today: { ru: "сегодня", uz: "bugun", en: "today" },
  never: { ru: "ещё не входил", uz: "hali kirmagan", en: "never" },
  make: { ru: "Сделать админом", uz: "Admin qiliş", en: "Make admin" },
  drop: { ru: "Убрать из админов", uz: "Adminlikdan oliş", en: "Remove admin" },
  made: { ru: "Теперь админ", uz: "Endi admin", en: "Now an admin" },
  dropped: { ru: "Больше не админ", uz: "Endi admin emas", en: "No longer an admin" },
  deleted: { ru: "Пользователь удалён", uz: "Foydalanuvçi öçirildi", en: "User deleted" },
  invite: { ru: "Пригласить админа", uz: "Admin taklif qiliş", en: "Invite an admin" },
  mail: { ru: "Почта", uz: "Poçta", en: "Email" },
  send: { ru: "Пригласить", uz: "Taklif qiliş", en: "Invite" },
  sent: { ru: "Приглашение отправлено", uz: "Taklif yuborildi", en: "Invitation sent" },
} satisfies Record<string, L>;
const TABS: Array<readonly [Role, L]> = [
  ["all", { ru: "Все", uz: "Hammasi", en: "All" }], ["tourist", { ru: "Туристы", uz: "Sayyohlar", en: "Travellers" }],
  ["guide", { ru: "Гиды", uz: "Gidlar", en: "Guides" }], ["admin", { ru: "Админы", uz: "Adminlar", en: "Admins" }],
];
const ONE: Record<Exclude<Role, "all">, L> = {
  tourist: { ru: "Турист", uz: "Sayyoh", en: "Traveller" }, guide: { ru: "Гид", uz: "Gid", en: "Guide" }, admin: { ru: "Админ", uz: "Admin", en: "Admin" },
};
const day = (iso: string, lang: Lang) => {
  const d = local(Date.parse(iso)).slice(0, 10), now = today();
  return d === now ? T.today[lang] : dayName(d, lang) + (d.slice(0, 4) === now.slice(0, 4) ? "" : ` ${d.slice(0, 4)}`);
};
const has = (u: User, r: Role) => r === "all" || (r === "admin" ? u.is_admin : r === "guide" ? u.is_guide : !u.is_admin && !u.is_guide);

export function UsersPanel({ data }: { data: List }) {
  const { lang } = useI18n();
  const o = useOpen();
  const [q, setQ] = useState(""), [role, setRole] = useState<Role>("all"), [shown, setShown] = useState(50);
  const text = q.trim().toLowerCase();
  const found = data.users.filter((u) => has(u, role) && `${u.name} ${u.email}`.toLowerCase().includes(text));
  return (
    <>
      <div className="ha-ba"><input type="search" aria-label={T.search[lang]} placeholder={T.search[lang]} value={q} onChange={(e) => { setQ(e.target.value); setShown(50); o.close(); }} /></div>
      <Tabs items={TABS.map(([k, l]) => [k, l[lang]] as const)} value={role} pick={(k) => { setRole(k); setShown(50); o.close(); }} />
      {found.slice(0, shown).map((u) => (
        <Row key={u.id} plain open={o.open === u.id} toggle={() => o.toggle(u.id)} title={u.name || u.email} sub={u.name ? u.email : ""} em={ONE[u.is_admin ? "admin" : u.is_guide ? "guide" : "tourist"][lang]}>
          <Box u={u} me={u.id === data.me} form={o.form} setForm={o.setForm} close={o.close} lang={lang} />
        </Row>
      ))}
      {found.length ? null : <Empty text={T.none[lang]} />}
      {found.length > shown ? <div className="ha-bar"><button type="button" className="hc-ln" onClick={() => setShown((n) => n + 50)}>{A.more[lang]}</button></div> : null}
      <Invite lang={lang} />
    </>
  );
}

function Box({ u, me, form, setForm, close, lang }: { u: User; me: boolean; form: boolean; setForm: (v: boolean) => void; close: () => void; lang: Lang }) {
  const { busy, run } = useRun(lang, "users");
  const role = useServerFn(setAdminRole), del = useServerFn(deleteAppUser);
  const set = (grant: boolean) => role({ data: { user_id: u.id, grant } });
  const name = u.name || u.email;
  return (
    <div className="ha-bx one"><div>
      <R k={T.joined[lang]}>{day(u.created_at, lang)}</R>
      <R k={T.seen[lang]}>{u.last_sign_in_at ? day(u.last_sign_in_at, lang) : T.never[lang]}</R>
      {me ? null : form ? (
        <Sure text={{ ru: `Удалить ${name} навсегда?`, uz: `${name} butunlay öçirilsinmi?`, en: `Delete ${name} forever?` }[lang]} busy={busy} lang={lang} back={() => setForm(false)}
          yes={() => void run(() => del({ data: { user_id: u.id } }), T.deleted[lang]).then((ok) => { if (ok) close(); })} />
      ) : (
        <div className="ha-two">
          <button type="button" className="hc-ln" disabled={busy} onClick={() => void run(() => set(!u.is_admin), (u.is_admin ? T.dropped : T.made)[lang], () => set(u.is_admin))}>{(u.is_admin ? T.drop : T.make)[lang]}</button>
          <button type="button" className="hc-ln" onClick={() => setForm(true)}>{A.del[lang]}</button>
        </div>
      )}
    </div></div>
  );
}

function Invite({ lang }: { lang: Lang }) {
  const invite = useServerFn(inviteAdminUser);
  const reload = useReload();
  const [email, setEmail] = useState(""), [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await invite({ data: { email: email.trim() } });
      toast((r.existed ? T.made : T.sent)[lang], { duration: 3000 });
      setEmail("");
      await reload("users");
    } catch (err) { toast.error(errorText(err, lang)); } finally { setBusy(false); }
  };
  return (
    <details className="hc-past"><summary>{T.invite[lang]}</summary>
      <form className="ha-f" onSubmit={send} style={{ maxWidth: 520 }}>
        <label>{T.mail[lang]}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button className="hh-btn" disabled={busy}>{T.send[lang]}</button>
      </form>
    </details>
  );
}
