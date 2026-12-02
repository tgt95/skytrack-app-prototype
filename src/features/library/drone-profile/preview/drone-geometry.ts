import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  getDronePayloads,
  type DroneGeometry,
  type DronePayloadGeometry,
} from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import {
  QUAD_DRONE_ARCHETYPES,
  type QuadArchetypeShape,
} from "../quad-drone-archetypes";
import {
  ductWallForDiameter,
  resolveArchetypeVisuals,
  type QuadArchetypeVisuals,
  type QuadGpsMastStyle,
} from "./quad-archetype-visuals";
import {
  buildFpvBuilderBlankDrone,
  type FpvBuilderVisibilityOptions,
} from "./fpvbuilder/build-blank-drone";

const steel = new THREE.MeshStandardMaterial({
  color: "#f4f5f6",
  metalness: 0,
  roughness: 0.9,
});
const shell = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  metalness: 0,
  roughness: 0.92,
});
const frameDetail = new THREE.MeshStandardMaterial({
  color: "#dfe2e5",
  metalness: 0,
  roughness: 0.9,
});
const darkRubber = new THREE.MeshStandardMaterial({
  color: "#303235",
  metalness: 0.02,
  roughness: 0.86,
});
const rotorMaterial = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  metalness: 0,
  roughness: 0.92,
});
const payloadMaterial = new THREE.MeshStandardMaterial({
  color: "#f4f5f6",
  metalness: 0,
  roughness: 0.92,
});
const ledMaterial = new THREE.MeshStandardMaterial({
  color: "#43c25c",
  metalness: 0,
  roughness: 0.55,
});
const rotorGuideMaterial = new THREE.MeshBasicMaterial({
  color: "#b0b6ba",
  transparent: true,
  opacity: 0.18,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const carbonFiber = new THREE.MeshStandardMaterial({
  color: "#222426",
  metalness: 0.2,
  roughness: 0.6,
});
const anodizedBell = new THREE.MeshStandardMaterial({
  color: "#d9651e",
  metalness: 0.75,
  roughness: 0.32,
});
const brassStandoff = new THREE.MeshStandardMaterial({
  color: "#d4a737",
  metalness: 0.7,
  roughness: 0.35,
});
const chromeNut = new THREE.MeshStandardMaterial({
  color: "#e8eaed",
  metalness: 0.85,
  roughness: 0.22,
});
const pcbMaterial = new THREE.MeshStandardMaterial({
  color: "#1d4e3e",
  metalness: 0.15,
  roughness: 0.6,
});
const translucentProp = new THREE.MeshStandardMaterial({
  color: "#dbeafe",
  transparent: true,
  opacity: 0.55,
  roughness: 0.2,
  metalness: 0.1,
  side: THREE.DoubleSide,
});
const ghostEnvelope = new THREE.MeshStandardMaterial({
  color: "#38bdf8",
  transparent: true,
  opacity: 0.28,
  roughness: 0.3,
  metalness: 0.1,
  depthWrite: false,
});
const wireMaterial = new THREE.MeshStandardMaterial({
  color: "#1e2022",
  metalness: 0.1,
  roughness: 0.8,
});
const wireBlue = new THREE.MeshStandardMaterial({
  color: "#2563eb",
  metalness: 0.1,
  roughness: 0.7,
});
const wireYellow = new THREE.MeshStandardMaterial({
  color: "#eab308",
  metalness: 0.1,
  roughness: 0.7,
});
const wireRed = new THREE.MeshStandardMaterial({
  color: "#dc2626",
  metalness: 0.1,
  roughness: 0.7,
});
const plaPropGuard = new THREE.MeshStandardMaterial({
  color: "#8e7eb8",
  metalness: 0.06,
  roughness: 0.38,
});

export function setDroneGeometryTheme(isDark: boolean) {
  shell.color.set(isDark ? "#f4f5f6" : "#ffffff");
  steel.color.set(isDark ? "#dfe2e5" : "#f4f5f6");
  frameDetail.color.set(isDark ? "#c5cacf" : "#dfe2e5");
  rotorMaterial.color.set("#ffffff");
  payloadMaterial.color.set(isDark ? "#dfe2e5" : "#f4f5f6");
  ledMaterial.color.set(isDark ? "#5fe0a0" : "#2fae63");
  rotorGuideMaterial.color.set(isDark ? "#888d91" : "#b0b6ba");
}

function roundedBox(
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  radius: number,
) {
  return new RoundedBoxGeometry(
    sizeX,
    sizeY,
    sizeZ,
    3,
    Math.max(
      0.00001,
      Math.min(radius, sizeX * 0.15, sizeY * 0.15, sizeZ * 0.15),
    ),
  );
}

function addBox(
  group: THREE.Group,
  size: [number, number, number],
  pos: [number, number, number],
  material: THREE.Material,
  radius = 0.0015,
) {
  const mesh = new THREE.Mesh(
    roundedBox(size[0], size[1], size[2], radius),
    material,
  );
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addBeam(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  width: number,
  height: number,
  material: THREE.Material,
  cornerRadiusRatio = 0.32,
) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(
    roundedBox(
      width,
      delta.length(),
      height,
      Math.min(width, height) * cornerRadiusRatio,
    ),
    material,
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    delta.normalize(),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function orientAlongFlatSpan(start: THREE.Vector3, end: THREE.Vector3) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const length = Math.max(0.0001, delta.length());
  const zAxis = delta.clone().divideScalar(length);
  const horiz = Math.hypot(zAxis.x, zAxis.z);
  const xAxis =
    horiz > 1e-5
      ? new THREE.Vector3(zAxis.z / horiz, 0, -zAxis.x / horiz)
      : new THREE.Vector3(1, 0, 0);
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis),
  );
  return { length, xAxis, yAxis, quaternion };
}

function addFlatArm(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  width: number,
  thickness: number,
  material: THREE.Material,
) {
  const { length, quaternion } = orientAlongFlatSpan(start, end);
  const mesh = new THREE.Mesh(
    roundedBox(width, thickness, length, thickness * 0.25),
    material,
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.copy(quaternion);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function miniProChassisHeight(bodyZ: number) {
  return Math.max(0.004, bodyZ * 0.35);
}

function rotorMotorHeight(diameter: number, deployedBlankGeometry = false) {
  if (deployedBlankGeometry) return Math.max(0.006, diameter * 0.18);
  return Math.max(0.006, Math.min(0.065, diameter * 0.14));
}

function createAerodynamicBladeGeometry(
  span: number,
  width: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rootW = width * 0.35;
  const maxW = width;
  const tipW = width * 0.18;

  shape.moveTo(0, -rootW * 0.3);
  // Trailing edge: curved sweep back to tip
  shape.bezierCurveTo(
    span * 0.28,
    -rootW * 0.4,
    span * 0.62,
    -maxW * 0.38,
    span * 0.92,
    -tipW * 0.6,
  );
  // Rounded curved blade tip
  shape.bezierCurveTo(
    span * 0.99,
    -tipW * 0.2,
    span,
    tipW * 0.15,
    span * 0.95,
    tipW * 0.5,
  );
  // Leading edge: aerodynamic camber curve
  shape.bezierCurveTo(
    span * 0.62,
    maxW * 0.62,
    span * 0.25,
    maxW * 0.5,
    0,
    rootW * 0.5,
  );
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.25,
    bevelSize: thickness * 0.25,
    bevelSegments: 2,
  });

  geom.translate(0, 0, -thickness * 0.5);
  geom.rotateX(Math.PI / 2);
  geom.rotateX(THREE.MathUtils.degToRad(-10));
  geom.computeVertexNormals();
  return geom;
}

function addRotor(
  group: THREE.Group,
  x: number,
  z: number,
  rotorPlaneY: number,
  diameter: number,
  blades = 2,
  motorStyle: "standard" | "fpv-outrunner" = "standard",
  translucentProps = false,
  motorBellMaterial?: THREE.Material,
  useAerodynamicProps = false,
  motorReferenceDiameter = diameter,
  deployedBlankGeometry = false,
) {
  const motorRadius = deployedBlankGeometry
    ? Math.max(0.0035, motorReferenceDiameter * 0.13)
    : Math.max(0.0035, motorReferenceDiameter * 0.11);
  const motorHeight = rotorMotorHeight(
    motorReferenceDiameter,
    deployedBlankGeometry,
  );
  const motorDatumY = rotorPlaneY - motorHeight * 0.5;
  const motorPodHeight = motorHeight * (deployedBlankGeometry ? 1.3 : 0.72);
  const propY = rotorPlaneY;
  const hubRadius = deployedBlankGeometry
    ? motorRadius * 0.32
    : Math.max(0.0012, motorRadius * 0.38);

  if (motorStyle === "fpv-outrunner") {
    const baseRadius = motorRadius * 1.06;
    const baseHeight = motorHeight * 0.22;
    const bellRadius = motorRadius;
    const bellHeight = motorHeight * 0.55;
    const capHeight = motorHeight * 0.14;

    const capY = propY - capHeight * 0.5;
    const bellY = propY - capHeight - bellHeight * 0.5;
    const baseY = propY - capHeight - bellHeight - baseHeight * 0.5;

    // 1. Dark stator base attached to arm tip
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(baseRadius * 0.95, baseRadius, baseHeight, 20),
      darkRubber,
    );
    base.position.set(x, baseY, z);
    base.castShadow = true;
    group.add(base);

    // 2. Outrunner rotor bell (burnt copper/orange for FPV or brushed steel for MiniPro)
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(bellRadius, bellRadius, bellHeight, 24),
      motorBellMaterial ?? anodizedBell,
    );
    bell.position.set(x, bellY, z);
    bell.castShadow = true;
    group.add(bell);

    // Bell top knurled stepped cap
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(
        bellRadius * 0.88,
        bellRadius * 0.98,
        capHeight,
        24,
      ),
      frameDetail,
    );
    cap.position.set(x, capY, z);
    cap.castShadow = true;
    group.add(cap);

    // 3. Central M5 threaded shaft extending through propeller
    const shaftRadius = Math.max(0.0012, motorRadius * 0.22);
    const shaftHeight = motorHeight * 0.8;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftHeight, 16),
      steel,
    );
    shaft.position.set(x, propY + shaftHeight * 0.25, z);
    group.add(shaft);

    // 4. Propeller locknut / aerodynamic spinner cap
    if (useAerodynamicProps) {
      const spinnerR = Math.max(0.0035, motorRadius * 0.44);
      const spinnerH = Math.max(0.0032, motorHeight * 0.36);
      const spinner = new THREE.Mesh(
        new THREE.CylinderGeometry(spinnerR * 0.22, spinnerR, spinnerH, 16),
        shell,
      );
      spinner.position.set(x, propY + spinnerH * 0.5, z);
      spinner.castShadow = true;
      group.add(spinner);
    } else {
      const nutRadius = Math.max(0.0024, motorRadius * 0.42);
      const nutHeight = Math.max(0.0025, motorHeight * 0.38);
      const nut = new THREE.Mesh(
        new THREE.CylinderGeometry(
          nutRadius * 0.45,
          nutRadius * 1.05,
          nutHeight,
          16,
        ),
        chromeNut,
      );
      nut.position.set(x, propY + nutHeight * 0.55, z);
      nut.castShadow = true;
      group.add(nut);
    }
  } else {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(
        motorRadius,
        motorRadius * (deployedBlankGeometry ? 1.08 : 1.05),
        motorPodHeight,
        20,
      ),
      frameDetail,
    );
    can.position.set(
      x,
      motorDatumY - motorHeight * (deployedBlankGeometry ? 0.33 : 0.14),
      z,
    );
    can.castShadow = true;
    group.add(can);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(
        motorRadius * (deployedBlankGeometry ? 0.78 : 0.98),
        motorRadius * (deployedBlankGeometry ? 0.78 : 0.98),
        motorHeight * (deployedBlankGeometry ? 0.24 : 0.32),
        20,
      ),
      shell,
    );
    cap.position.set(
      x,
      motorDatumY + motorHeight * (deployedBlankGeometry ? 0.4 : 0.32),
      z,
    );
    cap.castShadow = true;
    group.add(cap);

    const hubHeight = deployedBlankGeometry
      ? Math.max(0.0015, motorHeight * 0.28)
      : Math.max(0.0015, motorHeight * 0.28);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(
        hubRadius,
        hubRadius * (deployedBlankGeometry ? 1 : 1.1),
        hubHeight,
        16,
      ),
      steel,
    );
    hub.position.set(
      x,
      propY + hubHeight * 0.5,
      z,
    );
    hub.castShadow = true;
    group.add(hub);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(
      diameter * (deployedBlankGeometry ? 0.455 : 0.46),
      diameter * (deployedBlankGeometry ? 0.48 : 0.485),
      deployedBlankGeometry ? 56 : 48,
    ),
    rotorGuideMaterial,
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, propY, z);
  group.add(ring);

  const bladeCount = Math.max(1, Math.round(blades));
  const propRadius = diameter / 2;
  const bladeInnerRadius = Math.max(hubRadius * 1.1, propRadius * 0.14);
  const bladeSpan = Math.max(0.003, propRadius - bladeInnerRadius);
  const bladeThickness = Math.max(0.0006, Math.min(0.003, diameter * 0.015));
  const bladeWidth = Math.max(0.002, Math.min(0.028, diameter * 0.08));
  const bladeMidR = bladeInnerRadius + bladeSpan / 2;
  const propMaterialToUse = translucentProps ? translucentProp : rotorMaterial;

  if (useAerodynamicProps) {
    const bladeGeom = createAerodynamicBladeGeometry(
      bladeSpan,
      bladeWidth,
      bladeThickness,
    );
    for (let bladeIndex = 0; bladeIndex < bladeCount; bladeIndex += 1) {
      const angle = (bladeIndex / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeom, propMaterialToUse);
      blade.position.set(x, propY + bladeThickness * 0.5, z);
      blade.rotation.y = -angle;
      blade.translateX(bladeInnerRadius);
      blade.castShadow = true;
      group.add(blade);
    }
  } else if (deployedBlankGeometry) {
    const bladeLength = diameter * 0.94;
    const bladeWidth = Math.max(0.001, diameter * 0.055);
    const bladeThickness = Math.max(0.0006, Math.min(0.006, diameter * 0.025));
    const bladeRadius = Math.min(bladeWidth, bladeThickness) * 0.35;
    const bladeAxisAngle = Math.atan2(-z, x) + Math.PI / 2;
    for (const direction of [0, Math.PI]) {
      const blade = new THREE.Mesh(
        roundedBox(bladeLength, bladeThickness, bladeWidth, bladeRadius),
        propMaterialToUse,
      );
      // Keep the blade centered on the rotor plane. The old fixed 3 mm lift
      // only matched the full-size baseline blade thickness; it floats at
      // small class dimensions.
      blade.position.set(x, propY + bladeThickness * 0.5, z);
      blade.rotation.y = bladeAxisAngle + direction;
      blade.castShadow = true;
      group.add(blade);
    }
  } else {
    for (let bladeIndex = 0; bladeIndex < bladeCount; bladeIndex += 1) {
      const angle = (bladeIndex / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(
        roundedBox(bladeSpan, bladeThickness, bladeWidth, bladeThickness * 0.4),
        propMaterialToUse,
      );
      blade.position.set(
        x + Math.cos(angle) * bladeMidR,
        propY + bladeThickness * 0.5,
        z + Math.sin(angle) * bladeMidR,
      );
      blade.rotation.y = -angle;
      blade.castShadow = true;
      group.add(blade);
    }
  }
}

