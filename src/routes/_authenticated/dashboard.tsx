import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Leaf, ArrowLeft, LogOut, Loader2, Bug, CheckCircle, Bell, BellRing,
  Calendar, Plus, Trash2, User as UserIcon, Sparkles, AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

interface Reminder {
  id: string;
  scan_id: string | null;
  pest_name: string;
  treatment: string | null;
  area_label: string | null;
  notes: string | null;
  due_at: string;
  status: string;
  completed_at: string | null;
}

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  severity: string;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}

interface RecentScan {
  id: string;
  pest_name: string;
  treatment: string | null;
  detected_at: string;
}

function DashboardPage() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [scans, setScans] = useState<RecentScan[]>([]);
  const [displayName, setDisplayName] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (role === "admin") navigate({ to: "/admin" });
  }, [role, navigate]);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const [remRes, scanRes, profRes, notifRes] = await Promise.all([
      supabase.from("treatment_reminders")
        .select("id,scan_id,pest_name,treatment,area_label,notes,due_at,status,completed_at")
        .order("due_at", { ascending: true }),
      supabase.from("scans")
        .select("id,pest_name,treatment,detected_at")
        .order("detected_at", { ascending: false }).limit(20),
      supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
      supabase.from("notifications")
        .select("id,type,title,body,severity,action_url,read_at,created_at")
        .order("created_at", { ascending: false }).limit(20),
    ]);
    if (remRes.error) toast.error(remRes.error.message);
    else setReminders(remRes.data ?? []);
    if (!scanRes.error) setScans(scanRes.data ?? []);
    if (profRes.data?.display_name) setDisplayName(profRes.data.display_name);
    if (!notifRes.error) setNotifications(notifRes.data ?? []);
    setLoading(false);
  };

  const markNotifRead = async (id: string) => {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    load();
  };
  const dismissNotif = async (id: string) => {
    await supabase.from("notifications").delete().eq("id", id);
    load();
  };
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  const now = Date.now();
  const overdue = reminders.filter((r) => r.status === "pending" && new Date(r.due_at).getTime() < now);
  const upcoming = reminders.filter((r) => r.status === "pending" && new Date(r.due_at).getTime() >= now);
  const completed = reminders.filter((r) => r.status === "completed");

  const pestScans = scans.filter((s) => s.pest_name !== "Healthy");
  const treatedScans = scans.filter((s) => s.treatment);

  // Group infected scans by pest for follow-up tracking
  const pestGroups = useMemo(() => {
    const map = new Map<string, RecentScan[]>();
    pestScans.forEach((s) => {
      const arr = map.get(s.pest_name) ?? [];
      arr.push(s);
      map.set(s.pest_name, arr);
    });
    return Array.from(map.entries());
  }, [pestScans]);

  const markCompleted = async (id: string) => {
    const { error } = await supabase
      .from("treatment_reminders")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Marked as treated");
    load();
  };

  const snooze = async (id: string, days: number) => {
    const due = new Date(Date.now() + days * 86400000).toISOString();
    const { error } = await supabase.from("treatment_reminders").update({ due_at: due }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Snoozed ${days} day${days === 1 ? "" : "s"}`);
    load();
  };

  const removeReminder = async (id: string) => {
    const { error } = await supabase.from("treatment_reminders").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Reminder removed");
    load();
  };

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Leaf className="h-7 w-7 text-primary" />
          <div className="font-bold text-xl">My Dashboard</div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/scan" })}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Scanner
          </Button>
          <Button size="sm" variant="ghost" onClick={() => navigate({ to: "/analytics" })}>Analytics</Button>
          <Button size="sm" variant="ghost" onClick={() => navigate({ to: "/map" })}>Map</Button>
          <Button size="sm" variant="ghost" onClick={() => navigate({ to: "/robots" })}>Robots</Button>
          <Button size="sm" variant="ghost" onClick={() => navigate({ to: "/history" })}>History</Button>
          <Button size="sm" variant="ghost" onClick={() => signOut().then(() => navigate({ to: "/login" }))}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 md:p-8 space-y-6">
        {/* Profile + alerts */}
        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2 bg-card border border-border rounded-2xl p-5 flex items-center gap-4">
            <div className="h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <UserIcon className="h-7 w-7" />
            </div>
            <div className="flex-1">
              <div className="text-sm text-muted-foreground">Welcome back</div>
              <div className="text-xl font-bold">{displayName || user?.email}</div>
              <div className="text-xs text-muted-foreground">{user?.email}</div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-primary">{scans.length}</div>
              <div className="text-xs text-muted-foreground">recent scans</div>
            </div>
          </div>

          <div className={`rounded-2xl p-5 border ${overdue.length > 0 ? "bg-danger-soft border-destructive/40" : "bg-card border-border"}`}>
            <div className="flex items-center gap-2 text-sm font-medium">
              {overdue.length > 0 ? <BellRing className="h-4 w-4 text-destructive" /> : <Bell className="h-4 w-4 text-muted-foreground" />}
              {overdue.length > 0 ? "Overdue treatments" : "All caught up"}
            </div>
            <div className="mt-1 text-3xl font-bold">{overdue.length}</div>
            <div className="text-xs text-muted-foreground mt-1">
              {upcoming.length} upcoming · {completed.length} completed
            </div>
          </div>
        </div>

        {/* Notifications */}
        {notifications.length > 0 && (
          <section className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-border flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" /> Notifications
                {unreadCount > 0 && <span className="text-xs bg-primary text-primary-foreground rounded-full px-2 py-0.5">{unreadCount} new</span>}
              </h2>
            </div>
            <div className="divide-y divide-border">
              {notifications.map((n) => {
                const tone = n.severity === "danger" ? "bg-danger-soft text-destructive border-destructive/30"
                  : n.severity === "warning" ? "bg-amber-soft text-amber border-amber/30"
                  : "bg-leaf-soft text-primary border-primary/30";
                return (
                  <div key={n.id} className={`p-4 flex items-start gap-3 ${!n.read_at ? "bg-leaf-soft/30" : ""}`}>
                    <div className={`shrink-0 h-9 w-9 rounded-full border flex items-center justify-center ${tone}`}>
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{n.title}</div>
                      {n.body && <div className="text-sm text-muted-foreground">{n.body}</div>}
                      <div className="text-xs text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {!n.read_at && (
                        <Button size="sm" variant="ghost" onClick={() => markNotifRead(n.id)}>Mark read</Button>
                      )}
                      <Button size="icon" variant="ghost" onClick={() => dismissNotif(n.id)}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}


        {/* Stat row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Total scans" value={scans.length} icon={<Leaf className="h-4 w-4 text-primary" />} />
          <StatCard label="Pests detected" value={pestScans.length} icon={<Bug className="h-4 w-4 text-destructive" />} />
          <StatCard label="Treatments applied" value={treatedScans.length} icon={<CheckCircle className="h-4 w-4 text-teal" />} />
          <StatCard label="Pending reminders" value={overdue.length + upcoming.length} icon={<Bell className="h-4 w-4 text-amber" />} />
        </div>

        {/* Reminders */}
        <section className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-border">
            <div>
              <h2 className="font-semibold flex items-center gap-2">
                <BellRing className="h-4 w-4 text-primary" /> Treatment reminders
              </h2>
              <p className="text-xs text-muted-foreground">Get reminded to re-treat infected areas.</p>
            </div>
            <AddReminderDialog
              open={addOpen}
              setOpen={setAddOpen}
              userId={user?.id ?? ""}
              recentPests={Array.from(new Set(pestScans.map((s) => s.pest_name)))}
              onCreated={load}
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : reminders.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No reminders yet. Add one to track follow-up treatments.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {[...overdue, ...upcoming, ...completed].map((r) => {
                const due = new Date(r.due_at);
                const isOverdue = r.status === "pending" && due.getTime() < now;
                const done = r.status === "completed";
                return (
                  <div key={r.id} className="p-4 flex flex-wrap items-center gap-3">
                    <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                      done ? "bg-teal-soft text-teal" : isOverdue ? "bg-danger-soft text-destructive" : "bg-amber-soft text-amber"
                    }`}>
                      {done ? <CheckCircle className="h-4 w-4" /> : isOverdue ? <AlertTriangle className="h-4 w-4" /> : <Calendar className="h-4 w-4" />}
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-sm font-medium flex items-center gap-2">
                        <Bug className="h-3.5 w-3.5 text-muted-foreground" /> {r.pest_name}
                        {r.area_label && <span className="text-xs text-muted-foreground">· {r.area_label}</span>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {r.treatment ?? "No treatment specified"} · due {due.toLocaleDateString()} {due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                      {r.notes && <div className="text-xs text-muted-foreground mt-0.5 italic">"{r.notes}"</div>}
                    </div>
                    <div className="flex items-center gap-2">
                      {!done && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => snooze(r.id, 1)}>+1d</Button>
                          <Button size="sm" variant="outline" onClick={() => snooze(r.id, 7)}>+7d</Button>
                          <Button size="sm" onClick={() => markCompleted(r.id)}>
                            <CheckCircle className="h-3.5 w-3.5 mr-1" /> Done
                          </Button>
                        </>
                      )}
                      <Button size="icon" variant="ghost" onClick={() => removeReminder(r.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Infection tracker */}
        <section className="bg-card border border-border rounded-2xl p-5">
          <h2 className="font-semibold flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-primary" /> Active infections by pest
          </h2>
          {pestGroups.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center py-6">
              No infected scans yet. Run a scan from the scanner.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {pestGroups.map(([pest, group]) => {
                const last = group[0];
                const treatedAll = group.every((g) => g.treatment);
                return (
                  <div key={pest} className="border border-border rounded-xl p-4">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-sm flex items-center gap-1.5">
                        <Bug className="h-4 w-4 text-destructive" /> {pest}
                      </div>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        treatedAll ? "bg-teal-soft text-teal" : "bg-danger-soft text-destructive"
                      }`}>
                        {treatedAll ? "treated" : "needs action"}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {group.length} detection{group.length === 1 ? "" : "s"} · last {new Date(last.detected_at).toLocaleDateString()}
                    </div>
                    <div className="text-xs mt-1">
                      {last.treatment ? <span className="text-teal">Last treatment: {last.treatment}</span> : <span className="italic text-muted-foreground">No treatment recorded</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}

function AddReminderDialog({
  open, setOpen, userId, recentPests, onCreated,
}: {
  open: boolean;
  setOpen: (b: boolean) => void;
  userId: string;
  recentPests: string[];
  onCreated: () => void;
}) {
  const [pest, setPest] = useState("");
  const [treatment, setTreatment] = useState("");
  const [area, setArea] = useState("");
  const [notes, setNotes] = useState("");
  const [daysFromNow, setDaysFromNow] = useState(7);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!userId || !pest.trim()) return toast.error("Pest name is required");
    setSaving(true);
    const due = new Date(Date.now() + daysFromNow * 86400000).toISOString();
    const { error } = await supabase.from("treatment_reminders").insert({
      user_id: userId,
      pest_name: pest.trim(),
      treatment: treatment.trim() || null,
      area_label: area.trim() || null,
      notes: notes.trim() || null,
      due_at: due,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Reminder added");
    setPest(""); setTreatment(""); setArea(""); setNotes(""); setDaysFromNow(7);
    setOpen(false);
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Add reminder</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New treatment reminder</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Pest</Label>
            <Input value={pest} onChange={(e) => setPest(e.target.value)} placeholder="e.g. Aphids" list="pestlist" />
            <datalist id="pestlist">
              {recentPests.map((p) => <option key={p} value={p} />)}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label>Treatment</Label>
            <Input value={treatment} onChange={(e) => setTreatment(e.target.value)} placeholder="e.g. Neem oil spray" />
          </div>
          <div className="space-y-1.5">
            <Label>Area / field</Label>
            <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Greenhouse A, Row 3" />
          </div>
          <div className="space-y-1.5">
            <Label>Remind me in (days)</Label>
            <Input type="number" min={1} max={365} value={daysFromNow}
              onChange={(e) => setDaysFromNow(Math.max(1, Number(e.target.value) || 1))} />
          </div>
          <div className="space-y-1.5">
            <Label>Notes (optional)</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything to remember" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add reminder"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
