import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export const FPVBUILDER_PREVIEW_GROUND_Y = -0.22;

export function createFpvBuilderPreviewEnvironment(
  renderer: THREE.WebGLRenderer,
) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  room.dispose();
  return environment;
}

export function applyFpvBuilderEnvironment(
  root: THREE.Object3D,
  environment: THREE.Texture,
) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      material.envMap = environment;
      material.envMapIntensity = 1.15;
      material.needsUpdate = true;
    });
  });
}
