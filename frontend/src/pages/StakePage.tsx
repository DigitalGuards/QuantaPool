import { observer } from "mobx-react-lite";
import { Link } from "react-router";
import { ActivityCard } from "@/components/ActivityCard";
import { BeforeYouStake } from "@/components/BeforeYouStake";
import { PoolBar } from "@/components/PoolNow";
import { PositionPanel } from "@/components/PositionPanel";
import { StakeCard } from "@/components/StakeCard";
import { Steps } from "@/components/Steps";
import { Vessel } from "@/components/Vessel";
import { Button } from "@/components/UI/Button";
import { NATIVE_UNIT } from "@/config/networks";
import { useStore } from "@/stores/store";
import { formatAmount } from "@/utils/format";
import {
  holdsSomething,
  validatorProgress,
  wholeQuantaMissing,
} from "@/utils/poolView";

/** Without pool numbers the droplet is a picture, at a pleasant height. */
const PICTURE_LEVEL = 0.62;

function requestsInLine(count: bigint): string {
  // The contract counts cancelled requests too, until it passes them.
  return `Up to ${count.toLocaleString("en-US")} ${count === 1n ? "withdrawal is" : "withdrawals are"} paid first`;
}

const NextValidator = observer(({ drops }: { drops: boolean }) => {
  const { poolStore } = useStore();
  const closing = !!poolStore.pool?.recovering;
  const pool = closing ? null : poolStore.pool;
  const level = pool ? validatorProgress(pool) : closing ? 0.2 : PICTURE_LEVEL;
  // The contract pays the line from the same cash before a validator starts.
  const inLine = pool ? pool.requestCount - pool.queueHead : 0n;
  const missing = pool ? wholeQuantaMissing(pool) : 0n;
  return (
    <figure className="mx-auto w-full max-w-[25rem]">
      <Vessel
        level={level}
        drops={drops}
        label={
          pool
            ? `The pool has ${Math.floor(level * 100).toString()}% of the cash its next validator needs`
            : "A droplet with orange liquid"
        }
      />
      <figcaption className="mt-1 text-center">
        {pool ? (
          <>
            <span className="font-display block text-balance text-lg font-semibold">
              {missing > 0n ? (
                <>
                  {inLine > 0n && "At least "}
                  <span className="font-numeric">
                    {missing.toLocaleString("en-US")}
                  </span>{" "}
                  {NATIVE_UNIT} to the next validator
                </>
              ) : inLine > 0n ? (
                "The next validator is close"
              ) : (
                "Enough for the next validator"
              )}
            </span>
            <span className="font-numeric mt-0.5 block text-muted-foreground">
              {inLine > 0n
                ? requestsInLine(inLine)
                : `${formatAmount(pool.freeCash + pool.pendingTotal, 18, 0)} waiting in the pool`}
            </span>
          </>
        ) : (
          !closing && (
            <span className="text-muted-foreground">
              Every deposit helps fill the next validator.
            </span>
          )
        )}
      </figcaption>
    </figure>
  );
});

export const StakePage = observer(() => {
  const { poolStore } = useStore();
  const account = poolStore.account;
  const closing = !!poolStore.pool?.recovering;
  const showPosition = !!account && holdsSomething(account);
  return (
    <div className="space-y-20 pb-24 sm:space-y-28">
      <div className="hero">
        <div className="shell page-enter grid gap-x-10 xl:gap-x-16 gap-y-10 pb-20 pt-8 [grid-template-columns:minmax(0,1fr)] sm:pt-10 lg:[grid-template-columns:minmax(0,1.1fr)_minmax(0,1fr)] xl:[grid-template-columns:minmax(0,34rem)_minmax(0,1fr)] lg:pb-24">
          <div className={showPosition ? "" : "self-center"}>
            {closing ? (
              <div className="py-4">
                <h1 className="text-[2.125rem] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">
                  This pool is closing
                </h1>
                <p className="mt-4 max-w-[31rem] text-[1.0625rem] leading-relaxed text-muted-foreground">
                  It takes no new deposits. Everyone who staked here gets their
                  share of the cash as it comes back from the validators.
                </p>
                <Button asChild size="lg" className="mt-7">
                  <Link to="/withdrawals">Collect what is yours</Link>
                </Button>
              </div>
            ) : account ? (
              <h1 className="mb-5 text-[1.75rem] font-semibold leading-tight sm:text-[2rem]">
                {showPosition ? "Add to your stake" : "Make your first deposit"}
              </h1>
            ) : (
              <div className="mb-7">
                <h1 className="text-[2.375rem] font-semibold leading-[1.08] tracking-[-0.032em] sm:text-[3.125rem]">
                  Stake any amount. Share a validator.
                </h1>
                <p className="mt-4 max-w-[31rem] text-[1.0625rem] leading-relaxed text-muted-foreground">
                  A QRL validator takes 40,000 Quanta and a computer that never
                  sleeps. Put yours together with others, and let the pool run
                  it.
                </p>
              </div>
            )}
            {!closing && <StakeCard />}
            <p className="mt-4 px-1 text-sm text-muted-foreground">
              Runs on the {poolStore.network.name}. Test Quanta has no value.
            </p>
          </div>
          <div
            className={
              showPosition ? (closing ? "" : "lg:pt-[3.75rem]") : "self-center"
            }
          >
            {showPosition ? (
              <PositionPanel />
            ) : (
              <NextValidator drops={!closing} />
            )}
          </div>
        </div>
      </div>

      {poolStore.pool && !poolStore.pool.recovering && (
        <section aria-labelledby="now-title" className="shell">
          <h2
            id="now-title"
            className="text-[1.875rem] font-semibold leading-tight sm:text-[2.25rem]"
          >
            The pool right now
          </h2>
          <div className="mt-8 grid items-center gap-x-16 gap-y-10 lg:grid-cols-[1fr_17rem]">
            <PoolBar className={showPosition ? "" : "lg:col-span-2"} />
            {showPosition && <NextValidator drops={false} />}
          </div>
        </section>
      )}

      {account && (
        <div className="shell">
          <ActivityCard />
        </div>
      )}
      <Steps />
      <BeforeYouStake />
    </div>
  );
});
