import { useEffect, useRef, useState } from "react";

export type GeoFix = {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
} | null;

export function useGeolocation(enabled = true) {
  const [fix, setFix] = useState<GeoFix>(null);
  const [error, setError] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !navigator.geolocation) {
      return;
    }
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        setFix({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        });
        setError(null);
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
    );
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, [enabled]);

  return { fix, error };
}
