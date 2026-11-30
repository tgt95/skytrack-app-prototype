import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  getDronePayloads,
  type DroneGeometry,
  type DronePayloadGeometry,
} from "@/domain/drone-geometry";
import type { QuadArchetypeShape } from "../quad-drone-archetypes";
import {
  ductWallForDiameter,
  resolveArchetypeVisuals,
  type QuadArchetypeVisuals,
  type QuadGpsMastStyle,
} from "./quad-archetype-visuals";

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
    Math.max(0.001, Math.min(radius, sizeX * 0.15, sizeY * 0.15, sizeZ * 0.15)),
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
) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(
    roundedBox(width, delta.length(), height, Math.min(width, height) * 0.32),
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

function addFlatArm(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  width: number,
  thickness: number,
  material: THREE.Material,
) {
  const delta = new THREE.Vector3().subVectors(end, start);
  const length = delta.length();
  const angle = Math.atan2(delta.x, delta.z);
  const mesh = new THREE.Mesh(
    roundedBox(width, thickness, length, thickness * 0.25),
    material,
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.rotation.y = angle;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function rotorMotorHeight(diameter: number) {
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
) {
  const motorRadius = Math.max(0.0035, diameter * 0.11);
  const motorHeight = rotorMotorHeight(diameter);
  const motorDatumY = rotorPlaneY - motorHeight * 0.5;
  const motorPodHeight = motorHeight * 0.72;
  const propY = rotorPlaneY;
  const hubRadius = Math.max(0.0012, motorRadius * 0.38);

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
        motorRadius * 1.05,
        motorPodHeight,
        20,
      ),
      frameDetail,
    );
    can.position.set(x, motorDatumY - motorHeight * 0.14, z);
    can.castShadow = true;
    group.add(can);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(
        motorRadius * 0.98,
        motorRadius * 0.98,
        motorHeight * 0.32,
        20,
      ),
      shell,
    );
    cap.position.set(x, motorDatumY + motorHeight * 0.32, z);
    cap.castShadow = true;
    group.add(cap);

    const hubHeight = Math.max(0.0015, motorHeight * 0.28);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(hubRadius, hubRadius * 1.1, hubHeight, 16),
      steel,
    );
    hub.position.set(x, propY + hubHeight * 0.5, z);
    hub.castShadow = true;
    group.add(hub);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(diameter * 0.46, diameter * 0.485, 48),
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
    const motorRadius = Math.max(0.0035, diameter * 0.11);
    const spokePlaneY = rotorPlaneY - rotorMotorHeight(diameter) * 0.22;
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
  isMiniPro = false,
) {
  const plateThickness = Math.max(0.002, bodyZ * 0.08);
  const chassisH = isMiniPro
    ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
    : bodyZ;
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
  const standoffHeight = topPlateY - bottomPlateY - plateThickness;
  const standoffY = (topPlateY + bottomPlateY) * 0.5;
  const standoffRadius = Math.max(0.0018, Math.min(0.0035, bodyX * 0.025));
  const standoffX = bodyX * 0.32;
  const standoffZ = bodyY * 0.24;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * standoffX;
      const z = sz * standoffZ;

      // Brass hexagonal column (yellow texture like fpvbuilder)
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

      // Silver top screw cap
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

      // Silver bottom screw cap
      const botScrew = new THREE.Mesh(
        new THREE.CylinderGeometry(
          standoffRadius * 1.1,
          standoffRadius * 1.1,
          0.0008,
          12,
        ),
        chromeNut,
      );
      botScrew.position.set(
        x,
        bottomPlateY - plateThickness * 0.5 - 0.0004,
        z,
      );
      group.add(botScrew);
    }
  }

  // 4. Revealed Internal Electronics / Mainboard Stack (ESC + Flight Controller + ICs + Capacitor)
  const stackSize = Math.max(0.016, Math.min(bodyX, bodyY) * 0.38);
  const pcbH = Math.max(0.0012, bodyZ * 0.05);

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
  const gummyH = Math.max(0.003, standoffHeight * 0.28);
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
  // STM32 MCU center chip
  const mcuSize = stackSize * 0.32;
  addBox(
    group,
    [mcuSize, 0.0008, mcuSize],
    [0, fcY + pcbH * 0.5 + 0.0004, 0],
    darkRubber,
    0.0002,
  );
  // Micro USB port on side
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
  // Status LED (green)
  addBox(
    group,
    [0.0015, 0.0008, 0.0015],
    [stackSize * 0.32, fcY + pcbH * 0.5 + 0.0004, -stackSize * 0.3],
    ledMaterial,
    0.0002,
  );

  if (isMiniPro) {
    // MiniPro nose bracket extending forward to mount stereo camera rig
    const noseBracketLen = bodyX * 0.22;
    const noseBracketW = bodyY * 0.32;
    addBox(
      group,
      [noseBracketLen, plateThickness * 1.5, noseBracketW],
      [bodyX * 0.44, bottomPlateY, 0],
      carbonFiber,
      0.001,
    );
  }
}

