import type { ReactNode } from "react";
import { HammerIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { PageHeader } from "skytrack-ui/page-header";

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
    <PageHeader
      className="ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-5 has-tabs border-b"
      title="Worlds"
      toolbar={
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
    </PageHeader>
  );
}
