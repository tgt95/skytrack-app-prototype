import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const TAU = 2 * Math.PI;
const DEFAULT_POINT_COLOR = "var(--muted-foreground)";
const QUALITY_MULTIPLIER = { low: 0.6, medium: 1, high: 1.4 } as const;

export type ScrollMorphingQuality = keyof typeof QUALITY_MULTIPLIER;

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t));
}

function readIsDarkTheme(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

/** Resolve CSS colors including `var(--token)` into a format `THREE.Color` parses. */
export function resolveCssColor(input: string, host?: HTMLElement | null, fallback = DEFAULT_POINT_COLOR): string {
  const trimmed = input.trim();
  if (!trimmed) return fallback;
  if (!trimmed.startsWith("var(") && !trimmed.startsWith("--")) return trimmed;
  if (typeof document === "undefined" || !host) return fallback;

  const expr = trimmed.startsWith("--") ? `var(${trimmed})` : trimmed;
  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style.color = expr;
  host.appendChild(probe);
  const computed = getComputedStyle(probe).color.trim();
  probe.remove();
  if (!computed) return fallback;
  if (/^(#|rgb\(|rgba\(|hsl\(|hsla\()/iu.test(computed)) return computed;

  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return fallback;
  ctx.fillStyle = computed;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r ?? 0}, ${g ?? 0}, ${b ?? 0})`;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Generate morphed target coordinates: 0 = sphere, 1 = cube, 2 = torus. */
export function buildMorphShapePositions(shape: 0 | 1 | 2, count: number): Float32Array {
  const positions = new Float32Array(3 * count);
  const rand = createSeededRandom(1337 + shape * 97);

  for (let i = 0; i < count; i++) {
    let x = 0;
    let y = 0;
    let z = 0;

    if (shape === 0) {
      const yNorm = 1 - (i / Math.max(1, count - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const angle = 2.39996 * i;
      x = Math.cos(angle) * radius * 1.5;
      y = 1.5 * yNorm;
      z = Math.sin(angle) * radius * 1.5;
    } else if (shape === 1) {
      const axis = i % 3;
      const u = rand() * 2 - 1;
      const v = rand() * 2 - 1;
      const sign = rand() < 0.5 ? -1 : 1;
      const [px, py, pz] = axis === 0 ? [sign, u, v] : axis === 1 ? [u, sign, v] : [u, v, sign];
      x = px * 1.3;
      y = py * 1.3;
      z = pz * 1.3;
    } else {
      const u = (i / Math.max(1, count)) * TAU * 14;
      const v = (0.618 * i * TAU) % TAU;
      x = (1.2 + 0.5 * Math.cos(v)) * Math.cos(u / 14);
      y = 0.5 * Math.sin(v) * 1.2;
      z = (1.2 + 0.5 * Math.cos(v)) * Math.sin(u / 14);
    }

    positions.set([x, y, z], 3 * i);
  }

  return positions;
}

export function ScrollMorphingLoader({
  size = 180,
  color = DEFAULT_POINT_COLOR,
  quality = "low",
  cycleDurationSec = 9,
  speed = 1,
  rotationSpeed = 0.4,
  paused = false,
  className,
}: {
  size?: number;
  color?: string;
  quality?: ScrollMorphingQuality;
  cycleDurationSec?: number;
  /** Multiplier for morph + rotation tempo (e.g. 0.5 slower, 2 faster). Default 1. */
  speed?: number;
  /** Y-axis angular speed in rad/s before `speed` multiplier. Default 0.4. */
  rotationSpeed?: number;
  paused?: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isDark, setIsDark] = useState(readIsDarkTheme);
  const materialRef = useRef<THREE.PointsMaterial | null>(null);
  const motionRef = useRef({ cycleDurationSec, speed, rotationSpeed });
  motionRef.current = { cycleDurationSec, speed, rotationSpeed };

  useEffect(() => {
    const syncTheme = () => setIsDark(readIsDarkTheme());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.opacity = isDark ? 0.9 : 1;
      materialRef.current.color.set(resolveCssColor(color, hostRef.current));
    }
  }, [color, isDark]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const pointCount = Math.round(5000 * QUALITY_MULTIPLIER[quality]);
    const shapes = [
      buildMorphShapePositions(0, pointCount),
      buildMorphShapePositions(1, pointCount),
      buildMorphShapePositions(2, pointCount),
    ] as const;

    const geometry = new THREE.BufferGeometry();
    const buffer = new Float32Array(shapes[0]);
    const positionAttr = new THREE.BufferAttribute(buffer, 3);
    geometry.setAttribute("position", positionAttr);

    const resolvedColor = resolveCssColor(color, host);
    const material = new THREE.PointsMaterial({
      size: 0.04,
      color: resolvedColor,
      sizeAttenuation: true,
      transparent: true,
      opacity: isDark ? 0.9 : 1,
    });
    materialRef.current = material;

    const points = new THREE.Points(geometry, material);
    const scene = new THREE.Scene();
    scene.add(points);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 6);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      geometry.dispose();
      material.dispose();
      materialRef.current = null;
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    renderer.domElement.className = "block size-full";
    host.appendChild(renderer.domElement);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const renderAt = (progress: number) => {
      const scaled = (((progress % 1) + 1) % 1) * 3;
      const fromIndex = Math.min(2, Math.floor(scaled));
      const toIndex = (fromIndex + 1) % 3;
      const t = smoothstep(clamp01(scaled - fromIndex));
      const fromPositions = shapes[fromIndex]!;
      const toPositions = shapes[toIndex]!;
      const target = positionAttr.array as Float32Array;
      for (let i = 0; i < target.length; i++) {
        target[i] = fromPositions[i]! + (toPositions[i]! - fromPositions[i]!) * t;
      }
      positionAttr.needsUpdate = true;
      renderer?.render(scene, camera);
    };

    if (paused || reducedMotion) {
      renderAt(0);
      return () => {
        geometry.dispose();
        material.dispose();
        materialRef.current = null;
        renderer?.dispose();
        renderer?.forceContextLoss();
        renderer?.domElement.remove();
      };
    }

    let raf = 0;
    let last = 0;
    let progress = 0;

    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const { cycleDurationSec: cycle, speed: tempo, rotationSpeed: spin } = motionRef.current;
      const safeCycle = Math.max(0.5, cycle);
      const safeTempo = Number.isFinite(tempo) ? Math.max(0, tempo) : 1;
      progress = (progress + (dt * safeTempo) / safeCycle) % 1;
      points.rotation.y += spin * safeTempo * dt;
      renderAt(progress);
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      geometry.dispose();
      material.dispose();
      materialRef.current = null;
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
    };
  }, [size, quality, paused]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-testid="world-reconstruction-loader"
      style={{ width: size, height: size, opacity: paused ? 0.45 : 1 }}
      className={`shrink-0 overflow-hidden ${className ?? ""}`}
    />
  );
}