/** Ring duct around one rotor at the propeller plane with radial support spokes (ducted whoop / cinewhoop frames, PLA prop guards). */
function addRotorDuct(
  group: THREE.Group,
  x: number,
  z: number,
  rotorPlaneY: number,
  diameter: number,
  isMiniPro = false,
  sx = 1,
  sz = 1,
  armTopY?: number,
  motorReferenceDiameter = diameter,
) {
  const propellerRadius = diameter / 2;
  const ductWall = ductWallForDiameter(diameter);
  const clearance = Math.max(0.0004, propellerRadius * 0.025);
  const ringRadius = propellerRadius + clearance + ductWall / 2;
  const ductMat = isMiniPro ? plaPropGuard : frameDetail;

  if (isMiniPro) {
    // MiniPro V6 custom 3D-printed PLA outer cage bumper (matching Blender model & preview)
    const guardHeight = Math.max(0.024, diameter * 0.16);
    const bottomRailY =
      armTopY !== undefined ? armTopY : rotorPlaneY - guardHeight * 0.64;
    const topRailY = bottomRailY + guardHeight;
    const strutThickness = Math.max(0.0032, ductWall * 0.85);

    // Outer corner center angle is atan2(sz, sx)
    // Cover ONLY outer ~158 degrees (clearing fuselage, front camera, and neighbor guards)
    const cornerAngle = Math.atan2(sz, sx);
    const halfSpan = Math.PI * 0.44;
    const arcSegments = 6;

    const topPoints: THREE.Vector3[] = [];
    const botPoints: THREE.Vector3[] = [];

    for (let i = 0; i <= arcSegments; i++) {
      const angle = cornerAngle - halfSpan + (i / arcSegments) * (halfSpan * 2);
      const px = x + Math.cos(angle) * ringRadius;
      const pz = z + Math.sin(angle) * ringRadius;
      topPoints.push(new THREE.Vector3(px, topRailY, pz));
      botPoints.push(new THREE.Vector3(px, bottomRailY, pz));
    }

    // 1. Upper rim rail
    for (let i = 0; i < arcSegments; i++) {
      addBeam(
        group,
        topPoints[i],
        topPoints[i + 1],
        strutThickness,
        strutThickness,
        plaPropGuard,
      );
    }
    // 2. Lower rim rail
    for (let i = 0; i < arcSegments; i++) {
      addBeam(
        group,
        botPoints[i],
        botPoints[i + 1],
        strutThickness,
        strutThickness,
        plaPropGuard,
      );
    }
    // 3. Vertical corner posts connecting top & bottom rails
    for (const idx of [0, 2, 4, arcSegments]) {
      addBeam(
        group,
        botPoints[idx],
        topPoints[idx],
        strutThickness * 1.15,
        strutThickness * 1.15,
        plaPropGuard,
      );
    }

    // 4. Rigid motor pad mounting collar & radial support brackets (100% physically connected)
    const collarRadius = Math.max(0.007, ringRadius * 0.16);
    const collarHeight = strutThickness * 1.2;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(collarRadius, collarRadius, collarHeight, 16),
      plaPropGuard,
    );
    collar.position.set(x, bottomRailY, z);
    collar.castShadow = true;
    group.add(collar);

    const armMountPt = new THREE.Vector3(x, bottomRailY, z);
    // Outer apex radial strut
    addBeam(
      group,
      armMountPt,
      botPoints[3],
      strutThickness * 1.35,
      strutThickness * 1.35,
      plaPropGuard,
    );
    // Left & right winglet radial struts
    addBeam(
      group,
      armMountPt,
      botPoints[1],
      strutThickness * 1.1,
      strutThickness * 1.1,
      plaPropGuard,
    );
    addBeam(
      group,
      armMountPt,
      botPoints[5],
      strutThickness * 1.1,
      strutThickness * 1.1,
      plaPropGuard,
    );
  } else {
    const duct = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius, ductWall / 2, 12, 48),
      ductMat,
    );
    duct.rotation.x = Math.PI / 2;
    duct.position.set(x, rotorPlaneY, z);
    duct.castShadow = true;
    duct.receiveShadow = true;
    group.add(duct);

    // Radial structural stator spokes connecting duct ring securely to motor hub/mount
    const spokeThickness = Math.max(0.0012, ductWall * 0.45);
    const motorRadius = Math.max(0.0035, motorReferenceDiameter * 0.11);
    const spokePlaneY =
      rotorPlaneY - rotorMotorHeight(motorReferenceDiameter) * 0.22;
    for (const angle of [
      Math.PI * 0.25,
      Math.PI * 0.75,
      Math.PI * 1.25,
      Math.PI * 1.75,
    ]) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const spokeStart = new THREE.Vector3(
        x + cos * motorRadius * 0.9,
        spokePlaneY,
        z + sin * motorRadius * 0.9,
      );
      const spokeEnd = new THREE.Vector3(
        x + cos * (ringRadius - ductWall * 0.35),
        spokePlaneY,
        z + sin * (ringRadius - ductWall * 0.35),
      );
      addBeam(
        group,
        spokeStart,
        spokeEnd,
        spokeThickness,
        spokeThickness,
        ductMat,
      );
    }
  }
}

