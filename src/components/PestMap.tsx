import { useEffect, useRef } from "react";

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  pest_name: string;
  confidence: number | null;
  image_url: string | null;
  detected_at: string;
};

const PEST_COLORS: Record<string, string> = {
  Healthy: "#22c55e",
  Whitefly: "#f59e0b",
  Aphid: "#ef4444",
  Hornworm: "#8b5cf6",
  Spider_mite: "#ec4899",
  Leafminer: "#06b6d4",
  Unknown: "#6b7280",
};

function colorFor(pest: string): string {
  if (PEST_COLORS[pest]) return PEST_COLORS[pest];
  // hash-based fallback
  let h = 0;
  for (const c of pest) h = (h * 31 + c.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(h) % 360}, 70%, 50%)`;
}

type Props = {
  points: MapPoint[];
  showHeatmap?: boolean;
  height?: string;
};

export function PestMap({ points, showHeatmap = false, height = "70vh" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const layersRef = useRef<{ markers?: any; heat?: any }>({});

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (typeof window === "undefined" || !containerRef.current) return;
      const L = (await import("leaflet")).default;
      await import("leaflet.heat");
      // inject leaflet CSS once
      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }
      if (cancelled || mapRef.current) return;
      const map = L.map(containerRef.current!).setView([0, 0], 2);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);
      mapRef.current = map;
      render();
    }
    init();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layersRef.current = {};
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render points when props change
  useEffect(() => {
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, showHeatmap]);

  async function render() {
    const map = mapRef.current;
    if (!map) return;
    const L = (await import("leaflet")).default;

    // clear
    if (layersRef.current.markers) map.removeLayer(layersRef.current.markers);
    if (layersRef.current.heat) map.removeLayer(layersRef.current.heat);

    const valid = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) return;

    if (showHeatmap) {
      // @ts-expect-error heatLayer added by leaflet.heat
      const heat = L.heatLayer(
        valid.map((p) => [p.lat, p.lng, (p.confidence ?? 0.6) as number]),
        { radius: 28, blur: 22, maxZoom: 17 }
      );
      heat.addTo(map);
      layersRef.current.heat = heat;
    } else {
      const group = L.layerGroup();
      valid.forEach((p) => {
        const marker = L.circleMarker([p.lat, p.lng], {
          radius: 9,
          color: "#fff",
          weight: 2,
          fillColor: colorFor(p.pest_name),
          fillOpacity: 0.9,
        });
        const img = p.image_url
          ? `<img src="${p.image_url}" style="width:100%;max-height:120px;object-fit:cover;border-radius:6px;margin-bottom:6px"/>`
          : "";
        marker.bindPopup(
          `<div style="min-width:180px;font-family:sans-serif">
            ${img}
            <div style="font-weight:600">${p.pest_name}</div>
            <div style="font-size:12px;color:#555">
              Confidence: ${p.confidence != null ? (p.confidence * 100).toFixed(1) + "%" : "—"}<br/>
              ${new Date(p.detected_at).toLocaleString()}
            </div>
          </div>`
        );
        group.addLayer(marker);
      });
      group.addTo(map);
      layersRef.current.markers = group;
    }

    // fit
    const bounds = L.latLngBounds(valid.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds.pad(0.2), { maxZoom: 16 });
  }

  return <div ref={containerRef} style={{ height, width: "100%", borderRadius: 12, overflow: "hidden" }} />;
}

export { colorFor as pestColor };
