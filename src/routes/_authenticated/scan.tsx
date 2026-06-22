import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera, CameraOff, Leaf, Search, Loader2, Monitor, Smartphone, Wifi, Cpu,
  AlertTriangle, CheckCircle, FlaskConical, Droplets, Bug, FileText, Download,
  ChevronDown, Clock, LogOut, ShieldCheck, Upload, ImageIcon, X, History as HistoryIcon,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { usePestCamera } from "@/hooks/usePestCamera";
import { usePestDetection } from "@/hooks/usePestDetection";
import { useGeolocation } from "@/hooks/useGeolocation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Treatment } from "@/lib/pestData";
import { MapPin } from "lucide-react";

export const Route = createFileRoute("/_authenticated/scan")({
  component: ScanPage,
});

function ScanPage() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const cam = usePestCamera();
  const det = usePestDetection();
  const geo = useGeolocation(true);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [autoInterval, setAutoInterval] = useState<string>("off");
  const [treated, setTreated] = useState(false);
  const [mode, setMode] = useState<"camera" | "upload">("camera");
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [lastScanId, setLastScanId] = useState<string | null>(null);
  const [lastDetectionId, setLastDetectionId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Start a session row on first mount for this farmer
  useEffect(() => {
    if (!user || sessionId) return;
    supabase.from("sessions").insert({
      user_id: user.id,
      device_info: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : null,
    }).select("id").single().then(({ data }) => {
      if (data) setSessionId(data.id);
    });
  }, [user, sessionId]);

  // Admins should never see the scanner — bounce to admin panel.
  useEffect(() => {
    if (role === "admin") navigate({ to: "/admin" });
  }, [role, navigate]);


  // Auto-scan
  useEffect(() => {
    if (mode !== "camera" || autoInterval === "off" || !cam.isConnected) return;
    const ms = parseInt(autoInterval, 10) * 1000;
    const id = setInterval(() => {
      if (cam.videoRef.current && !det.isScanning) {
        det.captureAndScan(cam.videoRef.current, overlayRef.current);
      }
    }, ms);
    return () => clearInterval(id);
  }, [autoInterval, cam.isConnected, cam.videoRef, det, mode]);


  // Persist each completed scan to Supabase (user-scoped via RLS)
  useEffect(() => {
    if (!det.result || !user || lastScanId) return;
    const r = det.result;
    const pestName = r.result === "pest" ? (r.pest_name ?? "Unknown") : "Healthy";
    const row = {
      user_id: user.id,
      pest_name: pestName,
      confidence: r.confidence ?? null,
      detected_at: new Date().toISOString(),
      treatment: null as string | null,
    };
    // Legacy scans table (kept for back-compat with existing history view)
    supabase.from("scans").insert(row).select("id").single().then(({ data, error }) => {
      if (error) console.error("save scan failed", error);
      if (data) setLastScanId(data.id);
    });
    // New detections table (canonical) — include GPS when available
    supabase.from("detections").insert({
      user_id: user.id,
      session_id: sessionId,
      pest_name: pestName,
      confidence: r.confidence ?? null,
      detected_at: row.detected_at,
      latitude: geo.fix?.latitude ?? null,
      longitude: geo.fix?.longitude ?? null,
      accuracy_m: geo.fix?.accuracy ?? null,
      source: "browser",
    }).select("id").single().then(({ data }) => {
      if (data) setLastDetectionId(data.id);
    });
    // Update session counters
    if (sessionId) {
      
      supabase.from("sessions").update({
        scan_count: det.scanCount + 1,
        pest_count: det.pestCount + (pestName !== "Healthy" ? 1 : 0),
        healthy_count: det.healthyCount + (pestName === "Healthy" ? 1 : 0),
      }).eq("id", sessionId).then(() => {});
    }
  }, [det.result, user, lastScanId, sessionId, det.scanCount, det.pestCount, det.healthyCount]);

  const recordTreatment = async (label = "Recorded") => {
    setTreated(true);
    toast.success("Treatment recorded — follow-up reminder set in 7 days");
    if (lastScanId) {
      const { error } = await supabase.from("scans").update({ treatment: label }).eq("id", lastScanId);
      if (error) console.error("update treatment failed", error);
    }
    const pestName = det.result?.result === "pest" ? (det.result.pest_name ?? "Unknown") : null;
    if (user && pestName) {
      // Canonical treatments row — DB trigger auto-closes any matching pending reminder
      await supabase.from("treatments").insert({
        user_id: user.id,
        detection_id: lastDetectionId,
        pest_name: pestName,
        treatment_name: label,
      });
      const due = new Date(Date.now() + 7 * 86400000).toISOString();
      await supabase.from("treatment_reminders").insert({
        user_id: user.id,
        scan_id: lastScanId,
        pest_name: pestName,
        treatment: label,
        due_at: due,
        notes: "Auto-scheduled re-treatment follow-up",
      });
    }
  };

  const handleScan = async () => {
    if (mode === "camera") {
      if (!cam.videoRef.current) {
        toast.error("Connect a camera first");
        return;
      }
      await det.captureAndScan(cam.videoRef.current, overlayRef.current);
    } else {
      if (!imageRef.current || !uploadedImage) {
        toast.error("Upload an image first");
        return;
      }
      await det.scanImage(imageRef.current, overlayRef.current);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    const url = URL.createObjectURL(file);
    setUploadedImage(url);
    det.clearResult(overlayRef.current);
  };

  const clearUpload = () => {
    if (uploadedImage) URL.revokeObjectURL(uploadedImage);
    setUploadedImage(null);
    det.clearResult(overlayRef.current);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const switchMode = (next: "camera" | "upload") => {
    if (next === mode) return;
    if (next === "upload" && cam.isConnected) cam.disconnectCamera();
    if (next === "camera") clearUpload();
    det.clearResult(overlayRef.current);
    setMode(next);
  };


  return (
    <div className="min-h-screen flex flex-col bg-leaf-soft">
      {/* HEADER */}
      <header className="bg-card border-b border-border h-16 px-4 md:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Leaf className="h-7 w-7 text-primary" />
          <div className="font-bold text-xl text-foreground">PestScan</div>
          <span className="text-muted-foreground hidden md:inline">|</span>
          <span className="text-sm text-muted-foreground hidden md:inline">Tomato Pest Detection</span>
        </div>
        <div className="flex items-center gap-2 md:gap-3">
          <CameraStatusPill connected={cam.isConnected} scanning={det.isScanning} />
          {mode === "camera" ? (
            cam.isConnected ? (
              <Button size="sm" variant="outline" onClick={cam.disconnectCamera}
                className="border-destructive/40 text-destructive hover:bg-destructive/10">
                <CameraOff className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">Disconnect</span>
              </Button>
            ) : (
              <Button size="sm" onClick={cam.connectCamera} className="pulse-ring">
                <Camera className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">Connect Camera</span>
              </Button>
            )
          ) : (
            <Button size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">Choose Image</span>
            </Button>
          )}

          <span className={`hidden md:inline-flex items-center text-xs font-medium px-2.5 py-1 rounded-full ${
            det.mockMode ? "bg-muted text-muted-foreground" : "bg-leaf-soft text-primary"
          }`}>
            {det.mockMode ? "Demo Mode" : "YOLOv8 Ready"}
          </span>
          <span className={`hidden md:inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${
            geo.fix ? "bg-leaf-soft text-primary" : "bg-muted text-muted-foreground"
          }`} title={geo.fix ? `±${Math.round(geo.fix.accuracy)}m` : "GPS unavailable"}>
            <MapPin className="h-3 w-3" /> {geo.fix ? `${geo.fix.latitude.toFixed(3)}, ${geo.fix.longitude.toFixed(3)}` : "No GPS"}
          </span>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
            <UserIcon className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">Dashboard</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/map" })}>
            <MapPin className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">Map</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ to: "/history" })}>
            <HistoryIcon className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">History</span>
          </Button>
          {role === "admin" && (
            <Button size="sm" variant="ghost" onClick={() => navigate({ to: "/admin" })}>
              <ShieldCheck className="h-4 w-4 mr-1" /> Admin
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => signOut().then(() => navigate({ to: "/login" }))}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {/* MAIN */}
      <main className="flex-1 flex flex-col md:flex-row gap-4 p-4 md:p-6">
        {/* CAMERA PANEL */}
        <section className="md:w-[55%] camera-panel flex flex-col gap-3">
          {/* MODE TOGGLE */}
          <div className="inline-flex self-start bg-muted rounded-lg p-1">
            <button
              onClick={() => switchMode("camera")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                mode === "camera" ? "bg-card shadow text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Camera className="h-4 w-4" /> Camera
            </button>
            <button
              onClick={() => switchMode("upload")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                mode === "upload" ? "bg-card shadow text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Upload className="h-4 w-4" /> Upload
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="relative bg-[#111827] rounded-2xl overflow-hidden min-h-[320px] md:min-h-[520px] h-full shadow-lg">
            {mode === "camera" && !cam.isConnected && <NoCameraState onConnect={cam.connectCamera} />}
            {mode === "upload" && !uploadedImage && (
              <NoImageState onChoose={() => fileInputRef.current?.click()} />
            )}

            {mode === "camera" && (
              <>
                <video
                  ref={cam.videoRef}
                  playsInline
                  autoPlay
                  muted
                  className={`absolute inset-0 w-full h-full object-cover ${cam.isConnected ? "block" : "hidden"}`}
                  style={{ transform: "scaleX(-1)" }}
                />
                <canvas
                  ref={overlayRef}
                  className={`absolute inset-0 w-full h-full pointer-events-none ${cam.isConnected ? "block" : "hidden"}`}
                  style={{ transform: "scaleX(-1)" }}
                />
              </>
            )}

            {mode === "upload" && uploadedImage && (
              <>
                <img
                  ref={imageRef}
                  src={uploadedImage}
                  alt="Uploaded leaf"
                  className="absolute inset-0 w-full h-full object-contain bg-black"
                />
                <canvas
                  ref={overlayRef}
                  className="absolute inset-0 w-full h-full pointer-events-none object-contain"
                />
                <button
                  onClick={clearUpload}
                  className="absolute top-3 right-3 bg-black/60 backdrop-blur hover:bg-black/80 text-white rounded-full p-1.5"
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            )}

            {mode === "camera" && cam.isConnected && (
              <>
                <div className="absolute top-3 left-3 flex items-center gap-2 bg-black/60 backdrop-blur text-white text-xs font-semibold px-2.5 py-1 rounded-full">
                  <span className="h-2 w-2 rounded-full bg-destructive live-dot" /> LIVE
                </div>
                <div className="absolute top-3 right-3 bg-black/60 backdrop-blur text-white/80 text-xs px-2.5 py-1 rounded-full">
                  {cam.resolution.width}×{cam.resolution.height}
                </div>
              </>
            )}

            {det.isScanning && (
              <div className="absolute inset-0 bg-black/35 overflow-hidden">
                <div className="absolute inset-x-0 h-[3px] scan-beam" />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin" />
                  <div className="mt-3 text-white font-medium">Analyzing frame…</div>
                  <div className="text-xs text-white/60 mt-1">YOLOv8 processing</div>
                </div>
              </div>
            )}

            {((mode === "camera" && cam.isConnected) || (mode === "upload" && uploadedImage)) && (
              <div className="no-print absolute bottom-0 inset-x-0 bg-black/60 backdrop-blur p-3 flex items-center justify-between gap-3">
                {mode === "camera" ? (
                  <Select value={autoInterval} onValueChange={setAutoInterval}>
                    <SelectTrigger className="w-[150px] bg-black/40 border-white/10 text-white text-xs">
                      <SelectValue placeholder="Auto-scan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="off">Auto-scan: Off</SelectItem>
                      <SelectItem value="5">Every 5 s</SelectItem>
                      <SelectItem value="10">Every 10 s</SelectItem>
                      <SelectItem value="30">Every 30 s</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-black/40 border-white/10 text-white text-xs hover:bg-black/60 hover:text-white"
                  >
                    <Upload className="h-3.5 w-3.5 mr-1" /> Replace
                  </Button>
                )}

                <div className="flex flex-col items-center">
                  <button
                    onClick={handleScan}
                    disabled={det.isScanning}
                    className="h-16 w-16 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center shadow-xl shadow-primary/30 transition-transform active:scale-95 hover:scale-105 disabled:opacity-60"
                  >
                    {det.isScanning ? <Loader2 className="h-6 w-6 animate-spin" /> : <Search className="h-6 w-6" />}
                  </button>
                  <span className="mt-1 text-[10px] text-white/80">{det.isScanning ? "Scanning…" : "Tap to Scan"}</span>
                </div>

                <div className="text-xs text-white/70 w-[150px] text-right">
                  {det.lastScanTime ? `Last: ${det.lastScanTime.toLocaleTimeString()}` : "—"}
                </div>
              </div>
            )}
          </div>
        </section>


        {/* RESULT PANEL */}
        <section className="md:w-[45%] result-panel bg-card rounded-2xl border border-border overflow-y-auto p-5 max-h-[80vh] md:max-h-none">
          <ResultPanel
            isScanning={det.isScanning}
            result={det.result}
            frame={det.frameNumber}
            lastScanTime={det.lastScanTime}
            treated={treated}
            onMarkTreated={() => recordTreatment(det.result?.treatments?.[0]?.title ?? "Recorded")}
            onScanAgain={() => det.clearResult(overlayRef.current)}
          />
        </section>
      </main>

      {/* STATUS BAR */}
      <footer className="no-print bg-muted/40 border-t border-border h-12 px-4 md:px-8 flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${cam.isConnected ? "bg-primary" : "bg-muted-foreground/40"}`} />
          <span className="hidden sm:inline">{cam.isConnected ? `Camera (${cam.resolution.width}×${cam.resolution.height})` : "Camera: Not connected"}</span>
        </div>
        <div className="hidden md:block">
          Session: {det.scanCount} scans · {det.pestCount} pests · {det.healthyCount} healthy
        </div>
        <div className="flex items-center gap-1">
          <Cpu className="h-3.5 w-3.5" />
          <span>YOLOv8s · {det.avgLatency}ms · {det.mockMode ? "Demo" : "Live"}</span>
        </div>
      </footer>

      {/* CAMERA SELECTOR MODAL */}
      <Dialog open={cam.pickerOpen} onOpenChange={cam.setPickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select Camera</DialogTitle>
            <DialogDescription>Choose OBS Virtual Camera for your phone stream.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {cam.devices.map((d) => (
              <button
                key={d.deviceId}
                onClick={() => cam.pickDevice(d.deviceId)}
                className="w-full flex items-center gap-3 border border-border rounded-lg p-3 hover:bg-muted text-left transition"
              >
                <Camera className="h-5 w-5 text-primary" />
                <div className="flex-1">
                  <div className="text-sm font-medium">{d.label}</div>
                  <div className="text-xs text-muted-foreground truncate">{d.deviceId.slice(0, 24)}…</div>
                </div>
              </button>
            ))}
          </div>
          <div className="text-xs text-muted-foreground bg-leaf-soft border border-leaf-border/40 rounded p-3">
            💡 Pick the camera labeled "OBS Virtual Camera" to stream your phone via OBS Studio.
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );

  // Hidden user reference to silence lints
  void user;
}

function CameraStatusPill({ connected, scanning }: { connected: boolean; scanning: boolean }) {
  if (scanning) {
    return (
      <span className="inline-flex items-center gap-1.5 bg-amber-soft text-amber px-2.5 py-1 rounded-full text-xs font-semibold">
        <Loader2 className="h-3 w-3 animate-spin" /> Scanning…
      </span>
    );
  }
  if (connected) {
    return (
      <span className="inline-flex items-center gap-1.5 bg-leaf-soft text-primary px-2.5 py-1 rounded-full text-xs font-semibold">
        <span className="h-2 w-2 rounded-full bg-primary live-dot" /> Camera Live
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 bg-muted text-muted-foreground px-2.5 py-1 rounded-full text-xs font-semibold">
      <span className="h-2 w-2 rounded-full bg-muted-foreground/50" /> No Camera
    </span>
  );
}

function NoCameraState({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 py-10">
      <Camera className="h-16 w-16 text-white/30" />
      <h2 className="mt-4 text-white text-xl font-bold">Connect Your Camera</h2>
      <p className="mt-2 text-white/60 text-sm max-w-xs">
        Open OBS Studio on your Mac, enable Virtual Camera, then click <span className="text-white">Connect Camera</span>.
      </p>
      <div className="mt-5 w-full max-w-sm bg-white/5 border border-white/10 rounded-xl p-4 space-y-2.5 text-left">
        <div className="flex items-start gap-2 text-white/80 text-sm">
          <Monitor className="h-4 w-4 text-primary mt-0.5" />
          <span>Open OBS Studio → Start Virtual Camera</span>
        </div>
        <div className="flex items-start gap-2 text-white/80 text-sm">
          <Smartphone className="h-4 w-4 text-primary mt-0.5" />
          <span>Stream your phone camera into OBS via Camo or NDI</span>
        </div>
        <div className="flex items-start gap-2 text-white/80 text-sm">
          <Wifi className="h-4 w-4 text-primary mt-0.5" />
          <span>Click "Connect Camera" — select OBS Virtual Camera</span>
        </div>
      </div>
      <Button onClick={onConnect} className="mt-5 pulse-ring">
        <Camera className="h-4 w-4 mr-1.5" /> Connect Camera
      </Button>
    </div>
  );
}

function NoImageState({ onChoose }: { onChoose: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 py-10">
      <ImageIcon className="h-16 w-16 text-white/30" />
      <h2 className="mt-4 text-white text-xl font-bold">Upload a Leaf Image</h2>
      <p className="mt-2 text-white/60 text-sm max-w-xs">
        Choose a clear photo of a tomato leaf from your device to scan for pests.
      </p>
      <div className="mt-5 w-full max-w-sm bg-white/5 border border-white/10 rounded-xl p-4 text-left text-white/80 text-sm">
        <div className="flex items-start gap-2">
          <ImageIcon className="h-4 w-4 text-primary mt-0.5" />
          <span>JPG, PNG, or WebP — well-lit close-up works best</span>
        </div>
      </div>
      <Button onClick={onChoose} className="mt-5">
        <Upload className="h-4 w-4 mr-1.5" /> Choose Image
      </Button>
    </div>
  );
}

function ResultPanel(props: {
  isScanning: boolean;
  result: ReturnType<typeof usePestDetection>["result"];
  frame: number;
  lastScanTime: Date | null;
  treated: boolean;
  onMarkTreated: () => void;
  onScanAgain: () => void;
}) {
  const { isScanning, result, frame, lastScanTime, treated, onMarkTreated, onScanAgain } = props;

  if (isScanning) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-16 gap-4">
        <div className="h-1 w-full bg-leaf-soft overflow-hidden rounded">
          <div className="h-full w-1/3 bg-primary animate-[scan-beam_1.6s_linear_infinite]" />
        </div>
        <Loader2 className="h-12 w-12 text-primary animate-spin" />
        <div className="font-bold text-lg">Analyzing your frame…</div>
        <div className="text-sm text-muted-foreground">Sending to YOLOv8 model</div>
        <div className="w-full space-y-2 mt-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-3 bg-muted rounded animate-pulse" style={{ width: `${90 - i * 15}%` }} />
          ))}
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-16 gap-3">
        <Leaf className="h-16 w-16 text-leaf-border" />
        <h2 className="text-xl font-bold">Ready to Scan</h2>
        <p className="text-sm text-muted-foreground max-w-xs">
          Point the camera at a tomato leaf and press the scan button. Results and treatment advice appear here.
        </p>
        <div className="mt-3 bg-leaf-soft border border-leaf-border/40 text-foreground/80 rounded-lg p-3 text-xs max-w-sm">
          💡 Hold the camera 20–40 cm from the leaf in good lighting for best accuracy.
        </div>
      </div>
    );
  }

  if (result.result === "healthy") {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-4">
        <div className="bg-teal-soft border-l-4 border-teal rounded-lg p-4 flex items-start gap-3">
          <CheckCircle className="h-6 w-6 text-teal mt-0.5" />
          <div>
            <div className="font-bold text-teal text-lg">No Pest Detected</div>
            <div className="text-sm text-muted-foreground">Your plant looks healthy</div>
          </div>
        </div>
        <div className="bg-teal-soft/50 border border-teal/20 rounded-lg p-4 text-sm">
          Our AI analyzed this frame and found no signs of aphids, whiteflies, spider mites, or leafminers.
        </div>
        <div>
          <h3 className="font-bold mb-2">Keep your crop healthy</h3>
          <ul className="space-y-2 text-sm">
            <li>🌿 Inspect leaves every 3 days for early signs of infestation</li>
            <li>💧 Avoid overwatering — high humidity favors pest growth</li>
            <li>🌱 Remove yellowing leaves promptly to prevent spread</li>
            <li>☀️ Ensure good air circulation between plants</li>
          </ul>
        </div>
        <Button onClick={onScanAgain} className="w-full bg-teal hover:bg-teal/90 text-white">
          Scan Another Frame
        </Button>
      </motion.div>
    );
  }

  // PEST
  const sev = result.severity ?? "MODERATE";
  const sevColor = sev === "HIGH" ? "text-destructive border-destructive bg-danger-soft" :
    sev === "MODERATE" ? "text-amber border-amber bg-amber-soft" : "text-amber border-amber bg-amber-soft";
  const sevPct = result.severity_percent ?? 50;
  const meterColor = sevPct >= 67 ? "bg-destructive" : sevPct >= 34 ? "bg-amber" : "bg-teal";
  const confidence = result.confidence ?? 0;
  const ringStroke = sev === "HIGH" ? "#DC2626" : "#F59E0B";

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-4">
      <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className={`border-l-4 rounded-lg p-4 flex items-start justify-between gap-3 ${sevColor}`}>
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 mt-0.5" />
          <div>
            <div className="text-sm font-semibold">Pest Detected</div>
            <div className="text-xl font-bold text-foreground">{result.pest_name}</div>
          </div>
        </div>
        <ConfidenceRing percent={confidence} stroke={ringStroke} />
      </motion.div>

      <div className="bg-card border border-border rounded-xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Pest Identified</div>
            <div className="text-xl font-bold text-foreground">{result.pest_name}</div>
            <div className="text-sm text-muted-foreground italic">{result.pest_scientific}</div>
          </div>
          <SeverityBadge sev={sev} />
        </div>

        <div>
          <div className="text-xs text-muted-foreground mb-1">Infestation severity</div>
          <div className="h-3 bg-muted rounded-full overflow-hidden">
            <motion.div initial={{ width: 0 }} animate={{ width: `${sevPct}%` }} transition={{ duration: 0.8 }}
              className={`h-full ${meterColor}`} />
          </div>
          <div className="text-xs text-muted-foreground text-right mt-1">{sevPct}%</div>
        </div>

        {result.about && <AboutSection text={result.about} />}
      </div>

      <div>
        <div className="flex items-center gap-2">
          <Leaf className="h-4 w-4 text-primary" />
          <span className="font-bold">Recommended Treatment</span>
        </div>
        <div className="text-xs text-muted-foreground mb-3">Choose one of the options below</div>
        <div className="space-y-2.5">
          {result.treatments.map((t, i) => <TreatmentCard key={t.title} t={t} index={i} />)}
        </div>
      </div>

      {result.reference && (
        <div className="bg-muted/50 rounded-lg p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-muted-foreground">
            <FileText className="h-3.5 w-3.5" /> Scientific basis:
          </div>
          <div className="text-muted-foreground italic mt-1">{result.reference}</div>
        </div>
      )}

      <div className="space-y-2 no-print">
        <Button onClick={onMarkTreated} disabled={treated} className={`w-full ${treated ? "bg-muted text-muted-foreground hover:bg-muted" : ""}`}>
          <CheckCircle className="h-4 w-4 mr-1.5" />
          {treated ? "Treatment Recorded ✓" : "Mark as Treated"}
        </Button>
        <Button variant="outline" onClick={() => window.print()} className="w-full">
          <Download className="h-4 w-4 mr-1.5" /> Save Report as PDF
        </Button>
      </div>

      <div className="text-xs text-muted-foreground text-center">
        Scanned at {lastScanTime?.toLocaleTimeString()} · Frame #{String(frame).padStart(3, "0")}
      </div>
    </motion.div>
  );
}

