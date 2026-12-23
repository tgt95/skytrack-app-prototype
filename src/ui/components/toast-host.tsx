import type { ComponentProps } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import {
  ToastClose,
  ToastContent,
  ToastPortal,
  ToastProvider,
  ToastRoot,
  ToastTitle,
  ToastViewport,
  useToastManager,
} from "skytrack-ui/toast";

type ToastHostProps = Pick<ComponentProps<typeof ToastProvider>, "toastManager">;

function ToastList() {
  const { toasts } = useToastManager();
  return toasts.map((toast) => (
    <ToastRoot key={toast.id} toast={toast}>
      <ToastContent>
        {toast.type === "success" ? (
          <CheckCircleIcon className="size-5 shrink-0 text-success" aria-hidden="true" weight="fill" />
        ) : null}
        <div className="min-w-0 flex-1">
          <ToastTitle />
        </div>
        <ToastClose size="icon" variant="ghost" aria-label="Dismiss toast" />
      </ToastContent>
    </ToastRoot>
  ));
}

export function ToastHost({ toastManager }: ToastHostProps) {
  return (
    <ToastProvider toastManager={toastManager}>
      <ToastPortal>
        <ToastViewport className="fixed bottom-4 left-4 right-auto mx-0 flex max-w-sm flex-col-reverse">
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  );
}
