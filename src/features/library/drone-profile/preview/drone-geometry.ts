import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { getDronePayloads, type DroneGeometry } from "@/domain/drone-geometry";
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

function rotorMotorHeight(diameter: number) {
  return Math.max(0.006, Math.min(0.065, diameter * 0.14));
}

function addRotor(
  group: THREE.Group,
  x: number,
  z: number,
  rotorPlaneY: number,
  diameter: number,
  blades = 2,
) {
  const motorRadius = Math.max(0.0035, diameter * 0.11);
  const motorHeight = rotorMotorHeight(diameter);
  const motorDatumY = rotorPlaneY - motorHeight * 0.5;
  const motorPodHeight = motorHeight * 0.72;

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

  const propY = rotorPlaneY;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(diameter * 0.46, diameter * 0.485, 48),
    rotorGuideMaterial,
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, propY, z);
  group.add(ring);

  const hubRadius = Math.max(0.0012, motorRadius * 0.38);
  const hubHeight = Math.max(0.0015, motorHeight * 0.28);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(hubRadius, hubRadius * 1.1, hubHeight, 16),
    steel,
  );
  hub.position.set(x, propY + hubHeight * 0.5, z);
  hub.castShadow = true;
  group.add(hub);

  const bladeCount = Math.max(1, Math.round(blades));
  const propRadius = diameter / 2;
  const bladeInnerRadius = Math.max(hubRadius * 1.1, propRadius * 0.14);
  const bladeSpan = Math.max(0.003, propRadius - bladeInnerRadius);
  const bladeThickness = Math.max(0.0006, Math.min(0.003, diameter * 0.015));
  const bladeWidth = Math.max(0.002, Math.min(0.028, diameter * 0.08));
  const bladeMidR = bladeInnerRadius + bladeSpan / 2;

  for (let bladeIndex = 0; bladeIndex < bladeCount; bladeIndex += 1) {
    const angle = (bladeIndex / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(
      roundedBox(bladeSpan, bladeThickness, bladeWidth, bladeThickness * 0.4),
      rotorMaterial,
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

/** Ring duct around one rotor at the propeller plane with radial support spokes (ducted whoop / cinewhoop frames). */
function addRotorDuct(
  group: THREE.Group,
  x: number,
  z: number,
  rotorPlaneY: number,
  diameter: number,
) {
  const propellerRadius = diameter / 2;
  const ductWall = ductWallForDiameter(diameter);
  const clearance = Math.max(0.0004, propellerRadius * 0.025);
  const ringRadius = propellerRadius + clearance + ductWall / 2;
  const duct = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius, ductWall / 2, 12, 48),
    frameDetail,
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
      frameDetail,
    );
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
  const camX = bodyX * 0.5 + camLen * 0.45;
  const camY = bodyZ * 0.18;

  // Carbon side mounting brackets connecting camera securely to fuselage front (Fig. 01)
  const bracketThick = Math.max(0.001, camLen * 0.08);
  const bracketLen = camLen * 1.1;
  const bracketH = Math.max(camHeight * 1.1, bodyZ * 0.4);
  for (const side of [-1, 1]) {
    const bracketZ = side * (camWidth * 0.5 + bracketThick * 0.5);
    addBox(
      group,
      [bracketLen, bracketH, bracketThick],
      [bodyX * 0.5 + bracketLen * 0.4, camY, bracketZ],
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

/** 2-axis gimbal hanging under the nose with solid mounting bracket (Fig. 06). */
function addGimbalCamera(group: THREE.Group, bodyX: number, bodyZ: number) {
  const gimbalX = bodyX * 0.38;
  const bellyY = -bodyZ * 0.5;
  const mountWidth = Math.max(0.016, bodyX * 0.16);
  const mountDepth = Math.max(0.016, bodyX * 0.14);
  const mountThick = Math.max(0.003, bodyZ * 0.08);

  // Solid rectangular mounting bracket attached directly to bottom plate (Fig. 06 mount)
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
  const camLen = Math.max(0.012, bodyX * 0.12);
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
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(camLen * 0.26, camLen * 0.26, camLen * 0.2, 16),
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
  if (visuals.canopy) addCanopy(group, bodyX, bodyY, bodyZ);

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
  for (const [sx, sz] of corners) {
    const hubXPos = sx * hubX;
    const hubZPos = sz * hubY;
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

    addRotor(
      group,
      hubXPos,
      hubZPos,
      rotorZ,
      propellerDiameter,
      visuals.propBlades,
    );
    if (visuals.ducts)
      addRotorDuct(group, hubXPos, hubZPos, rotorZ, propellerDiameter);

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

  addLandingGear(group, profile, visuals);

  if (visuals.fpvCamera)
    addFpvCamera(
      group,
      bodyX,
      bodyZ,
      visuals.fpvCamera.tiltDeg,
      visuals.fpvCamera.cage,
    );
  if (visuals.gimbalCamera) addGimbalCamera(group, bodyX, bodyZ);

  for (const payload of getDronePayloads(profile)) {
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
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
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
        ].includes(object.material as THREE.MeshStandardMaterial)
      )
        object.material.dispose();
    }
  });
}
