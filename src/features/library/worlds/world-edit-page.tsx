import { useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogPortal,
  AlertDialogTitle,
} from "skytrack-ui/alert-dialog";
import { Button } from "skytrack-ui/button";
import {
  applyWorldEditorEdit,
  canRedoWorldEditor,
  canUndoWorldEditor,
  createWorldEditorHistory,
  normalizeWorldRevisionParams,
  redoWorldEditorEdit,
  undoWorldEditorEdit,
  type WorldGroundCandidate,
  type WorldVec3,
} from "@/domain/world-management";
import { inspectWorldGlbBuffer } from "../database/world-glb-inspector";
import { loadWorldGlbModel } from "../database/world-glb-asset-access";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";
import {
  appendWorldRevision,
  resolveWorldDetails,
  worldRevisionFor,
} from "../database/world-management-store";
import { WorldEditPanels, type EditStep } from "./world-edit-panels";
import { WorldEditorViewport } from "./world-editor-viewport";

const steps: { id: EditStep; label: string }[] = [
  { id: "ground", label: "1 Ground" },
  { id: "spawn", label: "2 Spawn" },
  { id: "scale", label: "3 Scale" },
  { id: "location", label: "4 Location" },
  { id: "preview", label: "5 Preview" },
];

export function WorldEditPage({
  world: input,
  persist,
  onNavigate,
  initialStep = "ground",
  revision,
  badSpawn = false,
}: {
  world: WorkspaceWorldRecord;
  persist: (world: WorkspaceWorldRecord) => boolean;
  onNavigate: (mode: "library" | "detail") => void;
  initialStep?: EditStep;
  revision?: number;
  badSpawn?: boolean;
}) {
  const world = resolveWorldDetails(input);
  const initial = useMemo(
    () =>
      normalizeWorldRevisionParams(
        worldRevisionFor(world, revision).params,
        world.metrics?.bboxM,
      ),
    [revision, world.id],
  );
  const [history, setHistory] = useState(() =>
    createWorldEditorHistory(initial),
  );
  const [scalePoints, setScalePoints] = useState<WorldVec3[]>([]);
  const [candidates, setCandidates] = useState<WorldGroundCandidate[]>([]);
  const [step, setStep] = useState<EditStep>(initialStep);
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState("");
  const params = history.present;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z")
        return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input,textarea,select,[contenteditable=true]"))
        return;
      event.preventDefault();
      setSaved(false);
      setHistory((current) =>
        event.shiftKey
          ? redoWorldEditorEdit(current)
          : undoWorldEditorEdit(current),
      );
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const change = (next: typeof params) => {
    setSaved(false);
    setHistory((current) => applyWorldEditorEdit(current, next));
  };

  const detectGround = async () => {
    setDetecting(true);
    setDetectError("");
    let found: WorldGroundCandidate[] = [];
    try {
      const blob = world.glbAssetId
        ? await loadWorldGlbModel(world.glbAssetId)
        : null;
      if (blob) {
        found = (
          await inspectWorldGlbBuffer(await blob.arrayBuffer(), blob.size)
        ).groundCandidates;
      }
    } catch {
      setDetectError(
        "Ground detection used the World bounds because the GLB could not be inspected.",
      );
    } finally {
      setDetecting(false);
    }
    if (!found.length) {
      const bbox = world.metrics?.bboxM ?? params.bboxM;
      found = [
        {
          id: "ground-bounds-bottom",
          label: "Bounding box floor",
          pointCount: world.metrics?.triangles ?? 0,
          quality: "partial",
          normalYUp: { x: 0, y: 1, z: 0 },
          offsetZ: -bbox.z / 2,
        },
        {
          id: "ground-central-plane",
          label: "Central horizontal plane",
          pointCount: Math.max(
            1,
            Math.floor((world.metrics?.triangles ?? 0) * 0.18),
          ),
          quality: "ambiguous",
          normalYUp: { x: 0, y: 1, z: 0 },
          offsetZ: 0,
        },
      ];
    }
    setCandidates(found);
    selectCandidate(found[0]);
  };

  const selectCandidate = (candidate: WorldGroundCandidate) => {
    const tilt =
      Math.atan2(-candidate.normalYUp.z, candidate.normalYUp.y) *
      (180 / Math.PI);
    change({
      ...params,
      groundOffsetZ: -candidate.offsetZ * params.scale,
      groundTiltDeg: tilt,
      selectedCandidateId: candidate.id,
    });
  };

  const commit = () => {
    const next = appendWorldRevision(
      world,
      params,
      `Edited ${step} parameters`,
      world.ownerName ?? "You",
    );
    if (persist(next)) {
      setSaved(true);
      setConfirm(false);
    }
  };

  const save = () => {
    if (!params.spawnHasCollision || badSpawn) {
      setConfirm(true);
      return;
    }
    commit();
  };

  return (
    <div className="flex flex-col gap-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" onClick={() => onNavigate("detail")}>
            ← World Detail
          </Button>
          <h1 className="h5 mt-2">{world.name}</h1>
          <p className="m-0 text-sm text-muted-foreground">
            {world.worldCode} · Revision {world.activeRevision ?? 1} ·{" "}
            {saved
              ? `Revision ${world.activeRevision ?? 1} saved`
              : history.past.length
                ? "Unsaved changes"
                : "Revision saved"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!canUndoWorldEditor(history)}
            onClick={() => {
              setSaved(false);
              setHistory(undoWorldEditorEdit(history));
            }}
          >
            Undo
          </Button>
          <Button
            variant="outline"
            disabled={!canRedoWorldEditor(history)}
            onClick={() => {
              setSaved(false);
              setHistory(redoWorldEditorEdit(history));
            }}
          >
            Redo
          </Button>
          <Button onClick={save}>Save</Button>
        </div>
      </header>
      <nav aria-label="World editing steps" className="flex flex-wrap gap-2">
        {steps.map((item) => (
          <Button
            key={item.id}
            variant={step === item.id ? "default" : "outline"}
            onClick={() => setStep(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </nav>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,.8fr)]">
        <WorldEditorViewport
          world={world}
          params={params}
          step={step}
          scalePoints={scalePoints}
          groundCandidates={candidates}
          onSpawn={(point, hit) =>
            change({
              ...params,
              spawnM: point,
              spawnHasCollision: badSpawn ? false : hit,
            })
          }
          onPickPoint={(point) =>
            setScalePoints((current) =>
              current.length >= 2 ? [point] : [...current, point],
            )
          }
        />
        <WorldEditPanels
          step={step}
          params={params}
          candidates={candidates}
          detecting={detecting}
          detectError={detectError}
          onChange={change}
          onStep={setStep}
          onDetect={() => void detectGround()}
          onSelectCandidate={selectCandidate}
          collision={params.spawnHasCollision && !badSpawn}
          scalePoints={scalePoints}
          onClearPoints={() => setScalePoints([])}
        />
      </div>
      {saved ? (
        <Alert>
          <AlertTitle>Revision {world.activeRevision ?? 1} saved</AlertTitle>
          <AlertDescription>
            World parameters are saved. The original file and World ID are
            unchanged.
          </AlertDescription>
        </Alert>
      ) : null}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Spawn point has no collision surface
              </AlertDialogTitle>
              <AlertDialogDescription>
                Save this revision with the current spawn point?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setConfirm(false);
                  setStep("spawn");
                }}
              >
                Move spawn
              </Button>
              <Button variant="destructive" onClick={commit}>
                Save anyway
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  );
}
