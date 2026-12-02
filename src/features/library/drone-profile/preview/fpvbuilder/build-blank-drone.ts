import * as THREE from "three";
import {
  DEFAULT_BLANK_QUADCOPTER_GEOMETRY,
  DEFAULT_DRONE_GEOMETRY,
  getDronePayloads,
  type DroneGeometry,
} from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { generateDroneSpec } from "./drone-spec";
import { buildProceduralDrone } from "./procedural-drone";
import * as previewEnvironment from "./preview-environment";

const FREESTYLE_ARM_THICKNESS_CM = 0.6;
const FREESTYLE_PLATE_HALF_THICKNESS_CM = 0.15;
const FREESTYLE_BASE_PLATE_Y_CM =
  FREESTYLE_ARM_THICKNESS_CM + FREESTYLE_PLATE_HALF_THICKNESS_CM;
const CAMERA_SUPPORT_RADIUS_CM = 0.12;
export const FPV_FIXED_GROUND_CLEARANCE_M = 0.12;

function resolveFpvBuilderSkidKneeHeightCm(
  profile: DroneGeometry,
  isLegacyLiveBlank: boolean,
  runnerRadiusCm: number,
): number {
  if (isLegacyLiveBlank) return profile.gearZ * 100;
  const demoBaseGearZ = DEFAULT_BLANK_QUADCOPTER_GEOMETRY.gearZ;
  const baseJointCm = runnerRadiusCm * 1.8;
  if (profile.gearZ <= demoBaseGearZ) {
    return THREE.MathUtils.lerp(
      runnerRadiusCm * 1.2,
      baseJointCm,
      THREE.MathUtils.clamp(profile.gearZ / demoBaseGearZ, 0, 1),
    );
  }
  return baseJointCm + (profile.gearZ - demoBaseGearZ) * 100;
}
type CameraMountAttachment = {
  rearX: number;
  bottomY: number;
  topY: number;
  sideZ: number;
};

type PlateBoundsCm = {
  halfX: number;
  halfZ: number;
  centerY: number;
};

export const FPV_BUILDER_DRONE_PARTS = [
  "frame",
  "motors",
  "propellers",
  "stack",
  "battery",
  "power",
  "camera",
  "vtx",
  "receiver",
  "antennas",
  "gps",
  "missionComputer",
  "cables",
  "skids",
  "payload",
  "armTipAccessories",
  "ghosts",
] as const;

export type FpvBuilderDronePart = (typeof FPV_BUILDER_DRONE_PARTS)[number];

export interface FpvBuilderVisibilityOptions {
  hiddenParts?: readonly FpvBuilderDronePart[];
  visibleParts?: readonly FpvBuilderDronePart[];
}

/** Source-level visibility preset for Blank quadcopter (Demo). */
export const FPV_BUILDER_PREVIEW_VISIBILITY: FpvBuilderVisibilityOptions = {
  hiddenParts: ["power","battery", "receiver", "antennas", "gps", "missionComputer", "cables", "vtx", "receiver", "stack", "gps",],
  visibleParts: [],
};

type PartVisibilityController = (
  part: FpvBuilderDronePart,
  visible: boolean,
) => boolean;

/** Toggle one generated FPVBuilder part on an existing preview root. */
export function setFpvBuilderPartVisibility(
  root: THREE.Object3D,
  part: FpvBuilderDronePart,
  visible: boolean,
): boolean {
  const setVisible = root.userData
    .setFpvBuilderPartVisibility as PartVisibilityController | undefined;
  return setVisible?.(part, visible) ?? false;
}

function addCameraFrameSupports(
  root: THREE.Group,
  camera: THREE.Object3D,
  plates: readonly [PlateBoundsCm, PlateBoundsCm],
  attachment: CameraMountAttachment,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
) {
  camera.updateMatrix();
  const sidePlateY = [attachment.bottomY, attachment.topY];

  for (const side of [-1, 1]) {
    for (let index = 0; index < sidePlateY.length; index += 1) {
      const plate = plates[index];
      if (
        !plate ||
        plate.halfX <= CAMERA_SUPPORT_RADIUS_CM ||
        plate.halfZ <= CAMERA_SUPPORT_RADIUS_CM
      ) {
        continue;
      }
      const cameraPoint = new THREE.Vector3(
        attachment.rearX,
        sidePlateY[index] ?? 0,
        side * attachment.sideZ,
      )
        .applyEuler(camera.rotation)
        .add(camera.position);

      const cageIsIntegratedWithBody =
        Math.abs(cameraPoint.x) <= plate.halfX + CAMERA_SUPPORT_RADIUS_CM &&
        Math.abs(cameraPoint.z) <= plate.halfZ + CAMERA_SUPPORT_RADIUS_CM &&
        Math.abs(cameraPoint.y - plate.centerY) <= CAMERA_SUPPORT_RADIUS_CM;
      if (cageIsIntegratedWithBody) continue;

      const bodyPoint = new THREE.Vector3(
        THREE.MathUtils.clamp(
          cameraPoint.x,
          -plate.halfX + CAMERA_SUPPORT_RADIUS_CM,
          plate.halfX - CAMERA_SUPPORT_RADIUS_CM,
        ),
        plate.centerY,
        THREE.MathUtils.clamp(
          cameraPoint.z,
          -plate.halfZ + CAMERA_SUPPORT_RADIUS_CM,
          plate.halfZ - CAMERA_SUPPORT_RADIUS_CM,
        ),
      );
      const span = cameraPoint.clone().sub(bodyPoint);
      if (span.length() <= CAMERA_SUPPORT_RADIUS_CM) continue;

      const geometry = new THREE.CylinderGeometry(
        CAMERA_SUPPORT_RADIUS_CM,
        CAMERA_SUPPORT_RADIUS_CM,
        span.length(),
        12,
      );
      geometries.push(geometry);
      const support = new THREE.Mesh(geometry, material);
      support.name = `camera-frame-support-${side}-${index}`;
      support.position.copy(bodyPoint.add(cameraPoint).multiplyScalar(0.5));
      support.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        span.normalize(),
      );
      support.castShadow = true;
      support.receiveShadow = true;
      root.add(support);
    }
  }
}

