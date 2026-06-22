import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export function usePestCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [resolution, setResolution] = useState({ width: 0, height: 0 });
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const attachStream = useCallback(async (deviceId?: string) => {
    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      };
      const s = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(s);
      setIsConnected(true);
      const track = s.getVideoTracks()[0];
      const settings = track.getSettings();
      setResolution({ width: settings.width ?? 1280, height: settings.height ?? 720 });
    } catch (err) {
      const e = err as DOMException;
      if (e.name === "NotAllowedError") toast.error("Camera permission denied.");
      else if (e.name === "NotFoundError") toast.error("No camera found. Start OBS Virtual Camera first.");
      else toast.error(`Could not connect camera: ${e.message}`);
    }
  }, []);

  // Bind the stream to the video element whenever either changes.
  // Done in an effect so it runs after the <video> re-renders from hidden → visible.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream) return;
    if (v.srcObject !== stream) v.srcObject = stream;
    const tryPlay = () => v.play().catch(() => {});
    if (v.readyState >= 2) tryPlay();
    else v.addEventListener("loadedmetadata", tryPlay, { once: true });
    return () => v.removeEventListener("loadedmetadata", tryPlay);
  }, [stream]);

  const connectCamera = useCallback(async () => {
    try {
      // First request a temporary stream to unlock device labels on some browsers
      const tmp = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      tmp.getTracks().forEach((t) => t.stop());

      const all = await navigator.mediaDevices.enumerateDevices();
      const vids = all
        .filter((d) => d.kind === "videoinput")
        .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
      setDevices(vids);
      if (vids.length <= 1) {
        await attachStream(vids[0]?.deviceId);
      } else {
        setPickerOpen(true);
      }
    } catch (err) {
      const e = err as DOMException;
      if (e.name === "NotAllowedError") toast.error("Camera permission denied.");
      else toast.error(`Could not access camera: ${e.message}`);
    }
  }, [attachStream]);

  const pickDevice = useCallback(async (deviceId: string) => {
    setPickerOpen(false);
    await attachStream(deviceId);
  }, [attachStream]);

  const disconnectCamera = useCallback(() => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setIsConnected(false);
    setResolution({ width: 0, height: 0 });
    if (videoRef.current) videoRef.current.srcObject = null;
  }, [stream]);

  return {
    videoRef,
    isConnected,
    resolution,
    devices,
    pickerOpen,
    setPickerOpen,
    connectCamera,
    pickDevice,
    disconnectCamera,
  };
}
