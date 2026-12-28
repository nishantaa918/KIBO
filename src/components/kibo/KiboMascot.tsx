"use client";

import React, { useEffect, useState } from "react";
import type { PersonalityDimension } from "@/lib/kibo/constants";

interface KiboMascotProps {
  isSleeping: boolean;
  isStudying?: boolean;
  energy: number;
  happiness: number;
  dominantTrait: PersonalityDimension;
  reaction: "pet" | "treat" | "play" | "celebrate" | null;
  onPet: () => void;
  scarfColor?: string;
  accessory?: string | null;
}

export function KiboMascot({
  isSleeping,
  isStudying = false,
  energy,
  happiness,
  dominantTrait,
  reaction,
  onPet,
  scarfColor,
  accessory = null,
}: KiboMascotProps) {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (isSleeping) return;
    const interval = setInterval(() => {
      setBlinking(true);
      setTimeout(() => setBlinking(false), 160);
    }, 3800);
    return () => clearInterval(interval);
  }, [isSleeping]);

  const isTired = !isSleeping && energy < 25;
  const isEcstatic =
    reaction === "pet" ||
    reaction === "treat" ||
    reaction === "play" ||
    reaction === "celebrate" ||
    happiness >= 85;

  const bodyAnimClass = isSleeping
    ? "animate-kibo-sleep"
    : reaction
    ? "animate-kibo-bounce"
    : "animate-kibo-breathe";

  // Trait accent colors
  const accentMap: Record<PersonalityDimension, string> = {
    curiosity: "#4A5D8F",
    playfulness: "#D9822B",
    discipline: "#3A7D5C",
    confidence: "#7C5295",
    friendliness: "#C26D4A",
  };
  const traitColor = accentMap[dominantTrait];

  return (
    <button
      type="button"
      onClick={onPet}
      aria-label="Pet KIBO"
      title={isSleeping ? "KIBO is sleeping peacefully" : "Click to give KIBO a gentle head pat"}
      className="group relative flex cursor-pointer items-center justify-center focus:outline-none"
    >
      {/* Floating reaction particles */}
      {reaction === "pet" && (
        <div className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 flex gap-2">
          <span className="animate-kibo-celebrate text-rose-500 text-lg font-semibold">♥</span>
          <span className="animate-kibo-celebrate text-amber-500 text-sm font-semibold">✦</span>
        </div>
      )}
      {reaction === "treat" && (
        <div className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 flex gap-2">
          <span className="animate-kibo-celebrate text-amber-500 text-base font-bold">★</span>
          <span className="animate-kibo-celebrate text-emerald-500 text-sm font-bold">yum!</span>
        </div>
      )}
      {reaction === "celebrate" && (
        <div className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 flex gap-3">
          <span className="animate-kibo-celebrate text-amber-500 text-lg">✦</span>
          <span className="animate-kibo-celebrate text-emerald-500 text-lg">★</span>
          <span className="animate-kibo-celebrate text-indigo-400 text-base">✦</span>
        </div>
      )}

      {/* Sleeping Zzz */}
      {isSleeping && (
        <div className="pointer-events-none absolute -top-3 right-2 select-none font-mono-tabular font-semibold text-indigo-300 dark:text-indigo-200">
          <span className="animate-kibo-zzz-1 inline-block text-sm">z</span>
          <span className="animate-kibo-zzz-2 inline-block text-base ml-1">Z</span>
        </div>
      )}

      {/* Studying focus aura */}
      {isStudying && !isSleeping && (
        <div className="pointer-events-none absolute inset-0 rounded-full bg-emerald-400/15 blur-xl transition-opacity" />
      )}

      <svg
        viewBox="0 0 180 170"
        className={`h-40 w-44 sm:h-44 sm:w-48 drop-shadow-[0_10px_18px_rgba(27,36,48,0.12)] transition-transform duration-200 group-hover:scale-[1.03] ${bodyAnimClass}`}
      >
        {/* Ground shadow */}
        <ellipse cx="90" cy="154" rx="52" ry="9" fill="rgba(27,36,48,0.14)" />

        {/* Cozy curled tail */}
        <path
          d="M 128 130 C 156 126, 162 102, 146 95 C 134 90, 126 105, 124 120 Z"
          fill="#E8DEC9"
          stroke="#2E3746"
          strokeWidth="2.5"
        />
        <path
          d="M 146 95 C 155 98, 157 109, 148 113 C 142 110, 140 101, 146 95 Z"
          fill={traitColor}
          opacity="0.88"
        />

        {/* Ears */}
        <g>
          {/* Left ear */}
          <path
            d="M 46 66 L 34 28 C 33 23, 39 20, 44 24 L 68 48 Z"
            fill="#F4EDE0"
            stroke="#2E3746"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M 46 58 L 40 33 L 60 49 Z" fill="#E8B8A2" />

          {/* Right ear (tilted curiously when curious!) */}
          <path
            d={
              dominantTrait === "curiosity" && !isSleeping
                ? "M 134 66 L 151 27 C 153 22, 147 18, 141 23 L 112 48 Z"
                : "M 134 66 L 146 28 C 147 23, 141 20, 136 24 L 112 48 Z"
            }
            fill="#F4EDE0"
            stroke="#2E3746"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d={
              dominantTrait === "curiosity" && !isSleeping
                ? "M 133 58 L 144 33 L 120 49 Z"
                : "M 134 58 L 140 33 L 120 49 Z"
            }
            fill="#E8B8A2"
          />
        </g>

        {/* Forehead sprout / crest */}
        <path
          d="M 90 42 C 90 30, 99 23, 105 25 C 102 34, 96 39, 90 42 Z"
          fill={traitColor}
          stroke="#2E3746"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Main plush body & head silhouette */}
        <path
          d="M 42 98 C 40 60, 62 42, 90 42 C 118 42, 140 60, 138 98 C 142 128, 126 148, 90 148 C 54 148, 38 128, 42 98 Z"
          fill="#FAF5EB"
          stroke="#2E3746"
          strokeWidth="2.6"
        />

        {/* Soft belly oval */}
        <ellipse cx="90" cy="120" rx="28" ry="22" fill="#EFE7D6" />

        {/* Collar scarf / ribbon reflecting personality */}
        <path
          d="M 55 103 Q 90 116 125 103 Q 123 113 90 119 Q 57 113 55 103 Z"
          fill={scarfColor ?? traitColor}
          stroke="#2E3746"
          strokeWidth="2"
        />
        {dominantTrait === "confidence" && (
          <circle cx="90" cy="115" r="4.5" fill="#F4C95D" stroke="#2E3746" strokeWidth="1.5" />
        )}

        {/* Cheeks */}
        <ellipse
          cx="58"
          cy="90"
          rx="7"
          ry="4.2"
          fill="#F2A694"
          opacity={isSleeping ? 0.45 : 0.75}
        />
        <ellipse
          cx="122"
          cy="90"
          rx="7"
          ry="4.2"
          fill="#F2A694"
          opacity={isSleeping ? 0.45 : 0.75}
        />

        {/* Eyes */}
        {isSleeping ? (
          <g stroke="#2E3746" strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d="M 62 81 Q 69 86 76 81" />
            <path d="M 104 81 Q 111 86 118 81" />
          </g>
        ) : blinking ? (
          <g stroke="#2E3746" strokeWidth="2.6" strokeLinecap="round">
            <line x1="62" y1="81" x2="76" y2="81" />
            <line x1="104" y1="81" x2="118" y2="81" />
          </g>
        ) : isEcstatic && reaction ? (
          <g stroke="#2E3746" strokeWidth="2.8" strokeLinecap="round" fill="none">
            <path d="M 62 83 Q 69 74 76 83" />
            <path d="M 104 83 Q 111 74 118 83" />
          </g>
        ) : isTired ? (
          <g>
            <ellipse cx="69" cy="82" rx="6.5" ry="5" fill="#2E3746" />
            <line x1="61" y1="77" x2="77" y2="79" stroke="#FAF5EB" strokeWidth="3" />
            <ellipse cx="111" cy="82" rx="6.5" ry="5" fill="#2E3746" />
            <line x1="103" y1="79" x2="119" y2="77" stroke="#FAF5EB" strokeWidth="3" />
          </g>
        ) : (
          <g>
            <ellipse cx="69" cy="80" rx="6.8" ry="7.6" fill="#232B38" />
            <circle cx="66.8" cy="77.2" r="2.4" fill="#FFFFFF" />
            <circle cx="71.2" cy="82.5" r="1.1" fill="#FFFFFF" opacity="0.8" />

            <ellipse cx="111" cy="80" rx="6.8" ry="7.6" fill="#232B38" />
            <circle cx="108.8" cy="77.2" r="2.4" fill="#FFFFFF" />
            <circle cx="113.2" cy="82.5" r="1.1" fill="#FFFFFF" opacity="0.8" />
          </g>
        )}

        {/* Scholar glasses for high curiosity or active studying */}
        {(dominantTrait === "curiosity" || isStudying) && !isSleeping && (
          <g stroke="#4A5D8F" strokeWidth="1.9" fill="rgba(255,255,255,0.12)">
            <circle cx="69" cy="80" r="11" />
            <circle cx="111" cy="80" r="11" />
            <line x1="80" y1="80" x2="100" y2="80" />
          </g>
        )}

        {/* Nose & mouth */}
        <path d="M 87 87 L 93 87 L 90 91 Z" fill="#2E3746" />
        {isSleeping ? (
          <circle cx="90" cy="95" r="2.2" fill="#E08F7D" />
        ) : reaction === "treat" || isEcstatic ? (
          <path
            d="M 83 93 Q 86.5 98 90 93 Q 93.5 98 97 93"
            fill="none"
            stroke="#2E3746"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M 84 94 Q 90 98 96 94"
            fill="none"
            stroke="#2E3746"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}

        {/* Little paws */}
        <ellipse
          cx="66"
          cy="143"
          rx="10"
          ry="6"
          fill="#F4EDE0"
          stroke="#2E3746"
          strokeWidth="2.3"
        />
        <ellipse
          cx="114"
          cy="143"
          rx="10"
          ry="6"
          fill="#F4EDE0"
          stroke="#2E3746"
          strokeWidth="2.3"
        />

        {/* Open study book when actively studying */}
        {isStudying && !isSleeping && (
          <g transform="translate(66, 124)">
            <path
              d="M 0 6 L 24 3 L 24 22 L 0 25 Z"
              fill="#FFFFFF"
              stroke="#2E3746"
              strokeWidth="2"
            />
            <path
              d="M 48 6 L 24 3 L 24 22 L 48 25 Z"
              fill="#F7F3EA"
              stroke="#2E3746"
              strokeWidth="2"
            />
            <line x1="6" y1="11" x2="19" y2="9.5" stroke="#3A7D5C" strokeWidth="1.6" />
            <line x1="6" y1="16" x2="19" y2="14.5" stroke="#9AA6BA" strokeWidth="1.6" />
            <line x1="29" y1="9.5" x2="42" y2="11" stroke="#3A7D5C" strokeWidth="1.6" />
            <line x1="29" y1="14.5" x2="42" y2="16" stroke="#9AA6BA" strokeWidth="1.6" />
          </g>
        )}
        {/* KIBO 2.0 earned accessories */}
        {accessory === "scholar_scarf" && (
          <g>
            <path
              d="M 118 110 Q 128 124 124 138 L 132 140 Q 138 124 128 108 Z"
              fill={scarfColor ?? traitColor}
              stroke="#2E3746"
              strokeWidth="1.8"
            />
          </g>
        )}
        {accessory === "star_hat" && (
          <g transform="translate(90, 30)">
            <polygon
              points="0,-30 10,-6 34,-4 15,9 21,32 0,19 -21,32 -15,9 -34,-4 -10,-6"
              transform="scale(0.32) translate(0, 6)"
              fill="#F4C95D"
              stroke="#2E3746"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>
        )}
        {accessory === "explorer_goggles" && (
          <g stroke="#2E3746" strokeWidth="2" fill="rgba(124,183,217,0.45)">
            <circle cx="69" cy="58" r="8" />
            <circle cx="111" cy="58" r="8" />
            <line x1="77" y1="58" x2="103" y2="58" />
          </g>
        )}
        {accessory === "ink_quill" && (
          <path
            d="M 136 150 Q 156 118 164 96 Q 142 116 130 146 Z"
            fill="#F4EDE0"
            stroke="#2E3746"
            strokeWidth="2"
          />
        )}
        {accessory === "garden_crown" && (
          <g>
            <circle cx="66" cy="38" r="6" fill="#F2A6B3" stroke="#2E3746" strokeWidth="1.2" />
            <circle cx="84" cy="30" r="6" fill="#F5C65C" stroke="#2E3746" strokeWidth="1.2" />
            <circle cx="102" cy="30" r="6" fill="#F2A6B3" stroke="#2E3746" strokeWidth="1.2" />
            <circle cx="118" cy="38" r="6" fill="#F5C65C" stroke="#2E3746" strokeWidth="1.2" />
          </g>
        )}
      </svg>
    </button>
  );
}
