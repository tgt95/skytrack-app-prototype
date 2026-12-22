import type { ReactNode } from "react";
import { HammerIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { ContentPageHeader } from "@/ui/layout/content-page-layout";

export function WorldLibraryPageHeader({
  onReconstruct,
  onImport,
  children,
}: {
  onReconstruct: () => void;
  onImport: () => void;
  children: ReactNode;
}) {
  return (
    <ContentPageHeader
      variant="tabs"
      title="Worlds"
      titleId="ms-lib-worlds-title"
      actions={
        <div className="flex gap-2">
          <Button variant="outline" onClick={onReconstruct}>
            <HammerIcon />
            Reconstruct world
          </Button>

          <Button onClick={onImport}>
            <UploadSimpleIcon />
            Import world
          </Button>
        </div>
      }
    >
      {children}
    </ContentPageHeader>
  );
}
