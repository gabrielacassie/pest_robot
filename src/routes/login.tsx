import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Leaf, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const { session, role, loading, signIn } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !session) return;
    // Wait until the role has resolved so admins don't briefly land on /scan.
    if (role === null) return;
    navigate({ to: role === "admin" ? "/admin" : "/scan" });
  }, [session, role, loading, navigate]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await signIn(email, password);
    setBusy(false);
    if (error) toast.error(error);
    else toast.success("Welcome back!");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-leaf-soft px-4 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2 mb-6">
          <div className="h-12 w-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg shadow-primary/20">
            <Leaf className="h-6 w-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-foreground">PestScan</div>
            <div className="text-xs text-muted-foreground">Tomato Pest Detection</div>
          </div>
        </Link>

        <Card className="p-6">
          <h1 className="text-lg font-semibold mb-1">Sign in</h1>
          <p className="text-xs text-muted-foreground mb-4">
            Use the credentials your administrator sent you.
          </p>
          <form onSubmit={handleSignIn} className="space-y-3">
            <div>
              <Label htmlFor="si-email">Email</Label>
              <Input id="si-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div>
              <Label htmlFor="si-pw">Password</Label>
              <Input id="si-pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in"}
            </Button>
          </form>
        </Card>

        <p className="text-xs text-center text-muted-foreground mt-4">
          Accounts are created by an administrator. Contact your admin if you need access.
        </p>
      </div>
    </div>
  );
}
