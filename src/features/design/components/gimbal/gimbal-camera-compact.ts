import * as THREE from "three";
import { createRoundedExtrudeBox } from "../../../../../vendor/3d-model-studio/src/core/geometry";
import type {
  ObjectDefinition,
  PartSpec,
} from "../../../../../vendor/3d-model-studio/src/core/types";
import {
  buildCompactGimbalPodParts,
  createChamferRectShape,
} from "./gimbal-camera-compact-pod";

// Compact Small-Viewport LOD of ALLXF Z-9A (143 x 203 x 172 mm, meters: 1.0 = 1m)
// Designed for crisp Blueprint / Outline readability at ~130-180 px card sizes without sub-pixel aliasing.
const PITCH_AXIS_Y = 0.045;
const YOKE_CROSS_FRONT_Z = -0.062;
const YOKE_CROSS_REAR_Z = -0.072;
const YOKE_ARM_INNER_X = 0.0575;
const YOKE_ARM_OUTER_X = 0.0665;
const ROLL_DRUM_FRONT_Z = -0.071;
const ROLL_DRUM_REAR_Z = -0.104;
const YAW_DRUM_BOTTOM_Y = 0.13;
const YAW_DRUM_TOP_Y = 0.152;
const TOP_MOUNT_BASE_Y = 0.152;
const TOP_MOUNT_TOP_Y = 0.16;

