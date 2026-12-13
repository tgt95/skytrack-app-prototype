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
    const target = new THREE.Vector3(0, 0.08, 0);
    camera.position.set(0.24, 0.215, 0.38);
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
      polygonOffsetFactor: 2.5,
      polygonOffsetUnits: 5.0,
    });
    rig.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || node instanceof LineSegments2) return;
      const edgeGeometry = new THREE.EdgesGeometry(node.geometry, 14);
      const positions = edgeGeometry.attributes.position;
      if (!positions) {
        edgeGeometry.dispose();
        return;
      }
      const lineGeometry = new LineSegmentsGeometry();
      lineGeometry.setPositions(Array.from(positions.array));
      const lineMaterial = new LineMaterial({
        color: ink,
        linewidth: 0.65,
        worldUnits: false,
        transparent: true,
        opacity: 0.88,
        depthTest: true,
        depthWrite: false,
      });
      lineMaterials.push(lineMaterial);
      const lines = new LineSegments2(lineGeometry, lineMaterial);
      lines.renderOrder = 2;
      lines.frustumCulled = false;
      node.add(lines);
      node.material = occlusion;
      edgeGeometry.dispose();
    });

    const normalTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
    });
    normalTarget.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    const normalMaterial = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vViewNormal;
        void main() {
          vViewNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vViewNormal;
        void main() {
          vec3 n = normalize(vViewNormal);
          if (!gl_FrontFacing) n = -n;
          gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
        }`,
    });
    const contourMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uNormals: { value: normalTarget.texture },
        uDepth: { value: normalTarget.depthTexture },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uColor: { value: new THREE.Color(ink) },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
        uBoundRadius: { value: 0.12 },
        uDepthThresh: { value: 0.65 },
        uNormalThresh: { value: 0.38 },
        uStepPx: { value: 1.0 },
      },
      vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
      fragmentShader: `
        uniform sampler2D uNormals;
        uniform sampler2D uDepth;
        uniform vec2 uResolution;
        uniform vec3 uColor;
        uniform float uNear;
        uniform float uFar;
        uniform float uBoundRadius;
        uniform float uDepthThresh;
        uniform float uNormalThresh;
        uniform float uStepPx;
        varying vec2 vUv;

        float linearize(float fragZ) {
          float denom = (uFar - uNear) * fragZ - uFar;
          return abs(denom) > 1e-6 ? -(uNear * uFar) / denom : uFar;
        }

        void main() {
          vec4 c = texture2D(uNormals, vUv);
          if (c.a < 0.5) discard;

          vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
          float stepTexels = max(1.0, floor(uStepPx + 0.5));
          vec2 skyPx = vec2(stepTexels) * invRes;
          vec2 skyOffsets[4];
          skyOffsets[0] = vec2(skyPx.x, 0.0);
          skyOffsets[1] = vec2(-skyPx.x, 0.0);
          skyOffsets[2] = vec2(0.0, skyPx.y);
          skyOffsets[3] = vec2(0.0, -skyPx.y);
          for (int i = 0; i < 4; i++) {
            if (texture2D(uNormals, vUv + skyOffsets[i]).a < 0.5) {
              gl_FragColor = vec4(uColor, 0.86);
              return;
            }
          }

          vec2 seamPx = vec2(stepTexels) * invRes;
          float dC = linearize(texture2D(uDepth, vUv).r);
          vec3 nC = normalize(c.rgb * 2.0 - 1.0);
          float depthUnit = max(0.008, uBoundRadius * 0.05);

          vec2 seamOffsets[4];
          seamOffsets[0] = vec2(seamPx.x, 0.0);
          seamOffsets[1] = vec2(-seamPx.x, 0.0);
          seamOffsets[2] = vec2(0.0, seamPx.y);
          seamOffsets[3] = vec2(0.0, -seamPx.y);
          for (int i = 0; i < 4; i++) {
            vec2 stepUv = seamOffsets[i];
            vec2 nextUv = vUv + stepUv;
            vec2 prevUv = vUv - stepUv;
            vec4 nNext = texture2D(uNormals, nextUv);
            if (nNext.a < 0.5) {
              gl_FragColor = vec4(uColor, 0.86);
              return;
            }
            float dNext = linearize(texture2D(uDepth, nextUv).r);
            vec4 nPrev = texture2D(uNormals, prevUv);
            float dPrev = nPrev.a < 0.5 ? dC : linearize(texture2D(uDepth, prevUv).r);
            // Draw 1px contour on foreground side of true depth discontinuities (2nd-deriv ignores slanted planes).
            float curvatureJump = abs(dNext + dPrev - 2.0 * dC) / depthUnit;
            float depthStep = (dNext - dC) / depthUnit;
            vec3 nN = normalize(nNext.rgb * 2.0 - 1.0);
            float nDiff = 1.0 - max(-1.0, dot(nC, nN));
            if (
              (depthStep > uDepthThresh && curvatureJump > uDepthThresh * 0.55) ||
              ((i == 0 || i == 2) && nDiff > uNormalThresh)
            ) {
              gl_FragColor = vec4(uColor, 0.86);
              return;
            }
          }
          discard;
        }`,
    });
    const contourScene = new THREE.Scene();
    const contourCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const contourQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), contourMaterial);
    contourQuad.frustumCulled = false;
    contourScene.add(contourQuad);

    const refreshTheme = () => {
      ink = document.documentElement.classList.contains("dark") ? 0xf5f5f5 : 0x171717;
      lineMaterials.forEach((material) => material.color.setHex(ink));
      const colorUniform = contourMaterial.uniforms.uColor;
      if (colorUniform?.value instanceof THREE.Color) colorUniform.value.setHex(ink);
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
    const prevClearColor = new THREE.Color();
    const draw = () => {
      applyAngles(anglesRef.current);
      const backingW = renderer.domElement.width;
      const backingH = renderer.domElement.height;
      if (!backingW || !backingH) return;

      const resolutionUniform = contourMaterial.uniforms.uResolution;
      const stepUniform = contourMaterial.uniforms.uStepPx;
      if (resolutionUniform?.value instanceof THREE.Vector2) resolutionUniform.value.set(backingW, backingH);
      if (stepUniform) stepUniform.value = 1.0;

      const hiddenLines: THREE.Object3D[] = [];
      rig.root.traverse((node) => {
        if (node instanceof LineSegments2) {
          hiddenLines.push(node);
          node.visible = false;
        }
      });

      renderer.getClearColor(prevClearColor);
      const prevClearAlpha = renderer.getClearAlpha();
      scene.overrideMaterial = normalMaterial;
      renderer.setRenderTarget(normalTarget);
      renderer.setClearColor(0x8080ff, 0);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      renderer.setRenderTarget(null);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      hiddenLines.forEach((node) => {
        node.visible = true;
      });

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
      renderer.setRenderTarget(null);
      renderer.setSize(rect.width, rect.height, false);
      normalTarget.setSize(Math.max(1, renderer.domElement.width), Math.max(1, renderer.domElement.height));
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      lineMaterials.forEach((material) => material.resolution.set(rect.width, rect.height));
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
        if (node instanceof THREE.Mesh || node instanceof LineSegments2) node.geometry.dispose();
      });
      lineMaterials.forEach((material) => material.dispose());
      occlusion.dispose();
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
