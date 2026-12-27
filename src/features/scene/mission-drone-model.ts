import type { Cartesian3, Model, Viewer } from "cesium";
import type { MissionDroneVisualSpec } from "./mission-scene-types";

type CesiumNS = typeof import("cesium");
export type MissionDroneModelState = "loading" | "ready" | "error";

interface DronePose {
  position: Cartesian3;
  heading: number;
  show: boolean;
}

const PROP_SPIN_REVOLUTIONS_PER_SECOND = 25.1;
// Alternate spin directions across adjacent rotor positions; all shafts spin around local Y.
const PROPELLER_ROTATION_DIRECTIONS = [
  { name: "prop1", direction: 1 },
  { name: "prop2", direction: -1 },
  { name: "prop3", direction: 1 },
  { name: "prop4", direction: -1 },
] as const;

const CUSTOM_GLB_MIN_RADIUS_M = 0.12;
const CUSTOM_GLB_MAX_RADIUS_M = 2.5;
const CUSTOM_GLB_TARGET_DIAMETER_M = 0.65;
export const SIMULATION_DRONE_SCALE_MULTIPLIER = 3;

function defaultFpvUrl(): string {
  return new URL("../../assets/mission-fpv-drone.glb", import.meta.url).href;
}

/**
 * Load a mission drone GLB (bundled, custom IndexedDB blob, or fallback FPV quadrotor)
 * and keep its Cesium model matrix and optional `prop1..prop4` rotor nodes synchronized.
 */