function AboutSection({ text }: { text: string }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-t border-border pt-3">
      <button onClick={() => setOpen(!open)} className="flex items-center justify-between w-full">
        <span className="font-semibold">About this pest</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="text-sm text-muted-foreground leading-relaxed mt-2">{text}</motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function ConfidenceRing({ percent, stroke }: { percent: number; stroke: string }) {
  const r = 28, c = 2 * Math.PI * r;
  const offset = c - (percent / 100) * c;
  return (
    <div className="relative h-16 w-16 flex items-center justify-center">
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r={r} stroke="currentColor" className="text-muted" strokeWidth="5" fill="none" />
        <motion.circle cx="32" cy="32" r={r} stroke={stroke} strokeWidth="5" fill="none"
          strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: offset }} transition={{ duration: 0.8 }} />
      </svg>
      <div className="text-center">
        <div className="text-sm font-bold leading-none">{Math.round(percent)}%</div>
        <div className="text-[9px] text-muted-foreground">confidence</div>
      </div>
    </div>
  );
}

function SeverityBadge({ sev }: { sev: "HIGH" | "MODERATE" | "LOW" }) {
  const cfg = sev === "HIGH"
    ? { cls: "bg-destructive text-destructive-foreground", label: "⚠ HIGH RISK" }
    : sev === "MODERATE"
    ? { cls: "bg-amber text-white", label: "⚡ MODERATE" }
    : { cls: "bg-amber/60 text-white", label: "ℹ LOW RISK" };
  return <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${cfg.cls}`}>{cfg.label}</span>;
}

function TreatmentCard({ t, index }: { t: Treatment; index: number }) {
  const borderCls = t.type === "Bio" ? "border-l-primary" : t.type === "Chemical" ? "border-l-amber" : "border-l-teal";
  const Icon = t.type === "Bio" ? Droplets : t.type === "Chemical" ? FlaskConical : Bug;
  const iconCls = t.type === "Bio" ? "text-primary" : t.type === "Chemical" ? "text-amber" : "text-teal";
  const badgeCls = t.badgeType === "green" ? "bg-leaf-soft text-primary"
    : t.badgeType === "amber" ? "bg-amber-soft text-amber"
    : "bg-teal-soft text-teal";
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.08 }}
      className={`bg-card border border-border border-l-4 ${borderCls} rounded-xl p-4 hover:shadow-md transition`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className={`h-4 w-4 ${iconCls}`} />
          <span className="font-semibold text-sm">{t.title}</span>
        </div>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeCls}`}>{t.badge}</span>
      </div>
      <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{t.description}</p>
      <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
        <Clock className="h-3 w-3" /> {t.schedule}
      </div>
    </motion.div>
  );
}
