interface BrandLogoProps {
  size?: "sm" | "md";
  surface?: "plain" | "pill";
}

/**
 * Animated H!. chat brand logo with chat-bubble icon and wordmark.
 */
export function BrandLogo({ size = "md", surface = "plain" }: BrandLogoProps) {
  const iconSize = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  const textSize = size === "sm" ? "text-xl" : "text-2xl";
  const wrapperClass =
    surface === "pill"
      ? "inline-flex items-center gap-2.5 rounded-2xl bg-white/95 px-3.5 py-2 shadow-[0_10px_28px_rgba(90,28,70,0.18)] ring-1 ring-[#78244C]/15 backdrop-blur-sm select-none"
      : "inline-flex items-center gap-2.5 select-none";

  return (
    <div className={wrapperClass}>
      <div
        className={`h-logo-badge relative flex ${iconSize} items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] shadow-sm ring-2 ring-[#FCE6CF]/80`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 36 36"
          className="h-[72%] w-[72%]"
          fill="none"
        >
          {/* Chat bubble silhouette */}
          <path
            d="M7 9.5C7 7.567 8.567 6 10.5 6H25.5C27.433 6 29 7.567 29 9.5V21.5C29 23.433 27.433 25 25.5 25H14.2L9.4 29.2C8.75 29.77 7.75 29.31 7.75 28.45V24.95C7.3 24.4 7 23.7 7 22.9V9.5Z"
            fill="#FCE6CF"
          />
          {/* Stylized H inside bubble */}
          <path
            d="M12.5 11.5V19.5M18.5 11.5V19.5M12.5 15.5H18.5"
            stroke="#5A1C46"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Exclamation mark */}
          <path
            d="M23 11.5V16"
            stroke="#B84457"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <circle cx="23" cy="19" r="1.25" fill="#B84457" />
        </svg>
      </div>

      <span
        className={`${textSize} font-extrabold tracking-tight text-[#4A1338]`}
      >
        H
        <span className="h-logo-exclaim text-[#9E325B]">!</span>
        <span className="text-[#D4656E]">.</span>
      </span>
    </div>
  );
}
