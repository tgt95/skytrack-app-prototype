import { curveSample } from "./simulation-curve";
/* simulation-sampling.ts — deterministic plan sampling and telemetry. */

import type { EnuVec } from "@/domain/mission-model";
import type { SimDroneStatus, SimLeg, SimPlan, SimStatus, Telemetry } from "./simulation-types";

function legHasHorizontalMotion(leg: SimLeg): boolean {
  if (Math.hypot(leg.bx - leg.ax, leg.by - leg.ay) >= 1e-6) return true;
  if (!leg.curve) return false;
  return (
    Math.hypot(leg.curve.start.x, leg.curve.start.y) >= 1e-6 || Math.hypot(leg.curve.end.x, leg.curve.end.y) >= 1e-6
  );
}

function fallbackHorizontalYaw(legs: readonly SimLeg[], beforeIndex: number, afterStartIndex: number): number {
  const previousHorizontal = legs.slice(0, beforeIndex).findLast(legHasHorizontalMotion);
  if (previousHorizontal) return curveSample(previousHorizontal, 1).yawDeg;
  const nextHorizontal = legs.slice(afterStartIndex).find(legHasHorizontalMotion);
  return nextHorizontal ? curveSample(nextHorizontal, 0).yawDeg : 0;
}

export function samplePlan(
  plan: SimPlan,
  t: number,
): {
  pos: EnuVec;
  yawDeg: number;
  moving: boolean;
  targetSeq: number | null;
  speedMS: number;
} {
  const primaryDronePlan = plan.dronePlans?.[0];
  if (primaryDronePlan) return samplePlan(primaryDronePlan, t);
  const clamped = Math.max(0, Math.min(t, plan.duration));
  for (const [index, leg] of plan.legs.entries()) {
    if (clamped < leg.t1) {
      const span = leg.t1 - leg.t0;
      const k = span > 1e-9 ? (clamped - leg.t0) / span : 1;
      const { pos, yawDeg: rawYawDeg } = curveSample(leg, k);
      const yawDeg = legHasHorizontalMotion(leg) ? rawYawDeg : fallbackHorizontalYaw(plan.legs, index, index + 1);
      const speedMS = span > 1e-9 ? leg.len / span : 0;
      return { pos, yawDeg, moving: true, targetSeq: leg.seq, speedMS };
    }
    if (leg.dwell > 0 && clamped < leg.t1 + leg.dwell) {
      const previous = plan.legs.slice(0, index).findLast((candidate) => candidate.len > 1e-8 || candidate.dwell > 0);
      const previousHorizontal = plan.legs
        .slice(0, legHasHorizontalMotion(leg) ? index + 1 : index)
        .findLast(legHasHorizontalMotion);
      const nextHorizontal = plan.legs.slice(index + 1).find(legHasHorizontalMotion);
      const arrivalYaw = previousHorizontal
        ? curveSample(previousHorizontal, 1).yawDeg
        : nextHorizontal
          ? curveSample(nextHorizontal, 0).yawDeg
          : 0;
      const outgoing = nextHorizontal ? curveSample(nextHorizontal, 0).yawDeg : arrivalYaw;
      // A second hold at a duplicate point begins after the preceding hold has
      // already completed its turn. Do not snap back to the incoming heading.
      const incoming = leg.len < 1e-8 && (previous?.dwell ?? 0) > 0 ? outgoing : arrivalYaw;
      const turn = ((outgoing - incoming + 540) % 360) - 180;
      const progress = leg.dwell > 0 ? (clamped - leg.t1) / leg.dwell : 1;
      return {
        pos: { x: leg.bx, y: leg.by, z: leg.bz },
        yawDeg: incoming + turn * progress,
        moving: false,
        targetSeq: leg.seq,
        speedMS: 0,
      };
    }
  }
  const last = plan.legs[plan.legs.length - 1];
  const lastHorizontal = plan.legs.findLast(legHasHorizontalMotion);
  return {
    pos: last ? { x: last.bx, y: last.by, z: last.bz } : { x: 0, y: 0, z: 0 },
    yawDeg: lastHorizontal ? curveSample(lastHorizontal, 1).yawDeg : 0,
    moving: false,
    targetSeq: null,
    speedMS: 0,
  };
}

export function telemetryAt(
  plan: SimPlan,
  home: { x: number; y: number },
  t: number,
  status: SimStatus | SimDroneStatus,
): Telemetry {
  const s = samplePlan(plan, t);
  const frac = plan.duration > 0 ? Math.min(t / plan.duration, 1) : 0;
  return {
    t,
    pos: s.pos,
    yawDeg: Math.round(s.yawDeg * 10) / 10,
    rollDeg: Math.round(Math.sin(t * 0.7) * 3 * 10) / 10,
    pitchDeg: Math.round((Math.sin(t * 0.5 + 1) * 2 + (s.moving ? -4 : 0)) * 10) / 10,
    altM: Math.round(s.pos.z * 10) / 10,
    speedMS: Math.round(s.speedMS * 100) / 100,
    batteryPct: Math.max(0, Math.round((100 - 38 * frac) * 10) / 10),
    homeDistM: Math.round(Math.hypot(s.pos.x - home.x, s.pos.y - home.y) * 10) / 10,
    mode:
      status === "running"
        ? // ? "AUTO · MISSION"
          "Running"
        : status === "paused"
          ? "HOLD"
          : status === "completed" || status === "landed"
            ? "LANDED"
            : status === "failed"
              ? "FAILED"
              : status === "aborted"
                ? "ABORTED"
                : "STANDBY",
    signal: "RTK Fixed",
    moving: s.moving,
    targetSeq: s.targetSeq,
  };
}
