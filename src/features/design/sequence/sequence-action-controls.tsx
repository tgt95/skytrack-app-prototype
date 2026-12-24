import { stopTurnDuration, STOP_TURN_MIN_S, STOP_TURN_MAX_S } from "@/domain/mission-action-time";
import { CompactAxisField } from "@/features/design/controls/compact-axis-field";
/* Sequence action affordances and rows. Waypoint ordering lives in the
   parent route/Design owner; this file only renders and raises callbacks. */

import {
  CaretDownIcon,
  CaretUpIcon,
  CameraIcon,
  DotsSixVerticalIcon,
  PlusIcon,
  ScanIcon,
  SparkleIcon,
  TrashIcon,
  VideoCameraIcon,
  VideoCameraSlashIcon,
} from "@phosphor-icons/react";
import { useState, type DragEvent } from "react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
} from "skytrack-ui/menu";
import type { GimbalAngles } from "@/domain/mission-model";
import { GimbalAngleCard } from "@/features/design/components/gimbal/gimbal-angle-card";
import { DroneStopIcon, GimbalIcon } from "@/ui/components/custom-icons";
import {
  Tooltip,
  TooltipArrow,
  TooltipPopup,
  TooltipPortal,
  TooltipPositioner,
  TooltipProvider,
  TooltipTrigger,
} from "skytrack-ui/tooltip";
import type { CameraActionKind } from "@/domain/mission-model";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import {
  hasSequenceDrag,
  readSequenceDragItem,
  SEQUENCE_ROW_LEADING_BADGE_CLASS,
  SEQUENCE_ROW_LEADING_SLOT_CLASS,
  SEQUENCE_LIST_ITEM_BASE_CLASS,
  SEQUENCE_LIST_ITEM_CLASS,
  sequenceDropPosition,
  writeSequenceDragItem,
  type SequenceDropPosition,
} from "./sequence-drag";

export const ACTION_OPTIONS: { value: CameraActionKind; label: string }[] = [
  { value: "stop-turn", label: "Stop & Turn" },
  { value: "photo", label: "Photo capture" },
  { value: "video-start", label: "Camera Start recording" },
  { value: "video-stop", label: "Camera Stop recording" },
  { value: "lidar-scan", label: "LiDAR scan" },
  { value: "gimbal-angle", label: "Gimbal angle" },
];

// In action surfaces these status tokens identify categories, not execution state.
const ACTION_BADGE_STATUS: Record<CameraActionKind, "info" | "warning" | "success"> = {
  "stop-turn": "success",
  photo: "info",
  "video-start": "info",
  "video-stop": "info",
  "lidar-scan": "info",
  "gimbal-angle": "warning",
};

export function CameraActionIcon({
  kind,
  className = "size-4 [vertical-align:-2px]",
}: {
  kind: CameraActionKind;
  className?: string;
}) {
  switch (kind) {
    case "stop-turn":
      return <DroneStopIcon weight="regular" aria-hidden="true" className={className} />;
    case "video-start":
      return <VideoCameraIcon weight="fill" aria-hidden="true" className={className} />;
    case "video-stop":
      return <VideoCameraSlashIcon weight="fill" aria-hidden="true" className={className} />;
    case "lidar-scan":
      return <ScanIcon weight="fill" aria-hidden="true" className={className} />;
    case "gimbal-angle":
      return <GimbalIcon weight="fill" aria-hidden="true" className={className} />;
    case "photo":
      return <CameraIcon weight="fill" aria-hidden="true" className={className} />;
  }
}

export function ActionMenuItems({
  onSelectAction,
  onSelectAIWorkflow,
}: {
  onSelectAction: (kind: CameraActionKind) => void;
  onSelectAIWorkflow?: () => void;
}) {
  return (
    <>
      {[
        { label: "Flight & navigation", status: "success" },
        { label: "Sensing & data", status: "info" },
        { label: "Payload operation", status: "warning" },
      ].map((group) => (
        <MenuGroup className="not-first:mt-2" key={group.status}>
          <MenuGroupLabel>{group.label}</MenuGroupLabel>
          {ACTION_OPTIONS.filter((option) => ACTION_BADGE_STATUS[option.value] === group.status).map((option) => (
            <MenuItem key={option.value} onClick={() => onSelectAction(option.value)}>
              <Badge
                data-testid="ms-action-tag-mini"
                count={<CameraActionIcon kind={option.value} />}
                status={ACTION_BADGE_STATUS[option.value]}
                variant="subtle"
              />
              <span>{option.label}</span>
            </MenuItem>
          ))}
        </MenuGroup>
      ))}
      {onSelectAIWorkflow ? (
        <MenuGroup className="not-first:mt-2">
          <MenuGroupLabel>Mission logic & automation</MenuGroupLabel>
          <MenuItem onClick={onSelectAIWorkflow}>
            <Badge
              count={<SparkleIcon weight="fill" aria-hidden="true" className="size-4" />}
              status="processing"
              variant="subtle"
            />
            <span>AI Workflow</span>
          </MenuItem>
        </MenuGroup>
      ) : null}
    </>
  );
}

