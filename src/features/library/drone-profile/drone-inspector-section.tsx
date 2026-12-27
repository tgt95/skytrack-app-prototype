import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardHeading, CardTitle, CardToolbar } from "skytrack-ui/card";
import { DataList, DataListItem, DataListLabel, DataListValue } from "skytrack-ui/data-list";

export function DroneInspectorSection({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card size="md" className={`border-x-0! border-t-0! rounded-0! shadow-none ${className}`}>
      <CardHeader>
        <CardHeading>
          <CardTitle size="h4">{title}</CardTitle>
          {action != null ? <CardToolbar>{action}</CardToolbar> : null}
        </CardHeading>
        {description != null ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

export function DroneDataGrid({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 }) {
  return (
    <DataList
      size="default"
      orientation="vertical"
      className={`grid min-w-0 ${columns === 3 ? "grid-cols-3" : "grid-cols-2"} gap-x-6 gap-y-4`}
    >
      {children}
    </DataList>
  );
}

export function DroneDataEntry({
  label,
  value,
  numeric = false,
  className,
}: {
  label: string;
  value: ReactNode;
  numeric?: boolean;
  className?: string;
}) {
  return (
    <DataListItem className={className}>
      <DataListLabel>{label}</DataListLabel>
      <DataListValue className={numeric ? "tabular-nums" : undefined}>{value}</DataListValue>
    </DataListItem>
  );
}
