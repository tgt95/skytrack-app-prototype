import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { ContentEmptyState } from "@/ui/layout/content-page-layout";

export default function NotFoundPage({ pathname, onGoHome }: { pathname: string; onGoHome: () => void }) {
  return (
    <main
      className="ms-root grid min-h-dvh place-items-center bg-background px-6 py-12 text-foreground"
      aria-labelledby="ms-not-found-title"
      data-testid="ms-not-found-page"
    >
      <ContentEmptyState
        className="min-h-[60vh] w-full"
        ariaLabel="Page not found"
        titleId="ms-not-found-title"
        media={<LibraryEmptyStateThumbnail kind="robot" />}
        title="Page not found"
        description={
          <>
            We couldn’t find <span className="font-medium text-foreground">{pathname}</span>. <br /> The address may be
            outdated or incorrect.
          </>
        }
        action={
          <Button onClick={onGoHome}>
            <ArrowLeftIcon aria-hidden="true" />
            Go to Home
          </Button>
        }
      />
    </main>
  );
}
