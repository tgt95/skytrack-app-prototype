/* simulation.ts — deterministic local mock simulation.
   One clock authority: position, telemetry, events and console all derive
   from the same sim time `t` (seconds). No backend, no real flight. */

import { useCallback, useEffect, useRef, useState } from "react";

import {
  clampRunTimes,
  type SimEventItem,
  type SimLogLine,
  type SimPlan,
  type SimDroneStatus,
  type SimSettings,
  type SimStatus,
} from "./simulation-types";
export * from "./simulation-model";

export interface SimApi {
  status: SimStatus;
  simT: number;
  runIndex: number;
  log: SimLogLine[];
  fired: SimEventItem[];
  droneStatuses: Record<string, SimDroneStatus>;
  clockRef: { current: number };
  start: () => void;
  pause: () => void;
  resume: () => void;
  abort: () => void;
  reset: () => void;
  restart: () => void;
}

export function useSimulation(plan: SimPlan | null, settings: SimSettings): SimApi {
  const [status, setStatus] = useState<SimStatus>("idle");
  const [uiT, setUiT] = useState(0);
  const [log, setLog] = useState<SimLogLine[]>([]);
  const [fired, setFired] = useState<SimEventItem[]>([]);
  const [droneStatuses, setDroneStatuses] = useState<Record<string, SimDroneStatus>>({});
  const [runIndex, setRunIndex] = useState(0);
  const clockRef = useRef(0);
  const firedIdxRef = useRef(0);
  const rafRef = useRef(0);
  const lastWallRef = useRef(0);
  // Synchronous run flag: state updates commit asynchronously, so the loop
  // must not depend on `status` (a first frame can run before the
  // 'running' render commits, which would kill the loop immediately).
  const aliveRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const planRef = useRef(plan);
  planRef.current = plan;
  const statusRef = useRef(status);
  statusRef.current = status;
  const droneStatusKey = plan?.dronePlans?.map((dronePlan) => dronePlan.droneId).join("|") ?? "";

  useEffect(() => {
    const droneIds = droneStatusKey ? droneStatusKey.split("|") : [];
    setDroneStatuses((current) => {
      if (Object.keys(current).length === droneIds.length && droneIds.every((id) => id in current)) return current;
      return Object.fromEntries(droneIds.map((id) => [id, "idle" as const]));
    });
  }, [droneStatusKey]);

  const appendLog = useCallback((line: SimLogLine) => {
    setLog((prev) => [...prev.slice(-199), line]);
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  useEffect(
    () => () => {
      aliveRef.current = false;
      stopLoop();
    },
    [stopLoop],
  );

  const totalFor = useCallback(() => {
    const p = planRef.current;
    if (!p) return 0;
    return p.duration * clampRunTimes(settingsRef.current.runTimes);
  }, []);

  const step = useCallback(
    (wallNow: number) => {
      const p = planRef.current;
      if (!p || !aliveRef.current) return;
      const dt = Math.min((wallNow - lastWallRef.current) / 1000, 0.5);
      lastWallRef.current = wallNow;
      const speed = Math.max(0.1, settingsRef.current.speedFactor);
      const prevT = clockRef.current;
      const nextT = Math.min(prevT + dt * speed, totalFor());
      const runLen = p.duration || 1;
      const prevRun = Math.floor(prevT / runLen);
      const nextRun = Math.floor(Math.min(nextT, totalFor() - 1e-9) / runLen);
      clockRef.current = nextT;
      if (nextRun > prevRun) {
        firedIdxRef.current = 0;
        setFired([]);
        setRunIndex(nextRun);
        setDroneStatuses(Object.fromEntries((p.dronePlans ?? []).map((dronePlan) => [dronePlan.droneId, "running"])));
        const runs = clampRunTimes(settingsRef.current.runTimes);
        appendLog({
          t: nextT,
          kind: "system",
          text: `Run ${nextRun + 1}/${runs} started`,
        });
      }
      const runT = nextT - nextRun * runLen;
      const fresh: SimEventItem[] = [];
      while (firedIdxRef.current < p.events.length) {
        const ev = p.events[firedIdxRef.current];
        if (!ev || ev.t > runT) break;
        firedIdxRef.current += 1;
        fresh.push(ev);
        appendLog({
          t: nextT,
          kind: ev.kind,
          text: ev.label,
          ...(ev.droneId ? { droneId: ev.droneId } : {}),
          ...(ev.droneName ? { droneName: ev.droneName } : {}),
        });
      }
      if (fresh.length > 0) setFired((prev) => [...prev, ...fresh]);
      const fleetRun = (p.dronePlans?.length ?? 0) > 1;
      fresh.forEach((event) => {
        if (!event.droneId) return;
        if (event.kind === "failure") {
          setDroneStatuses((prev) => ({ ...prev, [event.droneId as string]: "failed" }));
        } else if (event.kind === "land" || event.kind === "complete") {
          setDroneStatuses((prev) => ({ ...prev, [event.droneId as string]: "landed" }));
        }
      });
      if (!fleetRun && fresh.some((e) => e.kind === "failure")) {
        aliveRef.current = false;
        setStatus("failed");
        stopLoop();
        setUiT(nextT);
        return;
      }
      if (nextT >= totalFor()) {
        clockRef.current = totalFor();
        aliveRef.current = false;
        if (fleetRun) {
          setDroneStatuses((prev) =>
            Object.fromEntries(
              (p.dronePlans ?? []).map((dronePlan) => [
                dronePlan.droneId,
                prev[dronePlan.droneId] === "failed" ? "failed" : "landed",
              ]),
            ),
          );
        }
        setStatus("completed");
        appendLog({
          t: totalFor(),
          kind: "complete",
          text: "Mission run completed",
        });
        stopLoop();
        setUiT(totalFor());
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    },
    [appendLog, stopLoop, totalFor],
  );

  const beginLoop = useCallback(() => {
    stopLoop();
    // Seed the delta baseline from the first rAF timestamp itself so the
    // clock never mixes performance.now() with rAF timestamps.
    rafRef.current = requestAnimationFrame((t: number) => {
      lastWallRef.current = t;
      rafRef.current = requestAnimationFrame(step);
    });
  }, [step, stopLoop]);

  const resetClock = useCallback(
    (label: string | null) => {
      stopLoop();
      clockRef.current = 0;
      lastWallRef.current = 0;
      firedIdxRef.current = 0;
      setFired([]);
      setRunIndex(0);
      setUiT(0);
      setDroneStatuses(
        Object.fromEntries((planRef.current?.dronePlans ?? []).map((dronePlan) => [dronePlan.droneId, "idle"])),
      );
      const runs = clampRunTimes(settingsRef.current.runTimes);
      setLog(label ? [{ t: 0, kind: "system", text: label.replace("{n}", String(runs)) }] : []);
    },
    [stopLoop],
  );

  const start = useCallback(() => {
    if (!planRef.current) return;
    if (statusRef.current === "paused") {
      aliveRef.current = true;
      setStatus("running");
      setDroneStatuses((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([id, droneStatus]) => [id, droneStatus === "paused" ? "running" : droneStatus]),
        ),
      );
      appendLog({ t: clockRef.current, kind: "system", text: "Resumed" });
      beginLoop();
      return;
    }
    resetClock("Run started — 1/{n}");
    setDroneStatuses(
      Object.fromEntries((planRef.current?.dronePlans ?? []).map((dronePlan) => [dronePlan.droneId, "running"])),
    );
    aliveRef.current = true;
    setStatus("running");
    beginLoop();
  }, [appendLog, beginLoop, resetClock]);

  const pause = useCallback(() => {
    if (statusRef.current !== "running") return;
    aliveRef.current = false;
    stopLoop();
    setStatus("paused");
    setDroneStatuses((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, droneStatus]) => [id, droneStatus === "running" ? "paused" : droneStatus]),
      ),
    );
    setUiT(clockRef.current);
    appendLog({
      t: clockRef.current,
      kind: "system",
      text: "Paused by operator",
    });
  }, [appendLog, stopLoop]);

  const resume = useCallback(() => {
    if (statusRef.current !== "paused") return;
    aliveRef.current = true;
    setStatus("running");
    setDroneStatuses((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, droneStatus]) => [id, droneStatus === "paused" ? "running" : droneStatus]),
      ),
    );
    appendLog({ t: clockRef.current, kind: "system", text: "Resumed" });
    beginLoop();
  }, [appendLog, beginLoop]);

  const abort = useCallback(() => {
    if (statusRef.current !== "running" && statusRef.current !== "paused") return;
    aliveRef.current = false;
    stopLoop();
    setStatus("aborted");
    setDroneStatuses((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, droneStatus]) => [
          id,
          droneStatus === "running" || droneStatus === "paused" ? "aborted" : droneStatus,
        ]),
      ),
    );
    setUiT(clockRef.current);
    appendLog({
      t: clockRef.current,
      kind: "system",
      text: "Aborted by operator — design preserved",
    });
  }, [appendLog, stopLoop]);

  const reset = useCallback(() => {
    aliveRef.current = false;
    stopLoop();
    resetClock(null);
    statusRef.current = "idle";
    setStatus("idle");
  }, [resetClock, stopLoop]);

  const restart = useCallback(() => {
    if (!planRef.current) return;
    resetClock("Restarted — run 1/{n}");
    setDroneStatuses(
      Object.fromEntries((planRef.current?.dronePlans ?? []).map((dronePlan) => [dronePlan.droneId, "running"])),
    );
    aliveRef.current = true;
    setStatus("running");
    beginLoop();
  }, [beginLoop, resetClock]);

  // Live UI tick for panels/strip while running (scene reads clockRef directly).
  useEffect(() => {
    if (status !== "running") return;
    const id = window.setInterval(() => setUiT(clockRef.current), 250);
    return () => window.clearInterval(id);
  }, [status]);

  return {
    status,
    simT: uiT,
    runIndex,
    log,
    fired,
    droneStatuses,
    clockRef,
    start,
    pause,
    resume,
    abort,
    reset,
    restart,
  };
}
