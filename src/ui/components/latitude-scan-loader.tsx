import { useEffect, useRef, useState } from "react";

const DARK_LOADER_COLOR = "#f5f5f7";
const LIGHT_LOADER_COLOR = "#111113";
const LOADER_CONTRAST = 0.88;
const STATIC_SAMPLE_TIME = 1.65;

function readIsDarkTheme() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

function drawLatitudeScan(ctx: CanvasRenderingContext2D, size: number, t: number, color: string, contrast: number) {
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, size / 70);

  const r = size / 2 - 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const alpha = (x: number) => Math.min(1, x * (0.35 + contrast * 0.9));
  const head = (((t * 0.55) % 1.4) - 0.2) * 2 - 1;
  for (let i = -6; i <= 6; i++) {
    const y = (i / 6.6) * r;
    const w = Math.sqrt(Math.max(0, r * r - y * y));
    const lit = Math.exp(-((y / r - head) ** 2) / 0.04);
    ctx.globalAlpha = alpha(0.18 + 0.82 * lit);
    ctx.beginPath();
    ctx.ellipse(0, y, w, w * 0.12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function LatitudeScanLoader({
  size = 128,
  paused = false,
  className,
}: {
  size?: number;
  paused?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDark, setIsDark] = useState(readIsDarkTheme);

  useEffect(() => {
    const syncTheme = () => setIsDark(readIsDarkTheme());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const color = isDark ? DARK_LOADER_COLOR : LIGHT_LOADER_COLOR;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (paused || reducedMotion) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLatitudeScan(ctx, size, STATIC_SAMPLE_TIME, color, paused ? 0.25 : LOADER_CONTRAST);
      return;
    }

    let raf = 0;
    let last = 0;
    let clock = 0;

    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      clock += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLatitudeScan(ctx, size, clock, color, LOADER_CONTRAST);
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, paused, isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="latitude-scan-loader"
      style={{ width: size, height: size, opacity: paused ? 0.45 : 1 }}
      className={`block shrink-0 ${className ?? ""}`}
    />
  );
}
