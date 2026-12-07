import { useEffect, useRef } from "react";
import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import type { GimbalAngles } from "@/domain/mission-model";
import { buildGimbalCameraBlueprintRig } from "./gimbal-camera-rig";

export function GimbalBlueprintCanvas({ angles }: { angles: GimbalAngles }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<() => void>(() => {});
  const anglesRef = useRef(angles);
  anglesRef.current = angles;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 3);
    const target = new THREE.Vector3(0, 0.102, 0);
    camera.position.set(0.28, 0.282, 0.45);
    camera.lookAt(target);
    const rig = buildGimbalCameraBlueprintRig();
    scene.add(rig.root);

    let ink = 0xf5f5f5;
    const lineMaterials: LineMaterial[] = [];
    const occlusion = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 2.5,
    });
    const glassOcclusion = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    const isGlassPart = (node: THREE.Object3D) => {
      let parent: THREE.Object3D | null = node;
      while (parent) {
        if (parent.name === "optical-lenses") return true;
        parent = parent.parent;
      }
      return false;
    };
    rig.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || node instanceof LineSegments2)
        return;
      const edgeGeometry = new THREE.EdgesGeometry(node.geometry, 22);
      const lineGeometry = new LineSegmentsGeometry();
      lineGeometry.setPositions(
        Array.from(edgeGeometry.attributes.position.array as ArrayLike<number>),
      );
      const lineMaterial = new LineMaterial({
        color: ink,
        linewidth: 0.35,
        worldUnits: false,
        transparent: true,
        opacity: 0.94,
        depthTest: true,
        depthWrite: false,
      });
      lineMaterials.push(lineMaterial);
      const lines = new LineSegments2(lineGeometry, lineMaterial);
      lines.renderOrder = 2;
      node.add(lines);
      node.material = isGlassPart(node) ? glassOcclusion : occlusion;
      edgeGeometry.dispose();
    });

    const normalTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    });
    normalTarget.depthTexture = new THREE.DepthTexture(
      1,
      1,
      THREE.UnsignedIntType,
    );
    const normalMaterial = new THREE.MeshNormalMaterial({
      side: THREE.FrontSide,
    });
    const contourMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uNormals: { value: normalTarget.texture },
        uDepth: { value: normalTarget.depthTexture },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uColor: { value: new THREE.Color(ink) },
        uDepthThresh: { value: 0.0015 },
        uNormalThresh: { value: 0.2 },
      },
      vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
      fragmentShader: `
        uniform sampler2D uNormals; uniform sampler2D uDepth; uniform vec2 uTexel;
        uniform vec3 uColor; uniform float uDepthThresh; uniform float uNormalThresh; varying vec2 vUv;
        void main(){
          float d=texture2D(uDepth,vUv).r; vec3 n=texture2D(uNormals,vUv).rgb;
          vec2 o=uTexel*0.5; float edge=0.0;
          for(int i=0;i<4;i++){
            vec2 uv=vUv+(i==0?vec2(o.x,0.0):i==1?vec2(-o.x,0.0):i==2?vec2(0.0,o.y):vec2(0.0,-o.y));
            float nd=texture2D(uDepth,uv).r; vec3 nn=texture2D(uNormals,uv).rgb;
            edge=max(edge,step(uDepthThresh,abs(d-nd)));
            edge=max(edge,step(uNormalThresh,length(n-nn))*(1.0-step(0.9999,d))*(1.0-step(0.9999,nd)));
          }
          if(edge<0.5) discard; gl_FragColor=vec4(uColor,0.62);
        }`,
    });
    const contourScene = new THREE.Scene();
    const contourCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const contourQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      contourMaterial,
    );
    contourScene.add(contourQuad);

    const refreshTheme = () => {
      ink = document.documentElement.classList.contains("dark")
        ? 0xf5f5f5
        : 0x171717;
      lineMaterials.forEach((material) => material.color.setHex(ink));
      contourMaterial.uniforms.uColor.value.setHex(ink);
      drawRef.current();
    };
    const themeObserver = new MutationObserver(refreshTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const applyAngles = (value: GimbalAngles) => {
      // Negative yaw turns toward -X (camera-right) so positive Yaw matches clockwise ENU pan.
      rig.pivots.yaw.rotation.y = -THREE.MathUtils.degToRad(value.yaw);
      rig.pivots.roll.rotation.z = THREE.MathUtils.degToRad(value.roll);
      rig.pivots.pitch.rotation.x = -THREE.MathUtils.degToRad(value.pitch);
    };
    const draw = () => {
      applyAngles(anglesRef.current);
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      renderer.setRenderTarget(normalTarget);
      renderer.setSize(rect.width, rect.height, false);
      normalTarget.setSize(
        renderer.domElement.width,
        renderer.domElement.height,
      );
      contourMaterial.uniforms.uTexel.value.set(
        1 / renderer.domElement.width,
        1 / renderer.domElement.height,
      );
      scene.overrideMaterial = normalMaterial;
      const hiddenLines: THREE.Object3D[] = [];
      rig.root.traverse((node) => {
        if (node instanceof LineSegments2) {
          hiddenLines.push(node);
          node.visible = false;
        }
      });
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
      hiddenLines.forEach((node) => (node.visible = true));
      scene.overrideMaterial = null;

      renderer.setRenderTarget(null);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.render(contourScene, contourCamera);
      renderer.autoClear = true;
    };
    drawRef.current = draw;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      lineMaterials.forEach((material) =>
        material.resolution.set(
          renderer.domElement.width,
          renderer.domElement.height,
        ),
      );
      draw();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    refreshTheme();
    resize();

    return () => {
      resizeObserver.disconnect();
      themeObserver.disconnect();
      rig.root.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof LineSegments2)
          node.geometry.dispose();
      });
      lineMaterials.forEach((material) => material.dispose());
      occlusion.dispose();
      glassOcclusion.dispose();
      normalMaterial.dispose();
      normalTarget.dispose();
      contourMaterial.dispose();
      contourQuad.geometry.dispose();
      renderer.dispose();
      rig.dispose();
      drawRef.current = () => {};
    };
  }, []);

  useEffect(() => {
    drawRef.current();
  }, [angles]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="3D gimbal camera preview"
      data-testid="ms-gimbal-blueprint"
      className="block h-full min-h-40 w-full"
    />
  );
}
