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
