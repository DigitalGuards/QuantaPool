import type { ReactNode } from "react";

/** The top of every page but the first: one heading, one or two lines. */
export function PageHead({
  title,
  text,
  children,
}: {
  title: string;
  text?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="hero">
      <div className="shell page-enter pb-20 pt-10 sm:pb-24 sm:pt-14">
        <h1 className="max-w-3xl text-[2.125rem] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">
          {title}
        </h1>
        {text && (
          <p className="mt-3 max-w-2xl text-[1.0625rem] leading-relaxed text-muted-foreground">
            {text}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
