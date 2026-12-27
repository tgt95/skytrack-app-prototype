import { useEffect, useRef } from "react";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { missionOrigin, type StudioMission } from "@/domain/mission-model";
import { samplePlan, type SimPlan } from "@/features/simulation/simulation";
import { BASEMAPS, type MissionBasemapStyle } from "./basemaps";
import { loadWorldGlbModel } from "./load-world-glb-model";
import { enuToLngLat } from "./mission-scene-helpers";
import { syncMapSpaceTerrainProvider } from "./mapspace-terrain-provider";
import { missionGroundElevationForSample } from "./mission-leg-elevation";
import type { MissionWorldModelSource } from "./mission-scene-types";

type CesiumNS = typeof import("cesium");
const DEFAULT_LIDAR_PREVIEW_FAR_M = 1000;

const THERMAL_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
in vec2 v_textureCoordinates;

vec3 thermalPalette(float intensity) {
  vec3 cold = vec3(0.015, 0.0, 0.08);
  vec3 cool = vec3(0.12, 0.015, 0.42);
  vec3 warm = vec3(0.78, 0.025, 0.18);
  vec3 hot = vec3(1.0, 0.36, 0.025);
  vec3 hottest = vec3(1.0, 0.96, 0.72);
  if (intensity < 0.25) return mix(cold, cool, intensity / 0.25);
  if (intensity < 0.5) return mix(cool, warm, (intensity - 0.25) / 0.25);
  if (intensity < 0.75) return mix(warm, hot, (intensity - 0.5) / 0.25);
  return mix(hot, hottest, (intensity - 0.75) / 0.25);
}

void main() {
  vec4 sceneColor = texture(colorTexture, v_textureCoordinates);
  float intensity = dot(sceneColor.rgb, vec3(0.299, 0.587, 0.114));
  out_FragColor = vec4(thermalPalette(intensity), sceneColor.a);
}`;

const LIDAR_FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform float sensorNear;
uniform float sensorFar;
uniform vec3 pointColor;
in vec2 v_textureCoordinates;

float pointHash(vec2 cell) {
  return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  const float pointSpacing = 4.0;
  vec2 pixel = gl_FragCoord.xy - czm_viewport.xy;
  vec2 cell = floor(pixel / pointSpacing);
  vec2 pointOffset = mod(pixel, pointSpacing) - vec2(pointSpacing * 0.5);
  vec2 samplePixel = (cell + vec2(0.5)) * pointSpacing;
  vec2 sampleUv = samplePixel / czm_viewport.zw;
  float depth = czm_readDepth(depthTexture, sampleUv);
  float sampleMask = pointHash(cell);

  if (depth >= 0.999999 || sampleMask < 0.24 || dot(pointOffset, pointOffset) > 1.7) {
    out_FragColor = vec4(0.006, 0.012, 0.01, 1.0);
    return;
  }

  float rangeM = (sensorNear * sensorFar) / max(sensorFar - depth * (sensorFar - sensorNear), 0.00001);
  if (rangeM < sensorNear || rangeM > sensorFar) {
    out_FragColor = vec4(0.006, 0.012, 0.01, 1.0);
    return;
  }

  vec3 surfaceColor = texture(colorTexture, sampleUv).rgb;
  float reflectance = clamp(dot(surfaceColor, vec3(0.299, 0.587, 0.114)), 0.12, 1.0);
  float rangeFalloff = 1.0 - 0.45 * (rangeM / sensorFar);
  float intensity = mix(0.32, 0.95, reflectance) * rangeFalloff;
  out_FragColor = vec4(pointColor * intensity, 1.0);
}`;

function sensorRange(camera: DroneSensorProfile, cameraBackedLidar = false) {
  const near = Number.isFinite(camera.nearM) ? Math.max(0.1, camera.nearM) : 0.1;
  const profileFar = Number.isFinite(camera.farM) ? Math.max(near + 0.1, camera.farM) : 100;
  // A camera-backed LiDAR fallback cannot reuse the RGB camera's short clipping
  // distance; otherwise elevated or forward-facing previews have no scene returns.
  const far = cameraBackedLidar ? Math.max(profileFar, DEFAULT_LIDAR_PREVIEW_FAR_M) : profileFar;
  return { near, far };
}

type GimbalPose = { pitchDeg?: number; yawDeg: number; rollDeg: number };

function gimbalPoseForWaypoint(mission: StudioMission, waypointId: string): GimbalPose | null {
  const waypoint = mission.waypoints.find((item) => item.id === waypointId);
  const action = waypoint?.actions
    .slice()
    .reverse()
    .find((item) => item.kind === "gimbal-angle");
  if (!action || action.kind !== "gimbal-angle") return null;
  return {
    pitchDeg: action.gimbalPitchDeg,
    yawDeg: action.gimbalYawDeg ?? 0,
    rollDeg: action.gimbalRollDeg ?? 0,
  };
}