/** Volumetric LiPo battery clearance envelope and strap (fpvbuilder.io style). */
function addBatteryGhost(
  group: THREE.Group,
  bodyX: number,
  bodyY: number,
  bodyZ: number,
) {
  const topDeckY = bodyZ * 0.5;
  const batLen = Math.max(0.024, bodyX * 0.58);
  const batHeight = Math.max(0.018, bodyZ * 0.75);
  const batWidth = Math.max(0.016, bodyY * 0.42);
  const batCenterY = topDeckY + batHeight * 0.5;
  const batCenterX = -bodyX * 0.04;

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
  tiltDeg: number,
  cage: boolean,
) {
  const camLen = Math.max(0.005, bodyX * 0.14);
  const camHeight = camLen * 0.8;
  const camWidth = camLen;
  const camX = bodyX * 0.5 + camLen * 0.35;
  const camY = 0;

  // Carbon side mounting brackets connecting camera securely to fuselage front (Fig. 01)
  const bracketThick = Math.max(0.001, camLen * 0.08);
  const bracketLen = camLen * 1.2;
  const bracketH = Math.max(camHeight * 1.2, bodyZ * 0.85);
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
  isMiniPro = false,
  payload?: DronePayloadGeometry,
) {
  const chassisH = isMiniPro
    ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
    : bodyZ;
  const bellyY = -chassisH * 0.5;

  if (isMiniPro) {
    // MiniPro V6: Compact, proportional camera matching fpvbuilder.io reference (Image #5)
    const camLen = payload?.boxX ? Math.min(payload.boxX, 0.026) : 0.024;
    const camW = payload?.boxY ? Math.min(payload.boxY, 0.024) : 0.022;
    const camH = payload?.boxZ ? Math.min(payload.boxZ, 0.02) : 0.018;
    const gimbalX =
      payload && payload.positionX !== undefined
        ? payload.positionX
        : bodyX * 0.36;

    // Compact low-profile mounting base flush under nose plate
    const baseThick = 0.002;
    const baseW = camW * 1.15;
    const baseL = camLen * 0.9;
    addBox(
      group,
      [baseL, baseThick, baseW],
      [gimbalX, bellyY - baseThick * 0.5, 0],
      carbonFiber,
      0.0004,
    );

    // Compact yaw/roll motor hub
    const motorDia = 0.007;
    const motorH = 0.005;
    const rollMotor = new THREE.Mesh(
      new THREE.CylinderGeometry(motorDia * 0.5, motorDia * 0.5, motorH, 16),
      steel,
    );
    rollMotor.position.set(gimbalX, bellyY - baseThick - motorH * 0.5, 0);
    group.add(rollMotor);

    // Compact pitch fork bracket & camera center
    const forkH = camH * 0.75;
    const forkThick = 0.0018;
    const camCenterY = bellyY - baseThick - motorH - camH * 0.52;

    for (const sz of [-1, 1]) {
      addBox(
        group,
        [forkThick * 2, forkH, forkThick],
        [gimbalX, camCenterY, sz * (camW * 0.5 + forkThick * 0.5)],
        carbonFiber,
        0.0003,
      );
      // Side pivot screws (matching fpvbuilder camera cage Image #5)
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0015, 0.0015, 0.001, 12),
        chromeNut,
      );
      screw.rotation.x = Math.PI / 2;
      screw.position.set(
        gimbalX,
        camCenterY,
        sz * (camW * 0.5 + forkThick * 1.1),
      );
      group.add(screw);
    }

    // Camera body (clean white compact enclosure)
    addBox(
      group,
      [camLen, camH, camW],
      [gimbalX, camCenterY, 0],
      shell,
      0.0015,
    );

    // Front lens barrel with metallic bezel ring (matching fpvbuilder Image #5)
    const lensR = Math.max(0.0048, camH * 0.32);
    const lensLen = 0.005;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR, lensR, lensLen, 18),
      darkRubber,
    );
    lens.rotation.z = -Math.PI / 2;
    lens.position.set(gimbalX + camLen * 0.5 + lensLen * 0.45, camCenterY, 0);
    group.add(lens);

    // Anodized metallic bezel ring at lens front (matching fpvbuilder Image #5)
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR * 1.05, lensR * 1.05, 0.0012, 18),
      chromeNut,
    );
    bezel.rotation.z = -Math.PI / 2;
    bezel.position.set(gimbalX + camLen * 0.5 + lensLen * 0.9, camCenterY, 0);
    group.add(bezel);

    // Front optical glass element
    const optic = new THREE.Mesh(
      new THREE.CylinderGeometry(lensR * 0.72, lensR * 0.72, 0.0008, 16),
      steel,
    );
    optic.rotation.z = -Math.PI / 2;
    optic.position.set(gimbalX + camLen * 0.5 + lensLen * 0.95, camCenterY, 0);
    group.add(optic);
    return;
  }

  const mountWidth = Math.max(0.016, bodyX * 0.16);
  const mountDepth = Math.max(0.016, bodyX * 0.14);
  const mountThick = Math.max(0.003, chassisH * 0.15);
  const gimbalX =
    payload && payload.positionX !== undefined
      ? payload.positionX
      : bodyX * 0.38;

  // Solid rectangular mounting bracket attached directly to bottom plate
  addBox(
    group,
    [mountWidth, mountThick, mountDepth],
    [gimbalX, bellyY - mountThick * 0.5, 0],
    frameDetail,
    mountThick * 0.2,
  );

  // Vertical gimbal post / roll bracket
  const postH = Math.max(0.014, bodyZ * 0.28);
  const postW = Math.max(0.004, bodyX * 0.035);
  addBox(
    group,
    [postW, postH, postW],
    [gimbalX, bellyY - mountThick - postH * 0.5, 0],
    darkRubber,
    postW * 0.2,
  );

  // Roll motor
  const motorDia = Math.max(0.008, bodyX * 0.06);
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

  // Pitch arm and pitch motor
  const armLen = Math.max(0.012, bodyX * 0.08);
  const armThick = Math.max(0.003, bodyX * 0.025);
  const pitchMotorY = bellyY - mountThick - postH - armLen * 0.5;
  addBox(
    group,
    [armThick, armLen, armThick],
    [gimbalX - armThick * 0.5, pitchMotorY, motorDia * 0.35],
    frameDetail,
    armThick * 0.2,
  );

  // Camera body and lens
  const camLen =
    payload && payload.boxX ? payload.boxX : Math.max(0.012, bodyX * 0.12);
  const camH = payload && payload.boxZ ? payload.boxZ : camLen * 0.85;
  const camW = payload && payload.boxY ? payload.boxY : camLen;
  const defaultCamCenterY = bellyY - mountThick - postH - armLen;
  const camCenterY =
    payload && payload.positionZ !== undefined && payload.positionZ < bellyY
      ? payload.positionZ
      : defaultCamCenterY;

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
  bodyX: number,
  bodyY: number,
  bodyZ: number,
) {
  const payload = getDronePayloads(profile)[0];
  const cargoWidth = payload ? payload.boxX : bodyX * 0.5;
  const cargoDepth = payload ? payload.boxY : bodyY * 0.5;
  const cargoHeight = payload ? payload.boxZ : Math.max(0.02, bodyZ * 0.5);
  const cargoX = payload ? payload.positionX : 0;
  const cargoZ = payload ? payload.positionY : 0;
  const bellyY = -bodyZ * 0.5;

  // Use configured payload.positionZ or default directly beneath winch
  const cargoY =
    payload && payload.positionZ !== undefined && payload.positionZ < bellyY
      ? payload.positionZ
      : bellyY - 0.025 - cargoHeight * 0.5;

  const halfW = cargoWidth / 2;
  const halfD = cargoDepth / 2;
  const halfH = cargoHeight / 2;
  const trayY = cargoY - halfH; // bottom support tray level
  const rail = Math.max(
    0.003,
    Math.min(cargoWidth, cargoDepth, cargoHeight) * 0.05,
  );

  // 1. Servo Winch mechanism attached directly to the underside belly plate (Fig. 07)
  const winchRadius = Math.max(0.008, Math.min(0.022, bodyZ * 0.18));
  const winchWidth = Math.max(0.03, Math.min(0.09, cargoDepth * 0.5));
  const winchY = bellyY - winchRadius * 0.9;
  const winchDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(winchRadius, winchRadius, winchWidth, 18),
    darkRubber,
  );
  winchDrum.rotation.x = Math.PI / 2;
  winchDrum.position.set(cargoX, winchY, cargoZ);
  group.add(winchDrum);

  // Winch mount brackets attaching drum to fuselage belly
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

  // 2. Four vertical corner posts connecting fuselage belly DIRECTLY to the cargo tray
  // Total post height extends from bellyY down to trayY with zero disconnection gap.
  const postHeight = bellyY - trayY;
  const postCenterY = (bellyY + trayY) / 2;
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
      // Top mounting collar / bracket at belly connection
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
  style: QuadGpsMastStyle,
) {
  const topDeckY = bodyZ * 0.5 + Math.max(0.0012, bodyZ * 0.16);

  if (style === "top-deck") {
    // Tall vertical mast on top deck with antenna puck (Fig. 06 / Fig. 07 M10 GPS mast)
    const mastHeight = Math.max(0.04, bodyZ * 1.3);
    const rodRadius = Math.max(0.002, bodyX * 0.012);
    const puckRadius = Math.max(0.012, bodyX * 0.075);
    const puckHeight = Math.max(0.005, bodyZ * 0.14);
    const mastX = -bodyX * 0.18;
    const mastStartY = topDeckY;
    const mastEndY = mastStartY + mastHeight;

    // Solid mounting collar / base flange anchored to the top plate
    const baseRadius = rodRadius * 3.2;
    const baseHeight = Math.max(0.002, bodyZ * 0.05);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(rodRadius * 1.8, baseRadius, baseHeight, 16),
      darkRubber,
    );
    collar.position.set(mastX, mastStartY + baseHeight * 0.5, 0);
    group.add(collar);

    // Vertical carbon rod
    addBeam(
      group,
      new THREE.Vector3(mastX, mastStartY + baseHeight, 0),
      new THREE.Vector3(mastX, mastEndY, 0),
      rodRadius * 2,
      rodRadius * 2,
      darkRubber,
    );

    // Puck mount fitting
    const capRadius = rodRadius * 2;
    const capHeight = Math.max(0.002, puckHeight * 0.4);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(capRadius, rodRadius, capHeight, 16),
      darkRubber,
    );
    cap.position.set(mastX, mastEndY + capHeight * 0.5, 0);
    group.add(cap);

    // Antenna puck on top
    const puck = new THREE.Mesh(
      new THREE.CylinderGeometry(puckRadius, puckRadius, puckHeight, 20),
      shell,
    );
    puck.position.set(mastX, mastEndY + capHeight + puckHeight * 0.5, 0);
    group.add(puck);
  } else if (style === "rear-leaning") {
    // 3D-printed TPU mount wedge leaning back behind top plate (Fig. 04)
    const mountLen = Math.max(0.022, bodyX * 0.18);
    const mountWidth = Math.max(0.008, bodyX * 0.06);
    const mountThick = Math.max(0.006, bodyX * 0.045);
    const puckRadius = Math.max(0.009, bodyX * 0.055);
    const puckHeight = Math.max(0.004, bodyZ * 0.12);

    const topPlateRearEdge = bodyX * 0.92 * 0.7 * 0.5;
    const startX = -Math.min(bodyX * 0.28, topPlateRearEdge - mountWidth * 0.8);
    const startY = topDeckY;
    const endX = startX - mountLen * 0.65;
    const endY = startY + mountLen * 0.75;

    // Solid base anchor block seated on the top plate
    addBox(
      group,
      [mountWidth * 1.4, mountThick, mountWidth * 1.4],
      [startX + mountWidth * 0.2, startY + mountThick * 0.5, 0],
      darkRubber,
      mountThick * 0.2,
    );

    // Angled TPU mount stem leaning back ~25 degrees
    addBeam(
      group,
      new THREE.Vector3(startX, startY + mountThick * 0.5, 0),
      new THREE.Vector3(endX, endY, 0),
      mountWidth,
      mountThick,
      darkRubber,
    );

    // Antenna puck tilted flush with the mount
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
  isMiniPro = false,
) {
  const mountWidth = 0.076; // 76 mm wide bar along Z
  const chassisH = isMiniPro
    ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
    : bodyZ;
  const mountHeight = Math.max(0.01, chassisH * 0.45);
  const mountThick = 0.008; // 8 mm thick along X
  const posX = bodyX * 0.5 + mountThick * 0.45;
  const posY = isMiniPro ? 0 : bodyZ * 0.16;

  // Structural carbon mounting bracket on front nose
  addBox(
    group,
    [mountThick, mountHeight, mountWidth],
    [posX, posY, 0],
    carbonFiber,
    0.0015,
  );

  // Dual stereo camera lenses separated by 60 mm baseline (Z = ±0.030 m from MiniPro V6 spec)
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
  bodyX: number,
  bodyZ: number,
  isMiniPro = false,
) {
  const chassisH = isMiniPro
    ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
    : bodyZ;
  const bellyY = -chassisH * 0.5;
  const sensorW = isMiniPro ? 0.021 : Math.max(0.021, bodyX * 0.12);
  const sensorL = isMiniPro ? 0.033 : Math.max(0.033, bodyX * 0.18);
  const sensorH = isMiniPro ? 0.012 : Math.max(0.014, bodyZ * 0.18);

  // Structural carbon mounting flange flush under bottom plate (eliminates floating gap)
  const flangeThick = 0.0015;
  addBox(
    group,
    [sensorL * 1.25, flangeThick, sensorW * 1.25],
    [0, bellyY - flangeThick * 0.5, 0],
    carbonFiber,
    0.0004,
  );

  // Sensor enclosure block (MTF-01p standard form factor)
  const sensorY = bellyY - flangeThick - sensorH * 0.5;
  addBox(
    group,
    [sensorL, sensorH, sensorW],
    [0, sensorY, 0],
    darkRubber,
    0.001,
  );

  // Downward-facing camera lens / laser aperture
  const lensRadius = Math.max(0.0035, sensorW * 0.22);
  const lensH = 0.0025;
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(lensRadius, lensRadius, lensH, 16),
    steel,
  );
  lens.position.set(
    sensorL * 0.22,
    sensorY - sensorH * 0.5 - lensH * 0.4,
    0,
  );
  group.add(lens);
}

