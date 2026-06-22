import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Bot, Copy, Plus, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/robots")({
  component: RobotsPage,
});

type KeyRow = {
  id: string;
  device_id: string;
  label: string | null;
  last_used_at: string | null;
  created_at: string;
};

async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomKey() {
  const arr = new Uint8Array(24);
  crypto.getRandomValues(arr);
  return "rbk_" + Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function RobotsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deviceId, setDeviceId] = useState("");
  const [label, setLabel] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("robot_api_keys")
      .select("id,device_id,label,last_used_at,created_at")
      .is("revoked_at", null)
      .order("created_at", { ascending: false });
    setKeys((data ?? []) as KeyRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  const create = async () => {
    if (!user || !deviceId.trim()) return toast.error("Device ID required");
    const key = randomKey();
    const hash = await sha256Hex(key);
    const { error } = await supabase.from("robot_api_keys").insert({
      user_id: user.id,
      device_id: deviceId.trim(),
      label: label.trim() || null,
      key_hash: hash,
    });
    if (error) return toast.error(error.message);
    setNewKey(key);
    setDeviceId(""); setLabel("");
    load();
  };

  const revoke = async (id: string) => {
    if (!confirm("Revoke this key? Robots using it will stop working.")) return;
    await supabase.from("robot_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    load();
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const endpoint = `${origin}/api/public/robots/detections`;

  return (
    <div className="min-h-screen bg-leaf-soft">
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Bot className="h-6 w-6 text-primary" />
          <div className="font-bold text-xl">Robot Integration</div>
        </div>
        <Button size="sm" variant="outline" onClick={() => navigate({ to: "/analytics" })}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Analytics
        </Button>
      </header>

      <main className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
        {/* API spec */}
        <section className="bg-card border border-border rounded-2xl p-5">
          <h2 className="font-semibold mb-2">API Specification</h2>
          <p className="text-sm text-muted-foreground mb-3">
            Autonomous robots POST detection events to this endpoint with their API key. Each event is stored
            against your account and appears on your map and analytics immediately.
          </p>
          <div className="rounded-lg bg-muted/40 p-3 text-xs font-mono overflow-x-auto">
            <div className="text-primary">POST {endpoint}</div>
            <div className="mt-2">Headers:</div>
            <div>  x-api-key: rbk_...</div>
            <div>  Content-Type: application/json</div>
            <div className="mt-2">Body:</div>
            <pre className="whitespace-pre">{`{
  "device_id": "robot-01",
  "pest_name": "Aphid",
  "confidence": 0.87,
  "latitude": 36.7521,
  "longitude": 3.0420,
  "accuracy_m": 4.2,
  "image_url": "https://...optional.jpg",
  "image_base64": "data:image/jpeg;base64,...optional",
  "detected_at": "2026-06-19T10:00:00Z"
}`}</pre>
            <div className="mt-2">Response:</div>
            <pre className="whitespace-pre">{`{ "ok": true, "detection_id": "uuid", "stored_at": "..." }`}</pre>
          </div>
        </section>

        {/* New key */}
        <section className="bg-card border border-border rounded-2xl p-5">
          <h2 className="font-semibold mb-3 flex items-center gap-2"><Plus className="h-4 w-4" /> Issue new API key</h2>
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div>
              <Label className="text-xs">Device ID</Label>
              <Input value={deviceId} onChange={(e) => setDeviceId(e.target.value)} placeholder="robot-01" />
            </div>
            <div>
              <Label className="text-xs">Label (optional)</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Greenhouse A" />
            </div>
            <Button onClick={create}>Generate key</Button>
          </div>
          {newKey && (
            <div className="mt-4 p-3 rounded-lg bg-amber-soft border border-amber/40">
              <div className="text-xs font-medium text-amber">Copy this key now — it will not be shown again.</div>
              <div className="mt-2 flex items-center gap-2">
                <code className="flex-1 font-mono text-xs break-all bg-card border border-border rounded px-2 py-1.5">{newKey}</code>
                <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(newKey); toast.success("Copied"); }}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setNewKey(null)}>Dismiss</Button>
              </div>
            </div>
          )}
        </section>

        {/* Existing */}
        <section className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-border font-semibold">Active keys</div>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : keys.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">No keys yet.</div>
          ) : (
            <div className="divide-y divide-border">
              {keys.map((k) => (
                <div key={k.id} className="p-4 flex items-center gap-3">
                  <Bot className="h-4 w-4 text-primary" />
                  <div className="flex-1">
                    <div className="font-medium text-sm">{k.device_id} {k.label && <span className="text-muted-foreground">· {k.label}</span>}</div>
                    <div className="text-xs text-muted-foreground">
                      Created {new Date(k.created_at).toLocaleDateString()}
                      {k.last_used_at && ` · Last used ${new Date(k.last_used_at).toLocaleString()}`}
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => revoke(k.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
