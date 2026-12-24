import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { useAreaVisualVersion } from "@/shared/dev-scenario-state";

export function AreaVisualVersionControl({ query }: { query: string }) {
  const { version, setVersion } = useAreaVisualVersion();
  if (query && !"area scan surface waypoint legacy current".includes(query)) return null;
  return (
    <FieldRoot orientation="horizontal" className="min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-4 py-3.5">
      <FieldLabel id="dev-area-visual-version-label" nativeLabel={false} render={<span />}>
        Area visual
      </FieldLabel>
      <ToggleGroup
        variant="segmented"
        value={[version]}
        onValueChange={(values) => {
          const next = values[0];
          if (next === "current" || next === "legacy") setVersion(next);
        }}
        aria-labelledby="dev-area-visual-version-label"
        data-testid="dev-area-visual-version"
      >
        <Toggle value="current" data-testid="dev-area-visual-current">
          Current
        </Toggle>
        <Toggle value="legacy" data-testid="dev-area-visual-legacy">
          Legacy
        </Toggle>
      </ToggleGroup>
    </FieldRoot>
  );
}
