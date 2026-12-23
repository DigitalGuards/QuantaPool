import { NATIVE_UNIT } from "@/config/networks";
import { formatHeld } from "@/utils/format";

/** An amount in the pool, with its unit. */
export function Quanta({ value }: { value: bigint }) {
  return (
    <span className="whitespace-nowrap">
      <span className="font-numeric">{formatHeld(value)}</span>{" "}
      <span className="font-normal opacity-75">{NATIVE_UNIT}</span>
    </span>
  );
}
