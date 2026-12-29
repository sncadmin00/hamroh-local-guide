import { useEffect } from "react";
import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/components/hm/Header";

// A chat lives in its booking, on the traveller's and on the guide's pages. Old links from letters and notices lead there.
export const Route = createFileRoute("/messages")({
  head: () => ({ meta: [{ title: "Messages — Hamroh" }, { name: "robots", content: "noindex" }] }),
  component: function Messages() {
    const { bookingId: id } = useParams({ strict: false }) as { bookingId?: string };
    const user = useUser(), navigate = useNavigate(), uid = user?.id;
    useEffect(() => {
      if (user === undefined) return;
      if (!uid) { void navigate({ to: "/login", search: { redirect: window.location.pathname } as never, replace: true }); return; }
      let on = true;
      void (async () => {
        const mine = id ? (await supabase.from("bookings").select("user_id").eq("id", id).maybeSingle()).data : null;
        const guide = mine ? mine.user_id !== uid : !!(await supabase.from("guides").select("id").eq("user_id", uid).maybeSingle()).data;
        if (!on) return;
        const b = mine ? id : undefined;
        if (guide) void navigate({ to: "/guide", search: { view: "bookings", ...(b ? { id: b } : {}) } as never, replace: true });
        else void navigate({ to: "/my-bookings", search: b ? { b } : {}, replace: true });
      })();
      return () => { on = false; };
    }, [user, uid, id, navigate]);
    return null;
  },
});
