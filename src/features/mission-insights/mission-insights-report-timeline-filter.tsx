import {
  Menu,
  MenuPortal,
  MenuPositioner,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "skytrack-ui/menu";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { CaretDownIcon, CheckIcon, XIcon } from "@phosphor-icons/react";

export function EventFilter({
  label,
  value,
  onValueChange,
  options,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  const active = value !== "all";
  return (
    <div className="flex items-center">
      <Menu>
        <MenuTrigger
          render={
            <Button type="button" variant="outline" size="sm" className={active ? "gap-2 rounded-r-none" : "gap-2"} />
          }
        >
          {label}
          {active ? <Badge count="1" status="processing" size="sm" /> : null}
          <CaretDownIcon aria-hidden="true" className="size-4" />
        </MenuTrigger>
        <MenuPortal>
          <MenuPositioner side="bottom" align="end" sideOffset={4}>
            <MenuPopup aria-label={`${label} filter`}>
              <MenuRadioGroup value={value} onValueChange={(next) => onValueChange(next)}>
                {options.map((option) => (
                  <MenuRadioItem key={option.value} value={option.value} inset className="!pl-8">
                    <MenuRadioItemIndicator>
                      <CheckIcon aria-hidden="true" weight="bold" className="size-3.5" />
                    </MenuRadioItemIndicator>
                    {option.label}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuPopup>
          </MenuPositioner>
        </MenuPortal>
      </Menu>
      {active ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Clear ${label} filter`}
          className="-ml-px rounded-l-none px-2"
          onClick={() => onValueChange("all")}
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
