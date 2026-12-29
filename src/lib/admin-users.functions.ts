import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** The auth API returns users page by page. */
async function allUsers() {
  const perPage = 1000;
  const users = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < perPage) break;
  }
  return users;
}

/** One request returns at most 1000 rows. */
async function allRows<R>(page: (from: number, to: number) => PromiseLike<{ data: R[] | null; error: { message: string } | null }>) {
  const size = 1000, rows: R[] = [];
  for (let from = 0; from < 100 * size; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < size) break;
  }
  return rows;
}

async function assertAdmin(userId: string) {
  const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (!isAdmin) throw new Error("Forbidden");
}

export const listAppUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const [users, admins, guides, profiles] = await Promise.all([
      allUsers(),
      allRows<{ user_id: string }>((a, b) => supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin").order("user_id").range(a, b)),
      allRows<{ user_id: string | null; name: string }>((a, b) => supabaseAdmin.from("guides").select("user_id, name").not("user_id", "is", null).order("id").range(a, b)),
      allRows<{ id: string; full_name: string | null }>((a, b) => supabaseAdmin.from("profiles").select("id, full_name").order("id").range(a, b)),
    ]);
    const adminIds = new Set(admins.map((r) => r.user_id));
    const guideNames = new Map(guides.map((g) => [g.user_id, g.name]));
    const names = new Map(profiles.map((p) => [p.id, p.full_name]));

    return {
      me: context.userId,
      users: users
        .map((u) => {
          const meta = (u.user_metadata ?? {}) as { full_name?: unknown; name?: unknown };
          const own = [meta.full_name, meta.name].find((x): x is string => typeof x === "string" && !!x.trim());
          return {
            id: u.id,
            email: u.email ?? "",
            name: (names.get(u.id) || guideNames.get(u.id) || own || "").trim(),
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at ?? null,
            is_admin: adminIds.has(u.id),
            is_guide: guideNames.has(u.id),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  });

export const setAdminRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      user_id: z.string().uuid(),
      grant: z.boolean(),
    }).parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);

    if (data.grant) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: data.user_id, role: "admin" });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    } else {
      const { count } = await supabaseAdmin
        .from("user_roles")
        .select("*", { count: "exact", head: true })
        .eq("role", "admin");
      if ((count ?? 0) <= 1) throw new Error("Cannot remove the last admin");

      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", "admin");
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const inviteAdminUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ email: z.string().email() }).parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);

    let userId: string | null = null;
    const users = await allUsers();
    const existing = users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());

    if (existing) {
      userId = existing.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
        data.email,
      );
      if (createErr) throw new Error(createErr.message);
      userId = created.user?.id ?? null;
    }

    if (!userId) throw new Error("Could not resolve invited user.");

    const { error: roleErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: userId, role: "admin" });
    if (roleErr && !roleErr.message.includes("duplicate")) throw new Error(roleErr.message);

    return { ok: true, existed: !!existing };
  });

export const deleteAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);

    if (data.user_id === context.userId) {
      throw new Error("You cannot delete your own account");
    }

    // If target is an admin, ensure we won't remove the last admin
    const { data: targetRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", data.user_id);
    const targetIsAdmin = (targetRoles ?? []).some((r) => r.role === "admin");
    if (targetIsAdmin) {
      const { count } = await supabaseAdmin
        .from("user_roles")
        .select("*", { count: "exact", head: true })
        .eq("role", "admin");
      if ((count ?? 0) <= 1) throw new Error("Cannot delete the last admin");
    }

    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);

    return { ok: true };
  });
