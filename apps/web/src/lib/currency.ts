/**
 * Exact integer-paise currency helpers preventing IEEE-754 float drift.
 */
export function parsePaise(decimalStr: string | number): number {
  const normalized = String(decimalStr ?? "0").trim();
  if (!normalized) return 0;
  const negative = normalized.startsWith("-");
  const clean = negative ? normalized.slice(1) : normalized;
  const [whole = "0", frac = ""] = clean.split(".");
  const paddedFrac = (frac + "00").slice(0, 2);
  const paise = Number.parseInt(whole || "0", 10) * 100 + Number.parseInt(paddedFrac, 10);
  if (Number.isNaN(paise)) return 0;
  return negative ? -paise : paise;
}

export function formatPaiseDecimal(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

export function subtractMoney(totalStr: string, paidStr: string): string {
  return formatPaiseDecimal(parsePaise(totalStr) - parsePaise(paidStr));
}
