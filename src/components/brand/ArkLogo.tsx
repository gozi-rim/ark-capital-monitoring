export type ArkLogoSize = "sm" | "md" | "lg";

const MARK_SIZE_CLASSES: Record<ArkLogoSize, string> = {
  sm: "h-6 w-6",
  md: "h-7 w-7",
  lg: "h-8 w-8",
};

const WORDMARK_SIZE_CLASSES: Record<ArkLogoSize, string> = {
  sm: "text-[14.5px]",
  md: "text-[15px]",
  lg: "text-[16.5px]",
};

export function ArkLogoMark({
  size = "sm",
  inverted = false,
  className = "",
}: {
  size?: ArkLogoSize;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${MARK_SIZE_CLASSES[size]} shrink-0 ${className}`}
    >
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="7.5"
        fill={inverted ? "#FFFFFF" : "#0F2942"}
        stroke={inverted ? "#E9EEF5" : "rgba(255,255,255,0.12)"}
        strokeWidth="1"
      />
      <path
        d="M6.8 24.5L14.1 7.2H17.9L25.2 24.5H21.1L16 11.9L10.9 24.5H6.8Z"
        fill={inverted ? "#0F2942" : "#FFFFFF"}
      />
      <path
        d="M13.5 24.5L16 18.2L18.5 24.5H13.5Z"
        fill={inverted ? "#1B4F8A" : "#7CB1DE"}
      />
    </svg>
  );
}

export function ArkLogo({
  size = "sm",
  inverted = false,
  className = "",
  textClassName = "",
}: {
  size?: ArkLogoSize;
  inverted?: boolean;
  className?: string;
  textClassName?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <ArkLogoMark size={size} inverted={inverted} />
      <span
        className={`${WORDMARK_SIZE_CLASSES[size]} font-semibold tracking-[-0.025em] ${
          inverted ? "text-white" : "text-ink-primary"
        } ${textClassName}`}
      >
        Ark Capital
      </span>
    </span>
  );
}
