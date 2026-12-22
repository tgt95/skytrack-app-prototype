import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { ContentEmptyState } from "@/ui/layout/content-page-layout";

export function WorldsEmptyState({ query, tab }: { query: string; tab: "mine" | "shared" }) {
  return (
    <ContentEmptyState
      className="mx-6"
      media={<LibraryEmptyStateThumbnail kind="world-empty-state" />}
      title={query ? "No matching worlds" : tab === "mine" ? "No worlds yet" : "No shared worlds"}
      description={
        query ? "Try a different name or world code." : "Import a GLB or reconstruct a 3D World to get started."
      }
    />
  );
}
