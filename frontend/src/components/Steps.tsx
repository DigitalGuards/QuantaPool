import type { ReactNode } from "react";
import { Link } from "react-router";
import {
  PoolingScene,
  QueueScene,
  RewardsScene,
  ValidatorScene,
} from "@/components/scenes/Scenes";
import { cn } from "@/utils/cn";

function Step({
  number,
  title,
  text,
  scene,
  tint,
  className,
}: {
  number: number;
  title: string;
  text: string;
  scene: ReactNode;
  tint: string;
  className?: string;
}) {
  return (
    <li
      className={cn(
        "flex flex-col justify-between overflow-hidden rounded-[28px]",
        className,
      )}
      style={{ background: tint }}
    >
      <div className="p-7 pb-2 sm:p-9 sm:pb-2">
        <h3 className="text-[1.375rem] font-semibold leading-snug">
          <span className="font-numeric mr-2.5 text-brand">{number}</span>
          {title}
        </h3>
        <p className="mt-2 max-w-md leading-relaxed text-muted-foreground">
          {text}
        </p>
      </div>
      {scene}
    </li>
  );
}

/** The whole way of a deposit in four pictures. */
export function Steps() {
  return (
    <section aria-labelledby="steps-title" className="shell">
      <div className="max-w-3xl">
        <h2
          id="steps-title"
          className="text-[1.875rem] font-semibold leading-tight sm:text-[2.25rem]"
        >
          From your wallet to a validator and back
        </h2>
        <p className="mt-3 text-lg text-muted-foreground">
          Nothing to install and no computer to keep running. You can do all of
          it from your phone.
        </p>
      </div>
      <ol className="mt-8 grid gap-5 lg:grid-cols-12">
        <Step
          number={1}
          title="Put in any amount"
          text="Large and small deposits go into one pool. Until yours starts earning, you can take it back."
          scene={<PoolingScene className="w-full" />}
          tint="var(--tint-blue)"
          className="lg:col-span-7"
        />
        <Step
          number={2}
          title="The pool starts a validator"
          text="Each one takes 40,000 Quanta. It helps run the network and earns for the pool."
          scene={<ValidatorScene className="w-full" />}
          tint="var(--tint-orange)"
          className="lg:col-span-5"
        />
        <Step
          number={3}
          title="Rewards are shared"
          text="Everyone gets a part that fits their stake. Losses are shared the same way."
          scene={<RewardsScene className="w-full" />}
          tint="var(--tint-violet)"
          className="lg:col-span-5"
        />
        <Step
          number={4}
          title="Take it out in turn"
          text="Requests are paid in order from the cash in the pool. When that runs out, a validator has to stop first, and that takes time."
          scene={<QueueScene className="w-full px-5 pb-7" />}
          tint="var(--tint-teal)"
          className="lg:col-span-7"
        />
      </ol>
      <p className="mt-6">
        <Link
          to="/how-it-works"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Read how it works in detail
        </Link>
      </p>
    </section>
  );
}
