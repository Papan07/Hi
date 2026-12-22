interface BrandLogoProps {
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  surface?: "plain" | "pill";
  tone?: "default" | "light";
  className?: string;
}

/**
 * Hiee! brand logo powered by /public/logo.png (or /public/logo-light.png on dark backgrounds).
 */
export function BrandLogo({
  size = "md",
  surface = "plain",
  tone = "default",
  className = "",
}: BrandLogoProps) {
  const heightClass =
    size === "sm"
      ? "h-9 sm:h-10"
      : size === "lg"
        ? "h-12 sm:h-14"
        : size === "xl"
          ? "h-14 sm:h-16 lg:h-20"
          : size === "2xl"
            ? "h-16 sm:h-20"
            : "h-11 sm:h-12";

  const wrapperClass =
    surface === "pill"
      ? "inline-flex items-center justify-center rounded-2xl bg-white/95 px-3.5 py-1.5 shadow-[0_10px_28px_rgba(42,31,61,0.10)] ring-1 ring-[#58486B]/12 backdrop-blur-sm select-none"
      : "inline-flex items-center justify-center select-none";

  const src = tone === "light" ? "/logo-light.png" : "/logo.png";

  return (
    <div className={`${wrapperClass} ${className}`.trim()}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Hiee! logo"
        className={`${heightClass} w-auto object-contain`}
      />
    </div>
  );
}
