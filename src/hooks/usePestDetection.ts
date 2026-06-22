import { useCallback, useRef, useState } from "react";
import { CLASS_CONFIG, getMockDetection, type DetectionResult } from "@/lib/pestData";

const MOCK_MODE = import.meta.env.VITE_MOCK_MODE !== "false";
const API_URL = import.meta.env.VITE_API_URL || "";

export function usePestDetection() {
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanCount, setScanCount] = useState(0);
  const [pestCount, setPestCount] = useState(0);
  const [healthyCount, setHealthyCount] = useState(0);
  const [lastScanTime, setLastScanTime] = useState<Date | null>(null);
  const [avgLatency, setAvgLatency] = useState(46);
  const [frameNumber, setFrameNumber] = useState(0);
  const mockIdxRef = useRef(0);

  const drawBoundingBoxes = useCallback((canvas: HTMLCanvasElement, res: DetectionResult) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (res.result !== "pest") return;
    ctx.strokeStyle = "#DC2626";
    ctx.lineWidth = 3;
    ctx.font = "bold 13px Inter, sans-serif";
    res.bounding_boxes.forEach((b) => {
      const cx = b.x * canvas.width;
      const cy = b.y * canvas.height;
      const w = b.width * canvas.width;
      const h = b.height * canvas.height;
      const x = cx - w / 2;
      const y = cy - h / 2;
      ctx.strokeRect(x, y, w, h);
      const label = `${res.pest_name} · ${res.confidence?.toFixed(0)}%`;
      const padX = 8, padY = 5;
      const textW = ctx.measureText(label).width;
      ctx.fillStyle = "#DC2626";
      const pillH = 22;
      ctx.fillRect(x, Math.max(0, y - pillH - 2), textW + padX * 2, pillH);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x + padX, Math.max(13, y - 8));
      void padY;
    });
  }, []);

  const runDetection = useCallback(async (source: HTMLVideoElement | HTMLImageElement, overlay: HTMLCanvasElement | null) => {
    const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
    if (!width || !height) return;
    setIsScanning(true);
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    off.getContext("2d")?.drawImage(source, 0, 0);

    const start = Date.now();
    let res: DetectionResult | null = null;

    if (!MOCK_MODE && API_URL) {
      try {
        const blob: Blob = await new Promise((r) => off.toBlob((b) => r(b!), "image/jpeg", 0.92));
        const fd = new FormData();
        fd.append("image", blob, "frame.jpg");
        const r = await fetch(`${API_URL}/detect`, { method: "POST", body: fd });
        res = (await r.json()) as DetectionResult;
      } catch {
        res = null;
      }
    }
    if (!res) {
      await new Promise((r) => setTimeout(r, 1500));
      res = getMockDetection(mockIdxRef.current++);
      if (res.result === "pest" && res.pest_key) {
        const cfg = CLASS_CONFIG[res.pest_key];
        res.about = res.about ?? cfg?.about;
      }
    }

    const latency = Date.now() - start;
    setAvgLatency((prev) => Math.round((prev + latency) / 2));
    setResult(res);
    setScanCount((c) => c + 1);
    setFrameNumber((n) => n + 1);
    setLastScanTime(new Date());
    if (res.result === "pest") setPestCount((c) => c + 1);
    else setHealthyCount((c) => c + 1);

    if (overlay) {
      overlay.width = width;
      overlay.height = height;
      drawBoundingBoxes(overlay, res);
    }
    setIsScanning(false);
  }, [drawBoundingBoxes]);

  const captureAndScan = useCallback(
    (video: HTMLVideoElement, overlay: HTMLCanvasElement | null) => runDetection(video, overlay),
    [runDetection],
  );

  const scanImage = useCallback(
    (image: HTMLImageElement, overlay: HTMLCanvasElement | null) => runDetection(image, overlay),
    [runDetection],
  );

  const clearResult = useCallback((overlay: HTMLCanvasElement | null) => {
    setResult(null);
    if (overlay) overlay.getContext("2d")?.clearRect(0, 0, overlay.width, overlay.height);
  }, []);

  return {
    result,
    isScanning,
    scanCount,
    pestCount,
    healthyCount,
    lastScanTime,
    avgLatency,
    frameNumber,
    mockMode: MOCK_MODE || !API_URL,
    captureAndScan,
    scanImage,
    clearResult,
  };
}
