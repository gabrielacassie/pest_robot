import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listUsers, createUser, updateUser, deleteUser, notifyUser } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Leaf, LogOut, Plus, Pencil, Trash2, ShieldCheck, Loader2, Copy, Check, BarChart3, Bell } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminPage,
});

type Plan = "free" | "basic" | "pro" | "enterprise";
type Status = "active" | "trialing" | "past_due" | "canceled" | "expired";
type Role = "admin" | "farmer";

interface CreateInput {
  email: string; password: string; display_name: string;
  role: Role; plan: Plan; status: Status; renewal_date?: string | null;
}
interface UpdateInput {
  user_id: string; display_name?: string; password?: string | null;
  role?: Role; plan?: Plan; status?: Status; renewal_date?: string | null;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
  created_at: string;
  role: Role;
  subscription: { plan: Plan; status: Status; renewal_date: string | null } | null;
}

function AdminPage() {
  const { role, loading, signOut, user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && role && role !== "admin") {
      toast.error("Admin access only");
      navigate({ to: "/scan" });
    }
  }, [loading, role, navigate]);

  const list = useServerFn(listUsers);
  const create = useServerFn(createUser);
  const update = useServerFn(updateUser);
  const remove = useServerFn(deleteUser);
  const notify = useServerFn(notifyUser);
  const qc = useQueryClient();

  const usersQ = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => list() as Promise<UserRow[]>,
    enabled: role === "admin",
    retry: false,
  });

  // If the server rejects with "Forbidden", the client role is stale — sign out.
  useEffect(() => {
    const msg = (usersQ.error as Error | null)?.message ?? "";
    if (msg.toLowerCase().includes("forbidden")) {
      toast.error("Admin access revoked — please sign in again.");
      signOut().then(() => navigate({ to: "/login" }));
    }
  }, [usersQ.error, signOut, navigate]);

  const createM = useMutation({
    mutationFn: (data: CreateInput) => create({ data }),
    onSuccess: () => { toast.success("User created"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const updateM = useMutation({
    mutationFn: (data: UpdateInput) => update({ data }),
    onSuccess: () => { toast.success("User updated"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const deleteM = useMutation({
    mutationFn: (user_id: string) => remove({ data: { user_id } }),
    onSuccess: () => { toast.success("User deleted"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [confirmDel, setConfirmDel] = useState<UserRow | null>(null);
  const [credentials, setCredentials] = useState<{ email: string; password: string; display_name: string } | null>(null);

  if (loading || role !== "admin") {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin h-6 w-6 text-primary" /></div>;
  }

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-primary" />
          <div>
            <div className="font-bold text-lg">PestScan Admin</div>
            <div className="text-xs text-muted-foreground">User & subscription management</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/admin" })}>
            <BarChart3 className="h-4 w-4 mr-1" /> Analytics
          </Button>
          <Button size="sm" variant="ghost" onClick={() => signOut().then(() => navigate({ to: "/login" }))}>
            <LogOut className="h-4 w-4 mr-1" /> Logout
          </Button>
        </div>

      </header>

      <main className="p-4 md:p-8 max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold">Users</h1>
          </div>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-1" /> New user</Button>
            </DialogTrigger>
            <DialogContent>
              <UserForm
                title="Create user"
                busy={createM.isPending}
                showGenerate
                onSubmit={async (vals) => {
                  await createM.mutateAsync(vals as CreateInput);
                  setCreateOpen(false);
                  setCredentials({ email: vals.email, password: vals.password ?? "", display_name: vals.display_name });
                }}
              />
            </DialogContent>
          </Dialog>
        </div>

        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Renewal</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersQ.isLoading && (
                <TableRow><TableCell colSpan={6} className="text-center py-10"><Loader2 className="h-5 w-5 animate-spin inline" /></TableCell></TableRow>
              )}
              {usersQ.data?.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="font-medium">{u.display_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{u.email}</div>
                  </TableCell>
                  <TableCell>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${u.role === "admin" ? "bg-primary text-primary-foreground" : "bg-leaf-soft text-primary"}`}>
                      {u.role}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">{u.subscription?.plan ?? "—"}</TableCell>
                  <TableCell>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                      u.subscription?.status === "active" ? "bg-leaf-soft text-primary"
                      : u.subscription?.status === "canceled" || u.subscription?.status === "expired" ? "bg-muted text-muted-foreground"
                      : "bg-amber-soft text-amber"
                    }`}>
                      {u.subscription?.status ?? "—"}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{u.subscription?.renewal_date ?? "—"}</TableCell>
                  <TableCell className="text-right space-x-1">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="ghost" title="Notify user">
                          <Bell className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => notify({ data: { user_id: u.id, kind: "renewal" } }).then(() => toast.success("Renewal notice sent")).catch((e: Error) => toast.error(e.message))}>
                          Send renewal reminder
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => notify({ data: { user_id: u.id, kind: "expiring" } }).then(() => toast.success("Expiring notice sent")).catch((e: Error) => toast.error(e.message))}>
                          Send expiring notice
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => notify({ data: { user_id: u.id, kind: "expired" } }).then(() => toast.success("Expired notice sent")).catch((e: Error) => toast.error(e.message))}>
                          Send expired notice
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(u)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirmDel(u)} disabled={u.id === user?.id}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </main>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          {editing && (
            <UserForm
              title={`Edit ${editing.email}`}
              busy={updateM.isPending}
              initial={{
                email: editing.email,
                display_name: editing.display_name ?? "",
                role: editing.role,
                plan: editing.subscription?.plan ?? "free",
                status: editing.subscription?.status ?? "active",
                renewal_date: editing.subscription?.renewal_date ?? "",
              }}
              editing
              onSubmit={async (vals) => {
                const payload: UpdateInput = {
                  user_id: editing.id,
                  display_name: vals.display_name,
                  role: vals.role,
                  plan: vals.plan,
                  status: vals.status,
                  renewal_date: vals.renewal_date || null,
                };
                if (vals.password) payload.password = vals.password;
                await updateM.mutateAsync(payload);
                setEditing(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes <b>{confirmDel?.email}</b>, their profile, role, and subscription.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (confirmDel) await deleteM.mutateAsync(confirmDel.id);
                setConfirmDel(null);
              }}
            >Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CredentialsDialog
        creds={credentials}
        onClose={() => setCredentials(null)}
      />

      <Leaf className="hidden" />
    </div>
  );
}

function CredentialsDialog({ creds, onClose }: {
  creds: { email: string; password: string; display_name: string } | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (label: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopied(label);
    toast.success(`${label} copied`);
    setTimeout(() => setCopied((c) => (c === label ? null : c)), 1500);
  };
  const both = creds ? `Hi ${creds.display_name},\n\nYour PestScan account is ready.\nEmail: ${creds.email}\nPassword: ${creds.password}\n\nSign in: ${typeof window !== "undefined" ? window.location.origin : ""}/login` : "";
  return (
    <Dialog open={!!creds} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Account created — share these credentials</DialogTitle>
        </DialogHeader>
        {creds && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              This is the only time the password is shown. Copy and send it to the farmer.
            </p>
            <div className="rounded-lg border border-border bg-leaf-soft/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-muted-foreground">Email</div>
                  <div className="font-mono text-sm break-all">{creds.email}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => copy("Email", creds.email)}>
                  {copied === "Email" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                </Button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-muted-foreground">Password</div>
                  <div className="font-mono text-sm break-all">{creds.password}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => copy("Password", creds.password)}>
                  {copied === "Password" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                </Button>
              </div>
            </div>
            <Button variant="secondary" className="w-full" onClick={() => copy("Message", both)}>
              {copied === "Message" ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
              Copy full message
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface FormValues {
  email: string;
  password?: string;
  display_name: string;
  role: Role;
  plan: Plan;
  status: Status;
  renewal_date: string;
}

function UserForm({ title, initial, editing, onSubmit, busy, showGenerate }: {
  title: string;
  initial?: Partial<FormValues>;
  editing?: boolean;
  busy: boolean;
  showGenerate?: boolean;
  onSubmit: (vals: FormValues) => void | Promise<void>;
}) {
  const [v, setV] = useState<FormValues>({
    email: initial?.email ?? "",
    password: "",
    display_name: initial?.display_name ?? "",
    role: initial?.role ?? "farmer",
    plan: initial?.plan ?? "free",
    status: initial?.status ?? "active",
    renewal_date: initial?.renewal_date ?? "",
  });

  const generatePassword = () => {
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const arr = new Uint32Array(14);
    crypto.getRandomValues(arr);
    const pw = Array.from(arr, (n) => chars[n % chars.length]).join("");
    setV((s) => ({ ...s, password: pw }));
  };

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(v); }}
      className="space-y-3"
    >
      <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Display name</Label>
          <Input required value={v.display_name} onChange={(e) => setV({ ...v, display_name: e.target.value })} />
        </div>
        <div className="col-span-2">
          <Label>Email</Label>
          <Input type="email" required disabled={editing} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </div>
        <div className="col-span-2">
          <div className="flex items-center justify-between">
            <Label>{editing ? "New password (optional)" : "Password"}</Label>
            {showGenerate && (
              <button type="button" onClick={generatePassword} className="text-xs text-primary hover:underline">
                Generate
              </button>
            )}
          </div>
          <Input type={showGenerate ? "text" : "password"} required={!editing} minLength={editing ? undefined : 6} value={v.password}
            onChange={(e) => setV({ ...v, password: e.target.value })} />
        </div>
        <div>
          <Label>Role</Label>
          <Select value={v.role} onValueChange={(x) => setV({ ...v, role: x as Role })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="farmer">Farmer</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Plan</Label>
          <Select value={v.plan} onValueChange={(x) => setV({ ...v, plan: x as Plan })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {(["free", "basic", "pro", "enterprise"] as Plan[]).map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={v.status} onValueChange={(x) => setV({ ...v, status: x as Status })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {(["active", "trialing", "past_due", "canceled", "expired"] as Status[]).map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Renewal date</Label>
          <Input type="date" value={v.renewal_date} onChange={(e) => setV({ ...v, renewal_date: e.target.value })} />
        </div>
      </div>

      <DialogFooter>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? "Save changes" : "Create user"}
        </Button>
      </DialogFooter>
    </form>
  );
}
