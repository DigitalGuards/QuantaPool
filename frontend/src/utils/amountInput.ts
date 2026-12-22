import { parseUnits } from "./format.ts";

/**
 * Commas in a typed amount, by the web wallet's rule: one comma is the decimal
 * mark ("1,5"), and a comma that could group thousands ("1,000") is refused.
 */
export function normalizeAmount(text: string): string {
  const trimmed = text.trim();
  return /^(\d*,(\d{1,2}|\d{4,})|0,\d{3})$/.test(trimmed)
    ? trimmed.replace(",", ".")
    : trimmed;
}

/**
 * Whether a typed comma is the decimal mark here: the language writes numbers
 * that way, or it is an iPhone or iPad, whose keypad has one separator key
 * that follows the region.
 */
export function typesDecimalComma(locale: string, userAgent: string): boolean {
  if (/\b(iPhone|iPad|iPod)\b/.test(userAgent)) return true;
  try {
    return new Intl.NumberFormat(locale)
      .formatToParts(1.5)
      .some((part) => part.type === "decimal" && part.value === ",");
  } catch {
    return false;
  }
}

/** A comma typed at the end becomes a dot at once. */
export function dotForTypedComma(
  previous: string,
  next: string,
  decimalComma: boolean,
): string {
  if (!decimalComma || /[.,]/.test(previous)) return next;
  return next === `${previous},` ? `${previous}.` : next;
}

export interface TypedAmount {
  /** The amount in planck, or null while there is none to send. */
  value: bigint | null;
  /** The text the store may parse. */
  text: string;
  /** Not a number we can read safely; an unfinished or zero amount is fine. */
  unreadable: boolean;
}

/** Reads the field as it stands; the field itself keeps what was typed. */
export function readTypedAmount(typed: string): TypedAmount {
  const text = normalizeAmount(typed);
  if (/^0*[.,]?0*$/.test(text)) return { value: null, text, unreadable: false };
  try {
    return { value: parseUnits(text), text, unreadable: false };
  } catch {
    return { value: null, text, unreadable: true };
  }
}

export const AMOUNT_FORMAT_HINT = "Write the amount like 1000 or 0.5";
