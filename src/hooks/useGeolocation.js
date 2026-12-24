import { useState, useEffect } from "react";

const isSupported =
  typeof navigator !== "undefined" && !!navigator.geolocation;

export function useGeolocation(enabled = false, requestId = 0) {
  const [position, setPosition] = useState(null);
  const [heading, setHeading] = useState(null);
  const [speed, setSpeed] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [error, setError] = useState(
    isSupported ? null : "Geolocation not supported"
  );
  const [loading, setLoading] = useState(isSupported);

  useEffect(() => {
    if (!isSupported || !enabled) return;

    let active = true;
    const onError = err => {
      if (!active) return;
      setError(err.message || "Location unavailable");
      setLoading(false);
    };
    const updateFromPosition = (pos) => {
      if (!active) return;
      setPosition({ requestId, coords:{ lat: pos.coords.latitude, lng: pos.coords.longitude } });
      setHeading(Number.isFinite(pos.coords.heading) ? pos.coords.heading : null);
      setSpeed(Number.isFinite(pos.coords.speed) ? pos.coords.speed : null);
      setAccuracy(Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null);
      setError(null);
      setLoading(false);
    };

    navigator.geolocation.getCurrentPosition(
      updateFromPosition,
      onError,
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );

    const watchId = navigator.geolocation.watchPosition(
      updateFromPosition,
      onError,
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled, requestId]);

  const coords = enabled && position?.requestId === requestId ? position.coords : null;
  return { coords, heading, speed, accuracy, error, loading };
}
