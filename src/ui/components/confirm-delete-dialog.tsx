import type { ReactNode } from "react";
import { Button } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";

export interface ConfirmDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  ariaLabel?: string;
  warning?: ReactNode;
  cancelLabel?: string;
  cancelDisabled?: boolean;
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  confirmTestId?: string;
  cancelTestId?: string;
  popupTestId?: string;
  popupClassName?: string;
  footerClassName?: string;
  warningClassName?: string;
  children?: ReactNode;
  showConfirm?: boolean;
}

const defaultWarningClassName =
  "ms-drone-reference-warning mt-0 mx-5 mb-4.5 p-3 border border-border rounded-(--radius) bg-muted text-foreground text-xs leading-[1.5]";

export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  ariaLabel,
  warning,
  cancelLabel = "Cancel",
  cancelDisabled = false,
  confirmLabel = "Delete",
  onConfirm,
  confirmDisabled = false,
  confirmTestId,
  cancelTestId,
  popupTestId,
  popupClassName,
  footerClassName = "flex-row flex-wrap items-center justify-end",
  warningClassName = defaultWarningClassName,
  children,
  showConfirm = true,
}: ConfirmDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup aria-label={ariaLabel} className={popupClassName} data-testid={popupTestId}>
          <DialogHeader>
            <DialogTitle className="heading">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
          {warning ? (
            <div className={warningClassName} role="alert">
              {warning}
            </div>
          ) : null}
          <DialogFooter className={footerClassName}>
            <DialogClose
              className="w-auto flex-[0_0_auto]"
              size="default"
              variant="outline"
              disabled={cancelDisabled}
              data-testid={cancelTestId}
            >
              {cancelLabel}
            </DialogClose>
            {showConfirm ? (
              <Button
                size="default"
                variant="destructive"
                disabled={confirmDisabled}
                onClick={onConfirm}
                className="w-auto flex-[0_0_auto]"
                data-testid={confirmTestId}
              >
                {confirmLabel}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
