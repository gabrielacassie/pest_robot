import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Leaf, ArrowLeft, LogOut, Loader2, Bug, CheckCircle, FlaskConical, Droplets } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/history")({
  component: HistoryPage,
});

interface ScanRow {
  id: string;
  pest_name: string;
  confidence: number | null;
  treatment: string | null;
  detected_at: string;
}

function HistoryPage() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (role === "admin") navigate({ to: "/admin" });
  }, [role, navigate]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase
        .from("scans")
        .select("id,pest_name,confidence,treatment,detected_at")
        .order("detected_at", { ascending: false });
      if (error) toast.error(error.message);
      else setRows(data ?? []);
      setLoading(false);
    })();
  }, [user]);

  const pestCount = rows.filter((r) => r.pest_name !== "Healthy").length;
  const healthyCount = rows.length - pestCount;
  const treatedCount = rows.filter((r) => r.treatment).length;

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Leaf className="h-7 w-7 text-primary" />
          <div className="font-bold text-xl">Scan History</div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
            Dashboard
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/scan" })}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Scanner
          </Button>
          <Button size="sm" variant="ghost" onClick={() => signOut().then(() => navigate({ to: "/login" }))}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 md:p-8 space-y-6">
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Total Scans" value={rows.length} icon={<Leaf className="h-4 w-4 text-primary" />} />
          <StatCard label="Pests Found" value={pestCount} icon={<Bug className="h-4 w-4 text-destructive" />} />
          <StatCard label="Treated" value={treatedCount} icon={<CheckCircle className="h-4 w-4 text-teal" />} />
        </div>

        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Leaf className="h-12 w-12 mx-auto mb-3 text-leaf-border" />
              <p className="font-medium">No scans yet</p>
              <p className="text-sm">Run a scan to start tracking pest activity.</p>
              <Button className="mt-4" onClick={() => navigate({ to: "/scan" })}>Go to Scanner</Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Treatment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const isPest = r.pest_name !== "Healthy";
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="text-sm">
                        {new Date(r.detected_at).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded-full ${
                          isPest ? "bg-danger-soft text-destructive" : "bg-teal-soft text-teal"
                        }`}>
                          {isPest ? <Bug className="h-3 w-3" /> : <CheckCircle className="h-3 w-3" />}
                          {r.pest_name}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.confidence != null ? `${Math.round(Number(r.confidence))}%` : "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.treatment ? (
                          <span className="inline-flex items-center gap-1.5 text-teal">
                            {r.treatment.toLowerCase().includes("chem") ? <FlaskConical className="h-3.5 w-3.5" /> : <Droplets className="h-3.5 w-3.5" />}
                            {r.treatment}
                          </span>
                        ) : isPest ? (
                          <span className="text-muted-foreground italic">Not treated</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="text-xs text-muted-foreground text-center">
          Showing {rows.length} record{rows.length === 1 ? "" : "s"} · {healthyCount} healthy
        </div>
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
