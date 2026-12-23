import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { PageHead } from "@/components/PageHead";
import {
  PoolingScene,
  QueueScene,
  RewardsScene,
  ValidatorScene,
} from "@/components/scenes/Scenes";
import { cn } from "@/utils/cn";

function Details({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="fold border-t border-border last:border-b">
      <summary className="flex min-h-14 items-center justify-between gap-4 py-3 font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
        {title}
        <ChevronDown
          aria-hidden
          className="fold-mark h-5 w-5 shrink-0 text-muted-foreground transition-transform"
        />
      </summary>
      <div className="space-y-4 pb-6 leading-relaxed text-muted-foreground">
        {children}
      </div>
    </details>
  );
}

function Chapter({
  title,
  text,
  scene,
  tint,
  flip = false,
  children,
}: {
  title: string;
  text: readonly string[];
  scene: ReactNode;
  tint: string;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="grid items-start gap-x-16 gap-y-7 lg:grid-cols-2">
      <div
        className={cn(
          "overflow-hidden rounded-[28px] pt-6",
          flip && "lg:order-2",
        )}
        style={{ background: tint }}
      >
        {scene}
      </div>
      <div>
        <h2 className="text-[1.625rem] font-semibold leading-tight sm:text-[1.875rem]">
          {title}
        </h2>
        {text.map((paragraph) => (
          <p
            key={paragraph}
            className="mt-3 text-[1.0625rem] leading-relaxed text-muted-foreground"
          >
            {paragraph}
          </p>
        ))}
        <div className="mt-6">{children}</div>
      </div>
    </section>
  );
}

export function HowItWorksPage() {
  return (
    <div className="pb-24">
      <PageHead
        title="How the pool works"
        text="You put in Quanta and you get Quanta back. The short version comes first, and the exact rules are one tap away."
      />
      <div className="shell space-y-20 pt-16 sm:space-y-24">
        <Chapter
          title="Your deposit joins the pool"
          text={[
            "Your wallet sends Quanta straight to the pool contract. It waits for the next checkpoint, and until then you can take it back in full.",
            "From that checkpoint on you share in rewards and losses, and in nothing that happened before it.",
          ]}
          scene={<PoolingScene className="w-full" />}
          tint="var(--tint-blue)"
        >
          <Details title="The exact rules for deposits">
            <p>
              A deposit stays pending and refundable until a later authenticated
              checkpoint admits it. Refunds pause while a checkpoint is being
              processed.
            </p>
            <p>
              Your position is recorded inside the contract, on the wallet you
              deposit from. There is no receipt token, and it cannot be moved to
              another wallet.
            </p>
          </Details>
        </Chapter>

        <Chapter
          flip
          title="The pool starts validators"
          text={[
            "A QRL validator takes 40,000 Quanta. The operator brings the first 2,000 and the pool adds 38,000. The pool also keeps 5% of everything as cash for withdrawals, so the first validator needs a little over 40,000 in deposits.",
          ]}
          scene={<ValidatorScene className="w-full" />}
          tint="var(--tint-orange)"
        >
          <Details title="What is checked before the pool pays">
            <p>
              The contract first proves that the validator pays out to the pool
              and nowhere else, and it publishes a signed exit for it. Only then
              does it count the operator's 2,000 and release the 38,000, in one
              step.
            </p>
            <p>
              A validator the operator never finishes can leave its own 2,000
              locked. That is outside the pool.
            </p>
          </Details>
          <Details title="How many validators there can be">
            <p>
              One pool admits at most 64 validators over its whole life. A
              replacement counts as a new one. Only the operator address fixed
              at launch can prepare a validator.
            </p>
          </Details>
        </Chapter>

        <Chapter
          title="Rewards and losses are shared"
          text={[
            "At each checkpoint the pool proves what its validators hold and spreads the change over everyone, by stake.",
            "Losses work the same way. They can reduce your rewards and your deposit.",
          ]}
          scene={<RewardsScene className="w-full" />}
          tint="var(--tint-violet)"
        >
          <Details title="How the books are kept">
            <p>
              Finalized proofs cover validator balances, deposits, withdrawals
              and the pool's own account. Internal shares, which cannot be
              transferred, spread changes over all positions at once.
            </p>
          </Details>
          <Details title="How the 10% fee is worked out">
            <p>
              The fee is 10% of net consensus rewards, taken when a payout is
              set aside. Your deposit is never charged. Earlier losses are made
              up first, and gifts or outside top-ups carry no fee.
            </p>
            <p>
              The percentage and the address that receives it are fixed at
              launch. Only fees that were earned can be paid to it.
            </p>
          </Details>
        </Chapter>

        <Chapter
          flip
          title="You take it out in turn"
          text={[
            "Ask for an amount, only your rewards, or everything. Requests are paid in order from the cash in the pool.",
            "When the cash runs out, a validator has to stop first. The network sets how long that takes, so nobody can give you a date.",
          ]}
          scene={<QueueScene className="w-full px-4 pb-6" />}
          tint="var(--tint-teal)"
        >
          <Details title="The exact rules for withdrawals">
            <p>
              Withdrawals and reward requests share one line, first come first
              served. They are settled at a later checkpoint. A request that has
              to wait still shares in rewards and losses until its cash is set
              aside.
            </p>
            <p>
              Rewards are what you hold above the amount you put in. Once cash
              is set aside, only the wallet that owns the position can claim it.
            </p>
          </Details>
        </Chapter>

        <section aria-labelledby="stop-title">
          <div className="max-w-3xl">
            <h2
              id="stop-title"
              className="text-[1.625rem] font-semibold leading-tight sm:text-[1.875rem]"
            >
              If the operator disappears
            </h2>
            <p className="mt-3 text-[1.0625rem] leading-relaxed text-muted-foreground">
              Every validator has a signed exit on public record before the pool
              pays for it, so anyone can stop it. If the pool misses its
              accounting deadline, anyone can close it. Refunds and claims are
              still paid, and everyone gets their share of the rest as it comes
              back.
            </p>
            <div className="mt-6">
              <Details title="Stopping a validator from outside">
                <p>
                  Anyone holding the public signature can send the exit once the
                  network allows it. That also means someone can stop a
                  validator early, which costs the pool some earning time. This
                  rule is still under review before launch.
                </p>
              </Details>
              <Details title="Closing the pool for good">
                <p>
                  If finality checks or the pool's accounting miss their fixed
                  deadline, anyone can start closing. Positions are fixed at
                  that moment and get their share of the cash that is there and
                  of what validators return later. No new fees are taken.
                  Staking never restarts in that pool.
                </p>
              </Details>
              <Details title="What still depends on people">
                <p>
                  The operator runs the validators. That affects rewards,
                  penalties and where transaction tips go, and nobody can
                  guarantee that every tip reaches the pool.
                </p>
                <p>
                  Someone also has to send in proofs, process checkpoints and
                  pass on exits. Anyone may do it. If nobody does, everything
                  takes longer. Closing cannot promise a date or a full
                  repayment.
                </p>
              </Details>
              <Details title="What the proofs rest on">
                <p>
                  The contract checks finality itself, starting from one
                  reviewed checkpoint that is set at launch. It verifies
                  committee signatures and state proofs under fixed rules. This
                  relies on that first checkpoint being right, on an honest
                  committee, and on proofs arriving in time.
                </p>
              </Details>
              <Details title="Can the contracts change?">
                <p>
                  No. The logic, the fee and the address validators pay out to
                  are fixed at launch. A new version would be a separate pool,
                  and you would choose yourself whether to move.
                </p>
              </Details>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
