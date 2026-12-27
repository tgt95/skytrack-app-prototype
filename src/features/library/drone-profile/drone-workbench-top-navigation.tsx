import { BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "skytrack-ui/breadcrumb";
import { Button } from "skytrack-ui/button";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import { WorkbenchBreadcrumb, WorkbenchTopBar, type WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import { WorkbenchCrumbDimLink, WorkbenchCrumbHomeButton } from "@/ui/layout/workbench-crumb";

export function DroneWorkbenchTopNavigation({
  pageTitle,
  formError,
  mode,
  account,
  inspectorOpen,
  onToggleInspector,
  onCancel,
  onSave,
}: {
  pageTitle: string;
  formError: string;
  mode: "create" | "edit" | "detail";
  account?: WorkbenchTopBarAccount;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const readOnly = mode === "detail";
  return (
    <WorkbenchTopBar
      dataTestId="ms-drone-editor-header"
      account={account}
      rightPane={{ open: inspectorOpen, onToggle: onToggleInspector }}
      breadcrumb={
        <WorkbenchBreadcrumb className="flex-[1_1_auto]" listClassName="items-center">
          <BreadcrumbItem className="shrink-0">
            <WorkbenchCrumbHomeButton
              dataTestId="ms-crumb-home"
              onClick={onCancel}
              ariaLabel="Back to Drones"
              title="Back to Drones"
              logo={<img src={skytrackLogo} alt="" aria-hidden="true" className="block size-6 shrink-0" />}
            />
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-muted-foreground" />
          <BreadcrumbItem className="shrink-0">
            <WorkbenchCrumbDimLink dataTestId="ms-crumb-drones" onClick={onCancel} ariaLabel="Open Drones">
              Drones
            </WorkbenchCrumbDimLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-muted-foreground" />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage
              id="ms-drone-editor-title"
              data-testid="ms-drone-editor-page-title"
              className="block max-w-56 truncate"
            >
              {pageTitle}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </WorkbenchBreadcrumb>
      }
      actions={
        readOnly ? null : (
          <div className="flex shrink-0 items-center gap-2">
            {formError ? (
              <span role="status" aria-live="polite" className="text-sm text-destructive">
                {formError}
              </span>
            ) : null}
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="button" variant="default" onClick={onSave}>
              Save
            </Button>
          </div>
        )
      }
    />
  );
}
