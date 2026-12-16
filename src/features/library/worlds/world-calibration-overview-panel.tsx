import { Button } from "skytrack-ui/button";
import { Badge } from "skytrack-ui/badge";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { formatPoint, InfoRow, InspectorGroup } from "./world-calibration-inspector-controls";
import { formatWorldBytes } from "@/shared/file-size";
import { formatLocalDate } from "@/shared/date-time";

export function WorldCalibrationOverviewPanel({
  world,
  params,
  missions,
  revisions,
  onCopyPath,
  onOpenRevision,
}: WorldCalibrationInspectorProps) {
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const scaled = {
    x: params.bboxM.x * params.scale,
    y: params.bboxM.y * params.scale,
    z: params.bboxM.z * params.scale,
  };
  const sourcePath = `~/SkyTrack/worlds/${world.worldCode ?? world.id}/original/${world.glbFileName ?? "world.glb"}`;
  return (
    <div className="flex flex-col gap-6">
      <InspectorGroup title="General">
        <dl className="m-0 flex flex-col gap-2 text-sm">
          <InfoRow label="Source" value={world.glbFileName ?? world.reconstructionJob?.fileName ?? "World asset"} />
          <InfoRow label="Size" value={formatWorldBytes(world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0)} />
          <InfoRow label="Weight" value={world.weight ?? "light"} />
          <InfoRow label="Created" value={formatLocalDate(world.createdAt ?? 0)} />
          <InfoRow label="Owner" value={world.ownerName ?? "You"} />
          <InfoRow label="Status" value={world.status} />
          <InfoRow label="Proceed type" value={world.sourceType === "none" ? "Import" : world.sourceType} />
        </dl>
        <div className="mt-3 flex min-w-0 items-center gap-2">
          <code className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{sourcePath}</code>
          <Button size="sm" variant="outline" onClick={onCopyPath}>
            Copy
          </Button>
        </div>
      </InspectorGroup>
      <InspectorGroup title="Location summary">
        <dl className="m-0 flex flex-col gap-2 text-sm">
          <InfoRow
            label="Origin"
            value={params.geo ? `${geo.lat.toFixed(6)}, ${geo.lon.toFixed(6)} · ${geo.altM.toFixed(1)} m` : "Not set"}
          />
          <InfoRow label="North" value={`${geo.northDeg.toFixed(1)}°`} />
          <InfoRow
            label="Scale"
            value={`${params.scale.toFixed(4)}× · ${scaled.x.toFixed(1)} × ${scaled.y.toFixed(1)} × ${scaled.z.toFixed(1)} m`}
          />
          <InfoRow label="Spawn" value={formatPoint(params.spawnM)} />
        </dl>
      </InspectorGroup>
      <InspectorGroup title="Used in missions">
        {missions.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
            {missions.map((mission) => (
              <li key={mission.id} className="flex flex-col gap-0.5 border-b border-border pb-2 last:border-0">
                <span>{mission.name}</span>
                <span className="text-xs text-muted-foreground">Project: {mission.project}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-sm text-muted-foreground">No missions use this World yet.</p>
        )}
      </InspectorGroup>
      <InspectorGroup title="Revision history">
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
          {[...revisions]
            .sort((a, b) => b.revision - a.revision)
            .slice(0, 4)
            .map((revision) => (
              <li
                key={revision.revision}
                className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0"
              >
                <span>
                  Revision {revision.revision}
                  <span className="block text-xs text-muted-foreground">{revision.summary}</span>
                </span>
                <Button size="sm" variant="outline" onClick={() => onOpenRevision(revision.revision)}>
                  Open
                </Button>
              </li>
            ))}
        </ul>
      </InspectorGroup>
    </div>
  );
}

export function OverviewRevisionBadge({ revision }: { revision: number }) {
  return <Badge className="rounded-(--radius)" count={`REV ${revision}`} variant="subtle" size="sm" />;
}