/** Low rounded canopy over the body (ducted whoop shell cue). */
function addCanopy(
  group: THREE.Group,
  bodyX: number,
  bodyY: number,
  bodyZ: number,
) {
  const canopyHeight = Math.max(0.003, bodyZ * 0.45);
  const baseY = bodyZ * 0.5 + Math.max(0.001, bodyZ * 0.1);
  addBox(
    group,
    [
      Math.max(0.012, bodyX * 0.72),
      canopyHeight,
      Math.max(0.012, bodyY * 0.72),
    ],
    [0, baseY + canopyHeight * 0.45, 0],
    shell,
    Math.min(bodyX, bodyY, canopyHeight) * 0.25,
  );
}

/** Open carbon fiber sandwich frame with corner standoffs and internal electronics stack (fpvbuilder.io style). */
function addCarbonSandwichFrame(
  group: THREE.Group,
  bodyX: number,
  bodyY: number,
  bodyZ: number,
  base: DroneGeometry,
  isMiniPro = false,
) {
  const plateThickness = Math.max(0.002, base.bodyZ * 0.08);
  const chassisH = isMiniPro
    ? miniProChassisHeight(bodyZ)
    : Math.max(plateThickness * 2.2, bodyZ);
  const bellyY = -chassisH * 0.5;
  const topY = chassisH * 0.5;
  const bottomPlateY = bellyY + plateThickness * 0.5;
  const topPlateY = topY - plateThickness * 0.5;

  // 1. Bottom Main Carbon Plate (chamfered true-X central plate)
  const bottomLen = bodyX * 0.95;
  const bottomWidth = bodyY * 0.75;
  addBox(
    group,
    [bottomLen, plateThickness, bottomWidth],
    [0, bottomPlateY, 0],
    carbonFiber,
    plateThickness * 0.25,
  );

  // 2. Top Carbon Deck Plate (narrower deck plate with cutouts/battery slots)
  const topLen = bodyX * 0.78;
  const topWidth = bodyY * 0.58;
  addBox(
    group,
    [topLen, plateThickness, topWidth],
    [0, topPlateY, 0],
    carbonFiber,
    plateThickness * 0.25,
  );

  // 3. Standoffs / Structural Core: 4 brass hexagonal pillars (fpvbuilder.io yellow texture)
  const standoffHeight = Math.max(
    0.001,
    topPlateY - bottomPlateY - plateThickness,
  );
  const standoffY = (topPlateY + bottomPlateY) * 0.5;
  const standoffRadius = Math.max(0.0018, Math.min(0.0035, base.bodyX * 0.025));
  const standoffX = bodyX * 0.32;
  const standoffZ = bodyY * 0.24;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * standoffX;
      const z = sz * standoffZ;

      const standoff = new THREE.Mesh(
        new THREE.CylinderGeometry(
          standoffRadius,
          standoffRadius,
          standoffHeight,
          6,
        ),
        brassStandoff,
      );
      standoff.position.set(x, standoffY, z);
      standoff.castShadow = true;
      group.add(standoff);

      const topScrew = new THREE.Mesh(
        new THREE.CylinderGeometry(
          standoffRadius * 1.1,
          standoffRadius * 1.1,
          0.0008,
          12,
        ),
        chromeNut,
      );
      topScrew.position.set(x, topPlateY + plateThickness * 0.5 + 0.0004, z);
      group.add(topScrew);

      const botScrew = new THREE.Mesh(
        new THREE.CylinderGeometry(
          standoffRadius * 1.1,
          standoffRadius * 1.1,
          0.0008,
          12,
        ),
        chromeNut,
      );
      botScrew.position.set(x, bottomPlateY - plateThickness * 0.5 - 0.0004, z);
      group.add(botScrew);
    }
  }

  // 4. Revealed Internal Electronics / Mainboard Stack (static board dimensions)
  const stackSize = Math.max(0.016, Math.min(base.bodyX, base.bodyY) * 0.38);
  const pcbH = Math.max(0.0012, base.bodyZ * 0.05);
  const baseChassisH = isMiniPro
    ? miniProChassisHeight(base.bodyZ)
    : base.bodyZ;
  const baseStandoffH = Math.max(0.002, baseChassisH - plateThickness * 2);

  // Lower board: 4-in-1 ESC
  const escY = bottomPlateY + plateThickness * 0.5 + pcbH * 1.5;
  addBox(
    group,
    [stackSize, pcbH, stackSize],
    [0, escY, 0],
    pcbMaterial,
    pcbH * 0.2,
  );
  // ESC power capacitor at rear
  const capRadius = Math.max(0.0025, stackSize * 0.14);
  const capLen = Math.max(0.006, stackSize * 0.35);
  const capacitor = new THREE.Mesh(
    new THREE.CylinderGeometry(capRadius, capRadius, capLen, 16),
    darkRubber,
  );
  capacitor.rotation.z = Math.PI * 0.5;
  capacitor.position.set(-stackSize * 0.55, escY + capRadius * 0.5, 0);
  group.add(capacitor);

  // Stack rubber dampener gummies at 4 corners
  const gummyRadius = Math.max(0.0015, stackSize * 0.08);
  const gummyH = Math.max(
    0.0008,
    Math.min(Math.max(0.003, baseStandoffH * 0.28), standoffHeight * 0.4),
  );
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const gx = sx * stackSize * 0.4;
      const gz = sz * stackSize * 0.4;
      const gummy = new THREE.Mesh(
        new THREE.CylinderGeometry(gummyRadius, gummyRadius, gummyH, 12),
        darkRubber,
      );
      gummy.position.set(gx, escY + pcbH * 0.5 + gummyH * 0.5, gz);
      group.add(gummy);
    }
  }

  // Upper board: Flight Controller (FC) / Mainboard
  const fcY = escY + pcbH + gummyH;
  addBox(
    group,
    [stackSize, pcbH, stackSize],
    [0, fcY, 0],
    pcbMaterial,
    pcbH * 0.2,
  );
  const mcuSize = stackSize * 0.32;
  addBox(
    group,
    [mcuSize, 0.0008, mcuSize],
    [0, fcY + pcbH * 0.5 + 0.0004, 0],
    darkRubber,
    0.0002,
  );
  const usbW = stackSize * 0.22;
  const usbH = Math.max(0.0016, pcbH * 1.2);
  const usbD = stackSize * 0.16;
  addBox(
    group,
    [usbD, usbH, usbW],
    [0, fcY + pcbH * 0.5 + usbH * 0.5, stackSize * 0.48],
    chromeNut,
    0.0003,
  );
  addBox(
    group,
    [0.0015, 0.0008, 0.0015],
    [stackSize * 0.32, fcY + pcbH * 0.5 + 0.0004, -stackSize * 0.3],
    ledMaterial,
    0.0002,
  );

  if (isMiniPro) {
    const noseBracketLen = base.bodyX * 0.22;
    const noseBracketW = Math.min(base.bodyY * 0.32, bottomWidth * 0.85);
    addBox(
      group,
      [noseBracketLen, plateThickness * 1.5, noseBracketW],
      [bottomLen * 0.5 - base.bodyX * 0.035, bottomPlateY, 0],
      carbonFiber,
      0.001,
    );
  }
}