export function loadMissionDroneModel({
  viewer,
  Cesium,
  visual,
  onState,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  visual?: MissionDroneVisualSpec;
  onState: (state: MissionDroneModelState) => void;
}) {
  let cancelled = false;
  let model: Model | null = null;
  let removeReadyListener: (() => void) | null = null;
  let objectUrl: string | null = null;
  let pose: DronePose | null = null;
  let activeHeadingOffsetRad = visual?.headingOffsetRad ?? 0;
  let propellerNodes: Array<{
    node: ReturnType<Model["getNode"]>;
    originalMatrix: import("cesium").Matrix4;
    rotation: import("cesium").Matrix3;
    localMatrix: import("cesium").Matrix4;
    animatedMatrix: import("cesium").Matrix4;
    direction: number;
  }> = [];
  let propellersSpinning = false;
  let lastPropellerPhase = Number.NaN;

  const revokeObjectUrl = () => {
    if (!objectUrl) return;
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  };

  const applyPose = () => {
    if (!model?.ready || !pose || viewer.isDestroyed()) return;
    model.modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(
      pose.position,
      // +X is local forward; Cesium ENU starts +X at East, so route heading - PI/2
      // maps +X to North at yaw 0. `activeHeadingOffsetRad` adds any custom GLB yaw offset.
      new Cesium.HeadingPitchRoll(pose.heading - Math.PI / 2 + activeHeadingOffsetRad, 0, 0),
      Cesium.Ellipsoid.WGS84,
    );
    model.show = pose.show;
    viewer.scene.requestRender();
  };

  const resolveModelSource = async (): Promise<{
    url: string;
    scale: number;
    headingOffsetRad: number;
    autoNormalize: boolean;
  }> => {
    if (visual?.url) {
      return {
        url: visual.url,
        scale: visual.scale,
        headingOffsetRad: visual.headingOffsetRad,
        autoNormalize: Boolean(visual.autoNormalizeCustomScale),
      };
    }
    if (visual?.loadBlob) {
      const blob = await visual.loadBlob();
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        return {
          url: objectUrl,
          scale: visual.scale,
          headingOffsetRad: visual.headingOffsetRad,
          autoNormalize: Boolean(visual.autoNormalizeCustomScale),
        };
      }
    }
    return {
      url: defaultFpvUrl(),
      scale: 0.01,
      headingOffsetRad: 0,
      autoNormalize: false,
    };
  };

  onState("loading");
  void resolveModelSource()
    .then(async ({ url, scale, headingOffsetRad, autoNormalize }) => {
      if (cancelled || viewer.isDestroyed()) {
        revokeObjectUrl();
        return;
      }
      activeHeadingOffsetRad = headingOffsetRad;
      const loaded = await Cesium.Model.fromGltfAsync({
        url,
        modelMatrix: Cesium.Matrix4.clone(Cesium.Matrix4.IDENTITY),
        scale,
        minimumPixelSize: 0,
        upAxis: Cesium.Axis.Y,
        forwardAxis: Cesium.Axis.X,
        allowPicking: true,
        scene: viewer.scene,
        show: false,
      });
      if (cancelled || viewer.isDestroyed()) {
        if (!loaded.isDestroyed()) loaded.destroy();
        revokeObjectUrl();
        return;
      }
      Object.assign(loaded, { _msSurfaceRole: "drone" });
      const activeModel = viewer.scene.primitives.add(loaded);
      model = activeModel;
      const ready = () => {
        removeReadyListener?.();
        removeReadyListener = null;
        if (cancelled || !activeModel.ready || viewer.isDestroyed()) {
          revokeObjectUrl();
          return;
        }
        if (autoNormalize && activeModel.boundingSphere) {
          const radius = activeModel.boundingSphere.radius;
          if (
            Number.isFinite(radius) &&
            radius > 0 &&
            (radius < CUSTOM_GLB_MIN_RADIUS_M || radius > CUSTOM_GLB_MAX_RADIUS_M)
          ) {
            activeModel.scale = CUSTOM_GLB_TARGET_DIAMETER_M / (radius * 2);
          }
        }
        activeModel.scale *= SIMULATION_DRONE_SCALE_MULTIPLIER;
        propellerNodes = [];
        for (const { name, direction } of PROPELLER_ROTATION_DIRECTIONS) {
          try {
            const node = activeModel.getNode(name);
            if (!node || !node.originalMatrix) continue;
            const originalMatrix = Cesium.Matrix4.clone(node.originalMatrix);
            propellerNodes.push({
              node,
              originalMatrix,
              rotation: new Cesium.Matrix3(),
              localMatrix: new Cesium.Matrix4(),
              animatedMatrix: Cesium.Matrix4.clone(originalMatrix),
              direction,
            });
          } catch {
            // Custom GLBs may omit prop1..prop4 nodes; skip missing rotor nodes cleanly.
          }
        }
        revokeObjectUrl();
        applyPose();
        onState("ready");
      };
      if (activeModel.ready) ready();
      else removeReadyListener = activeModel.readyEvent.addEventListener(ready);
    })
    .catch(() => {
      revokeObjectUrl();
      if (!cancelled && !viewer.isDestroyed()) onState("error");
    });

  return {
    setPose(position: Cartesian3, heading: number, show: boolean) {
      pose = { position, heading, show };
      applyPose();
    },
    setPropellersRunning(running: boolean, simulationTimeSeconds: number, holdPosition: boolean) {
      if (!model?.ready || propellerNodes.length === 0 || viewer.isDestroyed()) return;
      if (!running) {
        if (!propellersSpinning) return;
        if (!holdPosition) {
          propellerNodes.forEach(({ node, originalMatrix }) => {
            node.matrix = originalMatrix;
          });
          lastPropellerPhase = Number.NaN;
        }
        propellersSpinning = false;
        viewer.scene.requestRender();
        return;
      }

      const phase = ((simulationTimeSeconds * PROP_SPIN_REVOLUTIONS_PER_SECOND) % 1) * Math.PI * 2;
      if (propellersSpinning && Math.abs(phase - lastPropellerPhase) < 0.001) return;
      propellerNodes.forEach(({ node, originalMatrix, rotation, localMatrix, animatedMatrix, direction }) => {
        Cesium.Matrix3.fromRotationY(phase * direction, rotation);
        Cesium.Matrix4.fromRotationTranslation(rotation, Cesium.Cartesian3.ZERO, localMatrix);
        node.matrix = Cesium.Matrix4.multiply(originalMatrix, localMatrix, animatedMatrix);
      });
      propellersSpinning = true;
      lastPropellerPhase = phase;
      viewer.scene.requestRender();
    },
    destroy() {
      cancelled = true;
      removeReadyListener?.();
      removeReadyListener = null;
      revokeObjectUrl();
      if (!model || viewer.isDestroyed()) return;
      if (!model.isDestroyed()) viewer.scene.primitives.remove(model);
      model = null;
      viewer.scene.requestRender();
    },
  };
}
