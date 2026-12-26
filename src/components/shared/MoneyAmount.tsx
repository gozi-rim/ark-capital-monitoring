import { formatNgn } from "@/lib/ingestion/money";

export function MoneyAmount({
  kobo,
  showSign = false,
  mutedDecimals = true,
  className = "",
}: {
  kobo: number;
  showSign?: boolean;
  mutedDecimals?: boolean;
  className?: string;
}) {
  const formatted = formatNgn(kobo, { showSign });
  const dotIndex = formatted.lastIndexOf(".");

  if (!mutedDecimals || dotIndex === -1) {
    return (
      <span className={`tabular-nums whitespace-nowrap ${className}`}>
        {formatted}
      </span>
    );
  }

  const whole = formatted.slice(0, dotIndex);
  const fraction = formatted.slice(dotIndex);

  return (
    <span className={`tabular-nums whitespace-nowrap ${className}`}>
      {whole}
      <span className="text-[0.82em] font-normal text-ink-muted">{fraction}</span>
    </span>
  );
}