/** Volumetric LiPo battery clearance envelope and strap (fpvbuilder.io style). */
function addBatteryGhost(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
) {
  const topDeckY = bodyZ * 0.5;
  const batLen = Math.max(0.024, base.bodyX * 0.58);
  const batHeight = Math.max(0.018, base.bodyZ * 0.75);
  const batWidth = Math.max(0.016, base.bodyY * 0.42);
  const batCenterY = topDeckY + batHeight * 0.5;
  const batCenterX = -Math.min(base.bodyX * 0.04, bodyX * 0.2);

  // Translucent volumetric LiPo clearance envelope
  const ghost = new THREE.Mesh(
    roundedBox(batLen, batHeight, batWidth, 0.002),
    ghostEnvelope,
  );
  ghost.position.set(batCenterX, batCenterY, 0);
  group.add(ghost);

  // Black Kevlar battery strap wrapping around the battery and top plate
  const strapWidth = Math.max(0.004, batLen * 0.16);
  const strapThick = 0.0012;
  // Top strap segment
  addBox(
    group,
    [strapWidth, strapThick, batWidth * 1.04],
    [batCenterX, batCenterY + batHeight * 0.5 + strapThick * 0.5, 0],
    darkRubber,
    strapThick * 0.2,
  );
  // Side strap segments
  for (const sz of [-1, 1]) {
    addBox(
      group,
      [strapWidth, batHeight + 0.002, strapThick],
      [batCenterX, batCenterY, sz * (batWidth * 0.52)],
      darkRubber,
      strapThick * 0.2,
    );
  }
  // Metal strap buckle on top
  addBox(
    group,
    [strapWidth * 0.85, strapThick * 1.8, strapWidth * 0.9],
    [
      batCenterX,
      batCenterY + batHeight * 0.5 + strapThick * 1.2,
      batWidth * 0.15,
    ],
    chromeNut,
    0.0004,
  );
}

/** Nose FPV camera tilted up, with protective cage / side mounting brackets. */
function addFpvCamera(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
  tiltDeg: number,
  cage: boolean,
) {
  const camLen = Math.max(0.005, base.bodyX * 0.14);
  const camHeight = camLen * 0.8;
  const camWidth = camLen;
  const camX = bodyX * 0.5 + camLen * 0.35;
  const camY = 0;

  // Carbon side mounting brackets connecting camera securely to fuselage front (Fig. 01)
  const bracketThick = Math.max(0.001, camLen * 0.08);
  const bracketLen = camLen * 1.2;
  const bracketH = Math.max(
    camHeight * 1.2,
    Math.min(base.bodyZ * 0.85, bodyZ * 0.85),
  );
  for (const side of [-1, 1]) {
    const bracketZ = side * (camWidth * 0.5 + bracketThick * 0.5);
    addBox(
      group,
      [bracketLen, bracketH, bracketThick],
      [bodyX * 0.5 + bracketLen * 0.35, 0, bracketZ],
      frameDetail,
      bracketThick * 0.2,
    );
  }

  const camera = new THREE.Group();
  camera.position.set(camX, camY, 0);
  camera.rotation.z = THREE.MathUtils.degToRad(tiltDeg);
  addBox(
    camera,
    [camLen, camHeight, camWidth],
    [0, 0, 0],
    darkRubber,
    camLen * 0.1,
  );
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(camLen * 0.26, camLen * 0.26, camLen * 0.22, 16),
    darkRubber,
  );
  lens.rotation.z = -Math.PI / 2;
  lens.position.set(camLen * 0.55, 0, 0);
  camera.add(lens);
  if (cage) {
    const cageThickness = Math.max(0.001, camLen * 0.1);
    const cageRadius = Math.max(camHeight, camWidth) * 0.65;
    // Protective ring around the lens
    const guard = new THREE.Mesh(
      new THREE.TorusGeometry(cageRadius, cageThickness, 8, 24),
      frameDetail,
    );
    guard.rotation.y = Math.PI / 2;
    guard.position.set(camLen * 0.55, 0, 0);
    camera.add(guard);
    // Structural carbon guard standoffs connecting camera body corners to protective ring
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const start = new THREE.Vector3(
          -camLen * 0.2,
          sy * camHeight * 0.45,
          sz * camWidth * 0.45,
        );
        const end = new THREE.Vector3(
          camLen * 0.55,
          sy * cageRadius * 0.7,
          sz * cageRadius * 0.7,
        );
        addBeam(camera, start, end, cageThickness, cageThickness, frameDetail);
      }
    }
  }
  group.add(camera);
}

