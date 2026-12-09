import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";

export function WorldsEmptyState({
  query,
  tab,
}: {
  query: string;
  tab: "mine" | "shared";
}) {
  return (
    <Empty className="mx-6">
      <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
        <LibraryEmptyStateThumbnail kind="world-empty-state" />
      </EmptyMedia>
      <EmptyTitle>
        {query
          ? "No matching worlds"
          : tab === "mine"
            ? "No worlds yet"
            : "No shared worlds"}
      </EmptyTitle>
      <EmptyDescription>
        {query
          ? "Try a different name or world code."
          : "Import a GLB or reconstruct a 3D World to get started."}
      </EmptyDescription>
    </Empty>
  );
}
