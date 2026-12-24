import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { useWindPreviewVersion } from "@/shared/dev-scenario-state";

export function WindPreviewVersionControl({ query }: { query: string }) {
  const { version, setVersion } = useWindPreviewVersion();
  if (query && !"wind direction preview current legacy old version camera".includes(query)) return null;
  return (
    <FieldRoot orientation="horizontal" className="min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-4 py-3.5">
      <FieldLabel id="dev-wind-preview-version-label" nativeLabel={false} render={<span />}>
        Wind direction preview
      </FieldLabel>
      <ToggleGroup
        variant="segmented"
        value={[version]}
        onValueChange={(values) => {
          const next = values[0];
          if (next === "current" || next === "legacy") setVersion(next);
        }}
        aria-labelledby="dev-wind-preview-version-label"
        data-testid="dev-wind-preview-version"
      >
        <Toggle value="current" data-testid="dev-wind-preview-current">
          Current
        </Toggle>
        <Toggle value="legacy" data-testid="dev-wind-preview-legacy">
          Legacy
        </Toggle>
      </ToggleGroup>
    </FieldRoot>
  );
}