/** 2-axis / 3-axis motorized gimbal with camera head (SIYI A8 Mini profile for MiniPro V6). */
function addGimbalCamera(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
  isMiniPro = false,
  payload?: DronePayloadGeometry,
) {
  const chassisH = isMiniPro ? miniProChassisHeight(bodyZ) : bodyZ;
  const bellyY = -chassisH * 0.5;

  if (isMiniPro) {
    const camLen = payload ? payload.boxX : 0.024;
    const camW = payload ? payload.boxY : 0.022;
    const camH = payload ? payload.boxZ : 0.018;
    const gimbalX = payload ? payload.positionX : bodyX * 0.36;
    const gimbalZ = payload ? payload.positionY : 0;

    const baseThick = 0.002;
    const baseW = camW * 1.15;
    const baseL = camLen * 0.9;
    const defaultMotorH = 0.005;
    const baseDefaultCamCenterY =
      -miniProChassisHeight(base.bodyZ) * 0.5 -
      baseThick -
      defaultMotorH -
      (base.payload?.boxZ ?? 0.02) * 0.52;
    const camCenterY = payload
      ? baseDefaultCamCenterY +
        (payload.positionZ - (base.payload?.positionZ ?? -0.028))
      : bellyY - baseThick - defaultMotorH - camH * 0.52;
    const baseMountY = Math.min(bellyY, camCenterY + camH * 0.52 + defaultMotorH);
    addBox(
      group,
      [baseL, baseThick, baseW],
      [gimbalX, baseMountY - baseThick * 0.5, gimbalZ],
      carbonFiber,
      0.0004,
    );

    const motorDia = 0.007;
    const motorTopY = baseMountY - baseThick;
    const motorBottomY = camCenterY + camH * 0.52;
    const motorH = Math.max(defaultMotorH, motorTopY - motorBottomY);
    const rollMotor = new THREE.Mesh(
      new THREE.CylinderGeometry(motorDia * 0.5, motorDia * 0.5, motorH, 16),
      steel,
    );
    rollMotor.position.set(
      gimbalX,
      (motorTopY + Math.min(motorBottomY, motorTopY - defaultMotorH)) * 0.5,
      gimbalZ,
    );
    group.add(rollMotor);

    const forkH = camH * 0.75;
    const forkThick = 0.0018;

    for (const sz of [-1, 1]) {
      addBox(
        group,
        [forkThick * 2, forkH, forkThick],
        [gimbalX, camCenterY, gimbalZ + sz * (camW * 0.5 + forkThick * 0.5)],
        carbonFiber,
        0.0003,
      );
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0015, 0.0015, 0.001, 12),
        chromeNut,
      );
      screw.rotation.x = Math.PI / 2;
      screw.position.set(
        gimbalX,
        camCenterY,
        gimbalZ + sz * (camW * 0.5 + forkThick * 1.1),
      );
      group.add(screw);
    }

    addBox(
      group,
      [camLen, camH, camW],
      [gimbalX, camCenterY, gimbalZ],
      shell,
      0.0015,
    );

    const lensR = Math.max(0.0048, Math.min(camH, camW) * 0.32);
    const lensLen = 0.005;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR, lensR, lensLen, 18),
      darkRubber,
    );
    lens.rotation.z = -Math.PI / 2;
    lens.position.set(
      gimbalX + camLen * 0.5 + lensLen * 0.45,
      camCenterY,
      gimbalZ,
    );
    group.add(lens);

    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR * 1.05, lensR * 1.05, 0.0012, 18),
      chromeNut,
    );
    bezel.rotation.z = -Math.PI / 2;
    bezel.position.set(
      gimbalX + camLen * 0.5 + lensLen * 0.9,
      camCenterY,
      gimbalZ,
    );
    group.add(bezel);

    const optic = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR * 0.72, lensR * 0.72, 0.0008, 16),
      steel,
    );
    optic.rotation.z = -Math.PI / 2;
    optic.position.set(
      gimbalX + camLen * 0.5 + lensLen * 0.95,
      camCenterY,
      gimbalZ,
    );
    group.add(optic);
    return;
  }

  const mountWidth = Math.max(0.016, base.bodyX * 0.16);
  const mountDepth = Math.max(0.016, base.bodyX * 0.14);
  const mountThick = Math.max(0.003, base.bodyZ * 0.15);
  const gimbalX = Math.min(base.bodyX * 0.38, Math.max(0, bodyX * 0.38));

  addBox(
    group,
    [mountWidth, mountThick, mountDepth],
    [gimbalX, bellyY - mountThick * 0.5, 0],
    frameDetail,
    mountThick * 0.2,
  );

  const postH = Math.max(0.014, base.bodyZ * 0.28);
  const postW = Math.max(0.004, base.bodyX * 0.035);
  addBox(
    group,
    [postW, postH, postW],
    [gimbalX, bellyY - mountThick - postH * 0.5, 0],
    darkRubber,
    postW * 0.2,
  );

  const motorDia = Math.max(0.008, base.bodyX * 0.06);
  const rollMotor = new THREE.Mesh(
    new THREE.CylinderGeometry(
      motorDia * 0.5,
      motorDia * 0.5,
      motorDia * 0.6,
      16,
    ),
    darkRubber,
  );
  rollMotor.rotation.x = Math.PI / 2;
  rollMotor.position.set(gimbalX, bellyY - mountThick - postH, 0);
  group.add(rollMotor);

  const armLen = Math.max(0.012, base.bodyX * 0.08);
  const armThick = Math.max(0.003, base.bodyX * 0.025);
  const pitchMotorY = bellyY - mountThick - postH - armLen * 0.5;
  addBox(
    group,
    [armThick, armLen, armThick],
    [gimbalX - armThick * 0.5, pitchMotorY, motorDia * 0.35],
    frameDetail,
    armThick * 0.2,
  );

  const camLen = Math.max(0.012, base.bodyX * 0.12);
  const camH = camLen * 0.85;
  const camW = camLen;
  const camCenterY = bellyY - mountThick - postH - armLen;

  addBox(
    group,
    [camLen, camH, camW],
    [gimbalX, camCenterY, 0],
    darkRubber,
    camLen * 0.1,
  );

  const lensR = camLen * 0.26;
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(lensR, lensR, camLen * 0.2, 16),
    darkRubber,
  );
  lens.rotation.z = -Math.PI / 2;
  lens.position.set(gimbalX + camLen * 0.52, camCenterY, 0);
  group.add(lens);
}

/** Proportionate cargo-bay cage, servo winch, and mounting brackets firmly connected to belly (Fig. 07). */
function addCargoBay(
  group: THREE.Group,
  profile: DroneGeometry,
  bodyZ: number,
  base: DroneGeometry,
) {
  const payload = getDronePayloads(profile)[0];
  if (!payload) return;
  const cargoWidth = payload.boxX;
  const cargoDepth = payload.boxY;
  const cargoHeight = payload.boxZ;
  const cargoX = payload.positionX;
  const cargoZ = payload.positionY;
  const bellyY = -bodyZ * 0.5;
  const cargoY = payload.positionZ;

  const halfW = cargoWidth / 2;
  const halfD = cargoDepth / 2;
  const halfH = cargoHeight / 2;
  const trayY = cargoY - halfH;
  const rail = Math.max(
    0.003,
    Math.min(cargoWidth, cargoDepth, cargoHeight) * 0.05,
  );

  const winchRadius = Math.max(0.008, Math.min(0.022, base.bodyZ * 0.18));
  const winchWidth = Math.max(0.03, Math.min(0.09, cargoDepth * 0.5));
  const winchY = bellyY - winchRadius * 0.9;
  const winchDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(winchRadius, winchRadius, winchWidth, 18),
    darkRubber,
  );
  winchDrum.rotation.x = Math.PI / 2;
  winchDrum.position.set(cargoX, winchY, cargoZ);
  group.add(winchDrum);

  for (const side of [-1, 1]) {
    addBox(
      group,
      [winchRadius * 1.2, winchRadius * 1.5, rail * 1.5],
      [
        cargoX,
        bellyY - winchRadius * 0.75,
        cargoZ + side * (winchWidth * 0.5 + rail * 0.75),
      ],
      frameDetail,
      rail * 0.2,
    );
  }

  const postTopY = Math.max(bellyY, cargoY + halfH + rail);
  const postHeight = Math.max(rail, postTopY - trayY);
  const postCenterY = (postTopY + trayY) / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(
        group,
        [rail, postHeight, rail],
        [
          cargoX + sx * (halfW + rail * 0.5),
          postCenterY,
          cargoZ + sz * (halfD + rail * 0.5),
        ],
        frameDetail,
        rail * 0.2,
      );
      addBox(
        group,
        [rail * 2.2, rail * 1.2, rail * 2.2],
        [
          cargoX + sx * (halfW + rail * 0.5),
          bellyY - rail * 0.6,
          cargoZ + sz * (halfD + rail * 0.5),
        ],
        steel,
        rail * 0.2,
      );
    }
  }

  // 3. Bottom cargo tray plate supporting the parcel (Fig. 07 cargo bottom tray)
  addBox(
    group,
    [cargoWidth + rail * 3, rail, cargoDepth + rail * 3],
    [cargoX, trayY - rail * 0.5, cargoZ],
    frameDetail,
    rail * 0.2,
  );

  // 4. Perimeter safety cage rails around the cargo at mid and top levels
  for (const level of [trayY + rail * 0.5, cargoY + halfH + rail * 0.5]) {
    for (const sz of [-1, 1]) {
      addBox(
        group,
        [cargoWidth + rail * 2, rail, rail],
        [cargoX, level, cargoZ + sz * (halfD + rail * 0.5)],
        frameDetail,
        rail * 0.2,
      );
    }
    for (const sx of [-1, 1]) {
      addBox(
        group,
        [rail, rail, cargoDepth + rail * 2],
        [cargoX + sx * (halfW + rail * 0.5), level, cargoZ],
        frameDetail,
        rail * 0.2,
      );
    }
  }
}

