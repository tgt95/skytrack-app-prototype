import type { Viewer } from "cesium";
import { getMissionStart, missionOrigin, type StudioMission } from "@/domain/mission-model";
import { samplePlan, type SimPlan } from "@/features/simulation/simulation";
import { enuToLngLat } from "./mission-scene-helpers";
import { missionRenderedHeight } from "./mission-ground-elevation";
import type { MissionSceneHandle } from "./mission-scene-types";
import { fitMission } from "./scene-fit-mission";
import { zoomSceneCameraSafely } from "./scene-camera-zoom";

type CesiumNS = typeof import("cesium");
type MutableRef<T> = { current: T };
type WorldTerrainTriangle = readonly [
  import("cesium").Cartesian3,
  import("cesium").Cartesian3,
  import("cesium").Cartesian3,
];

interface MissionSceneHandleArgs {
  viewerRef: MutableRef<Viewer | null>;
  cesiumRef: MutableRef<CesiumNS | null>;
  fitRef: MutableRef<typeof fitMission>;
  missionRef: MutableRef<StudioMission>;
  worldTerrainTrianglesRef: MutableRef<WorldTerrainTriangle[]>;
  planRef: MutableRef<SimPlan | null>;
  followDroneYawRef: MutableRef<boolean>;
  followDroneYawStartRef: MutableRef<boolean>;
  followDroneIdRef: MutableRef<string | null>;
  followDroneYawListenersRef: MutableRef<Set<(enabled: boolean) => void>>;
  cameraViewListenersRef: MutableRef<Set<() => void>>;
  reducedRef: MutableRef<boolean>;
  clockRef: { current: number };
  topDownRef: MutableRef<() => void>;
  zdragRef: MutableRef<{ id: string; startY: number; startZ: number } | null>;
  wpDragRef: MutableRef<unknown>;
  pendingDragRef: MutableRef<unknown>;
  editControlsRef: MutableRef<{ hasActiveEditDrag(): boolean; escAbortEdits(): void } | null>;
  abortPendingDrag: () => void;
  abortWpDrag: () => void;
  abortZdrag: () => void;
}

