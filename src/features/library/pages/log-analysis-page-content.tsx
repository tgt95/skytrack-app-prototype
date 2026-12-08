import { useState } from "react";
import { Dropzone } from "skytrack-ui/dropzone";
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

export function LogAnalysisPageContent() {
  const [noticeOpen, setNoticeOpen] = useState(false);

  return (
    <Dialog open={noticeOpen} onOpenChange={setNoticeOpen}>
      <Dropzone
        accept=".ulg"
        multiple={false}
        aria-label="Flight log upload"
        data-testid="ms-log-analysis-dropzone"
        hint={
          <span className="flex flex-col gap-1">
            <span className="font-medium text-foreground">
              Drag and drop your file here
            </span>
            <span>Upload a flight log file (.ulg).</span>
          </span>
        }
        onClickCapture={(event) => {
          if (!(event.target instanceof Element)) return;
          if (!event.target.closest("button")) return;
          event.preventDefault();
          event.stopPropagation();
          setNoticeOpen(true);
        }}
        onFilesSelected={() => setNoticeOpen(true)}
        buttonLabel="Choose file"
        className="w-full bg-card"
      />

      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup
          aria-label="Log analysis availability"
          data-testid="ms-log-analysis-development-dialog"
        >
          <DialogHeader>
            <DialogTitle>Log analysis is under development</DialogTitle>
            <DialogDescription>
              Flight log uploads and Postflight analysis are not available yet.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row justify-end">
            <DialogClose className="w-auto flex-[0_0_auto]" size="default">
              Got it
            </DialogClose>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
