import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key",
};

async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

export const Route = createFileRoute("/api/public/robots/detections")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const apiKey = request.headers.get("x-api-key");
        if (!apiKey) return json({ error: "Missing x-api-key" }, 401);

        let body: any;
        try { body = await request.json(); }
        catch { return json({ error: "Invalid JSON body" }, 400); }

        const pest_name = String(body.pest_name ?? "").trim();
        if (!pest_name) return json({ error: "pest_name required" }, 400);

        const lat = body.latitude != null ? Number(body.latitude) : null;
        const lng = body.longitude != null ? Number(body.longitude) : null;
        if (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90))
          return json({ error: "latitude out of range" }, 400);
        if (lng != null && (!Number.isFinite(lng) || lng < -180 || lng > 180))
          return json({ error: "longitude out of range" }, 400);

        const confidence = body.confidence != null ? Math.max(0, Math.min(1, Number(body.confidence))) : null;
        const accuracy_m = body.accuracy_m != null ? Number(body.accuracy_m) : null;
        const image_url = body.image_url ? String(body.image_url).slice(0, 2048) : null;
        const detected_at = body.detected_at ? new Date(body.detected_at).toISOString() : new Date().toISOString();
        const device_id = body.device_id ? String(body.device_id).slice(0, 80) : null;

        const keyHash = await sha256Hex(apiKey);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: keyRow, error: keyErr } = await supabaseAdmin
          .from("robot_api_keys")
          .select("id,user_id,device_id,revoked_at")
          .eq("key_hash", keyHash)
          .maybeSingle();
        if (keyErr || !keyRow || keyRow.revoked_at) return json({ error: "Invalid or revoked key" }, 401);

        const { data: det, error: insErr } = await supabaseAdmin
          .from("detections")
          .insert({
            user_id: keyRow.user_id,
            pest_name,
            confidence,
            image_url,
            latitude: lat,
            longitude: lng,
            accuracy_m,
            device_id: device_id ?? keyRow.device_id,
            source: "robot",
            detected_at,
          })
          .select("id,detected_at")
          .single();
        if (insErr) return json({ error: insErr.message }, 500);

        await supabaseAdmin
          .from("robot_api_keys")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", keyRow.id);

        return json({ ok: true, detection_id: det.id, stored_at: det.detected_at });
      },
    },
  },
});
