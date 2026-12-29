// Older guide tools: time off and referral.
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Copy } from "lucide-react";
import type { GuideBlock } from "@/lib/guide-blocks.functions";
import { useGuideI18n } from "@/lib/guide-i18n";

export function ReferralPanel({ code, clicks }: { code: string | null; clicks: number }) {
  const { tg } = useGuideI18n();
  if (!code) {
    return (
      <div className="rounded-3xl bg-card p-6 ring-1 ring-border text-sm text-muted-foreground">
        {tg("referral.noCode")}
      </div>
    );
  }
  const link = `https://hamrohim.com/?ref=${code}`;
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 className="font-display text-lg font-semibold">{tg("referral.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {tg("referral.text")}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <input readOnly value={link} className="flex-1 min-w-0 h-11 rounded-xl border border-input bg-background px-3 text-sm font-mono" />
          <button
            onClick={async () => { await navigator.clipboard.writeText(link); toast.success(tg("common.copied")); }}
            className="h-11 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2"
          >
            <Copy className="h-4 w-4" /> {tg("referral.copy")}
          </button>
        </div>
      </div>
      <div className="rounded-3xl bg-card p-6 ring-1 ring-border">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{tg("referral.clicks")}</p>
        <p className="mt-1 font-display text-3xl font-semibold">{clicks}</p>
      </div>
    </div>
  );
}

export function TimeOffPanel({

  blocks, onAdd, onDelete,
}: {
  blocks: GuideBlock[];
  onAdd: (p: { starts_at: string; ends_at: string; reason: string | null }) => void;
  onDelete: (id: string) => void;
}) {
  const { lang, tg } = useGuideI18n();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [reason, setReason] = useState("");

  const canSubmit = Boolean(startDate) && (allDay || (startTime && endTime && startTime < endTime));

  const submit = () => {
    if (!canSubmit) return;
    const effectiveEndDate = endDate && endDate >= startDate ? endDate : startDate;
    let starts: Date;
    let ends: Date;
    if (allDay) {
      // Full days: from startDate 00:00 local → the day AFTER endDate 00:00 local.
      starts = new Date(`${startDate}T00:00:00+05:00`);
      const nextDay = new Date(`${effectiveEndDate}T00:00:00+05:00`);
      nextDay.setDate(nextDay.getDate() + 1);
      ends = nextDay;
    } else {
      starts = new Date(`${startDate}T${startTime}:00+05:00`);
      ends = new Date(`${effectiveEndDate}T${endTime}:00+05:00`);
    }
    onAdd({
      starts_at: starts.toISOString(),
      ends_at: ends.toISOString(),
      reason: reason.trim() || null,
    });
    setStartDate("");
    setEndDate("");
    setReason("");
  };

  const fmtRange = (b: GuideBlock) => {
    // Tours run on Tashkent time (UTC+5), wherever the guide opens the page.
    const at = (iso: string, shift = 0) => new Date(new Date(iso).getTime() + 5 * 3600000 + shift);
    const locale = lang === "ru" ? "ru-RU" : lang === "uz" ? "uz-Latn-UZ" : "en-GB";
    const day = (d: Date) => d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const time = (d: Date) => d.toISOString().slice(11, 16);
    const s = at(b.starts_at), e = at(b.ends_at), last = at(b.ends_at, -1);
    const oneDay = day(s) === day(last);
    if (time(s) === "00:00" && time(e) === "00:00") return oneDay ? day(s) : `${day(s)} — ${day(last)}`;
    return oneDay ? `${day(s)}, ${time(s)}–${time(e)}` : `${day(s)}, ${time(s)} — ${day(e)}, ${time(e)}`;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-card p-6 ring-1 ring-border">

        <h2 className="font-display text-lg font-semibold">{tg("timeoff.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{tg("timeoff.text")}</p>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="text-xs text-muted-foreground">{tg("timeoff.startDate")}</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full h-11 rounded-xl border border-input bg-background px-3 text-sm" />
          </label>
          <label className="text-sm">
            <span className="text-xs text-muted-foreground">{tg("timeoff.endDate")}</span>
            <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full h-11 rounded-xl border border-input bg-background px-3 text-sm" />
          </label>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4" />
          <span>{tg("timeoff.allDay")}</span>
        </label>

        {!allDay && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="text-sm">
              <span className="text-xs text-muted-foreground">{tg("timeoff.startTime")}</span>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="mt-1 w-full h-11 rounded-xl border border-input bg-background px-3 text-sm" />
            </label>
            <label className="text-sm">
              <span className="text-xs text-muted-foreground">{tg("timeoff.endTime")}</span>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="mt-1 w-full h-11 rounded-xl border border-input bg-background px-3 text-sm" />
            </label>
          </div>
        )}

        <label className="mt-4 block text-sm">
          <span className="text-xs text-muted-foreground">{tg("timeoff.reason")}</span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={tg("timeoff.reasonPh")}
            maxLength={200}
            className="mt-1 w-full h-11 rounded-xl border border-input bg-background px-3 text-sm"
          />
        </label>

        <button
          disabled={!canSubmit}
          onClick={submit}
          className="mt-4 h-11 px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> {tg("timeoff.add")}
        </button>
      </div>

      <div className="rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 className="font-display text-lg font-semibold">{tg("timeoff.list")}</h2>
        {blocks.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{tg("timeoff.empty")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {blocks.map((b) => (
              <li key={b.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{fmtRange(b)}</p>
                  {b.reason && <p className="text-xs text-muted-foreground truncate">{b.reason}</p>}
                </div>
                <button onClick={() => onDelete(b.id)} className="h-9 w-9 shrink-0 grid place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