export function createMissionSceneHandle({
  viewerRef,
  cesiumRef,
  fitRef,
  missionRef,
  worldTerrainTrianglesRef,
  planRef,
  followDroneYawRef,
  followDroneYawStartRef,
  followDroneIdRef,
  followDroneYawListenersRef,
  cameraViewListenersRef,
  reducedRef,
  clockRef,
  topDownRef,
  zdragRef,
  wpDragRef,
  pendingDragRef,
  editControlsRef,
  abortPendingDrag,
  abortWpDrag,
  abortZdrag,
}: MissionSceneHandleArgs): MissionSceneHandle {
  return {
    getCameraViewBasis: () => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return null;
      const origin = missionOrigin(missionRef.current);
      const frame = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat));
      const inverse = Cesium.Matrix4.inverseTransformation(frame, new Cesium.Matrix4());
      const local = (vector: import("cesium").Cartesian3): [number, number, number] => {
        const v = Cesium.Matrix4.multiplyByPointAsVector(inverse, vector, new Cesium.Cartesian3());
        return [v.x, v.y, v.z];
      };
      const toward = Cesium.Cartesian3.negate(viewer.camera.directionWC, new Cesium.Cartesian3());
      return { right: local(viewer.camera.rightWC), up: local(viewer.camera.upWC), toward: local(toward) };
    },
    subscribeCameraViewChanged: (listener) => {
      cameraViewListenersRef.current.add(listener);
      return () => {
        cameraViewListenersRef.current.delete(listener);
      };
    },
    getMissionScreenBounds: () => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return null;

      const mission = missionRef.current;
      const origin = missionOrigin(mission);
      const points = mission.waypoints.length > 0 ? mission.waypoints : [mission.spawn];
      const projected = points.flatMap((point) => {
        const geo = enuToLngLat(point.x, point.y, origin);
        const world = Cesium.Cartesian3.fromDegrees(
          geo.lng,
          geo.lat,
          missionRenderedHeight(viewer, Cesium, mission, origin, {
            x: point.x,
            y: point.y,
            z: "z" in point && typeof point.z === "number" ? point.z : 0,
          }),
        );
        const screen = viewer.scene.cartesianToCanvasCoordinates(world);
        return screen &&
          Number.isFinite(screen.x) &&
          Number.isFinite(screen.y) &&
          screen.x >= 0 &&
          screen.x <= viewer.canvas.clientWidth &&
          screen.y >= 0 &&
          screen.y <= viewer.canvas.clientHeight
          ? [screen]
          : [];
      });
      if (projected.length === 0) return null;

      return {
        left: Math.min(...projected.map((point) => point.x)),
        top: Math.min(...projected.map((point) => point.y)),
        right: Math.max(...projected.map((point) => point.x)),
        bottom: Math.max(...projected.map((point) => point.y)),
      };
    },
    projectWindEnuPoints: (points) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return points.map(() => null);

      const origin = missionOrigin(missionRef.current);
      return points.map((point) => {
        const geo = enuToLngLat(point.x, point.y, origin);
        const world = Cesium.Cartesian3.fromDegrees(
          geo.lng,
          geo.lat,
          missionRenderedHeight(viewer, Cesium, missionRef.current, origin, point),
        );
        const screen = viewer.scene.cartesianToCanvasCoordinates(world);
        return screen && Number.isFinite(screen.x) && Number.isFinite(screen.y) ? { x: screen.x, y: screen.y } : null;
      });
    },
    subscribeCameraChanged: (listener) => {
      const viewer = viewerRef.current;
      if (!viewer || viewer.isDestroyed()) return () => undefined;
      return viewer.camera.changed.addEventListener(listener);
    },
    subscribeFollowDroneYawChanged: (listener) => {
      followDroneYawListenersRef.current.add(listener);
      listener(followDroneYawRef.current);
      return () => {
        followDroneYawListenersRef.current.delete(listener);
      };
    },
    downloadMapImage: () => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return false;

      const previousBackground = viewer.scene.backgroundColor.clone();
      const imageCanvas: { current: HTMLCanvasElement | null } = { current: null };
      let removePostRender: (() => void) | undefined;
      try {
        // Capture Cesium's scene canvas only. DOM controls and review markup stay out.
        viewer.scene.backgroundColor = Cesium.Color.TRANSPARENT;
        removePostRender = viewer.scene.postRender.addEventListener(() => {
          const canvas = document.createElement("canvas");
          canvas.width = viewer.canvas.width;
          canvas.height = viewer.canvas.height;
          const context = canvas.getContext("2d");
          if (context) {
            context.drawImage(viewer.canvas, 0, 0);
            imageCanvas.current = canvas;
          }
          removePostRender?.();
        });
        viewer.scene.requestRender();
        viewer.render();
        if (!imageCanvas.current) return false;

        const link = document.createElement("a");
        const safeName = (missionRef.current.name || "mission")
          .replace(/[<>:"/\\|?*]/g, "-")
          .replace(/\s+/g, " ")
          .trim();
        link.download = `${safeName || "mission"}-map.png`;
        link.href = imageCanvas.current.toDataURL("image/png");
        document.body.append(link);
        try {
          link.click();
        } finally {
          link.remove();
        }
        return true;
      } catch {
        return false;
      } finally {
        removePostRender?.();
        viewer.scene.backgroundColor = previousBackground;
        viewer.scene.requestRender();
      }
    },
    resetCamera: () => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (viewer && Cesium && !viewer.isDestroyed()) fitRef.current(viewer, Cesium, missionRef.current);
    },
    setFollowDroneYaw: (enabled) => {
      followDroneYawRef.current = enabled;
      followDroneYawStartRef.current = enabled;
      followDroneYawListenersRef.current.forEach((listener) => listener(enabled));
    },
    setFollowDroneId: (droneId) => {
      followDroneIdRef.current = droneId;
      if (followDroneYawRef.current) {
        followDroneYawStartRef.current = true;
      }
    },
    focusVehicle: () => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return;
      const p = planRef.current;
      let gx: number;
      let gy: number;
      let gz: number;
      if (p) {
        const t = reducedRef.current ? Math.floor(clockRef.current) : clockRef.current;
        const s = samplePlan(p, t);
        gx = s.pos.x;
        gy = s.pos.y;
        gz = s.pos.z;
      } else {
        const start = getMissionStart(missionRef.current);
        gx = start.x;
        gy = start.y;
        gz = Math.max(start.z, 0.5);
      }
      const g = enuToLngLat(gx, gy, missionOrigin(missionRef.current));
      const origin = missionOrigin(missionRef.current);
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(
          g.lng,
          g.lat,
          missionRenderedHeight(viewer, Cesium, missionRef.current, origin, {
            x: gx,
            y: gy,
            z: gz + 55,
          }),
        ),
        orientation: { heading: 0, pitch: -Math.PI / 2.6, roll: 0 },
        duration: reducedRef.current ? 0 : 0.9,
      });
      viewer.scene.requestRender();
    },
    focusPoint: (pt) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return;
      const g = enuToLngLat(pt.x, pt.y, missionOrigin(missionRef.current));
      const origin = missionOrigin(missionRef.current);
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(
          g.lng,
          g.lat,
          missionRenderedHeight(viewer, Cesium, missionRef.current, origin, {
            ...pt,
            z: pt.z + 45,
          }),
        ),
        orientation: { heading: 0, pitch: -Math.PI / 2.8, roll: 0 },
        duration: reducedRef.current ? 0 : 0.9,
      });
      viewer.scene.requestRender();
    },
    flyToLocation: ({ latitude, longitude }) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return;
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(longitude, latitude, 2400),
        orientation: { heading: 0, pitch: -Math.PI / 3, roll: 0 },
        duration: reducedRef.current ? 0 : 1,
      });
      viewer.scene.requestRender();
    },
    zoomBy: (factor) => {
      const viewer = viewerRef.current;
      const Cesium = cesiumRef.current;
      if (!viewer || !Cesium || viewer.isDestroyed()) return;
      const dist = viewer.camera.positionCartographic?.height ?? 200;
      zoomSceneCameraSafely({
        viewer,
        Cesium,
        amountM: Math.abs(dist * 0.25 * factor),
        zoomIn: factor > 0,
        terrainTriangles: worldTerrainTrianglesRef.current,
      });
    },
    snapTopDown: () => {
      topDownRef.current();
    },
    isEditDragActive: () =>
      editControlsRef.current?.hasActiveEditDrag() ??
      (zdragRef.current !== null || wpDragRef.current !== null || pendingDragRef.current !== null),
    cancelEditDrag: () => {
      const controls = editControlsRef.current;
      if (controls) {
        controls.escAbortEdits();
        return;
      }
      abortPendingDrag();
      abortWpDrag();
      abortZdrag();
    },
  };
}
