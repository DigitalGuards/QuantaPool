import { formatAmount, formatUnits } from "@/utils/format";
import { NATIVE_UNIT } from "@/config/networks";
import { dotForTypedComma, typesDecimalComma } from "@/utils/amountInput";

interface AmountInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What the quick buttons take a share of; null hides them. */
  balance: bigint | null;
  balanceLabel: string;
  disabled?: boolean;
  error?: string | null;
}

const SHARES = [25, 50, 75, 100] as const;

/** The large amount field, with quick shares of what is available. */
export function AmountInput({
  id,
  label,
  value,
  onChange,
  balance,
  balanceLabel,
  disabled,
  error,
}: AmountInputProps) {
  return (
    <div>
      <div className="field-amount rounded-2xl border border-input bg-background px-4 pb-3 pt-3 transition-[border-color,box-shadow] duration-150 sm:px-5">
        <div className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
          <label htmlFor={id} className="whitespace-nowrap font-medium">
            {label}
          </label>
          {balance !== null && (
            <span className="text-right">
              {balanceLabel}{" "}
              <span className="font-numeric text-foreground">
                {formatAmount(balance)}
              </span>
            </span>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-3">
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={value}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => {
              const next = dotForTypedComma(
                value,
                event.target.value.trim(),
                typesDecimalComma(navigator.language, navigator.userAgent),
              );
              // Commas stay as typed, so "1,000" can be refused as a whole.
              if (/^[\d,]*\.?[\d,]*$/.test(next)) onChange(next);
            }}
            className="font-numeric min-w-0 flex-1 bg-transparent text-[2rem] font-semibold leading-tight tracking-tight outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
          />
          <span className="text-lg font-medium text-muted-foreground">
            {NATIVE_UNIT}
          </span>
        </div>
        {balance !== null && (
          <div className="mt-2 grid grid-cols-4 gap-2">
            {SHARES.map((share) => (
              <button
                key={share}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onChange(formatUnits((balance * BigInt(share)) / 100n));
                }}
                className="h-9 cursor-pointer rounded-[10px] bg-accent text-sm font-medium text-foreground transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
              >
                {share === 100 ? "Max" : `${share.toString()}%`}
              </button>
            ))}
          </div>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