/** GPS antenna mast and puck with mounting collars firmly anchored to the deck. */
function addGpsMast(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
  style: QuadGpsMastStyle,
) {
  const topDeckY = bodyZ * 0.5 + Math.max(0.0012, bodyZ * 0.16);

  if (style === "top-deck") {
    const mastHeight = Math.max(0.04, base.bodyZ * 1.3);
    const rodRadius = Math.max(0.002, base.bodyX * 0.012);
    const puckRadius = Math.max(0.012, base.bodyX * 0.075);
    const puckHeight = Math.max(0.005, base.bodyZ * 0.14);
    const mastX = -Math.min(base.bodyX * 0.18, bodyX * 0.24);
    const mastStartY = topDeckY;
    const mastEndY = mastStartY + mastHeight;

    const baseRadius = rodRadius * 3.2;
    const baseHeight = Math.max(0.002, base.bodyZ * 0.05);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(rodRadius * 1.8, baseRadius, baseHeight, 16),
      darkRubber,
    );
    collar.position.set(mastX, mastStartY + baseHeight * 0.5, 0);
    group.add(collar);

    addBeam(
      group,
      new THREE.Vector3(mastX, mastStartY + baseHeight, 0),
      new THREE.Vector3(mastX, mastEndY, 0),
      rodRadius * 2,
      rodRadius * 2,
      darkRubber,
    );

    const capRadius = rodRadius * 2;
    const capHeight = Math.max(0.002, puckHeight * 0.4);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(capRadius, rodRadius, capHeight, 16),
      darkRubber,
    );
    cap.position.set(mastX, mastEndY + capHeight * 0.5, 0);
    group.add(cap);

    const puck = new THREE.Mesh(
      new THREE.CylinderGeometry(puckRadius, puckRadius, puckHeight, 20),
      shell,
    );
    puck.position.set(mastX, mastEndY + capHeight + puckHeight * 0.5, 0);
    group.add(puck);
  } else if (style === "rear-leaning") {
    const mountLen = Math.max(0.022, base.bodyX * 0.18);
    const mountWidth = Math.max(0.008, base.bodyX * 0.06);
    const mountThick = Math.max(0.006, base.bodyX * 0.045);
    const puckRadius = Math.max(0.009, base.bodyX * 0.055);
    const puckHeight = Math.max(0.004, base.bodyZ * 0.12);

    const topPlateRearEdge = Math.max(0.005, bodyX * 0.92 * 0.7 * 0.5);
    const startX = -Math.max(
      0,
      Math.min(base.bodyX * 0.28, topPlateRearEdge - mountWidth * 0.8),
    );
    const startY = topDeckY;
    const endX = startX - mountLen * 0.65;
    const endY = startY + mountLen * 0.75;

    addBox(
      group,
      [mountWidth * 1.4, mountThick, mountWidth * 1.4],
      [startX + mountWidth * 0.2, startY + mountThick * 0.5, 0],
      darkRubber,
      mountThick * 0.2,
    );

    addBeam(
      group,
      new THREE.Vector3(startX, startY + mountThick * 0.5, 0),
      new THREE.Vector3(endX, endY, 0),
      mountWidth,
      mountThick,
      darkRubber,
    );

    const puck = new THREE.Mesh(
      new THREE.CylinderGeometry(puckRadius, puckRadius, puckHeight, 18),
      darkRubber,
    );
    puck.position.set(endX - puckHeight * 0.35, endY + puckHeight * 0.35, 0);
    puck.rotation.z = Math.PI * 0.22;
    group.add(puck);
  }
}

/** Forward-facing dual stereo depth camera bar (Sony IMX219 sensors, 60 mm baseline). */
function addStereoCamera(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
  isMiniPro = false,
) {
  const mountWidth = 0.076;
  const baseChassisH = isMiniPro ? miniProChassisHeight(base.bodyZ) : base.bodyZ;
  const mountHeight = Math.max(0.01, baseChassisH * 0.45);
  const mountThick = 0.008;
  const posX = bodyX * 0.5 + mountThick * 0.45;
  const posY = isMiniPro ? 0 : bodyZ * 0.16;

  addBox(
    group,
    [mountThick, mountHeight, mountWidth],
    [posX, posY, 0],
    carbonFiber,
    0.0015,
  );

  const lensRadius = 0.005;
  const lensLen = 0.006;
  for (const side of [-1, 1]) {
    const lensZ = side * 0.03;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(lensRadius * 0.85, lensRadius, lensLen, 16),
      darkRubber,
    );
    lens.rotation.z = -Math.PI / 2;
    lens.position.set(posX + mountThick * 0.5 + lensLen * 0.45, posY, lensZ);
    lens.castShadow = true;
    group.add(lens);
  }
}

/** Downward-facing optical flow and ToF rangefinder sensor under belly. */
function addOpticalFlow(
  group: THREE.Group,
  bodyZ: number,
  base: DroneGeometry,
  isMiniPro = false,
) {
  const chassisH = isMiniPro ? miniProChassisHeight(bodyZ) : bodyZ;
  const bellyY = -chassisH * 0.5;
  const sensorW = isMiniPro ? 0.021 : Math.max(0.021, base.bodyX * 0.12);
  const sensorL = isMiniPro ? 0.033 : Math.max(0.033, base.bodyX * 0.18);
  const sensorH = isMiniPro ? 0.012 : Math.max(0.014, base.bodyZ * 0.18);

  const flangeThick = 0.0015;
  addBox(
    group,
    [sensorL * 1.25, flangeThick, sensorW * 1.25],
    [0, bellyY - flangeThick * 0.5, 0],
    carbonFiber,
    0.0004,
  );

  const sensorY = bellyY - flangeThick - sensorH * 0.5;
  addBox(
    group,
    [sensorL, sensorH, sensorW],
    [0, sensorY, 0],
    darkRubber,
    0.001,
  );

  const lensRadius = Math.max(0.0035, sensorW * 0.22);
  const lensH = 0.0025;
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(lensRadius, lensRadius, lensH, 16),
    steel,
  );
  lens.position.set(sensorL * 0.22, sensorY - sensorH * 0.5 - lensH * 0.4, 0);
  group.add(lens);
}

/** Top-mounted UWB (Ultra-Wideband) positioning module on top deck. */
function addUwbBoard(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
  isMiniPro = false,
) {
  const chassisH = isMiniPro ? miniProChassisHeight(bodyZ) : bodyZ;
  const baseChassisH = isMiniPro ? miniProChassisHeight(base.bodyZ) : base.bodyZ;
  const topDeckY = isMiniPro
    ? chassisH * 0.5 + Math.max(0.0012, baseChassisH * 0.08)
    : bodyZ * 0.5 + Math.max(0.0012, bodyZ * 0.16);
  const boardL = Math.max(0.032, base.bodyX * 0.22);
  const boardW = Math.max(0.024, base.bodyX * 0.16);
  const boardH = 0.0025;
  const boardX = -Math.min(base.bodyX * 0.34, Math.max(0, bodyX * 0.34));
  const boardY = topDeckY + boardH * 0.5;

  addBox(
    group,
    [boardL, boardH, boardW],
    [boardX, boardY, 0],
    pcbMaterial,
    0.0004,
  );

  addBox(
    group,
    [boardL * 0.55, 0.003, boardW * 0.65],
    [boardX, boardY + boardH * 0.5 + 0.0015, 0],
    chromeNut,
    0.0004,
  );
}

