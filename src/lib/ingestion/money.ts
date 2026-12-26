/**
 * Exact integer-kobo currency helpers for Nigerian Naira (NGN).
 * Avoids floating-point arithmetic drift on all financial calculations.
 * JavaScript safe integers cover up to ~90 trillion NGN.
 */

const NGN_PATTERN = /^(?:NGN|₦)\s*(-?[0-9][0-9,]*(?:\.[0-9]{1,2})?)$/i;
const PLAIN_DECIMAL_PATTERN = /^(-?[0-9][0-9,]*(?:\.[0-9]{1,2})?)$/;

function decimalPartsToKobo(rawNumber: string): number | null {
  const cleaned = rawNumber.replace(/,/g, "");
  const isNegative = cleaned.startsWith("-");
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [intPart, fracPart = ""] = unsigned.split(".");

  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) {
    return null;
  }

  const paddedFrac = fracPart.padEnd(2, "0");
  const absKobo = Number(intPart) * 100 + Number(paddedFrac);

  if (!Number.isSafeInteger(absKobo)) {
    return null;
  }

  return isNegative && absKobo !== 0 ? -absKobo : absKobo;
}

export function parseNgnToKobo(
  raw: string | undefined | null,
  options?: { allowZeroOrNegative?: boolean }
): number | null {
  if (!raw) {
    return null;
  }

  const trimmed = raw.trim();
  const match = trimmed.match(NGN_PATTERN);
  if (!match) {
    return null;
  }

  const kobo = decimalPartsToKobo(match[1]);
  if (kobo === null) {
    return null;
  }

  if (!options?.allowZeroOrNegative && kobo <= 0) {
    return null;
  }

  return kobo;
}

export function ngnStringToKobo(value: string | number): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid monetary value: ${value}`);
    }
    const fixed = value.toFixed(2);
    const kobo = decimalPartsToKobo(fixed);
    if (kobo === null) {
      throw new Error(`Monetary value out of safe range: ${value}`);
    }
    return kobo;
  }

  const trimmed = value.trim();
  const currencyMatch = trimmed.match(NGN_PATTERN);
  if (currencyMatch) {
    const kobo = decimalPartsToKobo(currencyMatch[1]);
    if (kobo !== null) {
      return kobo;
    }
  }

  const plainMatch = trimmed.match(PLAIN_DECIMAL_PATTERN);
  if (plainMatch) {
    const kobo = decimalPartsToKobo(plainMatch[1]);
    if (kobo !== null) {
      return kobo;
    }
  }

  throw new Error(`Unable to parse NGN numeric value: ${value}`);
}

export function koboToNgnString(kobo: number): string {
  if (!Number.isSafeInteger(kobo)) {
    throw new Error(`Expected integer kobo amount, received: ${kobo}`);
  }
  const isNegative = kobo < 0;
  const abs = Math.abs(kobo);
  const naira = Math.floor(abs / 100);
  const remainder = abs % 100;
  return `${isNegative ? "-" : ""}${naira}.${String(remainder).padStart(2, "0")}`;
}

export function formatNgn(kobo: number, options?: { showSign?: boolean }): string {
  if (!Number.isSafeInteger(kobo)) {
    throw new Error(`Expected integer kobo amount, received: ${kobo}`);
  }
  const isNegative = kobo < 0;
  const abs = Math.abs(kobo);
  const naira = Math.floor(abs / 100);
  const remainder = abs % 100;
  const grouped = naira.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const prefix = isNegative ? "-₦" : options?.showSign && kobo > 0 ? "+₦" : "₦";
  return `${prefix}${grouped}.${String(remainder).padStart(2, "0")}`;
}

export function formatNgnCompact(kobo: number): string {
  const naira = kobo / 100;
  const abs = Math.abs(naira);
  const sign = naira < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    return `${sign}₦${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}₦${(abs / 1_000).toFixed(0)}K`;
  }
  return formatNgn(kobo);
}
