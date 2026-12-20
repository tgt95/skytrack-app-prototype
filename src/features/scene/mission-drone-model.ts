import type { Cartesian3, Model, Viewer } from "cesium";

type CesiumNS = typeof import("cesium");
export type MissionDroneModelState = "loading" | "ready" | "error";

interface DronePose {
  position: Cartesian3;
  heading: number;
  show: boolean;
}

const PROP_SPIN_REVOLUTIONS_PER_SECOND = 25.1;
// The source GLB's rotDir extras alternate across adjacent motor positions; all shafts are local Y.
const PROPELLER_ROTATION_DIRECTIONS = [
  { name: "prop1", direction: 1 },
  { name: "prop2", direction: -1 },
  { name: "prop3", direction: 1 },
  { name: "prop4", direction: -1 },
] as const;

/** Load the local FPV quadrotor and keep its Cesium model matrix in sync with the mission pose. */
export function loadMissionDroneModel({
  viewer,
  Cesium,
  onState,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  onState: (state: MissionDroneModelState) => void;
}) {
  let cancelled = false;
  let model: Model | null = null;
  let removeReadyListener: (() => void) | null = null;
  let pose: DronePose | null = null;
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
  const url = new URL("../../assets/mission-fpv-drone.glb", import.meta.url).href;

  const applyPose = () => {
    if (!model?.ready || !pose || viewer.isDestroyed()) return;
    model.modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(
      pose.position,
      // The source front motor pair is local -Z. Cesium treats +Z as model forward,
      // so offset north-clockwise route yaw into the ENU frame by +PI/2.
      new Cesium.HeadingPitchRoll(pose.heading + Math.PI / 2, 0, 0),
      Cesium.Ellipsoid.WGS84,
    );
    model.show = pose.show;
    viewer.scene.requestRender();
  };

  onState("loading");
  void Cesium.Model.fromGltfAsync({
    url,
    modelMatrix: Cesium.Matrix4.clone(Cesium.Matrix4.IDENTITY),
    // Source GLB coordinates are centimeters; Mission Studio positions are meters.
    scale: 0.01,
    minimumPixelSize: 0,
    upAxis: Cesium.Axis.Y,
    forwardAxis: Cesium.Axis.Z,
    allowPicking: true,
    scene: viewer.scene,
    show: false,
  })
    .then((loaded) => {
      if (cancelled || viewer.isDestroyed()) {
        if (!loaded.isDestroyed()) loaded.destroy();
        return;
      }
      Object.assign(loaded, { _msSurfaceRole: "drone" });
      const activeModel = viewer.scene.primitives.add(loaded);
      model = activeModel;
      const ready = () => {
        removeReadyListener?.();
        removeReadyListener = null;
        if (cancelled || !activeModel.ready || viewer.isDestroyed()) return;
        propellerNodes = PROPELLER_ROTATION_DIRECTIONS.map(({ name, direction }) => {
          const node = activeModel.getNode(name);
          const originalMatrix = Cesium.Matrix4.clone(node.originalMatrix);
          return {
            node,
            originalMatrix,
            rotation: new Cesium.Matrix3(),
            localMatrix: new Cesium.Matrix4(),
            animatedMatrix: Cesium.Matrix4.clone(originalMatrix),
            direction,
          };
        });
        applyPose();
        onState("ready");
      };
      if (activeModel.ready) ready();
      else removeReadyListener = activeModel.readyEvent.addEventListener(ready);
    })
    .catch(() => {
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
      if (!model || viewer.isDestroyed()) return;
      viewer.scene.primitives.remove(model);
      model = null;
      viewer.scene.requestRender();
    },
  };
}