function gimbalPoseAtTime(plan: SimPlan, mission: StudioMission, timeS: number) {
  let active: GimbalPose | null = null;
  let upcoming: GimbalPose | null = null;
  for (const event of plan.events) {
    if (event.kind !== "action" || event.actionKind !== "gimbal-angle" || !event.waypointId) continue;
    const pose = gimbalPoseForWaypoint(mission, event.waypointId);
    if (!pose) continue;
    if (event.t <= timeS) active = pose;
    else if (!upcoming) upcoming = pose;
  }
  // Keep the initial view on the first planned angle even if a plan omits its action event.
  const firstPlanned = mission.waypoints
    .slice()
    .sort((a, b) => a.seq - b.seq)
    .map((waypoint) => gimbalPoseForWaypoint(mission, waypoint.id))
    .find((pose): pose is GimbalPose => pose !== null);
  return active ?? upcoming ?? firstPlanned;
}

export default function CameraPreview({
  camera,
  thermal,
  lidar,
  lidarFollowsGimbal,
  plan,
  clockRef,
  reducedMotion,
  mission,
  basemapStyle,
  worldModel,
}: {
  camera: DroneSensorProfile;
  thermal: boolean;
  lidar: boolean;
  lidarFollowsGimbal: boolean;
  plan: SimPlan | null;
  clockRef: { current: number };
  reducedMotion: boolean;
  mission: StudioMission;
  basemapStyle: MissionBasemapStyle;
  worldModel?: MissionWorldModelSource;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef({ camera, thermal, lidar, lidarFollowsGimbal, plan, reducedMotion, mission, worldModel });
  inputRef.current = { camera, thermal, lidar, lidarFollowsGimbal, plan, reducedMotion, mission, worldModel };
  const missionRef = useRef(mission);
  missionRef.current = mission;
  const origin = missionOrigin(mission);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let viewer: import("cesium").Viewer | null = null;
    let Cesium: CesiumNS | null = null;
    let thermalStage: import("cesium").PostProcessStage | null = null;
    let lidarStage: import("cesium").PostProcessStage | null = null;
    let defaultFrustumRange: { near: number; far: number } | null = null;
    let raf = 0;
    let removeResize: (() => void) | undefined;
    let removeWorldModel: (() => void) | undefined;

    const updateCamera = () => {
      if (!viewer || !Cesium || viewer.isDestroyed()) return;
      const input = inputRef.current;
      if (thermalStage) thermalStage.enabled = input.thermal;
      if (lidarStage) lidarStage.enabled = input.lidar;
      if (!input.plan) {
        raf = requestAnimationFrame(updateCamera);
        return;
      }
      const t = input.reducedMotion ? Math.floor(clockRef.current) : clockRef.current;
      const sample = samplePlan(input.plan, t);
      const origin = missionOrigin(input.mission);
      const yaw = Cesium.Math.toRadians(sample.yawDeg);
      const gimbal = input.lidar && !input.lidarFollowsGimbal ? null : gimbalPoseAtTime(input.plan, input.mission, t);
      const sensorYaw = Cesium.Math.toRadians(input.camera.yawDeg + (gimbal?.yawDeg ?? 0));
      // Mission gimbal uses -90° for nadir; Cesium also uses negative pitch downward.
      const sensorPitch = Cesium.Math.toRadians(gimbal?.pitchDeg ?? input.camera.pitchDeg);
      const sensorRoll = Cesium.Math.toRadians(gimbal?.rollDeg ?? 0);
      const eastOffset = input.camera.positionX * Math.cos(yaw) + input.camera.positionY * Math.sin(yaw);
      const northOffset = -input.camera.positionX * Math.sin(yaw) + input.camera.positionY * Math.cos(yaw);
      const geo = enuToLngLat(sample.pos.x + eastOffset, sample.pos.y + northOffset, origin);
      const terrainHeight = missionGroundElevationForSample(viewer, Cesium, input.mission, origin, input.plan, t, {
        x: sample.pos.x + eastOffset,
        y: sample.pos.y + northOffset,
      });
      const position = Cesium.Cartesian3.fromDegrees(
        geo.lng,
        geo.lat,
        Math.max(terrainHeight + 0.3, terrainHeight + sample.pos.z + input.camera.positionZ),
      );
      const frustum = viewer.camera.frustum;
      if (frustum instanceof Cesium.PerspectiveFrustum) {
        defaultFrustumRange ??= { near: frustum.near, far: frustum.far };
        frustum.fov = Cesium.Math.toRadians(Math.min(170, Math.max(10, input.camera.fovDeg)));
        const range = sensorRange(input.camera, input.lidar && input.lidarFollowsGimbal);
        frustum.near = input.lidar ? range.near : defaultFrustumRange.near;
        frustum.far = input.lidar ? range.far : defaultFrustumRange.far;
      }
      viewer.camera.setView({
        destination: position,
        orientation: {
          heading: yaw + sensorYaw,
          pitch: Math.min(Math.PI / 2 - 0.01, Math.max(-Math.PI / 2 + 0.01, sensorPitch)),
          roll: sensorRoll,
        },
      });
      viewer.scene.requestRender();
      raf = requestAnimationFrame(updateCamera);
    };

    const initialize = async () => {
      try {
        const module = await import("cesium");
        Cesium = module;
        await import("cesium/Build/Cesium/Widgets/widgets.css");
        if (cancelled || !hostRef.current) return;
        const current = inputRef.current;
        const worldModelActive =
          current.mission.worldType === "3D" &&
          current.mission.world !== "Blank space" &&
          Boolean(current.worldModel?.assetId);
        viewer = new module.Viewer(hostRef.current, {
          animation: false,
          baseLayer: false,
          baseLayerPicker: false,
          fullscreenButton: false,
          geocoder: false,
          homeButton: false,
          infoBox: false,
          sceneModePicker: false,
          selectionIndicator: false,
          timeline: false,
          navigationHelpButton: false,
          requestRenderMode: true,
          maximumRenderTimeChange: Number.POSITIVE_INFINITY,
          contextOptions: { webgl: { alpha: false } },
          showRenderLoopErrors: false,
        });
        thermalStage = new module.PostProcessStage({
          name: "mission-thermal-camera",
          fragmentShader: THERMAL_FRAGMENT_SHADER,
        });
        thermalStage.enabled = current.thermal;
        viewer.scene.postProcessStages.add(thermalStage);
        const scopeGreen = module.Color.fromCssColorString("#7df0af") ?? module.Color.LIME;
        lidarStage = new module.PostProcessStage({
          name: "mission-lidar-point-cloud",
          fragmentShader: LIDAR_FRAGMENT_SHADER,
          uniforms: {
            sensorNear: () =>
              sensorRange(inputRef.current.camera, inputRef.current.lidar && inputRef.current.lidarFollowsGimbal).near,
            sensorFar: () =>
              sensorRange(inputRef.current.camera, inputRef.current.lidar && inputRef.current.lidarFollowsGimbal).far,
            pointColor: scopeGreen,
          },
        });
        lidarStage.enabled = current.lidar;
        viewer.scene.postProcessStages.add(lidarStage);
        viewer.scene.skyAtmosphere.show = false;
        viewer.scene.sun.show = false;
        viewer.scene.skyBox.show = false;
        const sceneBaseColor = worldModelActive ? module.Color.BLACK : module.Color.fromCssColorString("#101a17");
        viewer.scene.globe.baseColor = sceneBaseColor;
        viewer.scene.backgroundColor = sceneBaseColor;
        viewer.scene.globe.show = !worldModelActive;
        if (worldModelActive) {
          if (current.worldModel?.blob) {
            removeWorldModel = loadWorldGlbModel({
              viewer,
              Cesium: module,
              origin: missionOrigin(current.mission),
              blob: current.worldModel.blob,
              missionRef,
              worldTransform: current.worldModel.worldTransform,
              onState: () => undefined,
            });
          }
        } else if (current.mission.worldType === "2D" || current.mission.world !== "Blank space") {
          syncMapSpaceTerrainProvider(viewer, module, current.mission.terrainLayer);
          const useOsmTiles =
            current.mission.worldType === "2D" && (basemapStyle === "openstreetmap" || basemapStyle === "basic");
          const imageryUrl = (
            current.mission.worldType !== "2D" && basemapStyle === "openstreetmap"
              ? BASEMAPS.basic.url
              : BASEMAPS[basemapStyle].url
          ).replace(/\/tile\/\{z\}\/\{y\}\/\{x\}$/, "");
          const provider = useOsmTiles
            ? new module.UrlTemplateImageryProvider({ url: BASEMAPS.openstreetmap.url })
            : await module.ArcGisMapServerImageryProvider.fromUrl(imageryUrl, { enablePickFeatures: false });
          if (cancelled || viewer.isDestroyed()) return;
          viewer.imageryLayers.addImageryProvider(provider);
        }
        viewer.scene.requestRender();
        updateCamera();
        const resizeObserver = new ResizeObserver(() => {
          if (viewer && !viewer.isDestroyed()) viewer.resize();
        });
        resizeObserver.observe(host);
        removeResize = () => resizeObserver.disconnect();
      } catch {
        // Keep the preview surface available while imagery or Cesium initializes.
      }
    };

    void initialize();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      removeResize?.();
      removeWorldModel?.();
      if (viewer && !viewer.isDestroyed()) viewer.destroy();
    };
  }, [
    basemapStyle,
    clockRef,
    mission.worldType,
    mission.world,
    mission.terrainLayer,
    origin.lat,
    origin.lng,
    worldModel?.assetId,
    worldModel?.blob,
    worldModel?.worldTransform?.groundOffsetX,
    worldModel?.worldTransform?.groundOffsetY,
    worldModel?.worldTransform?.groundOffsetZ,
    worldModel?.worldTransform?.groundRollDeg,
    worldModel?.worldTransform?.groundTiltDeg,
    worldModel?.worldTransform?.groundYawDeg,
    worldModel?.worldTransform?.scale,
    worldModel?.worldTransform?.northDeg,
  ]);

  return (
    <div
      ref={hostRef}
      className="camera-preview h-full min-h-0 w-full flex-[1_1_auto] overflow-hidden"
      aria-label={lidar ? "LiDAR point cloud view" : `${camera.cameraSlot} camera view`}
    />
  );
}