export function ActionInsertAffordance(props: {
  wpId: string;
  actionIndex: number;
  wpSeq: number;
  onInsertAction: (wpId: string, actionIndex: number, kind: CameraActionKind) => void;
  onInsertAIWorkflow?: (wpId: string, actionIndex: number) => void;
}) {
  const { wpId, actionIndex, wpSeq, onInsertAction, onInsertAIWorkflow } = props;
  return (
    <li
      className={`group/insert-action-zone ${SEQUENCE_LIST_ITEM_BASE_CLASS} relative h-0 py-1.75 px-0 -my-1.75 mx-0 flex items-center justify-start z-2 [list-style:none] overflow-visible`}
      data-testid={`ms-insert-action-${wpId}-${actionIndex}`}
    >
      <div
        className="absolute top-[50%] left-0 right-0 h-0.5 transform-[translateY(-50%)] bg-(--primary) opacity-[0] pointer-events-none [transition:opacity_120ms_ease] group-hover/insert-action-zone:opacity-[0.75] group-focus-within/insert-action-zone:opacity-[0.75]"
        aria-hidden="true"
        data-testid="ms-insert-action-line"
      />
      <Menu>
        <SkyTooltip>
          <MenuTrigger
            className="absolute top-0 left-3 z-3 w-4 h-4 p-0 transform-[translate(0,-25%)] rounded-(--radius) bg-card text-(--primary) border-[1.5px] border-(--primary) inline-flex items-center justify-center opacity-[0] cursor-pointer [transition:opacity_120ms_ease,transform_120ms_ease] group-hover/insert-action-zone:opacity-[1] group-hover/insert-action-zone:transform-[scale(1.08)] group-focus-within/insert-action-zone:opacity-[1] group-focus-within/insert-action-zone:transform-[scale(1.08)]"
            aria-label={`Insert drone action at waypoint ${wpSeq} position ${actionIndex + 1}`}
          >
            <PlusIcon aria-hidden="true" className="w-3 h-3" />
          </MenuTrigger>
        </SkyTooltip>
        <MenuPortal>
          <MenuPositioner side="bottom" align="center" sideOffset={4}>
            <MenuPopup className="min-w-64">
              {[
                { label: "Flight & navigation", status: "success" },
                { label: "Sensing & data", status: "info" },
                { label: "Payload operation", status: "warning" },
              ].map((group) => (
                <MenuGroup className="not-first:mt-2" key={group.status}>
                  <MenuGroupLabel>{group.label}</MenuGroupLabel>
                  {ACTION_OPTIONS.filter((option) => ACTION_BADGE_STATUS[option.value] === group.status).map(
                    (option) => (
                      <MenuItem key={option.value} onClick={() => onInsertAction(wpId, actionIndex, option.value)}>
                        <Badge
                          data-testid="ms-action-tag-mini"
                          count={<CameraActionIcon kind={option.value} />}
                          status={ACTION_BADGE_STATUS[option.value]}
                          variant="subtle"
                        />
                        <span>{option.label}</span>
                      </MenuItem>
                    ),
                  )}
                </MenuGroup>
              ))}
              {onInsertAIWorkflow ? (
                <MenuGroup className="not-first:mt-2">
                  <MenuGroupLabel>Mission logic & automation</MenuGroupLabel>
                  <MenuItem onClick={() => onInsertAIWorkflow(wpId, actionIndex)}>
                    <Badge
                      count={<SparkleIcon weight="fill" aria-hidden="true" className="size-4" />}
                      status="processing"
                      variant="subtle"
                    />
                    <span>AI Workflow</span>
                  </MenuItem>
                </MenuGroup>
              ) : null}
            </MenuPopup>
          </MenuPositioner>
        </MenuPortal>
      </Menu>
    </li>
  );
}

