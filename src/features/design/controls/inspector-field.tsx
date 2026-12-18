import type { ReactNode } from "react";
import {
  FieldDescription,
  FieldLabel,
  FieldRoot,
  type FieldOrientation,
} from "skytrack-ui/field";

interface InspectorFieldProps {
  label: ReactNode;
  labelId?: string;
  labelClassName?: string;
  className?: string;
  orientation?: FieldOrientation;
  description?: ReactNode;
  children: ReactNode;
}

export function InspectorField({
  label,
  labelId,
  labelClassName = "",
  className,
  orientation = "horizontal",
  description,
  children,
}: InspectorFieldProps) {
  return (
    <FieldRoot orientation={orientation} className={`grid-cols-2 ${className ?? ""}`}>
      <FieldLabel className={labelClassName} id={labelId}>
        {label}
      </FieldLabel>
      {children}
      {description != null && <FieldDescription>{description}</FieldDescription>}
    </FieldRoot>
  );
}
