import * as THREE from "three";
import { gimbalCameraDefinition } from "../../../../../../../prototypes/3d-object-studio/src/objects/gimbal-camera";

export function buildGimbalCameraBlueprintRig() {
  const resources: Array<{ dispose: () => void }> = [];
  const tracker = {
    g: <T extends THREE.BufferGeometry>(geometry: T) => {
      resources.push(geometry);
      return geometry;
    },
    m: <T extends THREE.Material>(material: T) => {
      resources.push(material);
      return material;
    },
    t: <T extends THREE.Texture>(texture: T) => {
      resources.push(texture);
      return texture;
    },
    dispose: () => resources.forEach((resource) => resource.dispose()),
  };
  const slots = new Map(
    gimbalCameraDefinition.materialSlots.map((slot) => [
      slot.id,
      tracker.m(
        new THREE.MeshStandardMaterial({
          color: slot.color,
          metalness: slot.metalness ?? 0,
          roughness: slot.roughness ?? 0.8,
          transparent: (slot.opacity ?? 1) < 1,
          opacity: slot.opacity ?? 1,
        }),
      ),
    ]),
  );
  const built = gimbalCameraDefinition.build({
    params: { rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
    tracker,
    mat: (slotId) => slots.get(slotId) ?? slots.values().next().value!,
    prng: () => () => 0.5,
  });
  const pivots: Record<string, THREE.Group> = {};
  built.root.traverse((node) => {
    if (node instanceof THREE.Group && node.name.endsWith("-pivot"))
      pivots[node.name] = node;
  });
  const yaw = pivots["yaw-pivot"];
  const roll = pivots["roll-pivot"];
  const pitch = pivots["pitch-pivot"];
  if (!yaw || !roll || !pitch) {
    tracker.dispose();
    throw new Error("Gimbal camera rig is missing a rotation pivot.");
  }
  return {
    root: built.root,
    pivots: { yaw, roll, pitch },
    dispose: () => {
      built.root.clear();
      tracker.dispose();
    },
  };
}
