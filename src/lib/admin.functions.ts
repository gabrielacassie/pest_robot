import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error || !data) throw new Error("Forbidden: admin role required");
}

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const { data: profiles, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select("id, email, display_name, created_at")
      .order("created_at", { ascending: false });
    if (pErr) throw new Error(pErr.message);

    const ids = (profiles ?? []).map((p) => p.id);
    const [{ data: roles }, { data: subs }] = await Promise.all([
      supabaseAdmin.from("user_roles").select("user_id, role").in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]),
      supabaseAdmin.from("subscriptions").select("user_id, plan, status, renewal_date").in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]),
    ]);

    return (profiles ?? []).map((p) => ({
      id: p.id,
      email: p.email,
      display_name: p.display_name,
      created_at: p.created_at,
      role: roles?.find((r) => r.user_id === p.id)?.role ?? "farmer",
      subscription: subs?.find((s) => s.user_id === p.id) ?? null,
    }));
  });

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(6).max(128),
        display_name: z.string().min(1).max(120),
        role: z.enum(["admin", "farmer"]).default("farmer"),
        plan: z.enum(["free", "basic", "pro", "enterprise"]).default("free"),
        status: z.enum(["active", "trialing", "past_due", "canceled", "expired"]).default("active"),
        renewal_date: z.string().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { display_name: data.display_name },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Failed to create user");

    const uid = created.user.id;

    // handle_new_user trigger seeds farmer + free. Override if needed.
    if (data.role === "admin") {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
      await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: "admin" });
    }

    await supabaseAdmin.from("subscriptions").update({
      plan: data.plan,
      status: data.status,
      renewal_date: data.renewal_date ?? null,
    }).eq("user_id", uid);

    return { id: uid };
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        display_name: z.string().min(1).max(120).optional(),
        password: z.string().min(6).max(128).optional().nullable(),
        role: z.enum(["admin", "farmer"]).optional(),
        plan: z.enum(["free", "basic", "pro", "enterprise"]).optional(),
        status: z.enum(["active", "trialing", "past_due", "canceled", "expired"]).optional(),
        renewal_date: z.string().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const uid = data.user_id;

    if (data.display_name !== undefined) {
      await supabaseAdmin.from("profiles").update({ display_name: data.display_name }).eq("id", uid);
    }
    if (data.password) {
      await supabaseAdmin.auth.admin.updateUserById(uid, { password: data.password });
    }
    if (data.role) {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
      await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: data.role });
    }
    const subPatch: {
      plan?: "free" | "basic" | "pro" | "enterprise";
      status?: "active" | "trialing" | "past_due" | "canceled" | "expired";
      renewal_date?: string | null;
    } = {};
    if (data.plan) subPatch.plan = data.plan;
    if (data.status) subPatch.status = data.status;
    if (data.renewal_date !== undefined) subPatch.renewal_date = data.renewal_date;
    if (Object.keys(subPatch).length) {
      await supabaseAdmin.from("subscriptions").update(subPatch).eq("user_id", uid);
    }
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ user_id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) throw new Error("You cannot delete your own account.");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============================================================
// Subscription notifications (in-app)
// ============================================================
export const notifyUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        kind: z.enum(["renewal", "expiring", "expired", "custom"]),
        title: z.string().min(1).max(160).optional(),
        body: z.string().max(800).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("plan, status, renewal_date")
      .eq("user_id", data.user_id)
      .maybeSingle();

    const renewal = sub?.renewal_date ? new Date(sub.renewal_date).toLocaleDateString() : "soon";
    const plan = sub?.plan ?? "your plan";

    const defaults: Record<string, { title: string; body: string; severity: string }> = {
      renewal: {
        title: "Subscription renewing soon",
        body: `Your ${plan} subscription is set to renew on ${renewal}.`,
        severity: "info",
      },
      expiring: {
        title: "Subscription expiring soon",
        body: `Your ${plan} subscription ends on ${renewal}. Renew to avoid losing access.`,
        severity: "warning",
      },
      expired: {
        title: "Subscription expired",
        body: `Your ${plan} subscription has ended. Renew to continue scanning.`,
        severity: "danger",
      },
      custom: { title: "Notification", body: "", severity: "info" },
    };

    const tmpl = defaults[data.kind];
    const { error } = await supabaseAdmin.from("notifications").insert({
      user_id: data.user_id,
      type: `subscription.${data.kind}`,
      title: data.title || tmpl.title,
      body: data.body || tmpl.body,
      severity: tmpl.severity,
      action_url: "/dashboard",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============================================================
// Admin analytics
// ============================================================
export const adminAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const [profilesR, subsR] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, created_at"),
      supabaseAdmin.from("subscriptions").select("plan, status, renewal_date"),
    ]);

    const subs = subsR.data ?? [];
    const now = Date.now();
    const day = 86400000;

    const planMap = new Map<string, number>();
    const statusMap = new Map<string, number>();
    let expiringSoon = 0;
    subs.forEach((s) => {
      planMap.set(s.plan, (planMap.get(s.plan) ?? 0) + 1);
      statusMap.set(s.status, (statusMap.get(s.status) ?? 0) + 1);
      if (s.renewal_date) {
        const t = new Date(s.renewal_date).getTime() - now;
        if (t > 0 && t < 7 * day) expiringSoon++;
      }
    });

    return {
      totals: {
        users: profilesR.data?.length ?? 0,
        subscriptions_total: subs.length,
        subscriptions_active: statusMap.get("active") ?? 0,
        subscriptions_expiring_7d: expiringSoon,
      },
      plans: Array.from(planMap.entries()).map(([plan, count]) => ({ plan, count })),
      statuses: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    };
  });

export const expiringSubscriptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const cutoff = new Date(Date.now() + 14 * 86400000).toISOString();
    const { data, error } = await supabaseAdmin
      .from("subscriptions")
      .select("user_id, plan, status, renewal_date")
      .lte("renewal_date", cutoff)
      .order("renewal_date", { ascending: true });
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((s) => s.user_id);
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, email, display_name")
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    return (data ?? []).map((s) => {
      const p = profiles?.find((p) => p.id === s.user_id);
      return { ...s, email: p?.email ?? "", display_name: p?.display_name ?? null };
    });
  });

