import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";

export type AppSelectItem<T extends string> = { value: T; label: string; disabled?: boolean };

export function AppSelect<T extends string>({
  items,
  value,
  onValueChange,
  ariaLabel,
  id,
  placeholder,
  size = "default",
  disabled,
  className,
  triggerClassName,
  positionerClassName,
  side = "bottom",
  align = "start",
  sideOffset = 4,
  triggerTestId,
}: {
  items: ReadonlyArray<AppSelectItem<T>>;
  value: T;
  onValueChange: (value: T) => void;
  ariaLabel?: string;
  id?: string;
  placeholder?: string;
  size?: "default" | "lg" | "sm" | "xs";
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  positionerClassName?: string;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  triggerTestId?: string;
}) {
  return (
    <Select<T>
      value={value}
      items={items}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next as T);
      }}
    >
      <SelectTrigger
        id={id}
        size={size}
        className={triggerClassName ?? className}
        aria-label={ariaLabel}
        data-testid={triggerTestId}
      >
        <SelectValue>{items.find((item) => item.value === value)?.label ?? placeholder}</SelectValue>
        <SelectIcon />
      </SelectTrigger>
      <SelectPortal>
        <SelectPositioner side={side} align={align} sideOffset={sideOffset} className={positionerClassName}>
          <SelectPopup>
            <SelectList>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value} disabled={item.disabled}>
                  <SelectItemIndicator />
                  <SelectItemText>{item.label}</SelectItemText>
                </SelectItem>
              ))}
            </SelectList>
          </SelectPopup>
        </SelectPositioner>
      </SelectPortal>
    </Select>
  );
}
