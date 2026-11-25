import { useEffect, useRef, useState } from "react";

// Which way is "down" on the screen, from the phone's tilt. Uses the
// orientation angles (beta, gamma), which mean the same on iOS and Android;
// the raw accelerometer's signs differ between them.

type WithPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

const D2R = Math.PI / 180;

function screenAngle() {
  const a = window.screen?.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;
  return Number(a) || 0;
}

/** Phones and tablets only: a laptop's sensor (if any) says nothing useful about its screen. */
const isHandheld = () => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;

/**
 * Calls `onGravity(x, y)` as the device tilts: gravity in screen directions
 * (x right, y down), length 1 with the screen upright and 0 lying flat.
 * iOS asks first: `needsPermission` stays true until `request()`, called from
 * a tap, is granted.
 */
export function useTilt(onGravity: (x: number, y: number) => void) {
  const cb = useRef(onGravity);
  cb.current = onGravity;
  const [live, setLive] = useState(false);
  const [refused, setRefused] = useState(false);
  const askable = isHandheld()
    && typeof (window.DeviceOrientationEvent as unknown as WithPermission | undefined)?.requestPermission === "function";

  useEffect(() => {
    if (!isHandheld() || !("DeviceOrientationEvent" in window)) return;
    let gx = 0, gy = 1, seen = false;
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      const b = e.beta * D2R, g = e.gamma * D2R;
      // Gravity in device axes, then turned to match the screen's rotation.
      const x = Math.sin(g) * Math.cos(b), y = Math.sin(b);
      const a = -screenAngle() * D2R, c = Math.cos(a), s = Math.sin(a);
      const tx = x * c - y * s, ty = x * s + y * c;
      if (!seen) { gx = tx; gy = ty; seen = true; setLive(true); }
      gx += (tx - gx) * 0.3;   // smooth out sensor jitter
      gy += (ty - gy) * 0.3;
      cb.current(gx, gy);
    };
    window.addEventListener("deviceorientation", onTilt);
    return () => window.removeEventListener("deviceorientation", onTilt);
  }, []);

  const request = async () => {
    try {
      const answer = await (window.DeviceOrientationEvent as unknown as WithPermission).requestPermission?.();
      if (answer !== "granted") setRefused(true);
    } catch {
      setRefused(true);   // refused or unavailable: the pile keeps plain gravity
    }
  };

  return { live, needsPermission: askable && !live && !refused, request };
}