function numParam(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export const gimbalCameraCompactDefinition: ObjectDefinition = {
  id: "gimbal-camera-compact",
  name: "Multi-Sensor UAV Gimbal Camera (Z-9A Compact LOD)",
  category: "Aerial Payload & Optics",
  defaultDimensionsMm: [143, 160, 172],
  defaultView: {
    azimuthDeg: 34,
    elevationDeg: 18,
    blueprintCode: "SKYTRACK_GIMBAL_Z9A_COMPACT",
  },
  materialSlots: [
    {
      id: "cnc-chassis",
      label: "Anodized CNC Aluminum Frame",
      preset: "anodized-aluminum",
      color: "#2a2e34",
      metalness: 0.78,
      roughness: 0.34,
      grainScale: 5,
    },
    {
      id: "bezel-alloy",
      label: "Front Faceplate & Motor Housings",
      preset: "anodized-aluminum",
      color: "#373c44",
      metalness: 0.7,
      roughness: 0.39,
      grainScale: 6,
    },
    {
      id: "optical-baffle",
      label: "Matte Optical Chamber Baffle",
      preset: "matte-polymer",
      color: "#14171c",
      metalness: 0.05,
      roughness: 0.76,
      grainScale: 8,
    },
    {
      id: "eo-optics",
      label: "EO Zoom Coated Objective Glass",
      preset: "coated-glass",
      color: "#243b55",
      metalness: 0.12,
      roughness: 0.06,
      clearcoat: 1.0,
      opacity: 1.0,
      ior: 1.52,
    },
  ],
  params: [
    {
      id: "pitchDeg",
      label: "Pitch Angle",
      type: "slider",
      min: -90,
      max: 45,
      step: 1,
      defaultValue: 0,
      unit: "deg",
    },
    {
      id: "rollDeg",
      label: "Roll Angle",
      type: "slider",
      min: -45,
      max: 45,
      step: 1,
      defaultValue: 0,
      unit: "deg",
    },
    {
      id: "yawDeg",
      label: "Yaw Angle",
      type: "slider",
      min: -180,
      max: 180,
      step: 1,
      defaultValue: 0,
      unit: "deg",
    },
  ],
  build(ctx) {
    const tracker = ctx.tracker;
    const pitchDeg = numParam(ctx.params.pitchDeg, 0);
    const rollDeg = numParam(ctx.params.rollDeg, 0);
    const yawDeg = numParam(ctx.params.yawDeg, 0);

    const chassisMat = ctx.mat("cnc-chassis");
    const bezelMat = ctx.mat("bezel-alloy");
    const baffleMat = ctx.mat("optical-baffle");
    const eoGlassMat = ctx.mat("eo-optics");

    const root = new THREE.Group();
    root.name = "gimbal-camera-compact-root";
    const parts: PartSpec[] = [];

    // 1. FLAT TOP MOUNTING BASE PLATE
    const topMountGroup = new THREE.Group();
    topMountGroup.name = "top-mount-plate";

    const mountPlateShape = createChamferRectShape(0.076, 0.076, 0.011);
    const mountPlateGeom = tracker.g(
      new THREE.ExtrudeGeometry(mountPlateShape, {
        depth: 0.0055,
        bevelEnabled: false,
        curveSegments: 10,
      }),
    );
    mountPlateGeom.rotateX(Math.PI / 2);
    const mountPlate = new THREE.Mesh(mountPlateGeom, bezelMat);
    mountPlate.position.set(0, TOP_MOUNT_TOP_Y - 0.001, 0);
    topMountGroup.add(mountPlate);

    const yawStatorFlange = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(0.024, 0.024, 0.007, 36)),
      chassisMat,
    );
    yawStatorFlange.position.set(0, TOP_MOUNT_BASE_Y + 0.0005, 0);
    topMountGroup.add(yawStatorFlange);

    root.add(topMountGroup);
    parts.push({
      id: "top-mount-plate",
      label: "Top Mounting Base Plate",
      object3D: topMountGroup,
      materialSlot: "bezel-alloy",
      explodeOffset: [0, 0.024, 0],
      explodeSpace: "world",
      guideAnchors: [[0, TOP_MOUNT_BASE_Y, 0]],
      calloutAnchor: [0.036, TOP_MOUNT_TOP_Y - 0.002, 0.028],
    });

    // 2. YAW AXIS PIVOT + SWEPT SUPPORT ARM
    const yawPivot = new THREE.Group();
    yawPivot.name = "yaw-pivot";
    yawPivot.position.set(0, YAW_DRUM_BOTTOM_Y, 0);
    yawPivot.rotation.y = THREE.MathUtils.degToRad(yawDeg);
    root.add(yawPivot);

    const yawArmGroup = new THREE.Group();
    yawArmGroup.name = "yaw-motor-arm";

    const yawDrum = new THREE.Mesh(
      tracker.g(
        new THREE.CylinderGeometry(
          0.0238,
          0.0238,
          YAW_DRUM_TOP_Y - YAW_DRUM_BOTTOM_Y,
          36,
        ),
      ),
      chassisMat,
    );
    yawDrum.position.set(0, (YAW_DRUM_TOP_Y - YAW_DRUM_BOTTOM_Y) * 0.5, 0);
    yawArmGroup.add(yawDrum);

    const rollRelY = PITCH_AXIS_Y - YAW_DRUM_BOTTOM_Y;
    const armShape = new THREE.Shape();
    armShape.moveTo(0.006, 0.015);
    armShape.lineTo(-0.052, 0.015);
    armShape.lineTo(-0.097, rollRelY + 0.016);
    armShape.lineTo(-0.097, rollRelY - 0.012);
    armShape.lineTo(-0.081, rollRelY - 0.012);
    armShape.lineTo(-0.049, 0.001);
    armShape.lineTo(0.006, 0.001);
    armShape.closePath();

    const armGeom = tracker.g(
      new THREE.ExtrudeGeometry(armShape, {
        depth: 0.022,
        bevelEnabled: false,
      }),
    );
    armGeom.rotateY(-Math.PI / 2);
    armGeom.translate(0.011, 0, 0);
    yawArmGroup.add(new THREE.Mesh(armGeom, chassisMat));

    const rollDrumLen = ROLL_DRUM_FRONT_Z - ROLL_DRUM_REAR_Z;
    const rollStator = new THREE.Mesh(
      tracker
        .g(new THREE.CylinderGeometry(0.023, 0.023, rollDrumLen, 36))
        .rotateX(Math.PI / 2),
      chassisMat,
    );
    rollStator.position.set(
      0,
      rollRelY,
      (ROLL_DRUM_FRONT_Z + ROLL_DRUM_REAR_Z) * 0.5,
    );
    yawArmGroup.add(rollStator);

    yawPivot.add(yawArmGroup);
    parts.push({
      id: "yaw-motor-arm",
      label: "Yaw Motor & Swept Support Arm",
      object3D: yawArmGroup,
      materialSlot: "cnc-chassis",
      explodeOffset: [0, -0.008, -0.052],
      explodeSpace: "local",
      guideAnchors: [[0, YAW_DRUM_TOP_Y - YAW_DRUM_BOTTOM_Y, 0]],
      calloutAnchor: [0.013, -0.032, -0.072],
    });

    // 3. ROLL AXIS PIVOT + U-YOKE & PITCH CAPS
    const rollPivot = new THREE.Group();
    rollPivot.name = "roll-pivot";
    rollPivot.position.set(0, rollRelY, 0);
    rollPivot.rotation.z = THREE.MathUtils.degToRad(rollDeg);
    yawPivot.add(rollPivot);

    const yokeGroup = new THREE.Group();
    yokeGroup.name = "roll-motor-yoke";

    const rollRotorShaft = new THREE.Mesh(
      tracker
        .g(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 32))
        .rotateX(Math.PI / 2),
      bezelMat,
    );
    rollRotorShaft.position.set(0, 0, ROLL_DRUM_FRONT_Z + 0.002);
    yokeGroup.add(rollRotorShaft);

    const uShape = new THREE.Shape();
    uShape.moveTo(-YOKE_ARM_OUTER_X, 0.004);
    uShape.lineTo(-YOKE_ARM_INNER_X, 0.004);
    uShape.lineTo(-YOKE_ARM_INNER_X, YOKE_CROSS_FRONT_Z + 0.007);
    uShape.lineTo(-YOKE_ARM_INNER_X + 0.007, YOKE_CROSS_FRONT_Z);
    uShape.lineTo(YOKE_ARM_INNER_X - 0.007, YOKE_CROSS_FRONT_Z);
    uShape.lineTo(YOKE_ARM_INNER_X, YOKE_CROSS_FRONT_Z + 0.007);
    uShape.lineTo(YOKE_ARM_INNER_X, 0.004);
    uShape.lineTo(YOKE_ARM_OUTER_X, 0.004);
    uShape.lineTo(YOKE_ARM_OUTER_X, YOKE_CROSS_REAR_Z + 0.009);
    uShape.lineTo(YOKE_ARM_OUTER_X - 0.009, YOKE_CROSS_REAR_Z);
    uShape.lineTo(-YOKE_ARM_OUTER_X + 0.009, YOKE_CROSS_REAR_Z);
    uShape.lineTo(-YOKE_ARM_OUTER_X, YOKE_CROSS_REAR_Z + 0.009);
    uShape.closePath();

    const yokeGeom = tracker.g(
      new THREE.ExtrudeGeometry(uShape, {
        depth: 0.017,
        bevelEnabled: false,
      }),
    );
    yokeGeom.rotateX(Math.PI / 2);
    yokeGeom.translate(0, 0.0085, 0);
    yokeGroup.add(new THREE.Mesh(yokeGeom, chassisMat));

    const yokeHubBlock = new THREE.Mesh(
      createRoundedExtrudeBox(tracker, 0.036, 0.022, 0.012, 0.0015, 1, 8),
      bezelMat,
    );
    yokeHubBlock.position.set(
      0,
      0,
      (YOKE_CROSS_REAR_Z + ROLL_DRUM_FRONT_Z) * 0.5,
    );
    yokeGroup.add(yokeHubBlock);

    rollPivot.add(yokeGroup);
    parts.push({
      id: "roll-motor-yoke",
      label: "Roll Shaft & U-Yoke Bracket",
      object3D: yokeGroup,
      materialSlot: "cnc-chassis",
      explodeOffset: [0, 0, -0.028],
      explodeSpace: "local",
      guideAnchors: [[0, 0, YOKE_CROSS_REAR_Z]],
      calloutAnchor: [YOKE_ARM_OUTER_X, 0.004, -0.044],
    });

    for (const side of [-1, 1] as const) {
      const capGroup = new THREE.Group();
      capGroup.name = side === 1 ? "pitch-cap-left" : "pitch-cap-right";

      const capOuter = new THREE.Mesh(
        tracker
          .g(new THREE.CylinderGeometry(0.0205, 0.0205, 0.008, 36))
          .rotateZ(Math.PI / 2),
        bezelMat,
      );
      capOuter.position.set(side * 0.0675, 0, 0);
      capGroup.add(capOuter);

      const capCenter = new THREE.Mesh(
        tracker
          .g(new THREE.CylinderGeometry(0.004, 0.004, 0.002, 20))
          .rotateZ(Math.PI / 2),
        baffleMat,
      );
      capCenter.position.set(side * 0.0715, 0, 0);
      capGroup.add(capCenter);

      rollPivot.add(capGroup);
      parts.push({
        id: side === 1 ? "pitch-cap-left" : "pitch-cap-right",
        label: side === 1 ? "Left Pitch Motor Cap" : "Right Pitch Motor Cap",
        object3D: capGroup,
        materialSlot: "bezel-alloy",
        explodeOffset: [side * 0.026, 0, -0.028],
        explodeSpace: "local",
        guideAnchors: [[side * 0.066, 0, 0]],
        calloutAnchor: side === 1 ? [0.0715, 0, 0] : undefined,
      });
    }

    // 4. PITCH AXIS PIVOT + MONOLITHIC POD & OPTICS
    const pitchPivot = new THREE.Group();
    pitchPivot.name = "pitch-pivot";
    pitchPivot.rotation.x = -THREE.MathUtils.degToRad(pitchDeg);
    rollPivot.add(pitchPivot);

    parts.push(
      ...buildCompactGimbalPodParts(tracker, pitchPivot, {
        chassis: chassisMat,
        bezel: bezelMat,
        baffle: baffleMat,
        eoGlass: eoGlassMat,
      }),
    );

    return {
      root,
      parts,
      groundingMode: "auto-y0",
    };
  },
};
