import type { ReactNode } from "react";
import { FieldDescription, FieldLabel, FieldRoot, type FieldOrientation } from "skytrack-ui/field";

interface InspectorFieldProps {
  label: ReactNode;
  labelId?: string;
  labelClassName?: string;
  labelTestId?: string;
  className?: string;
  orientation?: FieldOrientation;
  description?: ReactNode;
  children: ReactNode;
}

export function InspectorField({
  label,
  labelId,
  labelClassName = "",
  labelTestId,
  className,
  orientation = "horizontal",
  description,
  children,
}: InspectorFieldProps) {
  return (
    <FieldRoot
      orientation={orientation}
      className={[orientation === "horizontal" ? "grid-cols-2" : "", className].filter(Boolean).join(" ")}
    >
      <FieldLabel className={labelClassName} id={labelId} data-testid={labelTestId}>
        {label}
      </FieldLabel>
      {children}
      {description != null && <FieldDescription>{description}</FieldDescription>}
    </FieldRoot>
  );
}
