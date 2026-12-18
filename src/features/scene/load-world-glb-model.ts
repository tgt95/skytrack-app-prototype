import type { Model, Viewer } from "cesium";
import type { MutableRefObject } from "react";
import type { MapTileOrigin } from "@/shared/map-tiles";
import { missionOrigin, type StudioMission } from "@/domain/mission-model";
import { enuToLngLat } from "./mission-scene-helpers";
import { DEFAULT_3D_CAMERA_HEADING_RAD, DEFAULT_3D_CAMERA_PITCH_RAD } from "@/shared/scene-camera";

type CesiumNS = typeof import("cesium");
export type WorldGlbSceneState = "loading" | "ready" | "error";

// Match the World editor's white directional key light intensity.
const WORLD_MODEL_LIGHT_INTENSITY = 2.3;
// Raise the procedural environment fill to approximate the World editor's hemisphere light.
const WORLD_MODEL_ENVIRONMENT_LUMINANCE = 0.1;
// World editor key light position; Cesium's DirectionalLight expects emission direction.
const WORLD_EDITOR_KEY_LIGHT_POSITION = { x: 20, y: -12, z: 40 };

/** Adds one browser-local GLB primitive at the mission ENU origin. */
export function loadWorldGlbModel({
  viewer,
  Cesium,
  origin,
  blob,
  missionRef,
  onState,
  worldTransform,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  origin: MapTileOrigin;
  blob: Blob;
  missionRef: MutableRefObject<StudioMission>;
  onState: (state: WorldGlbSceneState, message?: string) => void;
  worldTransform?: {
    groundOffsetX: number;
    groundOffsetY: number;
    groundOffsetZ: number;
    groundRollDeg: number;
    groundTiltDeg: number;
    groundYawDeg: number;
    scale: number;
    northDeg: number;
  };
}): () => void {
  let cancelled = false;
  let primitive: Model | null = null;
  let previousSceneLight: import("cesium").Light | null = null;
  let worldDirectionalLight: import("cesium").DirectionalLight | null = null;
  let removeReadyListener: (() => void) | null = null;
  let urlRevoked = false;
  const url = URL.createObjectURL(blob);
  const anchor = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, worldTransform?.groundOffsetZ ?? 0);
  let modelMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(anchor);
  if (worldTransform) {
    const localOffset = new Cesium.Cartesian3(worldTransform.groundOffsetX, worldTransform.groundOffsetY, 0);
    const offsetAnchor = Cesium.Matrix4.multiplyByPoint(modelMatrix, localOffset, new Cesium.Cartesian3());
    modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(
      offsetAnchor,
      new Cesium.HeadingPitchRoll(
        Cesium.Math.toRadians(worldTransform.northDeg + worldTransform.groundYawDeg),
        Cesium.Math.toRadians(worldTransform.groundTiltDeg),
        Cesium.Math.toRadians(worldTransform.groundRollDeg),
      ),
    );
  }
  if (worldTransform)
    Cesium.Matrix4.multiplyByUniformScale(modelMatrix, Math.max(0.000001, worldTransform.scale), modelMatrix);
  const revokeUrl = () => {
    if (urlRevoked) return;
    URL.revokeObjectURL(url);
    urlRevoked = true;
  };
  const restoreSceneLight = () => {
    if (
      worldDirectionalLight &&
      previousSceneLight &&
      !viewer.isDestroyed() &&
      viewer.scene.light === worldDirectionalLight
    ) {
      viewer.scene.light = previousSceneLight;
      viewer.scene.requestRender();
    }
    worldDirectionalLight = null;
    previousSceneLight = null;
  };
  const fail = () => {
    removeReadyListener?.();
    removeReadyListener = null;
    revokeUrl();
    if (primitive && !viewer.isDestroyed()) {
      viewer.scene.primitives.remove(primitive);
      primitive = null;
      viewer.scene.requestRender();
    }
    restoreSceneLight();
    if (!cancelled) {
      onState("error", "This GLB could not be loaded in the 3D scene.");
    }
  };

  onState("loading");
  void Cesium.Model.fromGltfAsync({
    url,
    modelMatrix,
    lightColor: new Cesium.Cartesian3(
      WORLD_MODEL_LIGHT_INTENSITY,
      WORLD_MODEL_LIGHT_INTENSITY,
      WORLD_MODEL_LIGHT_INTENSITY,
    ),
  })
    .then((model) => {
      if (cancelled || viewer.isDestroyed()) {
        if (!model.isDestroyed()) model.destroy();
        revokeUrl();
        return;
      }
      const enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(anchor);
      const emissionDirection = Cesium.Matrix4.multiplyByPointAsVector(
        enuFrame,
        new Cesium.Cartesian3(
          -WORLD_EDITOR_KEY_LIGHT_POSITION.x,
          -WORLD_EDITOR_KEY_LIGHT_POSITION.y,
          -WORLD_EDITOR_KEY_LIGHT_POSITION.z,
        ),
        new Cesium.Cartesian3(),
      );
      Cesium.Cartesian3.normalize(emissionDirection, emissionDirection);
      previousSceneLight = viewer.scene.light;
      worldDirectionalLight = new Cesium.DirectionalLight({
        direction: emissionDirection,
        color: Cesium.Color.WHITE,
        intensity: 1,
      });
      viewer.scene.light = worldDirectionalLight;
      model.imageBasedLighting.luminanceAtZenith = WORLD_MODEL_ENVIRONMENT_LUMINANCE;
      primitive = viewer.scene.primitives.add(model);
      const fitLoadedModel = () => {
        removeReadyListener?.();
        removeReadyListener = null;
        if (cancelled || viewer.isDestroyed() || !model.ready) return;
        try {
          const mission = missionRef.current;
          const missionOriginValue = missionOrigin(mission);
          const missionPoints = [
            mission.spawn,
            ...mission.waypoints,
            ...mission.areas.flatMap((area) => area.points),
            ...mission.avoids.flatMap((zone) => zone.points),
          ].map((point) => {
            const geo = enuToLngLat(point.x, point.y, missionOriginValue);
            return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, 0);
          });
          const geometrySphere = Cesium.BoundingSphere.fromPoints(missionPoints);
          const sceneSphere = Cesium.BoundingSphere.union(model.boundingSphere, geometrySphere);
          viewer.camera.viewBoundingSphere(
            sceneSphere,
            new Cesium.HeadingPitchRange(
              DEFAULT_3D_CAMERA_HEADING_RAD,
              DEFAULT_3D_CAMERA_PITCH_RAD,
              Math.max(8, sceneSphere.radius * 1.6),
            ),
          );
          viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
          viewer.scene.requestRender();
          onState("ready");
          revokeUrl();
        } catch {
          fail();
        }
      };
      if (model.ready) fitLoadedModel();
      else removeReadyListener = model.readyEvent.addEventListener(fitLoadedModel);
      viewer.scene.requestRender();
    })
    .catch(() => {
      fail();
    });

  return () => {
    cancelled = true;
    removeReadyListener?.();
    removeReadyListener = null;
    revokeUrl();
    if (primitive && !viewer.isDestroyed()) {
      viewer.scene.primitives.remove(primitive);
      primitive = null;
      viewer.scene.requestRender();
    }
    restoreSceneLight();
  };
}