/** Top-mounted Jetson Orin Nano companion computer with cooling heatsink and fan (MiniPro V6). */
function addJetsonHeatsink(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  base: DroneGeometry,
  isMiniPro = false,
) {
  const chassisH = isMiniPro ? miniProChassisHeight(bodyZ) : bodyZ;
  const baseChassisH = isMiniPro ? miniProChassisHeight(base.bodyZ) : base.bodyZ;
  const topDeckY = isMiniPro
    ? chassisH * 0.5 + Math.max(0.0015, baseChassisH * 0.06)
    : bodyZ * 0.5 + Math.max(0.0015, base.bodyZ * 0.04);
  const enclosureL = Math.max(0.065, base.bodyX * 0.48);
  const enclosureW = Math.max(0.055, base.bodyY * 0.42);
  const enclosureH = isMiniPro
    ? Math.min(0.018, baseChassisH * 0.7)
    : Math.max(0.016, base.bodyZ * 0.24);
  const posX = -Math.min(base.bodyX * 0.04, bodyX * 0.2);
  const posY = topDeckY + enclosureH * 0.5;

  // Main electronics housing (lilac PLA)
  addBox(
    group,
    [enclosureL, enclosureH, enclosureW],
    [posX, posY, 0],
    plaPropGuard,
    0.002,
  );

  // Front dual USB / Type-C port cutouts
  const portW = enclosureW * 0.16;
  const portH = enclosureH * 0.35;
  const portD = 0.002;
  for (const sz of [-1, 1]) {
    addBox(
      group,
      [portD, portH, portW],
      [
        posX + enclosureL * 0.5 + portD * 0.4,
        posY - enclosureH * 0.1,
        sz * enclosureW * 0.24,
      ],
      chromeNut,
      0.0003,
    );
  }

  // Aluminum extruded heatsink on top
  const baseChassisHForSink = isMiniPro
    ? miniProChassisHeight(base.bodyZ)
    : base.bodyZ;
  const sinkL = enclosureL * 0.72;
  const sinkW = enclosureW * 0.78;
  const sinkH = isMiniPro
    ? Math.min(0.014, baseChassisHForSink * 0.55)
    : Math.max(0.012, base.bodyZ * 0.16);
  const sinkY = topDeckY + enclosureH + sinkH * 0.5;
  addBox(group, [sinkL, sinkH, sinkW], [posX, sinkY, 0], steel, 0.001);

  // Cooling fan circular hub on top of heatsink
  const fanRadius = Math.min(sinkL, sinkW) * 0.36;
  const fanH = 0.002;
  const fan = new THREE.Mesh(
    new THREE.CylinderGeometry(fanRadius, fanRadius, fanH, 20),
    darkRubber,
  );
  fan.position.set(posX, sinkY + sinkH * 0.5 + fanH * 0.5, 0);
  fan.castShadow = true;
  group.add(fan);

  // Center hub metal badge on fan
  const fanCenter = new THREE.Mesh(
    new THREE.CylinderGeometry(
      fanRadius * 0.38,
      fanRadius * 0.38,
      fanH * 1.3,
      16,
    ),
    steel,
  );
  fanCenter.position.set(posX, sinkY + sinkH * 0.5 + fanH * 0.65, 0);
  group.add(fanCenter);
}

/** Blank quadcopter landing gear, sized from its geometry fields. */
function addLandingGear(
  group: THREE.Group,
  profile: DroneGeometry,
) {
  const { bodyX, bodyY, bodyZ, gearX, gearY, gearZ, skidSpacing } = profile;

  const gearDrop = Math.max(bodyZ * 1.2, gearZ * 3);
  const skidVertical = -bodyZ / 2 - gearDrop - gearZ / 2;
  for (const side of [-1, 1]) {
    const z = (side * skidSpacing) / 2;
    const bodyMountZ = side * Math.min(Math.abs(z) * 0.3, bodyY * 0.32);
    addBox(
      group,
      [gearX, gearZ, gearY],
      [0, skidVertical, z],
      frameDetail,
      Math.min(gearY, gearZ) * 0.06,
    );
    const xFoot = Math.min(gearX * 0.34, bodyX * 0.38);
    // Scale the baseline 12 mm minimum with the Blank body dimensions so the
    // support struts stay proportionate for Small and Medium classes.
    const baselineScale = Math.min(bodyX, bodyY) / 0.18;
    const supportWidth = Math.max(0.012, gearY * 0.72) * baselineScale;
    const railOverlap = Math.min(gearZ * 0.45, supportWidth * 1.2);
    for (const x of [-xFoot, xFoot]) {
      addBeam(
        group,
        new THREE.Vector3(x, -bodyZ / 2 + bodyZ * 0.28, bodyMountZ),
        new THREE.Vector3(x, skidVertical + gearZ / 2 - railOverlap, z),
        supportWidth,
        supportWidth,
        steel,
        0,
      );
    }
  }
}

