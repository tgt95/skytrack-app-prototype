import * as THREE from "three";
import { createRoundedExtrudeBox } from "../../../../../vendor/3d-model-studio/src/core/geometry";
import type {
  PartSpec,
  ResourceTracker,
} from "../../../../../vendor/3d-model-studio/src/core/types";

export const POD_W = 0.104;
export const POD_H = 0.09;
export const POD_REAR_Z = -0.042;
export const POD_FRONT_Z = 0.056;

export function createChamferRectShape(
  width: number,
  height: number,
  chamfer: number,
): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const c = Math.min(chamfer, hw * 0.46, hh * 0.46);
  const s = new THREE.Shape();
  s.moveTo(-hw + c, -hh);
  s.lineTo(hw - c, -hh);
  s.lineTo(hw, -hh + c);
  s.lineTo(hw, hh - c);
  s.lineTo(hw - c, hh);
  s.lineTo(-hw + c, hh);
  s.lineTo(-hw, hh - c);
  s.lineTo(-hw, -hh + c);
  s.closePath();
  return s;
}

function createCirclePath(
  cx: number,
  cy: number,
  radius: number,
  segs = 32,
): THREE.Path {
  const p = new THREE.Path();
  for (let i = 0; i <= segs; i += 1) {
    const a = -(i / segs) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  return p;
}

export function buildCompactGimbalPodParts(
  tracker: ResourceTracker,
  pitchPivot: THREE.Group,
  mats: {
    chassis: THREE.Material;
    bezel: THREE.Material;
    baffle: THREE.Material;
    eoGlass: THREE.Material;
  },
): PartSpec[] {
  const parts: PartSpec[] = [];

  // Monolithic Chamfered Pod Housing
  const podGroup = new THREE.Group();
  podGroup.name = "pod-chassis";
  const podLen = POD_FRONT_Z - POD_REAR_Z;
  const podBody = new THREE.Mesh(
    createRoundedExtrudeBox(tracker, POD_W, POD_H, podLen, 0.0055, 1, 10),
    mats.chassis,
  );
  podBody.position.set(0, 0, (POD_FRONT_Z + POD_REAR_Z) * 0.5);
  podGroup.add(podBody);

  for (const s of [-1, 1] as const) {
    const sideBoss = new THREE.Mesh(
      createRoundedExtrudeBox(tracker, 0.006, 0.044, 0.044, 0.002, 1, 8),
      mats.bezel,
    );
    sideBoss.position.set(s * (POD_W * 0.5 + 0.0015), 0, 0);
    podGroup.add(sideBoss);

    const pitchHub = new THREE.Mesh(
      tracker
        .g(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 32))
        .rotateZ(Math.PI / 2),
      mats.chassis,
    );
    pitchHub.position.set(s * 0.056, 0, 0);
    podGroup.add(pitchHub);
  }

  pitchPivot.add(podGroup);
  parts.push({
    id: "pod-chassis",
    label: "CNC Pod Housing & Pitch Hubs",
    object3D: podGroup,
    materialSlot: "cnc-chassis",
    explodeOffset: [0, 0, 0],
    explodeSpace: "local",
    calloutAnchor: [-POD_W * 0.5, 0.028, 0.02],
  });

  // Single Centered Optical Camera Lens
  const opticsGroup = new THREE.Group();
  opticsGroup.name = "optical-lenses";
  const LENS_R_OUTER = 0.029;
  const LENS_R_INNER = 0.0205;

  const lensBarrel = new THREE.Mesh(
    tracker
      .g(new THREE.CylinderGeometry(LENS_R_OUTER, LENS_R_OUTER, 0.0045, 40))
      .rotateX(Math.PI / 2),
    mats.baffle,
  );
  lensBarrel.position.set(0, 0, POD_FRONT_Z + 0.0015);
  opticsGroup.add(lensBarrel);

  const innerApertureRing = new THREE.Mesh(
    tracker
      .g(new THREE.CylinderGeometry(LENS_R_INNER, LENS_R_INNER, 0.0055, 36))
      .rotateX(Math.PI / 2),
    mats.bezel,
  );
  innerApertureRing.position.set(0, 0, POD_FRONT_Z + 0.003);
  opticsGroup.add(innerApertureRing);

  const eoLensShape = tracker.g(
    new THREE.SphereGeometry(0.0185, 32, 18, 0, Math.PI * 2, 0, 0.65),
  );
  eoLensShape.rotateX(Math.PI / 2);
  eoLensShape.scale(1, 1, 0.34);
  eoLensShape.computeVertexNormals();
  const eoFrontLens = new THREE.Mesh(eoLensShape, mats.eoGlass);
  eoFrontLens.position.set(0, 0, POD_FRONT_Z + 0.0042);
  opticsGroup.add(eoFrontLens);

  pitchPivot.add(opticsGroup);
  parts.push({
    id: "optical-lenses",
    label: "Primary Camera Lens Assembly",
    object3D: opticsGroup,
    materialSlot: "eo-optics",
    explodeOffset: [0, 0, 0.032],
    explodeSpace: "local",
    calloutAnchor: [0, 0, POD_FRONT_Z + 0.006],
  });

  // Clean Single-Aperture Front Faceplate
  const bezelGroup = new THREE.Group();
  bezelGroup.name = "front-bezel";

  const faceOuter = createChamferRectShape(
    POD_W - 0.002,
    POD_H - 0.002,
    0.006,
  );
  faceOuter.holes.push(createCirclePath(0, 0, LENS_R_OUTER, 40));

  const facePlateGeom = tracker.g(
    new THREE.ExtrudeGeometry(faceOuter, {
      depth: 0.006,
      bevelEnabled: false,
      curveSegments: 12,
    }),
  );
  const facePlateMesh = new THREE.Mesh(facePlateGeom, mats.bezel);
  facePlateMesh.position.set(0, 0, POD_FRONT_Z - 0.0005);
  bezelGroup.add(facePlateMesh);

  const eoCollar = new THREE.Mesh(
    tracker
      .g(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(LENS_R_OUTER - 0.001, 0),
            new THREE.Vector2(LENS_R_OUTER + 0.003, 0),
            new THREE.Vector2(LENS_R_OUTER + 0.003, 0.005),
            new THREE.Vector2(LENS_R_OUTER - 0.001, 0.005),
            new THREE.Vector2(LENS_R_OUTER - 0.001, 0),
          ],
          40,
        ),
      )
      .rotateX(Math.PI / 2),
    mats.chassis,
  );
  eoCollar.position.set(0, 0, POD_FRONT_Z + 0.0045);
  bezelGroup.add(eoCollar);

  pitchPivot.add(bezelGroup);
  parts.push({
    id: "front-bezel",
    label: "Front Machined Optical Bezel",
    object3D: bezelGroup,
    materialSlot: "bezel-alloy",
    explodeOffset: [0, 0, 0.064],
    explodeSpace: "local",
    guideAnchors: [
      [-0.042, 0.036, POD_FRONT_Z + 0.004],
      [0.042, -0.036, POD_FRONT_Z + 0.004],
    ],
    calloutAnchor: [-0.044, 0.034, POD_FRONT_Z + 0.004],
  });

  // Clean Rear Service Endplate
  const rearGroup = new THREE.Group();
  rearGroup.name = "rear-heatsink-cap";
  const rearCap = new THREE.Mesh(
    createRoundedExtrudeBox(
      tracker,
      POD_W - 0.008,
      POD_H - 0.008,
      0.006,
      0.003,
      1,
      10,
    ),
    mats.bezel,
  );
  rearCap.position.set(0, 0, POD_REAR_Z + 0.001);
  rearGroup.add(rearCap);

  pitchPivot.add(rearGroup);
  parts.push({
    id: "rear-heatsink-cap",
    label: "Rear Service Endplate",
    object3D: rearGroup,
    materialSlot: "bezel-alloy",
    explodeOffset: [0, 0, -0.015],
    explodeSpace: "local",
    guideAnchors: [[0, 0, POD_REAR_Z - 0.002]],
    calloutAnchor: [0.04, 0.03, POD_REAR_Z - 0.002],
  });

  return parts;
}
