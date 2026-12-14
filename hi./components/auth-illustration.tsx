import { BrandLogo } from "@/components/brand-logo";
import { TypewriterText } from "@/components/typewriter-text";

const CHAT_TAGLINES = [
  "Where every chat sparks a connection.",
  "Instant messages. Real conversations.",
  "Say H!. and stay close to your circle.",
];

interface AuthIllustrationProps {
  compact?: boolean;
}

export function AuthIllustration({ compact = false }: AuthIllustrationProps) {
  return (
    <div
      className={`sticky top-0 z-10 flex w-full flex-col items-center justify-between overflow-hidden bg-[#FCE6CF] px-6 pt-6 select-none lg:static lg:z-auto lg:min-h-screen lg:px-12 lg:py-14 ${
        compact ? "pb-12" : "min-h-[100dvh] pb-28 lg:pb-14"
      }`}
    >
      {/* Top-left ringed planet */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 220"
        className="auth-float-slow pointer-events-none absolute -top-10 -left-10 h-32 w-32 sm:h-40 sm:w-40 lg:h-52 lg:w-52"
      >
        <defs>
          <linearGradient id="planetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D66870" />
            <stop offset="100%" stopColor="#7C204C" />
          </linearGradient>
        </defs>
        <circle cx="95" cy="95" r="78" fill="url(#planetGrad)" />
        <ellipse
          cx="95"
          cy="95"
          rx="105"
          ry="24"
          transform="rotate(28 95 95)"
          fill="none"
          stroke="#FCEFE3"
          strokeOpacity="0.65"
          strokeWidth="1.5"
        />
      </svg>

      {/* Bottom-right subtle orb (desktop) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 140 140"
        className="auth-float-orb-delay pointer-events-none absolute -right-4 -bottom-10 hidden h-32 w-32 opacity-75 lg:block"
      >
        <defs>
          <linearGradient id="bottomOrb" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#FCE6CF" />
            <stop offset="100%" stopColor="#B86B8B" />
          </linearGradient>
        </defs>
        <circle cx="70" cy="70" r="60" fill="url(#bottomOrb)" />
      </svg>

      {/* Decorative stars & streaks */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 600"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="orbA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D8746A" />
            <stop offset="100%" stopColor="#78214B" />
          </linearGradient>
          <linearGradient id="orbB" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5CCB4" />
            <stop offset="100%" stopColor="#9C3F69" />
          </linearGradient>
        </defs>

        {/* Floating orbs */}
        <circle
          cx="378"
          cy="145"
          r="18"
          fill="url(#orbA)"
          className="auth-float-orb"
        />
        <circle
          cx="445"
          cy="296"
          r="13"
          fill="url(#orbA)"
          className="auth-float-orb-delay"
        />
        <circle
          cx="102"
          cy="430"
          r="9"
          fill="url(#orbB)"
          className="auth-float-orb"
        />

        {/* Streaks */}
        <line
          x1="465"
          y1="95"
          x2="495"
          y2="68"
          stroke="#A65E6F"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <line
          x1="406"
          y1="176"
          x2="432"
          y2="152"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.85"
        />
        <line
          x1="108"
          y1="382"
          x2="146"
          y2="346"
          stroke="#B5757C"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Twinkling space dots */}
        <circle
          cx="245"
          cy="84"
          r="2.2"
          fill="#8C395A"
          className="auth-twinkle"
        />
        <circle
          cx="332"
          cy="112"
          r="2"
          fill="#8C395A"
          className="auth-twinkle"
          style={{ animationDelay: "0.7s" }}
        />
        <circle
          cx="495"
          cy="168"
          r="2.5"
          fill="#8C395A"
          className="auth-twinkle"
          style={{ animationDelay: "1.4s" }}
        />
        <circle
          cx="145"
          cy="222"
          r="2.5"
          fill="#8C395A"
          className="auth-twinkle"
          style={{ animationDelay: "0.4s" }}
        />
        <circle
          cx="520"
          cy="365"
          r="2"
          fill="#8C395A"
          className="auth-twinkle"
          style={{ animationDelay: "1.9s" }}
        />
        <circle
          cx="88"
          cy="292"
          r="2"
          fill="#8C395A"
          className="auth-twinkle"
          style={{ animationDelay: "1.1s" }}
        />
        <circle
          cx="475"
          cy="462"
          r="2.2"
          fill="#8C395A"
          className="auth-twinkle"
          style={{ animationDelay: "0.3s" }}
        />
        <circle
          cx="185"
          cy="150"
          r="1.8"
          fill="#FFFFFF"
          className="auth-twinkle"
          style={{ animationDelay: "1.6s" }}
        />
        <circle
          cx="430"
          cy="235"
          r="1.8"
          fill="#FFFFFF"
          className="auth-twinkle"
          style={{ animationDelay: "0.9s" }}
        />
      </svg>

      {/* Top brand logo (mobile top-right plain, desktop center-top plain) */}
      <div className="relative z-20 mb-3 flex w-full flex-col items-end lg:mb-0 lg:items-center">
        <div className="lg:hidden">
          <BrandLogo size="sm" surface="plain" />
        </div>
        <div className="hidden lg:block">
          <BrandLogo size="md" surface="plain" />
        </div>
      </div>

      {/* Center group: halo circle + skeleton illustration + typewriter tagline right below circle */}
      <div className="relative z-10 my-auto flex w-full flex-col items-center">
        <div
          className={`auth-fade-up relative flex w-full items-center justify-center ${
            compact
              ? "max-w-[250px] sm:max-w-[290px] lg:max-w-[440px]"
              : "max-w-[280px] sm:max-w-[320px] lg:max-w-[440px]"
          }`}
        >
          {/* Photo circle halo aligned directly behind illustration */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute aspect-square w-[82%] rounded-full bg-[#F6D1B8]/75"
          />
          <svg
            viewBox="0 0 460 360"
            className="relative z-10 h-auto w-full drop-shadow-xs"
            role="img"
            aria-label="Illustration of character logging in with email OTP and password"
          >
          {/* Back leaves */}
          <g className="auth-leaf-left">
            <path
              d="M170 302 C145 270, 128 242, 134 218 C154 234, 170 264, 180 302 Z"
              fill="#C95957"
            />
            <path
              d="M185 304 C166 266, 162 232, 174 205 C190 232, 198 268, 195 304 Z"
              fill="#E39B4B"
            />
          </g>
          <g className="auth-leaf-right">
            <path
              d="M292 302 C314 270, 328 240, 322 214 C304 232, 290 264, 282 302 Z"
              fill="#E39B4B"
            />
            <path
              d="M276 304 C296 268, 304 236, 294 210 C278 234, 270 268, 268 304 Z"
              fill="#C95957"
            />
          </g>

          {/* Animated skeleton character */}
          <g className="auth-character-bob">
            {/* Typing left arm + skeletal fingers */}
            <g className="auth-type-left">
              <path
                d="M174 202 C152 216, 152 242, 182 248"
                fill="none"
                stroke="#3D314A"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M174 202 C152 216, 152 242, 182 248"
                fill="none"
                stroke="#F4EFE8"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
              <circle
                cx="185"
                cy="247"
                r="5.5"
                fill="#F4EFE8"
                stroke="#3D314A"
                strokeWidth="2.2"
              />
              <circle
                cx="192"
                cy="249"
                r="4"
                fill="#F4EFE8"
                stroke="#3D314A"
                strokeWidth="2"
              />
            </g>

            {/* Typing right arm + skeletal fingers */}
            <g className="auth-type-right">
              <path
                d="M286 202 C308 216, 308 242, 278 248"
                fill="none"
                stroke="#3D314A"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M286 202 C308 216, 308 242, 278 248"
                fill="none"
                stroke="#F4EFE8"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
              <circle
                cx="275"
                cy="247"
                r="5.5"
                fill="#F4EFE8"
                stroke="#3D314A"
                strokeWidth="2.2"
              />
              <circle
                cx="268"
                cy="249"
                r="4"
                fill="#F4EFE8"
                stroke="#3D314A"
                strokeWidth="2"
              />
            </g>

            {/* Spine */}
            <rect
              x="221"
              y="174"
              width="18"
              height="72"
              rx="7"
              fill="#F4EFE8"
              stroke="#3D314A"
              strokeWidth="2.5"
            />
            <line
              x1="223"
              y1="190"
              x2="237"
              y2="190"
              stroke="#3D314A"
              strokeWidth="2"
            />
            <line
              x1="223"
              y1="204"
              x2="237"
              y2="204"
              stroke="#3D314A"
              strokeWidth="2"
            />
            <line
              x1="223"
              y1="218"
              x2="237"
              y2="218"
              stroke="#3D314A"
              strokeWidth="2"
            />
            <line
              x1="223"
              y1="232"
              x2="237"
              y2="232"
              stroke="#3D314A"
              strokeWidth="2"
            />

            {/* Clavicle / shoulders */}
            <path
              d="M175 186 Q230 174 285 186"
              fill="none"
              stroke="#3D314A"
              strokeWidth="11"
              strokeLinecap="round"
            />
            <path
              d="M175 186 Q230 174 285 186"
              fill="none"
              stroke="#F4EFE8"
              strokeWidth="7.5"
              strokeLinecap="round"
            />

            {/* Ribs */}
            {[0, 1, 2, 3].map((row) => {
              const y = 195 + row * 12;
              const spread = 42 - row * 4;
              return (
                <g key={row}>
                  <path
                    d={`M222 ${y} C${222 - spread * 0.7} ${y - 3}, ${222 - spread} ${y + 6}, ${222 - spread * 0.72} ${y + 10}`}
                    fill="none"
                    stroke="#3D314A"
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M222 ${y} C${222 - spread * 0.7} ${y - 3}, ${222 - spread} ${y + 6}, ${222 - spread * 0.72} ${y + 10}`}
                    fill="none"
                    stroke="#F4EFE8"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M238 ${y} C${238 + spread * 0.7} ${y - 3}, ${238 + spread} ${y + 6}, ${238 + spread * 0.72} ${y + 10}`}
                    fill="none"
                    stroke="#3D314A"
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M238 ${y} C${238 + spread * 0.7} ${y - 3}, ${238 + spread} ${y + 6}, ${238 + spread * 0.72} ${y + 10}`}
                    fill="none"
                    stroke="#F4EFE8"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Skull with subtle typing head nod */}
            <g className="auth-head-type">
              <path
                d="M188 122 C188 86, 272 86, 272 122 C272 138, 263 148, 256 154 L256 168 C256 174, 248 178, 230 178 C212 178, 204 174, 204 168 L204 154 C197 148, 188 138, 188 122 Z"
                fill="#F4EFE8"
                stroke="#3D314A"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Eye sockets */}
              <ellipse cx="212" cy="128" rx="11" ry="13" fill="#2A2238" />
              <ellipse cx="248" cy="128" rx="11" ry="13" fill="#2A2238" />
              {/* Nose cavity */}
              <path d="M230 136 L225 147 L235 147 Z" fill="#2A2238" />
              {/* Teeth */}
              <rect
                x="212"
                y="156"
                width="36"
                height="12"
                rx="4"
                fill="#FFFFFF"
                stroke="#3D314A"
                strokeWidth="2"
              />
              <line
                x1="221"
                y1="156"
                x2="221"
                y2="168"
                stroke="#3D314A"
                strokeWidth="1.8"
              />
              <line
                x1="230"
                y1="156"
                x2="230"
                y2="168"
                stroke="#3D314A"
                strokeWidth="1.8"
              />
              <line
                x1="239"
                y1="156"
                x2="239"
                y2="168"
                stroke="#3D314A"
                strokeWidth="1.8"
              />
            </g>
          </g>

          {/* Laptop with subtle keystroke vibration */}
          <g className="auth-laptop-tap">
            <rect
              x="164"
              y="240"
              width="132"
              height="72"
              rx="8"
              fill="#DCE2EC"
              stroke="#B4BECE"
              strokeWidth="2"
            />
            <rect x="154" y="308" width="152" height="10" rx="5" fill="#B9C3D4" />
            {/* Mini skull emblem on laptop */}
            <circle
              cx="230"
              cy="274"
              r="12"
              fill="#FFFFFF"
              stroke="#8B95A8"
              strokeWidth="1.5"
            />
            <rect
              x="224"
              y="281"
              width="12"
              height="6"
              rx="2"
              fill="#FFFFFF"
              stroke="#8B95A8"
              strokeWidth="1.5"
            />
            <circle cx="226" cy="274" r="2.2" fill="#4A425A" />
            <circle cx="234" cy="274" r="2.2" fill="#4A425A" />
          </g>

          {/* Foreground botanical leaves */}
          <g className="auth-leaf-left">
            <path
              d="M168 318 C134 300, 120 278, 124 256 C146 270, 160 292, 174 318 Z"
              fill="#73234D"
            />
            <path
              d="M180 318 C156 296, 148 274, 158 258 C172 276, 182 298, 186 318 Z"
              fill="#DF7B40"
            />
          </g>
          <g className="auth-leaf-right">
            <path
              d="M292 318 C326 300, 340 278, 336 256 C314 270, 300 292, 286 318 Z"
              fill="#73234D"
            />
            <path
              d="M280 318 C304 296, 312 274, 302 258 C288 276, 278 298, 274 318 Z"
              fill="#DF7B40"
            />
          </g>

          {/* Left Password speech bubble */}
          <g className="auth-bubble-left">
            <rect x="64" y="138" width="106" height="44" rx="8" fill="#5A1C46" />
            <polygon points="150,182 162,182 162,194" fill="#5A1C46" />
            {[0, 1, 2, 3, 4, 5, 6].map((dot) => (
              <circle
                key={dot}
                cx={82 + dot * 11.5}
                cy="160"
                r="3.2"
                fill="#FFFFFF"
                className="auth-dot-wave"
                style={{ animationDelay: `${dot * 0.14}s` }}
              />
            ))}
          </g>

          {/* Right OTP speech bubble */}
          <g className="auth-bubble-right">
            <rect x="290" y="156" width="104" height="44" rx="8" fill="#5A1C46" />
            <polygon points="298,200 310,200 298,212" fill="#5A1C46" />
            {[0, 1, 2, 3, 4, 5].map((dot) => (
              <circle
                key={dot}
                cx={313 + dot * 11.5}
                cy="178"
                r="3.2"
                fill="#FFFFFF"
                className="auth-dot-wave"
                style={{ animationDelay: `${0.4 + dot * 0.14}s` }}
              />
            ))}
          </g>
        </svg>
        </div>

        {/* Tagline with typewriter animation directly below photo circle */}
        <div className="auth-fade-up relative z-10 mt-3 text-center lg:mt-6">
          <h2 className="min-h-[26px] text-sm font-bold tracking-tight text-[#5A1C46] sm:text-base lg:min-h-[38px] lg:text-[26px]">
            <TypewriterText phrases={CHAT_TAGLINES} />
          </h2>
          <p className="mt-1.5 hidden text-sm font-medium text-[#702A55] sm:text-[15px] lg:block">
            Join rooms, share moments, and chat in real time for free
          </p>
        </div>
      </div>

      <div className="hidden lg:block lg:h-2" />
    </div>
  );
}
