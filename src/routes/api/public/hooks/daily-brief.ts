import { isCron } from '@/lib/cron-auth.server'
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { normalizeLocale } from "@/lib/email-templates/_i18n";
import { emailGuide } from "@/lib/email/notice.server";

const DAY = {
  title: { ru: "Ваш день", uz: "Bugungi kuningiz", en: "Your day" },
  free: { ru: "Свободный день", uz: "Böş kun", en: "A free day" },
};
const TZ_OFFSET_HOURS = 5; // Asia/Tashkent (UTC+5, no DST)

function tashkentDayRange(now = new Date()) {
  // Convert now to Tashkent time, take Y-M-D, build start/end ISO in UTC
  const utc = now.getTime();
  const tashkent = new Date(utc + TZ_OFFSET_HOURS * 3600_000);
  const y = tashkent.getUTCFullYear();
  const m = tashkent.getUTCMonth();
  const d = tashkent.getUTCDate();
  const startUtcMs = Date.UTC(y, m, d, 0, 0, 0) - TZ_OFFSET_HOURS * 3600_000;
  const endUtcMs = startUtcMs + 24 * 3600_000;
  return {
    startIso: new Date(startUtcMs).toISOString(),
    endIso: new Date(endUtcMs).toISOString(),
    date: `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
  };
}

function formatEventLine(ev: {
  starts_at: string;
  title: string;
  type: string;
  location?: string | null;
}) {
  const t = new Date(ev.starts_at);
  const tashkent = new Date(t.getTime() + TZ_OFFSET_HOURS * 3600_000);
  const hh = String(tashkent.getUTCHours()).padStart(2, "0");
  const mm = String(tashkent.getUTCMinutes()).padStart(2, "0");
  const loc = ev.location ? ` · ${ev.location}` : "";
  return `${hh}:${mm} — ${ev.title}${loc}`;
}

export const Route = createFileRoute("/api/public/hooks/daily-brief")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await isCron(request))) return Response.json({ error: 'Forbidden' }, { status: 403 })
        const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL!;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
        if (!url || !serviceKey) {
          return new Response(JSON.stringify({ error: "Backend not configured" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        const admin = createClient(url, serviceKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        const { startIso, endIso, date } = tashkentDayRange();

        const { data: guides, error: guidesError } = await admin
          .from("guides")
          .select("id, name, user_id, locale")
          .not("user_id", "is", null);

        if (guidesError) {
          return new Response(JSON.stringify({ error: guidesError.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        let sent = 0;
        let skipped = 0;

        for (const guide of guides ?? []) {
          // Today's events
          const { data: rows } = await admin
            .from("calendar_events")
            .select("starts_at, title, type, location, color")
            .eq("guide_id", guide.id)
            .gte("starts_at", startIso)
            .lt("starts_at", endIso)
            .order("starts_at", { ascending: true });
          // Private notes from the new calendar are not events.
          const events = (rows ?? []).filter((e) => !/^(note|bring|words)(:|$)/.test(e.color ?? ""));

          const l = normalizeLocale(guide.locale);
          const ok = await emailGuide(guide.user_id!, {
            title: DAY.title[l],
            lines: [date.split("-").reverse().join("."), ...(events.length ? events.map(formatEventLine) : [DAY.free[l]])],
            url: "https://hamrohim.com/guide?view=calendar",
            locale: l,
            key: `daily-brief-${guide.id}-${date}`,
          });
          if (ok) sent++;
          else skipped++;
        }

        return new Response(
          JSON.stringify({ success: true, sent, skipped, total: guides?.length ?? 0, date }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
