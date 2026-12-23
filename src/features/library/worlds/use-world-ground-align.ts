import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import {
  computePresetAxisRotation,
  computeSinglePointHeightAlignment,
  computeThreePointGroundAlignment,
  computeTwoPointVerticalAlignment,
  validateGroundPlanePoints,
  type GroundAlignMode,
} from "@/domain/world-ground-align";
import { computeWorldBoundingCenter } from "./world-editor-viewport-ground-overlay";

export function useWorldGroundAlign({
  params,
  step,
  worldId,
  glbAssetId,
  readOnly,
  onCommitParams,
}: {
  params: WorldRevisionParams;
  step: string;
  worldId: string;
  glbAssetId?: string;
  readOnly: boolean;
  onCommitParams: (next: WorldRevisionParams) => void;
}) {
  const [active, setActive] = useState(false),
    [mode, setMode] = useState<GroundAlignMode>("plane"),
    [points, setPoints] = useState<WorldVec3[]>([]),
    [targetIndex, setTargetIndex] = useState<0 | 1 | 2>(0);
  const [flip, setFlip] = useState(false),
    [alignXAxis, setAlignXAxis] = useState(false),
    [anchorToOrigin, setAnchorToOrigin] = useState(false),
    [cameraWorldPos, setCameraWorldPos] = useState<WorldVec3>({ x: 0, y: 0, z: 0 }),
    [showGroundIntersection, setShowGroundIntersection] = useState(true),
    [hideBasemap, setHideBasemap] = useState(false);
  const loadedModelRef: MutableRefObject<THREE.Object3D | null> = useRef(null),
    pivotWorldRef: MutableRefObject<WorldVec3> = useRef({ x: 0, y: 0, z: 0 });
  const maxPoints = mode === "plane" ? 3 : mode === "vertical" ? 2 : 1;
  const validationReason = useMemo(
    () =>
      mode === "plane" && points.length === 3
        ? validateGroundPlanePoints(points as [WorldVec3, WorldVec3, WorldVec3], params).reason
        : undefined,
    [mode, points, params],
  );
  const preview = useMemo(() => {
    if (points.length < maxPoints) return null;
    if (mode === "height") return computeSinglePointHeightAlignment(points[0]!, params, { anchorToOrigin });
    if (mode === "vertical")
      return computeTwoPointVerticalAlignment(points as [WorldVec3, WorldVec3], params, { flip, anchorToOrigin });
    return computeThreePointGroundAlignment(points as [WorldVec3, WorldVec3, WorldVec3], params, {
      cameraWorldPos,
      flip,
      alignXAxis,
      anchorToOrigin,
    });
  }, [points, maxPoints, mode, params, anchorToOrigin, flip, alignXAxis, cameraWorldPos]);
  const onPickGroundPoint = (pointLocal: WorldVec3, cameraPos: WorldVec3) => {
    setCameraWorldPos(cameraPos);
    setPoints((prev) => {
      const next = prev.slice(0, targetIndex);
      next[targetIndex] = pointLocal;
      return next.slice(0, maxPoints);
    });
    setTargetIndex(Math.min(targetIndex + 1, maxPoints - 1) as 0 | 1 | 2);
  };
  const onDragGroundPoint = (index: number, pointLocal: WorldVec3) =>
    setPoints((prev) => prev.map((p, i) => (i === index ? pointLocal : p)));
  const onApplyGroundAlign = () => {
    if (!preview) return;
    onCommitParams({ ...params, ...preview.patch });
    setPoints([]);
    setTargetIndex(0);
    setActive(false);
  };
  const onQuickAxisRotate = (axis: "x" | "y" | "z", deg: number) => {
    const pivot = loadedModelRef.current ? computeWorldBoundingCenter(loadedModelRef.current) : { x: 0, y: 0, z: 0 };
    onCommitParams({
      ...params,
      ...computePresetAxisRotation(params, axis, deg, { x: pivot.x, y: pivot.y, z: pivot.z }),
    });
  };
  const onModelLoaded = (loaded: THREE.Object3D | null) => {
    loadedModelRef.current = loaded;
  };
  const onGroundAlignModeChange = (nextMode: GroundAlignMode) => {
    setMode(nextMode);
    setPoints([]);
    setTargetIndex(0);
    setFlip(false);
    setActive(false);
  };
  const onGroundAlignRepick = (idx: 0 | 1 | 2) => {
    setTargetIndex(idx);
    setActive(true);
  };
  const onGroundAlignToggle = (nextActive: boolean) => {
    setActive(nextActive && !readOnly);
    if (!nextActive) {
      setPoints([]);
      setTargetIndex(0);
    }
  };
  useEffect(() => {
    if (step !== "ground") {
      setActive(false);
      setPoints([]);
    }
  }, [step]);
  useEffect(() => {
    setActive(false);
    setPoints([]);
    setTargetIndex(0);
  }, [worldId, glbAssetId]);
  useEffect(() => {
    if (!active || step !== "ground") return;
    const key = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      if (el?.matches("input,textarea,select,[contenteditable=true]")) return;
      if (event.key === "Escape") {
        setActive(false);
      } else if (event.key === "Backspace") setPoints((v) => v.slice(0, -1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, step]);
  return {
    inspectorGroundProps: {
      groundAlign: {
        active,
        mode,
        points,
        targetIndex,
        flip,
        alignXAxis,
        anchorToOrigin,
        preview,
        validationReason,
      },
      onGroundAlignToggle,
      onGroundAlignModeChange,
      onGroundAlignRepick,
      onGroundAlignFlipChange: setFlip,
      onGroundAlignXAxisChange: setAlignXAxis,
      onGroundAlignOriginChange: setAnchorToOrigin,
      onGroundAlignApply: onApplyGroundAlign,
      onGroundAlignResetPoints: () => {
        setPoints([]);
        setTargetIndex(0);
      },
      onQuickAxisRotate,
    },
    viewportGroundProps: {
      groundAlignActive: active,
      groundAlignMode: mode,
      groundAlignPoints: points,
      groundAlignFlip: flip,
      showGroundIntersection,
      hideBasemap,
      onShowGroundIntersectionChange: setShowGroundIntersection,
      onHideBasemapChange: setHideBasemap,
      onPickGroundPoint,
      onDragGroundPoint,
      onLoadedModelChange: onModelLoaded,
    },
    active,
    setActive,
    mode,
    setMode,
    points,
    setPoints,
    targetIndex,
    setTargetIndex,
    flip,
    setFlip,
    alignXAxis,
    setAlignXAxis,
    anchorToOrigin,
    setAnchorToOrigin,
    showGroundIntersection,
    setShowGroundIntersection,
    hideBasemap,
    setHideBasemap,
    loadedModelRef,
    pivotWorldRef,
    preview,
    validationReason,
    onPickGroundPoint,
    onDragGroundPoint,
    onApplyGroundAlign,
    onQuickAxisRotate,
  };
}
