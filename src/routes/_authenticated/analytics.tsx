import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Bug, Leaf, MapPin, TrendingUp, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/analytics")({
  component: AnalyticsPage,
});

type DetRow = {
  id: string;
  pest_name: string;
  confidence: number | null;
  detected_at: string;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
};

function AnalyticsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<DetRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    supabase
      .from("detections")
      .select("id,pest_name,confidence,detected_at,latitude,longitude,image_url")
      .order("detected_at", { ascending: false })
      .limit(5000)
      .then(({ data }) => {
        setRows((data ?? []) as DetRow[]);
        setLoading(false);
      });
  }, [user]);

  const stats = useMemo(() => {
    const total = rows.length;
    const pestRows = rows.filter((r) => r.pest_name && r.pest_name !== "Healthy");
    const byPest = new Map<string, number>();
    pestRows.forEach((r) => byPest.set(r.pest_name, (byPest.get(r.pest_name) ?? 0) + 1));
    const topPests = Array.from(byPest.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);

    // 14-day trend
    const days: { day: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      days.push({ day: key, count: 0 });
    }
    const map = new Map(days.map((d) => [d.day, d]));
    rows.forEach((r) => {
      const key = r.detected_at.slice(0, 10);
      const slot = map.get(key);
      if (slot) slot.count += 1;
    });
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    // Location clusters — round to 2 decimal places (~1 km)
    const buckets = new Map<string, { lat: number; lng: number; count: number }>();
    rows.forEach((r) => {
      if (r.latitude == null || r.longitude == null) return;
      const k = `${r.latitude.toFixed(2)},${r.longitude.toFixed(2)}`;
      const b = buckets.get(k) ?? { lat: +r.latitude.toFixed(2), lng: +r.longitude.toFixed(2), count: 0 };
      b.count++;
      buckets.set(k, b);
    });
    const topLocations = Array.from(buckets.values()).sort((a, b) => b.count - a.count).slice(0, 5);

    return {
      total,
      pests: pestRows.length,
      healthy: total - pestRows.length,
      topPests,
      days,
      maxDay,
      topLocations,
      recent: rows.slice(0, 10),
    };
  }, [rows]);

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-6 w-6 text-primary" />
          <div className="font-bold text-xl">Analytics</div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Dashboard
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/map" })}>
            <MapPin className="h-4 w-4 mr-1" /> Map
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/robots" })}>
            Robot API
          </Button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat icon={<Leaf className="h-4 w-4 text-primary" />} label="Total detections" value={stats.total} />
              <Stat icon={<Bug className="h-4 w-4 text-destructive" />} label="Pests detected" value={stats.pests} />
              <Stat icon={<Leaf className="h-4 w-4 text-teal" />} label="Healthy" value={stats.healthy} />
              <Stat icon={<MapPin className="h-4 w-4 text-amber" />} label="Geo-tagged" value={rows.filter((r) => r.latitude != null).length} />
            </div>

            {/* Top pests + trend */}
            <div className="grid md:grid-cols-2 gap-4">
              <section className="bg-card border border-border rounded-2xl p-5">
                <h2 className="font-semibold flex items-center gap-2 mb-3"><Bug className="h-4 w-4 text-destructive" /> Most common pests</h2>
                {stats.topPests.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-6 text-center">No pest detections yet.</div>
                ) : (
                  <ul className="space-y-2">
                    {stats.topPests.map(([name, count]) => {
                      const max = stats.topPests[0][1];
                      const pct = Math.round((count / max) * 100);
                      return (
                        <li key={name}>
                          <div className="flex justify-between text-sm">
                            <span>{name}</span>
                            <span className="text-muted-foreground">{count}</span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden mt-1">
                            <div className="h-full bg-destructive" style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="bg-card border border-border rounded-2xl p-5">
                <h2 className="font-semibold flex items-center gap-2 mb-3"><TrendingUp className="h-4 w-4 text-primary" /> Last 14 days</h2>
                <div className="flex items-end gap-1 h-32">
                  {stats.days.map((d) => (
                    <div key={d.day} className="flex-1 flex flex-col items-center gap-1" title={`${d.day}: ${d.count}`}>
                      <div
                        className="w-full bg-primary/80 rounded-sm"
                        style={{ height: `${(d.count / stats.maxDay) * 100}%`, minHeight: d.count ? 4 : 0 }}
                      />
                      <span className="text-[9px] text-muted-foreground">{d.day.slice(5)}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Location distribution + recent */}
            <div className="grid md:grid-cols-2 gap-4">
              <section className="bg-card border border-border rounded-2xl p-5">
                <h2 className="font-semibold flex items-center gap-2 mb-3"><MapPin className="h-4 w-4 text-amber" /> Pest distribution by location</h2>
                {stats.topLocations.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-6 text-center">No GPS-tagged detections yet.</div>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {stats.topLocations.map((l) => (
                      <li key={`${l.lat},${l.lng}`} className="flex justify-between border-b border-border pb-2 last:border-0">
                        <span className="font-mono">{l.lat.toFixed(2)}, {l.lng.toFixed(2)}</span>
                        <span className="text-muted-foreground">{l.count} events</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-card border border-border rounded-2xl p-5">
                <h2 className="font-semibold flex items-center gap-2 mb-3"><Leaf className="h-4 w-4 text-primary" /> Recent detections</h2>
                {stats.recent.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-6 text-center">No detections yet.</div>
                ) : (
                  <ul className="divide-y divide-border">
                    {stats.recent.map((r) => (
                      <li key={r.id} className="py-2 flex items-center gap-3 text-sm">
                        <span className={`h-2 w-2 rounded-full ${r.pest_name === "Healthy" ? "bg-teal" : "bg-destructive"}`} />
                        <span className="flex-1">{r.pest_name}</span>
                        <span className="text-muted-foreground text-xs">
                          {r.confidence != null ? `${(r.confidence * 100).toFixed(0)}%` : "—"}
                        </span>
                        <span className="text-muted-foreground text-xs">{new Date(r.detected_at).toLocaleDateString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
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
