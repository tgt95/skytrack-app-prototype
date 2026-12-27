import type { ReactNode } from "react";
import { Tabs, TabsPanel } from "skytrack-ui/tabs";

export function ReportViewTabsShell({
  active,
  header,
  children,
}: {
  active: boolean;
  header: ReactNode;
  children: ReactNode;
}) {
  if (!active)
    return (
      <>
        {header}
        {children}
      </>
    );

  return (
    <Tabs value="insights" className="min-h-0 flex-[1_1_auto] gap-0" data-testid="ms-report-view-tabs">
      {header}
      <TabsPanel
        value="insights"
        className="flex min-h-0 flex-[1_1_auto] flex-col p-0"
        data-testid="ms-report-view-panel"
      >
        {children}
      </TabsPanel>
    </Tabs>
  );
}
