import type { ReactNode } from "react";

export function ContentPageLayout({
  titleId,
  header,
  children,
  sectionClassName,
}: {
  titleId: string;
  header: ReactNode;
  children: ReactNode;
  sectionClassName?: string;
}) {
  return (
    <>
      {header}
      <section aria-labelledby={titleId} className={["min-w-0 p-6", sectionClassName ?? ""].filter(Boolean).join(" ")}>
        {children}
      </section>
    </>
  );
}