export function SequenceActionBadge({ kind }: { kind: CameraActionKind }) {
  const description = {
    "stop-turn": "Stops at this waypoint before following actions, then turns toward the next waypoint.",
    photo: "Captures a photo.",
    "video-start": "Starts camera recording.",
    "video-stop": "Stops camera recording.",
    "lidar-scan": "Scans the area with LiDAR.",
    "gimbal-angle": "Sets the gimbal roll, pitch, and yaw angles.",
  }[kind];

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger render={<span className={`${SEQUENCE_ROW_LEADING_SLOT_CLASS} inline-flex`} tabIndex={0} />}>
          <Badge
            className={SEQUENCE_ROW_LEADING_BADGE_CLASS}
            count={<CameraActionIcon kind={kind} />}
            status={ACTION_BADGE_STATUS[kind]}
            variant="subtle"
          />
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipPositioner side="left" sideOffset={8}>
            <TooltipPopup>
              <TooltipArrow />
              {description}
            </TooltipPopup>
          </TooltipPositioner>
        </TooltipPortal>
      </Tooltip>
    </TooltipProvider>
  );
}

function StopTurnTimeField({
  value,
  label,
  onCommit,
}: {
  value: number;
  label: string;
  onCommit: (seconds: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);
  if (syncedValue !== value) {
    setSyncedValue(value);
    setDraft(value);
  }
  return (
    <div
      className="ml-auto flex items-center gap-1"
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        const seconds = stopTurnDuration(draft);
        if (seconds !== value) onCommit(seconds);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.target.blur();
      }}
    >
      <span className="shrink-0 text-xs text-muted-foreground">Duration</span>
      <CompactAxisField
        label={label}
        short=""
        suffix="s"
        underlineOnHover
        value={draft}
        min={STOP_TURN_MIN_S}
        max={STOP_TURN_MAX_S}
        step={0.1}
        inputWidth="content"
        inputClassName="h-5 rounded-(--radius) bg-transparent"
        onChange={setDraft}
      />
    </div>
  );
}

