import { observer } from "mobx-react-lite";
import { Link } from "react-router";
import { Notice } from "@/components/Notice";
import { useStore } from "@/stores/store";

/** Says why deposits or requests are closed right now, if they are. */
export const PoolNotices = observer(() => {
  const { poolStore } = useStore();
  const pool = poolStore.pool;
  if (!poolStore.network.configured)
    return (
      <Notice>
        No pool is live on this test network yet. Deposits open here when it is.
      </Notice>
    );
  if (!pool) return null;
  if (pool.recovering)
    return (
      <Notice tone="warning">
        This pool is closing for good. Refunds and claims stay available on the{" "}
        <Link to="/withdrawals" className="font-medium underline">
          Withdraw page
        </Link>
        .
      </Notice>
    );
  if (pool.poolStatus === 2n)
    return (
      <Notice tone="warning">
        The pool missed its accounting deadline. You can start paying out its
        cash on the{" "}
        <Link to="/withdrawals" className="font-medium underline">
          Withdraw page
        </Link>
        . Refunds and claims stay available.
      </Notice>
    );
  if (pool.poolStatus === 1n)
    return (
      <Notice>
        The pool is catching up with the network. New deposits and requests open
        again after that.
      </Notice>
    );
  if (pool.stage !== 0n)
    return (
      <Notice>
        The pool is working through a checkpoint. New deposits and requests open
        again in a moment.
      </Notice>
    );
  return null;
});
