import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { adminAnalytics, expiringSubscriptions, notifyUser } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ShieldCheck, Loader2, Users, Bell, BellRing, FlaskConical, CheckCircle, CreditCard, LogOut } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { role, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const stats = useServerFn(adminAnalytics);
  const expiring = useServerFn(expiringSubscriptions);
  const notify = useServerFn(notifyUser);

  useEffect(() => {
    if (!loading && role && role !== "admin") navigate({ to: "/scan" });
  }, [loading, role, navigate]);

  const q = useQuery({ queryKey: ["admin-analytics"], queryFn: () => stats(), enabled: role === "admin" });
  const eq = useQuery({ queryKey: ["admin-expiring"], queryFn: () => expiring(), enabled: role === "admin" });

  if (loading || role !== "admin" || q.isLoading || !q.data) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  const d = q.data;

  const sendNotify = async (user_id: string, kind: "renewal" | "expiring" | "expired") => {
    try {
      await notify({ data: { user_id, kind } });
      toast.success("Notification sent");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-primary" />
          <div>
            <div className="font-bold text-lg">PestScan Admin</div>
            <div className="text-xs text-muted-foreground">Users & subscriptions</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/admin/users" })}>
            <Users className="h-4 w-4 mr-1" /> Users
          </Button>
          <Button size="sm" variant="ghost" onClick={() => signOut().then(() => navigate({ to: "/login" }))}>
            <LogOut className="h-4 w-4 mr-1" /> Logout
          </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 md:p-8 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat icon={<Users className="h-4 w-4 text-primary" />} label="Users" value={d.totals.users} />
          <Stat icon={<CreditCard className="h-4 w-4 text-primary" />} label="Subscriptions" value={d.totals.subscriptions_total} />
          <Stat icon={<CheckCircle className="h-4 w-4 text-teal" />} label="Active subs" value={d.totals.subscriptions_active} />
          <Stat icon={<BellRing className="h-4 w-4 text-destructive" />} label="Expiring ≤ 7d" value={d.totals.subscriptions_expiring_7d} />
        </div>

        <section className="bg-card border border-border rounded-2xl p-5">
          <h2 className="font-semibold mb-3 flex items-center gap-2"><FlaskConical className="h-4 w-4 text-primary" /> Subscriptions</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-muted-foreground mb-1">By plan</div>
              {d.plans.length === 0 ? <div className="text-sm text-muted-foreground">—</div> : d.plans.map((p) => (
                <div key={p.plan} className="flex justify-between text-sm py-0.5"><span className="capitalize">{p.plan}</span><span className="font-medium">{p.count}</span></div>
              ))}
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">By status</div>
              {d.statuses.length === 0 ? <div className="text-sm text-muted-foreground">—</div> : d.statuses.map((s) => (
                <div key={s.status} className="flex justify-between text-sm py-0.5"><span className="capitalize">{s.status}</span><span className="font-medium">{s.count}</span></div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-border">
            <h2 className="font-semibold flex items-center gap-2"><BellRing className="h-4 w-4 text-amber" /> Subscriptions expiring soon</h2>
            <p className="text-xs text-muted-foreground">Renewal date within the next 14 days. Send the user a notification in one click.</p>
          </div>
          {eq.isLoading ? (
            <div className="py-10 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
          ) : (eq.data ?? []).length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">No subscriptions expiring soon.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Renewal</TableHead>
                  <TableHead className="text-right">Notify</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {eq.data!.map((u) => {
                  const days = u.renewal_date ? Math.ceil((new Date(u.renewal_date).getTime() - Date.now()) / 86400000) : null;
                  const kind = days != null && days < 0 ? "expired" : days != null && days <= 7 ? "expiring" : "renewal";
                  return (
                    <TableRow key={u.user_id}>
                      <TableCell>
                        <div className="font-medium">{u.display_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell className="text-sm capitalize">{u.plan}</TableCell>
                      <TableCell className="text-sm capitalize">{u.status}</TableCell>
                      <TableCell className="text-sm">
                        {u.renewal_date ? new Date(u.renewal_date).toLocaleDateString() : "—"}
                        {days != null && (
                          <span className={`ml-2 text-xs ${days < 0 ? "text-destructive" : days <= 7 ? "text-amber" : "text-muted-foreground"}`}>
                            ({days < 0 ? `${-days}d ago` : `in ${days}d`})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => sendNotify(u.user_id, kind)}>
                          <Bell className="h-3.5 w-3.5 mr-1" /> Notify {kind}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </section>
      </main>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}