/** Top-mounted UWB (Ultra-Wideband) positioning module on top deck. */
function addUwbBoard(
  group: THREE.Group,
  bodyX: number,
  bodyZ: number,
  isMiniPro = false,
) {
  const chassisH = isMiniPro
    ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
    : bodyZ;
  const topDeckY = isMiniPro
    ? chassisH * 0.5 + Math.max(0.0012, chassisH * 0.08)
    : bodyZ * 0.5 + Math.max(0.0012, bodyZ * 0.16);
  const boardL = Math.max(0.032, bodyX * 0.22);
  const boardW = Math.max(0.024, bodyX * 0.16);
  const boardH = 0.0025;
  // Position behind Jetson module on top deck so it is fully visible and unobscured
  const boardX = -bodyX * 0.34;
  const boardY = topDeckY + boardH * 0.5;

  // PCB substrate
  addBox(
    group,
    [boardL, boardH, boardW],
    [boardX, boardY, 0],
    pcbMaterial,
    0.0004,
  );

  // UWB ceramic patch antenna / RF shield can on top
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
  bodyY: number,
  bodyZ: number,
  isMiniPro = false,
) {
  const chassisH = isMiniPro
    ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
    : bodyZ;
  const topDeckY = isMiniPro
    ? chassisH * 0.5 + Math.max(0.0015, chassisH * 0.06)
    : bodyZ * 0.5 + Math.max(0.0015, bodyZ * 0.04);
  const enclosureL = Math.max(0.065, bodyX * 0.48);
  const enclosureW = Math.max(0.055, bodyY * 0.42);
  const enclosureH = isMiniPro
    ? Math.min(0.018, chassisH * 0.7)
    : Math.max(0.016, bodyZ * 0.24);
  const posX = -bodyX * 0.04;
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
  const sinkL = enclosureL * 0.72;
  const sinkW = enclosureW * 0.78;
  const sinkH = isMiniPro
    ? Math.min(0.014, chassisH * 0.55)
    : Math.max(0.012, bodyZ * 0.16);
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

/** Archetype-specific landing gear/pads/feet maintaining responsive profile dimensions. */
function addLandingGear(
  group: THREE.Group,
  profile: DroneGeometry,
  visuals: QuadArchetypeVisuals,
) {
  const { bodyX, bodyY, bodyZ, gearX, gearY, gearZ, skidSpacing } = profile;
  const bellyY = -bodyZ * 0.5;

  if (visuals.landingStyle === "whoop-feet") {
    // Micro molded frame feet at bottom corners + battery tray rails.
    const footH = Math.max(0.003, gearZ * 1.5, bodyZ * 0.35);
    const footW = Math.max(0.0025, bodyX * 0.06);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(
          group,
          [footW, footH, footW],
          [sx * bodyX * 0.32, bellyY - footH * 0.5, sz * bodyY * 0.32],
          frameDetail,
          footW * 0.2,
        );
      }
    }
    const railLen = bodyX * 0.65;
    const railW = Math.max(0.0015, bodyZ * 0.1);
    for (const side of [-1, 1]) {
      addBox(
        group,
        [railLen, railW, railW],
        [0, bellyY - footH * 0.6, side * bodyY * 0.18],
        frameDetail,
        railW * 0.2,
      );
    }
  } else if (visuals.landingStyle === "cinewhoop-ducts") {
    // 4 molded bumper feet firmly attached to fuselage bottom corners (belongs to drone body)
    const padThick = Math.max(0.004, gearZ * 0.9, bodyZ * 0.25);
    const padSize = Math.max(0.005, bodyX * 0.12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(
          group,
          [padSize, padThick, padSize],
          [sx * bodyX * 0.36, bellyY - padThick * 0.5, sz * bodyY * 0.36],
          darkRubber,
          padSize * 0.25,
        );
      }
    }
    const plateH = padThick * 0.7;
    addBox(
      group,
      [bodyX * 0.65, plateH, bodyY * 0.55],
      [0, bellyY - plateH * 0.5, 0],
      darkRubber,
      plateH * 0.2,
    );
  } else if (visuals.landingStyle === "fpv-skid-pads") {
    // 4 rubber landing feet firmly attached to fuselage bottom corners (belongs to drone body)
    const padH = Math.max(0.0035, gearZ * 0.9, bodyZ * 0.22);
    const padW = Math.max(0.006, Math.min(bodyX * 0.12, 0.022));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(
          group,
          [padW, padH, padW],
          [sx * bodyX * 0.38, bellyY - padH * 0.5, sz * bodyY * 0.38],
          darkRubber,
          padW * 0.2,
        );
      }
    }
    const bellyPadLen = Math.max(gearX, bodyX * 0.65);
    const bellyPadH = padH * 0.7;
    const bellyPadW = Math.max(gearY, bodyY * 0.42);
    addBox(
      group,
      [bellyPadLen, bellyPadH, bellyPadW],
      [0, bellyY - bellyPadH * 0.5, 0],
      darkRubber,
      bellyPadH * 0.2,
    );
  } else if (visuals.landingStyle === "minipro-legs") {
    // MiniPro V6 angled dual-strut carbon legs with PLA sleeves and rubber foot pads
    const chassisH = Math.min(0.028, Math.max(0.02, bodyZ * 0.35));
    const bellyY = -chassisH * 0.5;
    const gearDrop = Math.max(0.045, gearZ > 0 ? gearZ : 0.06);
    const skidVertical = bellyY - gearDrop;
    const tubeRadius = Math.max(
      0.0025,
      gearY > 0 ? gearY * 0.25 : bodyX * 0.022,
    );
    const padRadius = tubeRadius * 1.7;
    const legReachX = Math.max(0.02, gearX > 0 ? gearX * 0.5 : bodyX * 0.45);
    const spreadZ = Math.max(
      0.02,
      skidSpacing > 0 ? skidSpacing * 0.5 : bodyY * 0.35,
    );

    // 2 Front landing legs: rake forward (X positive) and outward (Z)
    for (const sz of [-1, 1]) {
      const mountPos = new THREE.Vector3(
        bodyX * 0.28,
        bellyY,
        sz * bodyY * 0.24,
      );
      const footPos = new THREE.Vector3(
        legReachX,
        skidVertical + padRadius,
        sz * spreadZ,
      );

      // Upper PLA mounting collar / sleeve (lilac)
      const midPos = new THREE.Vector3().lerpVectors(mountPos, footPos, 0.38);
      addBeam(
        group,
        mountPos,
        midPos,
        tubeRadius * 2.2,
        tubeRadius * 2.2,
        plaPropGuard,
      );
      // Carbon fiber lower leg tube
      addBeam(
        group,
        midPos,
        footPos,
        tubeRadius * 1.8,
        tubeRadius * 1.8,
        carbonFiber,
      );

      // Lower white foot cuff (matching Blender CAD)
      const cuffPos = new THREE.Vector3().lerpVectors(midPos, footPos, 0.85);
      addBeam(
        group,
        cuffPos,
        footPos,
        tubeRadius * 2.2,
        tubeRadius * 2.2,
        shell,
      );

      // Rubber flat foot pad
      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(
          padRadius * 1.1,
          padRadius * 1.1,
          padRadius * 0.7,
          14,
        ),
        darkRubber,
      );
      foot.position.copy(footPos);
      foot.castShadow = true;
      group.add(foot);
    }

    // 2 Rear landing legs: rake rearward (X negative) and outward (Z)
    for (const sz of [-1, 1]) {
      const mountPos = new THREE.Vector3(
        -bodyX * 0.26,
        bellyY,
        sz * bodyY * 0.24,
      );
      const footPos = new THREE.Vector3(
        -legReachX * 0.85,
        skidVertical + padRadius,
        sz * spreadZ,
      );

      const midPos = new THREE.Vector3().lerpVectors(mountPos, footPos, 0.38);
      addBeam(
        group,
        mountPos,
        midPos,
        tubeRadius * 2.2,
        tubeRadius * 2.2,
        plaPropGuard,
      );
      addBeam(
        group,
        midPos,
        footPos,
        tubeRadius * 1.8,
        tubeRadius * 1.8,
        carbonFiber,
      );

      // Lower white foot cuff (matching Blender CAD)
      const cuffPos = new THREE.Vector3().lerpVectors(midPos, footPos, 0.85);
      addBeam(
        group,
        cuffPos,
        footPos,
        tubeRadius * 2.2,
        tubeRadius * 2.2,
        shell,
      );

      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(
          padRadius * 1.1,
          padRadius * 1.1,
          padRadius * 0.7,
          14,
        ),
        darkRubber,
      );
      foot.position.copy(footPos);
      foot.castShadow = true;
      group.add(foot);
    }

    // Left landing skid rail connecting rear-left foot to front-left foot
    const leftSkidRear = new THREE.Vector3(
      -legReachX * 0.85 - padRadius * 0.9,
      skidVertical + padRadius,
      -spreadZ,
    );
    const leftSkidFront = new THREE.Vector3(
      legReachX + padRadius * 0.9,
      skidVertical + padRadius,
      -spreadZ,
    );
    addBeam(
      group,
      leftSkidRear,
      leftSkidFront,
      tubeRadius * 1.5,
      tubeRadius * 1.5,
      carbonFiber,
    );

    // Right landing skid rail connecting rear-right foot to front-right foot
    const rightSkidRear = new THREE.Vector3(
      -legReachX * 0.85 - padRadius * 0.9,
      skidVertical + padRadius,
      spreadZ,
    );
    const rightSkidFront = new THREE.Vector3(
      legReachX + padRadius * 0.9,
      skidVertical + padRadius,
      spreadZ,
    );
    addBeam(
      group,
      rightSkidRear,
      rightSkidFront,
      tubeRadius * 1.5,
      tubeRadius * 1.5,
      carbonFiber,
    );
  } else if (visuals.landingStyle === "tall-skids") {
    // Proportional angled 4-leg landing gear with dual skids (Fig. 06: ~12 cm clearance)
    const gearDrop = Math.max(
      bodyZ * 1.1,
      Math.min(0.18, gearZ * (visuals.extendedLandingGear ? 1.25 : 1.0)),
    );
    const skidVertical = bellyY - gearDrop;
    const skidLength = Math.max(gearX, bodyX * 1.25);
    const skidWidth = Math.max(skidSpacing, bodyY * 1.25);
    const tubeW = Math.max(0.005, Math.min(0.012, gearY * 0.5));

    for (const side of [-1, 1]) {
      const z = side * skidWidth * 0.5;
      const bodyMountZ = side * Math.min(Math.abs(z) * 0.45, bodyY * 0.38);
      addBox(
        group,
        [skidLength, tubeW, tubeW],
        [0, skidVertical, z],
        frameDetail,
        tubeW * 0.3,
      );
      for (const sx of [-1, 1]) {
        const tipStart = new THREE.Vector3(
          sx * skidLength * 0.5,
          skidVertical,
          z,
        );
        const tipEnd = new THREE.Vector3(
          sx * (skidLength * 0.5 + tubeW * 2.8),
          skidVertical + tubeW * 1.8,
          z,
        );
        addBeam(group, tipStart, tipEnd, tubeW, tubeW, frameDetail);
      }
      const xFoot = Math.min(skidLength * 0.32, bodyX * 0.45);
      for (const x of [-xFoot, xFoot]) {
        addBeam(
          group,
          new THREE.Vector3(x * 0.65, bellyY, bodyMountZ),
          new THREE.Vector3(x, skidVertical + tubeW * 0.5, z),
          tubeW * 1.1,
          tubeW * 1.1,
          steel,
        );
      }
    }
    // Crossbars between skids
    const xFoot = Math.min(skidLength * 0.32, bodyX * 0.45);
    for (const sx of [-1, 1]) {
      addBeam(
        group,
        new THREE.Vector3(
          sx * xFoot,
          skidVertical + tubeW * 0.5,
          -skidWidth * 0.5,
        ),
        new THREE.Vector3(
          sx * xFoot,
          skidVertical + tubeW * 0.5,
          skidWidth * 0.5,
        ),
        tubeW * 0.8,
        tubeW * 0.8,
        frameDetail,
      );
    }
  } else if (visuals.landingStyle === "delivery-frame") {
    // Heavy-duty wide 4-corner straddle frame clearing cargo bay (Fig. 07)
    const payload = getDronePayloads(profile)[0];
    const cargoHeight = payload ? payload.boxZ : Math.max(0.02, bodyZ * 0.5);
    const cargoBottomY =
      payload && payload.positionZ !== undefined && payload.positionZ < bellyY
        ? payload.positionZ - cargoHeight * 0.5
        : bellyY - 0.025 - cargoHeight;

    // Ground clearance under cargo tray (3-4 cm)
    const groundClearance = Math.max(0.03, bodyZ * 0.3);
    const skidVertical = Math.min(
      bellyY - gearZ,
      cargoBottomY - groundClearance,
    );
    const skidLength = Math.max(gearX, bodyX * 1.35);
    const skidWidth = Math.max(skidSpacing, bodyY * 1.35);
    const legTube = Math.max(0.012, Math.min(0.022, gearY * 0.6));

    // 4 corner legs from fuselage bottom plate to skids
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bodyMount = new THREE.Vector3(
          sx * bodyX * 0.38,
          bellyY,
          sz * bodyY * 0.38,
        );
        const footPos = new THREE.Vector3(
          sx * skidLength * 0.38,
          skidVertical + legTube * 0.5,
          sz * skidWidth * 0.5,
        );
        addBeam(group, bodyMount, footPos, legTube, legTube, steel);

        // Mounting collar at body connection
        addBox(
          group,
          [legTube * 1.8, legTube * 0.8, legTube * 1.8],
          [sx * bodyX * 0.38, bellyY - legTube * 0.4, sz * bodyY * 0.38],
          darkRubber,
          legTube * 0.2,
        );
      }
    }
    // Longitudinal side skids with upturned tips
    for (const sz of [-1, 1]) {
      const skidZ = sz * skidWidth * 0.5;
      addBox(
        group,
        [skidLength, legTube * 1.1, legTube * 1.1],
        [0, skidVertical, skidZ],
        frameDetail,
        legTube * 0.25,
      );
      for (const sx of [-1, 1]) {
        const tipStart = new THREE.Vector3(
          sx * skidLength * 0.5,
          skidVertical,
          skidZ,
        );
        const tipEnd = new THREE.Vector3(
          sx * (skidLength * 0.5 + legTube * 2.5),
          skidVertical + legTube * 1.8,
          skidZ,
        );
        addBeam(
          group,
          tipStart,
          tipEnd,
          legTube * 1.1,
          legTube * 1.1,
          frameDetail,
        );
      }
    }
    // Lateral crossbar bracing connecting left and right landing feet
    for (const sx of [-1, 1]) {
      addBox(
        group,
        [legTube * 0.9, legTube * 0.9, skidWidth],
        [sx * skidLength * 0.38, skidVertical + legTube * 0.6, 0],
        frameDetail,
        legTube * 0.2,
      );
    }
  } else {
    // Two rectangular skids, centered below the body and separated by profile spacing (original blank quadcopter geometry).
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
      const supportWidth = Math.max(0.012, gearY * 0.72);
      const railOverlap = Math.min(gearZ * 0.45, supportWidth * 1.2);
      for (const x of [-xFoot, xFoot]) {
        addBeam(
          group,
          new THREE.Vector3(x, -bodyZ / 2 + bodyZ * 0.28, bodyMountZ),
          new THREE.Vector3(x, skidVertical + gearZ / 2 - railOverlap, z),
          supportWidth,
          supportWidth,
          steel,
        );
      }
    }
  }
}

