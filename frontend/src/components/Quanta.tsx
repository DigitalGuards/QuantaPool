import { NATIVE_UNIT } from "@/config/networks";
import { formatAmount } from "@/utils/format";

/** An amount with its unit. */
export function Quanta({ value }: { value: bigint }) {
  return (
    <span className="whitespace-nowrap">
      <span className="font-numeric">{formatAmount(value)}</span>{" "}
      <span className="font-normal opacity-75">{NATIVE_UNIT}</span>
    </span>
  );
}