export function SequenceActionRow(props: {
  action: {
    id: string;
    kind: CameraActionKind;
    label: string;
    durationS?: number;
    gimbalPitchDeg?: number;
    gimbalRollDeg?: number;
    gimbalYawDeg?: number;
  };
  wpId: string;
  wpSeq: number;
  sequenceId: string;
  index: number;
  isLastSequenceRow: boolean;
  onMoveAction: (
    fromWpId: string,
    actionId: string,
    toWpId: string,
    toActionId?: string,
    position?: SequenceDropPosition,
  ) => void;
  onReorderWaypoint: (id: string, toIndex: number) => void;
  onChangeDuration: (durationS: number) => void;
  onDeleteAction: (wpId: string, actionId: string) => void;
  onFocusWaypoint?: (wpId: string, actionId: string) => void;
  onPreviewGimbalAngles: (wpId: string, actionId: string, angles: GimbalAngles) => void;
  onCommitGimbalAngles: (wpId: string, actionId: string, angles: GimbalAngles) => void;
}) {
  const {
    action,
    wpId,
    wpSeq,
    sequenceId,
    index,
    isLastSequenceRow,
    onMoveAction,
    onReorderWaypoint,
    onDeleteAction,
    onChangeDuration,
    onFocusWaypoint,
    onPreviewGimbalAngles,
    onCommitGimbalAngles,
  } = props;
  const [dropPosition, setDropPosition] = useState<SequenceDropPosition | null>(null);
  const [dragging, setDragging] = useState(false);
  const [gimbalCollapsed, setGimbalCollapsed] = useState(true);

  const startActionDrag = (event: DragEvent<HTMLElement>) => {
    event.stopPropagation();
    writeSequenceDragItem(event, { kind: "action", id: action.id, waypointId: wpId, routeId: sequenceId });
    setDragging(true);
  };
  const endActionDrag = () => {
    setDragging(false);
    setDropPosition(null);
  };

  const handleDrop = (event: DragEvent<HTMLLIElement>) => {
    event.preventDefault();
    setDropPosition(null);
    const item = readSequenceDragItem(event);
    if (!item || item.routeId !== sequenceId) return;
    const position = sequenceDropPosition(event);
    if (item.kind === "waypoint") {
      onReorderWaypoint(item.id, index + (position === "after" ? 1 : 0));
    } else if (item.kind === "action") {
      onMoveAction(item.waypointId, item.id, wpId, action.id, position);
    }
  };

  return (
    <li
      className={[
        `${SEQUENCE_LIST_ITEM_CLASS} flex flex-wrap items-center gap-2 bg-card text-xs [list-style:none] border-b border-border`,
        dragging ? "border-(--primary) border-dashed" : "",
        dropPosition === "before" ? "[box-shadow:inset_0_0.125rem_0_var(--primary)]" : "",
        dropPosition === "after" ? "[box-shadow:inset_0_-0.125rem_0_var(--primary)]" : "",
        isLastSequenceRow ? "border-b-0" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid={`ms-action-row-${action.id}`}
      onDragOver={(event) => {
        if (!hasSequenceDrag(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropPosition(sequenceDropPosition(event));
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropPosition(null);
      }}
      onDrop={handleDrop}
    >
      <SkyTooltip>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className={`flex-[0_0_auto] self-center inline-flex items-center justify-center w-5.5 h-8.5 text-sm border border-transparent rounded-(--radius) bg-transparent text-muted-foreground cursor-grab touch-none hover:bg-(--accent) hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1${
            dragging ? " text-(--primary) cursor-grabbing" : ""
          }`}
          draggable
          aria-label={`Drag to reorder ${action.label} at waypoint ${wpSeq}`}
          data-testid={`ms-action-handle-${action.id}`}
          onDragStart={startActionDrag}
          onDragEnd={endActionDrag}
        >
          <DotsSixVerticalIcon aria-hidden="true" />
        </Button>
      </SkyTooltip>
      <SequenceActionBadge kind={action.kind} />
      <span
        className="flex-[1_1_auto] text-foreground font-medium cursor-grab select-none"
        draggable
        onDragStart={startActionDrag}
        onDragEnd={endActionDrag}
      >
        {action.label}
      </span>
      {action.kind === "stop-turn" ? (
        <StopTurnTimeField
          label={`Stop & Turn action time at waypoint ${wpSeq} (s)`}
          value={stopTurnDuration(action.durationS)}
          onCommit={onChangeDuration}
        />
      ) : null}
      {action.kind === "gimbal-angle" ? (
        <>
          <div className="ml-auto flex items-center gap-1">
            <SkyTooltip>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-expanded={!gimbalCollapsed}
                aria-label={`${gimbalCollapsed ? "Expand" : "Collapse"} Gimbal angle at waypoint ${wpSeq}`}
                onClick={() => {
                  if (gimbalCollapsed) onFocusWaypoint?.(wpId, action.id);
                  setGimbalCollapsed((collapsed) => !collapsed);
                }}
              >
                {gimbalCollapsed ? <CaretDownIcon aria-hidden="true" /> : <CaretUpIcon aria-hidden="true" />}
              </Button>
            </SkyTooltip>
            <SkyTooltip>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove ${action.label} from waypoint ${wpSeq}`}
                onClick={() => onDeleteAction(wpId, action.id)}
              >
                <TrashIcon aria-hidden="true" />
              </Button>
            </SkyTooltip>
          </div>
          <div className={`basis-full min-w-0 ${gimbalCollapsed ? "hidden" : ""}`}>
            <GimbalAngleCard
              angles={{
                roll: action.gimbalRollDeg ?? 0,
                pitch: action.gimbalPitchDeg ?? 0,
                yaw: action.gimbalYawDeg ?? 0,
              }}
              onFocus={() => onFocusWaypoint?.(wpId, action.id)}
              onPreview={(angles) => onPreviewGimbalAngles(wpId, action.id, angles)}
              onCommit={(angles) => onCommitGimbalAngles(wpId, action.id, angles)}
            />
          </div>
        </>
      ) : null}
      {action.kind !== "gimbal-angle" ? (
        <SkyTooltip>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Remove ${action.label} from waypoint ${wpSeq}`}
            onClick={() => onDeleteAction(wpId, action.id)}
          >
            <TrashIcon aria-hidden="true" />
          </Button>
        </SkyTooltip>
      ) : null}
    </li>
  );
}
