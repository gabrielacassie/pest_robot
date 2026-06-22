import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Map as MapIcon, Flame, MapPin, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { PestMap, pestColor, type MapPoint } from "@/components/PestMap";

export const Route = createFileRoute("/_authenticated/map")({
  component: MapPage,
});

function MapPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<MapPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [pest, setPest] = useState<string>("all");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [showHeat, setShowHeat] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    supabase
      .from("detections")
      .select("id,pest_name,confidence,image_url,detected_at,latitude,longitude")
      .not("latitude", "is", null)
      .not("longitude", "is", null)
      .order("detected_at", { ascending: false })
      .limit(2000)
      .then(({ data }) => {
        setRows(
          (data ?? []).map((d: any) => ({
            id: d.id,
            lat: d.latitude,
            lng: d.longitude,
            pest_name: d.pest_name,
            confidence: d.confidence,
            image_url: d.image_url,
            detected_at: d.detected_at,
          }))
        );
        setLoading(false);
      });
  }, [user]);

  const pests = useMemo(() => Array.from(new Set(rows.map((r) => r.pest_name))).sort(), [rows]);

  const filtered = useMemo(() => {
    const fromT = from ? new Date(from).getTime() : -Infinity;
    const toT = to ? new Date(to).getTime() + 86400000 : Infinity;
    return rows.filter((r) => {
      if (pest !== "all" && r.pest_name !== pest) return false;
      const t = new Date(r.detected_at).getTime();
      return t >= fromT && t <= toT;
    });
  }, [rows, pest, from, to]);

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <MapIcon className="h-6 w-6 text-primary" />
          <div className="font-bold text-xl">Detection Map</div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Dashboard
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/analytics" })}>
            Analytics
          </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-4">
        <div className="bg-card border border-border rounded-2xl p-4 flex flex-wrap gap-3 items-end">
          <div>
            <div className="text-xs text-muted-foreground mb-1">Pest</div>
            <Select value={pest} onValueChange={setPest}>
              <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All pests</SelectItem>
                {pests.map((p) => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">From</div>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-[160px]" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">To</div>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-[160px]" />
          </div>
          <Button
            variant={showHeat ? "default" : "outline"}
            size="sm"
            onClick={() => setShowHeat((v) => !v)}
          >
            <Flame className="h-4 w-4 mr-1" /> {showHeat ? "Heatmap on" : "Heatmap off"}
          </Button>
          <div className="ml-auto text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 inline mr-1" />{filtered.length} events
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-2">
          {loading ? (
            <div className="flex items-center justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-24 text-muted-foreground text-sm">
              No geo-tagged detections yet. Allow location access on the scanner, or upload from a robot.
            </div>
          ) : (
            <PestMap points={filtered} showHeatmap={showHeat} height="70vh" />
          )}
        </div>

        {/* Legend */}
        {!showHeat && pests.length > 0 && (
          <div className="bg-card border border-border rounded-2xl p-4 flex flex-wrap gap-3">
            {pests.map((p) => (
              <div key={p} className="flex items-center gap-2 text-xs">
                <span className="h-3 w-3 rounded-full border border-white shadow" style={{ background: pestColor(p) }} />
                {p}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
