import { useEffect, useRef } from "react";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { missionOrigin, type StudioMission } from "@/domain/mission-model";
import { samplePlan, type SimPlan } from "@/features/simulation/simulation";
import { BASEMAPS, type MissionBasemapStyle } from "./basemaps";
import { loadWorldGlbModel } from "./load-world-glb-model";
import { enuToLngLat } from "./mission-scene-helpers";
import { sampleMissionTerrainElevation, syncMapSpaceTerrainProvider } from "./mapspace-terrain-provider";
import type { MissionWorldModelSource } from "./mission-scene-types";

type CesiumNS = typeof import("cesium");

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
  plan,
  clockRef,
  reducedMotion,
  mission,
  basemapStyle,
  worldModel,
}: {
  camera: DroneSensorProfile;
  plan: SimPlan | null;
  clockRef: { current: number };
  reducedMotion: boolean;
  mission: StudioMission;
  basemapStyle: MissionBasemapStyle;
  worldModel?: MissionWorldModelSource;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef({ camera, plan, reducedMotion, mission, worldModel });
  inputRef.current = { camera, plan, reducedMotion, mission, worldModel };
  const missionRef = useRef(mission);
  missionRef.current = mission;
  const origin = missionOrigin(mission);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let viewer: import("cesium").Viewer | null = null;
    let Cesium: CesiumNS | null = null;
    let raf = 0;
    let removeResize: (() => void) | undefined;
    let removeWorldModel: (() => void) | undefined;

    const updateCamera = () => {
      if (!viewer || !Cesium || viewer.isDestroyed()) return;
      const input = inputRef.current;
      if (!input.plan) {
        raf = requestAnimationFrame(updateCamera);
        return;
      }
      const t = input.reducedMotion ? Math.floor(clockRef.current) : clockRef.current;
      const sample = samplePlan(input.plan, t);
      const origin = missionOrigin(input.mission);
      const yaw = Cesium.Math.toRadians(sample.yawDeg);
      const gimbal = gimbalPoseAtTime(input.plan, input.mission, t);
      const sensorYaw = Cesium.Math.toRadians(input.camera.yawDeg + (gimbal?.yawDeg ?? 0));
      // Mission gimbal uses -90° for nadir; Cesium also uses negative pitch downward.
      const sensorPitch = Cesium.Math.toRadians(gimbal?.pitchDeg ?? input.camera.pitchDeg);
      const sensorRoll = Cesium.Math.toRadians(gimbal?.rollDeg ?? 0);
      const eastOffset = input.camera.positionX * Math.cos(yaw) + input.camera.positionY * Math.sin(yaw);
      const northOffset = -input.camera.positionX * Math.sin(yaw) + input.camera.positionY * Math.cos(yaw);
      const geo = enuToLngLat(sample.pos.x + eastOffset, sample.pos.y + northOffset, origin);
      const terrainHeight = input.mission.terrainLayer
        ? sampleMissionTerrainElevation(Cesium, input.mission.terrainLayer, geo.lng, geo.lat)
        : (viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat)) ?? 0);
      const position = Cesium.Cartesian3.fromDegrees(
        geo.lng,
        geo.lat,
        Math.max(1, terrainHeight + sample.pos.z + input.camera.positionZ),
      );
      const frustum = viewer.camera.frustum;
      if (frustum instanceof Cesium.PerspectiveFrustum) {
        frustum.fov = Cesium.Math.toRadians(Math.min(170, Math.max(10, input.camera.fovDeg)));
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
      aria-label={`${camera.cameraSlot} camera view`}
    />
  );
}