export function createDroneGeometry(
  profile: DroneGeometry,
  archetype: QuadArchetypeShape | null = null,
  sensors: readonly DroneSensorProfile[] = [],
  environment?: THREE.Texture,
  fpvBuilderVisibility?: FpvBuilderVisibilityOptions,
) {
  if (!archetype)
    return buildFpvBuilderBlankDrone(
      profile,
      sensors,
      environment,
      fpvBuilderVisibility,
      false,
    );

  const base =
    QUAD_DRONE_ARCHETYPES.find((entry) => entry.id === archetype)?.geometry ??
    profile;
  const group = new THREE.Group();
  const { bodyX, bodyY, bodyZ, hubX, hubY, rotorZ, propellerDiameter } =
    profile;
  const shellDepth = Math.max(0.015, bodyY * 0.92);
  const shellWidth = Math.max(0.015, bodyX * 0.92);
  const visuals: QuadArchetypeVisuals = resolveArchetypeVisuals(archetype);
  const isMiniPro = false;
  const isDeployedBlankGeometry = archetype === "blank-legacy";

  if (visuals.frameStyle === "carbon-sandwich") {
    addCarbonSandwichFrame(group, bodyX, bodyY, bodyZ, base, isMiniPro);
  } else {
    addBox(
      group,
      [bodyX, bodyZ, bodyY],
      [0, 0, 0],
      shell,
      Math.min(bodyX, bodyY, bodyZ) * 0.05,
    );
    addBox(
      group,
      [shellWidth * 0.7, Math.max(0.0012, bodyZ * 0.16), shellDepth * 0.66],
      [0, bodyZ * 0.5 + Math.max(0.0006, bodyZ * 0.08), 0],
      frameDetail,
      Math.min(shellWidth, shellDepth) * 0.04,
    );
  }
  if (visuals.canopy) addCanopy(group, bodyX, bodyY, bodyZ);
  if (visuals.batteryGhost) addBatteryGhost(group, bodyX, bodyZ, base);

  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const;
  const motorRefDiameter = isDeployedBlankGeometry
    ? propellerDiameter
    : base.propellerDiameter;
  const motorHeight = rotorMotorHeight(motorRefDiameter, isDeployedBlankGeometry);
  const motorDatumY = rotorZ - motorHeight * 0.52;
  const armWidth = isDeployedBlankGeometry
    ? Math.max(0.0015, Math.min(0.035, bodyY * 0.19))
    : Math.max(0.0018, Math.min(base.bodyY * 0.18, 0.035));
  const armHeight = isDeployedBlankGeometry
    ? Math.max(0.0012, Math.min(0.025, bodyZ * 0.32))
    : Math.max(0.0015, Math.min(base.bodyZ * 0.28, 0.025));
  const motorMountY =
    motorDatumY -
    motorHeight * 0.68 +
    Math.min(motorHeight * 0.3, armHeight * 0.6);
  const motorRadius = Math.max(0.0035, motorRefDiameter * 0.11);
  for (const [sx, sz] of corners) {
    const hubXPos = sx * hubX;
    const hubZPos = sz * hubY;

    if (visuals.frameStyle === "carbon-sandwich") {
      const plateThickness = Math.max(0.002, base.bodyZ * 0.08);
      const chassisH = isMiniPro
        ? miniProChassisHeight(bodyZ)
        : Math.max(plateThickness * 2.2, bodyZ);
      const baseChassisH = isMiniPro
        ? miniProChassisHeight(base.bodyZ)
        : base.bodyZ;
      const bottomPlateY = -chassisH * 0.5 + plateThickness * 0.5;
      const armHeight = plateThickness;
      const armWidth = Math.max(0.009, Math.min(base.bodyY * 0.22, 0.016));
      const motorStackHeight = motorHeight * (0.22 + 0.55 + 0.14);
      const defaultRotorPlaneY =
        -baseChassisH * 0.5 + plateThickness + motorStackHeight;
      const rotorPlaneY = defaultRotorPlaneY + (rotorZ - base.rotorZ);
      const tipTopY = rotorPlaneY - motorStackHeight;
      const tipCenterY = tipTopY - armHeight * 0.5;

      const start = new THREE.Vector3(
        sx * bodyX * 0.18,
        bottomPlateY,
        sz * bodyY * 0.2,
      );
      const end = new THREE.Vector3(hubXPos, tipCenterY, hubZPos);
      const { xAxis, yAxis, quaternion } = orientAlongFlatSpan(start, end);

      addFlatArm(group, start, end, armWidth, armHeight, carbonFiber);

      const tipPadRadius = Math.max(armWidth * 0.65, motorRadius * 1.15);
      const tipPad = new THREE.Mesh(
        new THREE.CylinderGeometry(tipPadRadius, tipPadRadius, armHeight, 20),
        carbonFiber,
      );
      tipPad.position.set(hubXPos, tipCenterY, hubZPos);
      tipPad.castShadow = true;
      group.add(tipPad);

      if (!isMiniPro) {
        const wireThick = Math.max(0.0008, armWidth * 0.08);
        const wireSpacing = wireThick * 1.35;
        const wireLift = yAxis
          .clone()
          .multiplyScalar(armHeight * 0.5 + wireThick * 0.5);
        const wireColors = [wireBlue, wireYellow, wireRed];

        for (let i = 0; i < 3; i++) {
          const offset = xAxis
            .clone()
            .multiplyScalar((i - 1) * wireSpacing)
            .add(wireLift);
          const wStart = start.clone().add(offset);
          const wEnd = end.clone().add(offset);
          addFlatArm(group, wStart, wEnd, wireThick, wireThick, wireColors[i]);
        }

        const clipWidth = armWidth * 1.08;
        const clipHeight = armHeight + wireThick * 2.4;
        const clipLen = Math.max(0.002, armWidth * 0.22);
        const clipPos = start
          .clone()
          .lerp(end, 0.35)
          .addScaledVector(yAxis, wireThick * 0.5);
        const clip = new THREE.Mesh(
          roundedBox(clipWidth, clipHeight, clipLen, 0.0004),
          darkRubber,
        );
        clip.position.copy(clipPos);
        clip.quaternion.copy(quaternion);
        clip.castShadow = true;
        group.add(clip);
      }

      const bellMat = isMiniPro ? steel : undefined;
      addRotor(
        group,
        hubXPos,
        hubZPos,
        rotorPlaneY,
        propellerDiameter,
        visuals.propBlades,
        visuals.motorStyle,
        visuals.translucentProps,
        bellMat,
        isMiniPro,
        motorRefDiameter,
      );

      if (visuals.ducts) {
        addRotorDuct(
          group,
          hubXPos,
          hubZPos,
          rotorPlaneY,
          propellerDiameter,
          isMiniPro,
          sx,
          sz,
          tipTopY,
          motorRefDiameter,
        );
      }
    } else {
      const start = new THREE.Vector3(
        sx * bodyX * 0.24,
        bodyZ * 0.08,
        sz * bodyY * 0.24,
      );
      const end = new THREE.Vector3(hubXPos, motorMountY, hubZPos);
      const armDirection = new THREE.Vector3().subVectors(end, start);
      addBeam(group, start, end, armWidth, armHeight, steel);

      if (!isDeployedBlankGeometry) {
        const bandHeight = Math.max(0.002, Math.min(0.012, armWidth * 0.5));
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(
            Math.hypot(armWidth, armHeight) * 0.53,
            Math.hypot(armWidth, armHeight) * 0.53,
            bandHeight,
            20,
          ),
          frameDetail,
        );
        band.position.copy(start).addScaledVector(armDirection, 0.42);
        band.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          armDirection.normalize(),
        );
        group.add(band);
      }

      const bellMat = isMiniPro ? steel : undefined;
      addRotor(
        group,
        hubXPos,
        hubZPos,
        rotorZ,
        propellerDiameter,
        visuals.propBlades,
        visuals.motorStyle,
        visuals.translucentProps,
        bellMat,
        isMiniPro,
        motorRefDiameter,
        isDeployedBlankGeometry,
      );
      if (visuals.ducts)
        addRotorDuct(
          group,
          hubXPos,
          hubZPos,
          rotorZ,
          propellerDiameter,
          isMiniPro,
          sx,
          sz,
          undefined,
          motorRefDiameter,
        );

      if (visuals.ledStrips && sx === -1) {
        const armLength = end.clone().sub(start).length();
        const armDirectionUnit = end.clone().sub(start).normalize();
        const ledLength = armLength * 0.3;
        const ledThickness = Math.max(0.0015, armWidth * 0.22);
        for (const fraction of [0.45, 0.75]) {
          const led = addBox(
            group,
            [ledLength, ledThickness, ledThickness],
            [0, 0, 0],
            ledMaterial,
            ledThickness * 0.3,
          );
          led.position
            .copy(start)
            .lerp(end, fraction)
            .add(new THREE.Vector3(0, -armHeight * 0.5 - ledThickness, 0));
          led.quaternion.setFromUnitVectors(
            new THREE.Vector3(1, 0, 0),
            armDirectionUnit,
          );
        }
      }
    }
  }

  addLandingGear(group, profile);

  if (visuals.fpvCamera)
    addFpvCamera(
      group,
      bodyX,
      bodyZ,
      base,
      visuals.fpvCamera.tiltDeg,
      visuals.fpvCamera.cage,
    );
  const payloads = getDronePayloads(profile);
  const miniProGimbalPayload = isMiniPro
    ? payloads.find((p) => p.id === "siyi-a8-mini")
    : undefined;

  if (visuals.gimbalCamera && (!isMiniPro || miniProGimbalPayload)) {
    addGimbalCamera(
      group,
      bodyX,
      bodyZ,
      base,
      isMiniPro,
      miniProGimbalPayload,
    );
  }

  for (const payload of payloads) {
    if (miniProGimbalPayload && payload === miniProGimbalPayload) {
      continue;
    }

    addBox(
      group,
      [payload.boxX, payload.boxZ, payload.boxY],
      [payload.positionX, payload.positionZ, payload.positionY],
      payloadMaterial,
      Math.min(payload.boxX, payload.boxY, payload.boxZ) * 0.035,
    );
  }

  if (visuals.cargoBay) addCargoBay(group, profile, bodyZ, base);
  if (visuals.gpsMast) addGpsMast(group, bodyX, bodyZ, base, visuals.gpsMast);
  if (visuals.stereoCamera)
    addStereoCamera(group, bodyX, bodyZ, base, isMiniPro);
  if (visuals.opticalFlow) addOpticalFlow(group, bodyZ, base, isMiniPro);
  if (visuals.uwbBoard) addUwbBoard(group, bodyX, bodyZ, base, isMiniPro);
  if (visuals.jetsonHeatsink)
    addJetsonHeatsink(group, bodyX, bodyZ, base, isMiniPro);

  const datumRadius = Math.max(0.0015, Math.min(0.008, base.bodyX * 0.035));
  const datum = new THREE.Mesh(
    new THREE.SphereGeometry(datumRadius, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#f4f4f5" }),
  );
  datum.position.set(0, 0, 0);
  group.add(datum);
  return group;
}

export function disposeGroup(group: THREE.Group) {
  const disposeFpvBuilderResources = group.userData?.disposeFpvBuilderResources;
  if (typeof disposeFpvBuilderResources === "function") {
    disposeFpvBuilderResources();
    return;
  }
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  group.traverse((object) => {
    if (object.userData?.isCachedGltf) return;
    if (object instanceof THREE.Mesh) {
      if (object.geometry && !disposedGeometries.has(object.geometry)) {
        disposedGeometries.add(object.geometry);
        object.geometry.dispose();
      }
      if (Array.isArray(object.material))
        object.material.forEach((material) => material.dispose());
      else if (
        ![
          steel,
          shell,
          frameDetail,
          darkRubber,
          rotorMaterial,
          payloadMaterial,
          rotorGuideMaterial,
          ledMaterial,
          carbonFiber,
          anodizedBell,
          brassStandoff,
          chromeNut,
          pcbMaterial,
          translucentProp,
          ghostEnvelope,
          wireMaterial,
          wireBlue,
          wireYellow,
          wireRed,
          plaPropGuard,
        ].includes(object.material as THREE.MeshStandardMaterial)
      )
        object.material.dispose();
    }
  });
}