export function buildFpvBuilderBlankDrone(
  profile: DroneGeometry,
  sensors: readonly DroneSensorProfile[],
  environment?: THREE.Texture,
  visibility: FpvBuilderVisibilityOptions = FPV_BUILDER_PREVIEW_VISIBILITY,
  isLegacyLiveBlank = false,
) {
  const bodyHeightCm = profile.bodyZ * 100;
  const bodyDatumYcm = FREESTYLE_BASE_PLATE_Y_CM + bodyHeightCm / 2;
  const skidsThicknessCm = (profile.gearY * 100) / (isLegacyLiveBlank ? 4 : 2);
  const skidsKneeHeightCm = resolveFpvBuilderSkidKneeHeightCm(
    profile,
    isLegacyLiveBlank,
    skidsThicknessCm,
  );
  const enabledSensors = sensors.filter((sensor) => sensor.enabled);
  const primarySensor = enabledSensors[0];
  const cameraCenterCm: readonly [number, number, number] | undefined =
    primarySensor
      ? [
          primarySensor.positionX * 100,
          bodyDatumYcm + primarySensor.positionZ * 100,
          primarySensor.positionY * 100,
        ]
      : undefined;
  const missionStudioGeometry = {
    bodyLengthCm: profile.bodyX * 100,
    bodyWidthCm: profile.bodyY * 100,
    bodyHeightCm,
    hubOffsetXcm: profile.hubX * 100,
    hubOffsetZcm: profile.hubY * 100,
    rotorPlaneYcm: profile.rotorZ * 100,
    gearLengthCm: profile.gearX * 100,
    gearSpacingCm: profile.skidSpacing * 100,
  };
  const spec = generateDroneSpec({
    frameType: "freestyle-5in",
    armTubeDiameterMm: 16,
    wheelbaseMm: 300,
    chassisLengthCm: isLegacyLiveBlank
      ? DEFAULT_DRONE_GEOMETRY.bodyX * 100
      : undefined,
    chassisWidthCm: isLegacyLiveBlank
      ? DEFAULT_DRONE_GEOMETRY.bodyY * 100
      : undefined,
    chassisStandoffRadiusCm: isLegacyLiveBlank ? 0.42 : undefined,
    propDiameterIn: profile.propellerDiameter / 0.0254,
    blades: 3,
    motorColor: "#e0572b",
    propColor: "#7dd3fc",
    frameColor: "#1b2028",
    armTipAccessory: "nav-leds",
    gpsType: "rtk-f9p-mast",
    frontVisionMode: "dual-stack",
    hasMissionComputer: true,
    missionComputerType: "jetson-orin-nano",
    hasCamera: enabledSensors.length > 0,
    skidsEnabled: true,
    skidsType: "matrice-struts",
    skidsHeightCm: skidsKneeHeightCm,
    skidsThicknessCm,
    // Preserve the source-configured gimbal as a visual preset until the user
    // defines a Mission Studio payload, which takes its place in the preview.
    payloadEnabled: getDronePayloads(profile).length === 0,
    payloadType: "gimbal-camera",
    payloadPitchDeg: -20,
    gimbalProfile: "single-pro",
    missionStudioGeometry,
    cameraCenterCm,
    cameraYawDeg: primarySensor?.yawDeg,
    cameraPitchDeg: primarySensor?.pitchDeg,
  });
  const result = buildProceduralDrone(spec);
  result.setGhostsVisible(false);
  const root = result.root;
  if (environment)
    previewEnvironment.applyFpvBuilderEnvironment(root, environment);
  root.scale.setScalar(0.01);
  // Keep airframe, arms, sensors, camera, and payload at one fixed world pose
  // while grounded Matrice skids articulate from Gear Z inside local space.
  root.position.set(
    0,
    previewEnvironment.FPVBUILDER_PREVIEW_GROUND_Y +
      FPV_FIXED_GROUND_CLEARANCE_M,
    0,
  );

  const addedGeometries: THREE.BufferGeometry[] = [];
  const addedMaterials: THREE.Material[] = [];
  const cameraSupportMaterial = new THREE.MeshStandardMaterial({
    color: "#252a32",
    roughness: 0.48,
    metalness: 0.42,
  });
  addedMaterials.push(cameraSupportMaterial);

  const plateBounds: readonly [PlateBoundsCm, PlateBoundsCm] = [
    {
      halfX: profile.bodyX * 50,
      halfZ: profile.bodyY * 50,
      centerY: FREESTYLE_BASE_PLATE_Y_CM,
    },
    {
      halfX: spec.chasis.anchoX / 2,
      halfZ: spec.chasis.anchoZ / 2,
      centerY: FREESTYLE_BASE_PLATE_Y_CM + bodyHeightCm,
    },
  ];

  const cameraTemplate = result.components.camera;
  const cameraSupportGroup = new THREE.Group();
  cameraSupportGroup.name = "camera-mount-supports";
  root.add(cameraSupportGroup);
  if (cameraTemplate) cameraTemplate.visible = enabledSensors.length > 0;
  if (cameraTemplate && enabledSensors.length) {
    enabledSensors.forEach((sensor, index) => {
      const camera = index === 0 ? cameraTemplate : cameraTemplate.clone(true);
      camera.position.set(
        sensor.positionX * 100,
        bodyDatumYcm + sensor.positionZ * 100,
        sensor.positionY * 100,
      );
      camera.rotation.set(
        0,
        THREE.MathUtils.degToRad(sensor.yawDeg),
        THREE.MathUtils.degToRad(sensor.pitchDeg),
      );
      if (index > 0) root.add(camera);

      const attachment = camera.userData.mountAttachment as
        | CameraMountAttachment
        | undefined;
      if (attachment) {
        addCameraFrameSupports(
          cameraSupportGroup,
          camera,
          plateBounds,
          attachment,
          cameraSupportMaterial,
          addedGeometries,
        );
      }
    });
  }

  const payloadMaterial = new THREE.MeshStandardMaterial({
    color: "#e9e4d6",
    roughness: 0.55,
    metalness: 0.04,
  });
  const payloadEdgeMaterial = new THREE.LineBasicMaterial({
    color: "#34383d",
    transparent: true,
    opacity: 0.65,
  });
  addedMaterials.push(payloadMaterial, payloadEdgeMaterial);

  for (const [index, payload] of getDronePayloads(profile).entries()) {
    const payloadGroup = new THREE.Group();
    payloadGroup.name = `mission-payload-${index + 1}`;
    const geometry = new THREE.BoxGeometry(
      payload.boxX * 100,
      payload.boxZ * 100,
      payload.boxY * 100,
    );
    const mesh = new THREE.Mesh(geometry, payloadMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const edgeGeometry = new THREE.EdgesGeometry(geometry);
    const edges = new THREE.LineSegments(edgeGeometry, payloadEdgeMaterial);
    payloadGroup.add(mesh, edges);
    payloadGroup.position.set(
      payload.positionX * 100,
      bodyDatumYcm + payload.positionZ * 100,
      payload.positionY * 100,
    );
    root.add(payloadGroup);
    addedGeometries.push(geometry, edgeGeometry);
  }

  const partComponents: Record<FpvBuilderDronePart, readonly string[]> = {
    frame: ["frame"],
    motors: ["motor1", "motor2", "motor3", "motor4"],
    propellers: ["prop1", "prop2", "prop3", "prop4"],
    stack: ["stack"],
    battery: ["battery"],
    power: ["power"],
    camera: ["camera"],
    vtx: ["vtx"],
    receiver: ["receiver"],
    antennas: ["antennas"],
    gps: ["gps"],
    missionComputer: ["missionComputer"],
    cables: ["cables"],
    skids: ["skids"],
    payload: ["payload"],
    armTipAccessories: ["armTipAccessories"],
    ghosts: ["ghosts"],
  };
  const setPartVisible = (part: FpvBuilderDronePart, visible: boolean) => {
    let found = false;
    for (const name of partComponents[part]) {
      if (result.components[name]) {
        result.setPartVisible(name, visible);
        found = true;
      }
    }
    if (part === "camera") {
      cameraSupportGroup.visible = visible;
      found = true;
    }
    if (part === "payload") {
      root.children
        .filter((child) => child.name.startsWith("mission-payload-"))
        .forEach((child) => {
          child.visible = visible;
          found = true;
        });
    }
    if (part === "ghosts") {
      result.setGhostsVisible(visible);
      found = true;
    }
    return found;
  };
  root.userData.setFpvBuilderPartVisibility = setPartVisible;
  visibility.visibleParts?.forEach((part) => setPartVisible(part, true));
  visibility.hiddenParts?.forEach((part) => setPartVisible(part, false));

  root.userData.disposeFpvBuilderResources = () => {
    result.dispose();
    addedGeometries.forEach((geometry) => geometry.dispose());
    addedMaterials.forEach((material) => material.dispose());
  };

  return root;
}
