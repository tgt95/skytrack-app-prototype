import type { ComponentProps } from "react";
import { CheckCircleIcon, WarningCircleIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastRoot,
  ToastTitle,
  ToastViewport,
  useToastManager,
} from "skytrack-ui/toast";

type ToastHostProps = Pick<ComponentProps<typeof ToastProvider>, "toastManager"> & {
  viewportClassName?: string;
};

function ToastList() {
  const { toasts } = useToastManager();
  return toasts.map((toast) => (
    <ToastRoot key={toast.id} toast={toast}>
      <ToastContent>
        {toast.type === "success" ? (
          <CheckCircleIcon className="size-5 shrink-0 text-success" aria-hidden="true" weight="fill" />
        ) : toast.type === "error" ? (
          <WarningCircleIcon className="size-5 shrink-0 text-destructive" aria-hidden="true" weight="fill" />
        ) : toast.type === "warning" ? (
          <WarningIcon className="size-5 shrink-0 text-warning" aria-hidden="true" weight="fill" />
        ) : null}
        <div className="min-w-0 flex-1">
          <ToastTitle />
          {toast.description ? <ToastDescription /> : null}
        </div>
        <ToastClose size="icon" variant="ghost" aria-label="Dismiss toast" />
      </ToastContent>
    </ToastRoot>
  ));
}

export function ToastHost({
  toastManager,
  viewportClassName = "fixed bottom-4 left-4 right-auto mx-0 flex max-w-sm flex-col-reverse",
}: ToastHostProps) {
  return (
    <ToastProvider toastManager={toastManager}>
      <ToastPortal>
        <ToastViewport className={viewportClassName}>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  );
}