export function createDroneGeometry(
  profile: DroneGeometry,
  archetype: QuadArchetypeShape | null = null,
) {
  const group = new THREE.Group();
  const { bodyX, bodyY, bodyZ, hubX, hubY, rotorZ, propellerDiameter } =
    profile;
  const shellDepth = Math.max(0.015, bodyY * 0.92);
  const shellWidth = Math.max(0.015, bodyX * 0.92);
  const visuals: QuadArchetypeVisuals = resolveArchetypeVisuals(archetype);

  if (visuals.frameStyle === "carbon-sandwich") {
    addCarbonSandwichFrame(
      group,
      bodyX,
      bodyY,
      bodyZ,
      archetype === "minipro-v6",
    );
  } else {
    // Body dimensions map directly to profile X, Y and Z. Three.js uses Y as up.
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
  if (visuals.batteryGhost) addBatteryGhost(group, bodyX, bodyY, bodyZ);

  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const;
  const motorHeight = rotorMotorHeight(propellerDiameter);
  const motorDatumY = rotorZ - motorHeight * 0.52;
  const armWidth = Math.max(0.0018, Math.min(bodyY * 0.18, 0.035));
  const armHeight = Math.max(0.0015, Math.min(bodyZ * 0.28, 0.025));
  const motorMountY =
    motorDatumY -
    motorHeight * 0.68 +
    Math.min(motorHeight * 0.3, armHeight * 0.6);
  const motorRadius = Math.max(0.0035, propellerDiameter * 0.11);
  for (const [sx, sz] of corners) {
    const hubXPos = sx * hubX;
    const hubZPos = sz * hubY;

    if (visuals.frameStyle === "carbon-sandwich") {
      const plateThickness = Math.max(0.002, bodyZ * 0.08);
      const chassisH =
        archetype === "minipro-v6"
          ? Math.min(0.028, Math.max(0.02, bodyZ * 0.35))
          : bodyZ;
      const bottomPlateY = -chassisH * 0.5 + plateThickness * 0.5;
      const armHeight = plateThickness;
      const armWidth = Math.max(0.009, Math.min(bodyY * 0.22, 0.016));
      const motorStackHeight = motorHeight * (0.22 + 0.55 + 0.14);
      const armY = bottomPlateY;
      const armTopY = armY + armHeight * 0.5;

      // Start inside plate/chassis, end at motor hub - completely horizontal!
      const start = new THREE.Vector3(
        sx * bodyX * 0.18,
        armY,
        sz * bodyY * 0.2,
      );
      const end = new THREE.Vector3(hubXPos, armY, hubZPos);
      const delta = new THREE.Vector3().subVectors(end, start);
      const angle = Math.atan2(delta.x, delta.z);

      // 1. Flat horizontal carbon arm (coplanar with bottom plate)
      addFlatArm(group, start, end, armWidth, armHeight, carbonFiber);

      // 2. Circular carbon motor mount pad at arm tip (matching fpvbuilder Image #1)
      const tipPadRadius = Math.max(armWidth * 0.65, motorRadius * 1.15);
      const tipPad = new THREE.Mesh(
        new THREE.CylinderGeometry(tipPadRadius, tipPadRadius, armHeight, 20),
        carbonFiber,
      );
      tipPad.position.set(hubXPos, armY, hubZPos);
      tipPad.castShadow = true;
      group.add(tipPad);

      // 3. Three colored phase wires (blue, yellow, red) flat on top of arm (matching fpvbuilder Image #1)
      if (archetype !== "minipro-v6") {
        const wireThick = Math.max(0.0008, armWidth * 0.08);
        const wireSpacing = wireThick * 1.35;
        const wireY = armTopY + wireThick * 0.5;
        const wireColors = [wireBlue, wireYellow, wireRed];
        const lateral = new THREE.Vector3(delta.z, 0, -delta.x).normalize();

        for (let i = 0; i < 3; i++) {
          const offset = lateral.clone().multiplyScalar((i - 1) * wireSpacing);
          const wStart = new THREE.Vector3(start.x, wireY, start.z).add(offset);
          const wEnd = new THREE.Vector3(end.x, wireY, end.z).add(offset);
          addFlatArm(group, wStart, wEnd, wireThick, wireThick, wireColors[i]);
        }

        // 4. Black retaining zip-tie clip on arm holding wires (matching fpvbuilder Image #1)
        const clipWidth = armWidth * 1.08;
        const clipHeight = armHeight + wireThick * 2.4;
        const clipLen = Math.max(0.002, armWidth * 0.22);
        const clipPos = start.clone().lerp(end, 0.35);
        const clip = new THREE.Mesh(
          roundedBox(clipWidth, clipHeight, clipLen, 0.0004),
          darkRubber,
        );
        clip.position.set(clipPos.x, armY + wireThick * 0.5, clipPos.z);
        clip.rotation.y = angle;
        clip.castShadow = true;
        group.add(clip);
      }

      // 5. Motor and propeller assembly seated flush on top of the flat arm tip pad
      const rotorPlaneY = armTopY + motorStackHeight;
      const bellMat = archetype === "minipro-v6" ? steel : undefined;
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
        archetype === "minipro-v6",
      );

      if (visuals.ducts) {
        addRotorDuct(
          group,
          hubXPos,
          hubZPos,
          rotorPlaneY,
          propellerDiameter,
          archetype === "minipro-v6",
          sx,
          sz,
          armTopY,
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

      const bellMat = archetype === "minipro-v6" ? steel : undefined;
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
        archetype === "minipro-v6",
      );
      if (visuals.ducts)
        addRotorDuct(
          group,
          hubXPos,
          hubZPos,
          rotorZ,
          propellerDiameter,
          archetype === "minipro-v6",
          sx,
          sz,
        );

      if (visuals.ledStrips && sx === -1) {
        // Small LED strip segments on the rear arm, aligned to the arm direction; shared disposal-safe material.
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
          // Place along the arm and align the strip's long axis with the arm.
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

  addLandingGear(group, profile, visuals);

  if (visuals.fpvCamera)
    addFpvCamera(
      group,
      bodyX,
      bodyZ,
      visuals.fpvCamera.tiltDeg,
      visuals.fpvCamera.cage,
    );
  const payloads = getDronePayloads(profile);
  const gimbalPayload = payloads.find(
    (p) =>
      p.id === "siyi-a8-mini" ||
      p.name?.toLowerCase().includes("gimbal") ||
      p.id?.toLowerCase().includes("gimbal"),
  );

  if (visuals.gimbalCamera) {
    addGimbalCamera(
      group,
      bodyX,
      bodyZ,
      archetype === "minipro-v6",
      gimbalPayload,
    );
  }

  for (const payload of payloads) {
    // If gimbalCamera visual is already active and this payload represents the camera/gimbal,
    // the dedicated motorized gimbal already visualizes this payload.
    if (
      visuals.gimbalCamera &&
      (payload.name?.toLowerCase().includes("camera") ||
        payload.name?.toLowerCase().includes("gimbal") ||
        payload.id?.toLowerCase().includes("camera") ||
        payload.id?.toLowerCase().includes("gimbal") ||
        payload.id === "siyi-a8-mini")
    ) {
      continue;
    }

    addBox(
      group,
      [payload.boxX, payload.boxZ, payload.boxY],
      [payload.positionX, payload.positionZ, payload.positionY],
      payloadMaterial,
      Math.min(payload.boxX, payload.boxY, payload.boxZ) * 0.035,
    );

    // Only attach an optical camera lens if the payload is an optical camera and not a cargo parcel
    const isCargo =
      visuals.cargoBay ||
      payload.id?.toLowerCase().includes("parcel") ||
      payload.name?.toLowerCase().includes("parcel");
    const isCamera =
      !isCargo &&
      (payload.name?.toLowerCase().includes("camera") ||
        payload.id?.toLowerCase().includes("camera") ||
        payload.description?.toLowerCase().includes("camera") ||
        (!visuals.gimbalCamera && !visuals.fpvCamera));

    if (isCamera) {
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(
          Math.min(payload.boxX, payload.boxY) * 0.16,
          Math.min(payload.boxX, payload.boxY) * 0.16,
          0.018,
          18,
        ),
        darkRubber,
      );
      // The camera front faces the drone's +X direction.
      lens.rotation.z = -Math.PI / 2;
      lens.position.set(
        payload.positionX + payload.boxX * 0.53,
        payload.positionZ,
        payload.positionY,
      );
      group.add(lens);
    }
  }

  if (visuals.cargoBay) addCargoBay(group, profile, bodyX, bodyY, bodyZ);
  if (visuals.gpsMast) addGpsMast(group, bodyX, bodyZ, visuals.gpsMast);
  if (visuals.stereoCamera)
    addStereoCamera(group, bodyX, bodyZ, archetype === "minipro-v6");
  if (visuals.opticalFlow)
    addOpticalFlow(group, bodyX, bodyZ, archetype === "minipro-v6");
  if (visuals.uwbBoard)
    addUwbBoard(group, bodyX, bodyZ, archetype === "minipro-v6");
  if (visuals.jetsonHeatsink)
    addJetsonHeatsink(group, bodyX, bodyY, bodyZ, archetype === "minipro-v6");

  const datumRadius = Math.max(0.0015, Math.min(0.008, bodyX * 0.035));
  const datum = new THREE.Mesh(
    new THREE.SphereGeometry(datumRadius, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#f4f4f5" }),
  );
  datum.position.set(0, 0, 0);
  group.add(datum);
  return group;
}

export function disposeGroup(group: THREE.Group) {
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
