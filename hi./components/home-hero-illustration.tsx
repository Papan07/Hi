export function HomeHeroIllustration() {
  return (
    <div className="auth-fade-up relative mx-auto flex w-full max-w-[660px] items-center justify-center select-none xl:max-w-[720px]">
      <svg
        viewBox="0 0 640 460"
        className="h-auto w-full"
        role="img"
        aria-label="Friends chatting on laptops, sitting on a beanbag and atop a giant smartphone with speech bubbles and paper planes on Hiee!"
      >
        {/* Ground oval shadow */}
        <ellipse cx="320" cy="404" rx="268" ry="28" fill="#C9D7DB" />

        {/* Subtle grass tufts on the ground */}
        <path
          d="M112 402 q-4-8 -10-2 q2-10 6-12 q4 4 4 12 q4-8 8-2"
          fill="none"
          stroke="#9BB0B4"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M312 414 q-3-7 -8-2 q2-9 5-10 q3 3 3 10 q3-7 7-2"
          fill="none"
          stroke="#9BB0B4"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M498 402 q-4-8 -10-2 q2-10 6-12 q4 4 4 12 q4-8 8-2"
          fill="none"
          stroke="#9BB0B4"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Back botanical leaves & twigs */}
        <g className="auth-leaf-left">
          {/* Thin olive twig */}
          <path
            d="M158 360 C138 286, 134 210, 146 132"
            stroke="#9EB3AD"
            strokeWidth="2.2"
            fill="none"
          />
          <ellipse cx="136" cy="172" rx="10" ry="5" transform="rotate(-35 136 172)" fill="#B0C2BD" />
          <ellipse cx="154" cy="158" rx="9" ry="4.5" transform="rotate(28 154 158)" fill="#B0C2BD" />
          <ellipse cx="133" cy="204" rx="11" ry="5" transform="rotate(-30 133 204)" fill="#B0C2BD" />
          <ellipse cx="156" cy="192" rx="10" ry="4.5" transform="rotate(25 156 192)" fill="#B0C2BD" />
          <ellipse cx="144" cy="128" rx="8" ry="4" transform="rotate(-12 144 128)" fill="#B0C2BD" />

          {/* Tall sage leaf */}
          <path
            d="M214 388 C166 320, 144 236, 172 184 C208 220, 224 304, 224 388 Z"
            fill="#99B0AA"
          />
          {/* Wide olive leaf */}
          <path
            d="M196 388 C118 358, 92 292, 126 254 C160 250, 206 312, 206 388 Z"
            fill="#D4DBA6"
            fillOpacity="0.82"
          />
        </g>

        <g className="auth-leaf-right">
          {/* Right sage leaves */}
          <path
            d="M428 388 C446 300, 480 218, 526 176 C536 236, 502 324, 444 388 Z"
            fill="#99B0AA"
          />
          <path
            d="M444 390 C486 350, 524 306, 536 266 C504 276, 466 326, 444 390 Z"
            fill="#B7C8C3"
          />
        </g>

        {/* Left floating notification badges ("1") */}
        <g className="auth-float-orb">
          <circle cx="96" cy="134" r="16" fill="#D6815D" />
          <text
            x="96"
            y="140"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="16"
            fontWeight="800"
          >
            1
          </text>
        </g>
        <g className="auth-float-orb-delay">
          <circle cx="76" cy="178" r="13" fill="#D6815D" />
          <text
            x="76"
            y="183"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="13"
            fontWeight="800"
          >
            1
          </text>
        </g>
        <g className="auth-float-orb" style={{ animationDelay: "1.1s" }}>
          <circle cx="98" cy="214" r="10" fill="#D6815D" />
          <text
            x="98"
            y="218"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="800"
          >
            1
          </text>
        </g>

        {/* Curved dashed trail + Left flying white paper plane */}
        <path
          d="M72 340 C58 312, 74 286, 102 272"
          fill="none"
          stroke="#6A7E99"
          strokeWidth="2.2"
          strokeDasharray="5 5"
          strokeLinecap="round"
        />
        <g className="auth-float-slow">
          <polygon points="88,244 134,258 96,282 98,264" fill="#FFFFFF" />
          <polygon points="88,244 134,258 98,264" fill="#EEF3F2" />
        </g>

        {/* Giant Centered Smartphone Frame */}
        <rect
          x="236"
          y="104"
          width="176"
          height="294"
          rx="22"
          fill="#58486B"
        />
        <rect
          x="247"
          y="115"
          width="154"
          height="272"
          rx="14"
          fill="#A3BEE6"
        />

        {/* Avatar silhouettes inside the phone screen */}
        {/* Top-right avatar */}
        <circle cx="378" cy="158" r="9" fill="#58486B" />
        <path d="M362 184 C362 171, 394 171, 394 184 Z" fill="#58486B" />

        {/* Middle-left avatar */}
        <circle cx="272" cy="242" r="9" fill="#58486B" />
        <path d="M256 268 C256 255, 288 255, 288 268 Z" fill="#58486B" />

        {/* Bottom-right avatar */}
        <circle cx="378" cy="340" r="9" fill="#58486B" />
        <path d="M362 366 C362 353, 394 353, 394 366 Z" fill="#58486B" />

        {/* Chat Bubble 1 (Top-left olive-lime oval bubble) */}
        <g className="auth-bubble-left">
          <rect
            x="212"
            y="84"
            width="134"
            height="94"
            rx="46"
            fill="#D4DBA6"
            stroke="#58486B"
            strokeWidth="1.5"
          />
          <polygon points="312,168 332,160 344,182" fill="#D4DBA6" />
          <rect x="248" y="120" width="54" height="5" rx="2.5" fill="#FFFFFF" />
          <rect x="248" y="132" width="66" height="5" rx="2.5" fill="#FFFFFF" />
        </g>

        {/* Chat Bubble 2 (Middle-right terracotta oval bubble) */}
        <g className="auth-bubble-right">
          <rect
            x="306"
            y="194"
            width="134"
            height="94"
            rx="46"
            fill="#D6815D"
            stroke="#58486B"
            strokeWidth="1.5"
          />
          <polygon points="320,272 340,280 302,292" fill="#D6815D" />
          <rect x="342" y="228" width="64" height="5" rx="2.5" fill="#FFFFFF" />
          <rect x="342" y="240" width="64" height="5" rx="2.5" fill="#FFFFFF" />
          <rect x="342" y="252" width="52" height="5" rx="2.5" fill="#FFFFFF" />
        </g>

        {/* Chat Bubble 3 (Bottom-left olive-lime oval bubble) */}
        <g className="auth-bubble-left" style={{ animationDelay: "0.7s" }}>
          <rect
            x="228"
            y="300"
            width="116"
            height="80"
            rx="38"
            fill="#D4DBA6"
            stroke="#58486B"
            strokeWidth="1.5"
          />
          <polygon points="316,368 334,360 344,380" fill="#D4DBA6" />
          <rect x="256" y="330" width="54" height="4.5" rx="2.25" fill="#FFFFFF" />
          <rect x="256" y="341" width="62" height="4.5" rx="2.25" fill="#FFFFFF" />
          <rect x="256" y="352" width="46" height="4.5" rx="2.25" fill="#FFFFFF" />
        </g>

        {/* Top-Right Flying White Paper Plane with looped dashed trail */}
        <path
          d="M446 92 C466 116, 488 94, 476 80 C464 68, 456 96, 496 74"
          fill="none"
          stroke="#6A7E99"
          strokeWidth="2.2"
          strokeDasharray="5 5"
          strokeLinecap="round"
        />
        <g className="auth-float-slow" style={{ animationDelay: "0.5s" }}>
          <polygon points="502,52 574,20 542,96 530,68" fill="#FFFFFF" />
          <polygon points="502,52 574,20 530,68" fill="#EEF3F2" />
        </g>

        {/* Floating Typing Bubble ("•••") on top-right of phone */}
        <g className="auth-bubble-right" style={{ animationDelay: "0.3s" }}>
          <rect
            x="456"
            y="112"
            width="74"
            height="46"
            rx="16"
            fill="#FFFFFF"
            stroke="#C9D7DB"
            strokeWidth="1.5"
          />
          <polygon points="468,156 484,156 462,172" fill="#FFFFFF" />
          <circle
            cx="477"
            cy="135"
            r="4.5"
            fill="#36558F"
            className="auth-dot-wave"
          />
          <circle
            cx="493"
            cy="135"
            r="4.5"
            fill="#58486B"
            className="auth-dot-wave"
            style={{ animationDelay: "0.18s" }}
          />
          <circle
            cx="509"
            cy="135"
            r="4.5"
            fill="#D6815D"
            className="auth-dot-wave"
            style={{ animationDelay: "0.36s" }}
          />
        </g>

        {/* Person 1: Sitting ON TOP of the Phone with a Laptop */}
        <g className="auth-character-bob">
          {/* Dangling legs */}
          <path
            d="M366 96 L402 108 L412 146"
            fill="none"
            stroke="#4A668A"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M358 100 L388 114 L394 150"
            fill="none"
            stroke="#36558F"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Shoes */}
          <ellipse cx="415" cy="148" rx="6" ry="3.5" fill="#271C3A" />
          <ellipse cx="396" cy="152" rx="6" ry="3.5" fill="#271C3A" />
          {/* Torso */}
          <rect x="352" y="54" width="32" height="48" rx="15" fill="#7FA5D8" />
          {/* Head */}
          <circle cx="372" cy="36" r="13" fill="#EEBA98" />
          <path
            d="M359 35 C359 22, 385 22, 385 35 C379 29, 366 29, 359 35 Z"
            fill="#271C3A"
          />
          {/* Laptop on lap */}
          <polygon points="384,82 416,82 409,102 379,102" fill="#271C3A" />
          <rect x="372" y="100" width="36" height="4.5" rx="2.2" fill="#4C3A5B" />
        </g>

        {/* Person 2: Cross-legged on the Left with Laptop */}
        <g
          className="auth-character-bob"
          style={{ animationDelay: "0.35s" }}
        >
          {/* Crossed legs */}
          <ellipse cx="190" cy="388" rx="48" ry="16" fill="#6E99CC" />
          <ellipse cx="190" cy="396" rx="14" ry="5.5" fill="#271C3A" />
          {/* Torso */}
          <rect x="172" y="324" width="38" height="58" rx="18" fill="#DF8D6B" />
          {/* Arms holding laptop */}
          <path
            d="M174 342 Q162 362 180 370"
            fill="none"
            stroke="#EEBA98"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M208 342 Q220 362 204 370"
            fill="none"
            stroke="#EEBA98"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {/* Head */}
          <circle cx="191" cy="306" r="14" fill="#EEBA98" />
          <path
            d="M177 304 C177 290, 205 290, 205 304 C198 298, 184 298, 177 304 Z"
            fill="#271C3A"
          />
          {/* Laptop */}
          <rect x="174" y="356" width="38" height="24" rx="3" fill="#58486B" />
          <rect x="170" y="378" width="46" height="4.5" rx="2.2" fill="#271C3A" />
        </g>

        {/* Person 3: Seated on Terracotta Beanbag Chair on the Right */}
        <g
          className="auth-character-bob"
          style={{ animationDelay: "0.65s" }}
        >
          {/* Beanbag chair */}
          <path
            d="M428 402 C424 346, 444 300, 496 304 C534 306, 548 346, 536 402 C508 414, 456 414, 428 402 Z"
            fill="#DF8D6B"
          />
          {/* Seated legs */}
          <path
            d="M474 336 L444 352 L444 398"
            fill="none"
            stroke="#58486B"
            strokeWidth="18"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M484 342 L458 358 L458 402"
            fill="none"
            stroke="#4A3C5B"
            strokeWidth="18"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Shoes */}
          <ellipse cx="442" cy="400" rx="7" ry="4" fill="#271C3A" />
          <ellipse cx="456" cy="404" rx="7" ry="4" fill="#271C3A" />
          {/* Torso */}
          <rect x="462" y="276" width="42" height="64" rx="20" fill="#7FA18F" />
          {/* Head + beard */}
          <circle cx="482" cy="258" r="14" fill="#EEBA98" />
          <path
            d="M468 256 C468 242, 496 242, 496 256 C489 250, 475 250, 468 256 Z"
            fill="#271C3A"
          />
          <path
            d="M473 264 Q482 274 491 264"
            fill="none"
            stroke="#271C3A"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* Laptop */}
          <polygon points="434,308 468,308 476,332 442,332" fill="#A3BEE6" />
          <rect x="442" y="330" width="40" height="4.5" rx="2.2" fill="#58486B" />
        </g>
      </svg>
    </div>
  );
}
