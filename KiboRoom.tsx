"use client";

import React from "react";
import type { EnvironmentState } from "@/db/schema";
import {
  getTimeOfDayBucket,
  type PersonalityDimension,
} from "@/lib/kibo/constants";
import { KiboMascot } from "./KiboMascot";
import { LOCATIONS, locationById } from "@/lib/kibo2/world";

interface KiboRoomProps {
  environment: EnvironmentState;
  isSleeping: boolean;
  isStudying: boolean;
  energy: number;
  happiness: number;
  dominantTrait: PersonalityDimension;
  reaction: "pet" | "treat" | "play" | "celebrate" | null;
  onPet: () => void;
  onToggleLamp: () => void;
  onWaterPlant: () => void;
  onCycleWeather: () => void;
  onToggleSleep: () => void;
  onInspectShelf: () => void;
  location?: string;
  scarfColor?: string;
  accessory?: string | null;
}

const SEASON_THEMES = {
  spring: {
    wallLight: "#F5EFE4",
    wallNight: "#1E2534",
    foliage: "#5B9A77",
    blossom: "#F2A6B3",
    rugMain: "#DCE6DC",
    rugTrim: "#3A7D5C",
  },
  summer: {
    wallLight: "#F7F2E3",
    wallNight: "#1D2636",
    foliage: "#3E8E63",
    blossom: "#F5C65C",
    rugMain: "#E5E8D5",
    rugTrim: "#5C8A47",
  },
  autumn: {
    wallLight: "#F5EAE0",
    wallNight: "#241E28",
    foliage: "#C96A3B",
    blossom: "#E09F3E",
    rugMain: "#EAD9C8",
    rugTrim: "#B55D35",
  },
  winter: {
    wallLight: "#EDF1F5",
    wallNight: "#161E2C",
    foliage: "#5A7D8C",
    blossom: "#DDE9F5",
    rugMain: "#DCE3EC",
    rugTrim: "#4A5D8F",
  },
};

export function KiboRoom({
  environment,
  isSleeping,
  isStudying,
  energy,
  happiness,
  dominantTrait,
  reaction,
  onPet,
  onToggleLamp,
  onWaterPlant,
  onCycleWeather,
  onToggleSleep,
  onInspectShelf,
  location = "sanctuary",
  scarfColor,
  accessory = null,
}: KiboRoomProps) {
  const palette = locationById(location) ?? LOCATIONS[0];
  const timeBucket = getTimeOfDayBucket(new Date(), environment.timeOverride);
  const isNightView = timeBucket === "night" || isSleeping;
  const seasonTheme = SEASON_THEMES[environment.season] ?? SEASON_THEMES.spring;
  const equipped = new Set(environment.equippedDecor ?? ["cozy_rug"]);

  const skyColors: Record<string, { top: string; bottom: string }> = {
    morning: { top: "#8DB6DF", bottom: "#F7D9B9" },
    afternoon: { top: "#72A8DC", bottom: "#DCECF9" },
    evening: { top: "#53588A", bottom: "#E5986D" },
    night: { top: "#101729", bottom: "#273353" },
  };
  const sky = skyColors[timeBucket];

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border transition-colors duration-500 ${
        isNightView
          ? "border-slate-700/80 bg-[#171E2C]"
          : "border-[var(--kibo-border)] bg-[#F5EFE4] dark:border-slate-700 dark:bg-[#1B2333]"
      }`}
    >
      {/* Top interactive status pills */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-black/5 px-2.5 py-1 capitalize text-[var(--kibo-ink)] dark:bg-white/10 dark:text-slate-200">
            {timeBucket} · {environment.season}
          </span>
          <button
            type="button"
            onClick={onCycleWeather}
            className="cursor-pointer rounded-full bg-black/5 px-2.5 py-1 capitalize text-[var(--kibo-ink)] transition hover:bg-black/10 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20"
            title="Click to cycle sanctuary weather"
          >
            Weather: {environment.weather}
          </button>
          <span
            className="rounded-full px-2.5 py-1 font-medium text-white"
            style={{ backgroundColor: palette.accent }}
            title="Current location in KIBO's world"
          >
            {palette.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={onToggleLamp}
            className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition ${
              environment.lampOn
                ? "bg-amber-500/20 text-amber-800 dark:text-amber-200"
                : "bg-black/5 text-slate-600 dark:bg-white/10 dark:text-slate-300"
            }`}
          >
            Lamp: {environment.lampOn ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={onToggleSleep}
            className="cursor-pointer rounded-full bg-indigo-500/15 px-2.5 py-1 font-medium text-indigo-800 transition hover:bg-indigo-500/25 dark:text-indigo-200"
          >
            {isSleeping ? "Wake KIBO" : "Tuck In"}
          </button>
        </div>
      </div>

      {/* Main SVG Interactive Sanctuary Scene */}
      <div className="relative mx-auto w-full max-w-[680px] px-2 pt-2 pb-4 sm:px-6">
        <svg
          viewBox="0 0 640 310"
          className="w-full h-auto select-none overflow-visible"
          role="img"
          aria-label="KIBO's interactive study sanctuary"
        >
          <defs>
            <linearGradient id="kiboSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={sky.top} />
              <stop offset="100%" stopColor={sky.bottom} />
            </linearGradient>
            <radialGradient id="lampGlow" cx="50%" cy="20%" r="65%">
              <stop offset="0%" stopColor="#FCD37D" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FCD37D" stopOpacity="0" />
            </radialGradient>
            <clipPath id="windowClip">
              <path d="M 240 165 L 240 72 A 80 62 0 0 1 400 72 L 400 165 Z" />
            </clipPath>
          </defs>

          {/* Sanctuary Wall & Warm Wood Floor */}
          <rect
            x="10"
            y="10"
            width="620"
            height="215"
            rx="18"
            fill={isNightView ? "#1B2233" : palette.wall}
          />
          <rect
            x="10"
            y="220"
            width="620"
            height="80"
            rx="12"
            fill={isNightView ? "#252029" : palette.floor}
          />
          {/* Floor plank lines */}
          <line x1="20" y1="248" x2="620" y2="248" stroke="rgba(0,0,0,0.06)" strokeWidth="1.5" />
          <line x1="20" y1="275" x2="620" y2="275" stroke="rgba(0,0,0,0.06)" strokeWidth="1.5" />

          {/* Arched Window */}
          <g
            onClick={onCycleWeather}
            className="cursor-pointer"
          >
            <title>Click window to change weather</title>
            <path
              d="M 234 171 L 234 72 A 86 68 0 0 1 406 72 L 406 171 Z"
              fill={isNightView ? "#303A4E" : "#C8B8A2"}
            />
            <g clipPath="url(#windowClip)">
              <rect x="240" y="10" width="160" height="160" fill="url(#kiboSkyGrad)" />

              {/* Sun or Moon & Stars */}
              {timeBucket === "night" || timeBucket === "evening" ? (
                <g>
                  <circle cx="360" cy="54" r="14" fill="#FAF0CA" />
                  {timeBucket === "night" && (
                    <circle cx="366" cy="50" r="12" fill={sky.top} />
                  )}
                  <circle cx="272" cy="48" r="1.8" fill="#FFF" opacity="0.85" />
                  <circle cx="295" cy="36" r="1.4" fill="#FFF" opacity="0.7" />
                  <circle cx="326" cy="44" r="1.6" fill="#FFF" opacity="0.9" />
                  <circle cx="264" cy="78" r="1.3" fill="#FFF" opacity="0.65" />
                </g>
              ) : (
                <g>
                  <circle cx="352" cy="56" r="18" fill="#FFE8A3" opacity="0.9" />
                  <ellipse cx="278" cy="58" rx="22" ry="8" fill="#FFF" opacity="0.55" />
                </g>
              )}

              {/* Distant hills & seasonal tree silhouette */}
              <path
                d="M 240 142 Q 290 120 345 138 T 405 130 L 405 170 L 240 170 Z"
                fill={isNightView ? "#1F2F3D" : seasonTheme.foliage}
                opacity="0.7"
              />
              <circle cx="268" cy="128" r="14" fill={seasonTheme.blossom} opacity="0.55" />

              {/* Weather overlays inside window */}
              {environment.weather === "rain" && (
                <g stroke="#DCEBFF" strokeWidth="1.6" strokeLinecap="round">
                  {[255, 280, 305, 330, 355, 380].map((rx, idx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1={20 + (idx % 3) * 14}
                      x2={rx - 6}
                      y2={36 + (idx % 3) * 14}
                      className="animate-kibo-rain"
                      style={{ animationDelay: `${idx * 0.18}s` }}
                    />
                  ))}
                </g>
              )}
              {environment.weather === "snow" && (
                <g fill="#FFFFFF">
                  {[258, 286, 312, 344, 372, 388].map((sx, idx) => (
                    <circle
                      key={sx}
                      cx={sx}
                      cy={24 + (idx % 2) * 18}
                      r={2.5}
                      className="animate-kibo-snow"
                      style={{ animationDelay: `${idx * 0.45}s` }}
                    />
                  ))}
                </g>
              )}
              {environment.weather === "fireflies" && (
                <g fill="#FFE484">
                  {[265, 302, 338, 368].map((fx, idx) => (
                    <circle
                      key={fx}
                      cx={fx}
                      cy={88 + (idx % 2) * 26}
                      r={2.8}
                      className="animate-kibo-firefly"
                      style={{ animationDelay: `${idx * 0.7}s` }}
                    />
                  ))}
                </g>
              )}
            </g>
            {/* Window mullions & sill */}
            <line x1="320" y1="14" x2="320" y2="165" stroke={isNightView ? "#303A4E" : "#C8B8A2"} strokeWidth="4" />
            <line x1="240" y1="108" x2="400" y2="108" stroke={isNightView ? "#303A4E" : "#C8B8A2"} strokeWidth="4" />
            <rect x="226" y="165" width="188" height="10" rx="4" fill={isNightView ? "#3C4860" : "#B59D82"} />
          </g>

          {/* Ceiling Decorative Unlockables */}
          {equipped.has("star_mobile") && (
            <g transform="translate(160, 12)">
              <line x1="25" y1="0" x2="25" y2="26" stroke="#B79A67" strokeWidth="1.8" />
              <line x1="4" y1="26" x2="46" y2="26" stroke="#B79A67" strokeWidth="2" />
              <line x1="8" y1="26" x2="8" y2="44" stroke="#B79A67" strokeWidth="1.2" />
              <line x1="42" y1="26" x2="42" y2="40" stroke="#B79A67" strokeWidth="1.2" />
              <polygon points="8,41 11,48 4,45 12,45 5,48" fill="#F4C95D" />
              <circle cx="42" cy="43" r="5" fill="#F4C95D" />
            </g>
          )}

          {equipped.has("paper_lanterns") && (
            <g>
              <path d="M 40 24 Q 140 50 225 22" fill="none" stroke="#8C7B6B" strokeWidth="1.5" />
              <ellipse cx="82" cy="34" rx="10" ry="13" fill="#F5A65B" stroke="#8A4B20" strokeWidth="1.5" />
              <ellipse cx="138" cy="39" rx="10" ry="13" fill="#F6C86E" stroke="#8A4B20" strokeWidth="1.5" />
              <ellipse cx="190" cy="32" rx="9" ry="12" fill="#E88B68" stroke="#8A4B20" strokeWidth="1.5" />
            </g>
          )}

          {/* Left Bookshelf (Interactive) */}
          <g onClick={onInspectShelf} className="cursor-pointer">
            <title>Click bookshelf to ask KIBO about your sanctuary & milestones</title>
            <rect
              x="44"
              y="90"
              width="128"
              height="132"
              rx="6"
              fill={isNightView ? "#2D3446" : "#B68F6B"}
              stroke="#2E3746"
              strokeWidth="2"
            />
            <rect x="52" y="98" width="112" height="34" rx="3" fill={isNightView ? "#1E2432" : "#8F6A4A"} />
            <rect x="52" y="140" width="112" height="34" rx="3" fill={isNightView ? "#1E2432" : "#8F6A4A"} />
            <rect x="52" y="182" width="112" height="32" rx="3" fill={isNightView ? "#1E2432" : "#8F6A4A"} />

            {/* Books on shelves */}
            <rect x="60" y="106" width="12" height="26" rx="2" fill="#3A7D5C" />
            <rect x="74" y="103" width="11" height="29" rx="2" fill="#D9822B" />
            <rect x="87" y="109" width="13" height="23" rx="2" fill="#4A5D8F" />
            <rect x="102" y="105" width="10" height="27" rx="2" fill="#C26D4A" />

            <rect x="62" y="148" width="14" height="26" rx="2" fill="#6B8E78" />
            <rect x="78" y="152" width="12" height="22" rx="2" fill="#E09F3E" />

            {/* Unlockable Shelf Decor: Annotated Folio Stack */}
            {equipped.has("scholar_books") && (
              <g transform="translate(116, 152)">
                <rect x="0" y="12" width="38" height="9" rx="2" fill="#4A5D8F" stroke="#2E3746" strokeWidth="1.2" />
                <rect x="3" y="4" width="33" height="8" rx="2" fill="#C26D4A" stroke="#2E3746" strokeWidth="1.2" />
                <rect x="15" y="4" width="4" height="14" fill="#F4C95D" />
              </g>
            )}

            {/* Unlockable Shelf Decor: Moss Terrarium */}
            {equipped.has("crystal_terrarium") && (
              <g transform="translate(122, 102)">
                <polygon
                  points="14,0 28,12 24,28 4,28 0,12"
                  fill="rgba(166,227,212,0.45)"
                  stroke="#3A7D5C"
                  strokeWidth="1.6"
                />
                <path d="M 8 24 Q 14 14 20 24 Z" fill="#3A7D5C" />
              </g>
            )}
          </g>

          {/* Right Study Desk + Interactive Lamp + Interactive Plant */}
          <g>
            {/* Desk */}
            <rect
              x="448"
              y="174"
              width="148"
              height="14"
              rx="5"
              fill={isNightView ? "#3A4154" : "#B68F6B"}
              stroke="#2E3746"
              strokeWidth="2"
            />
            <rect x="462" y="188" width="10" height="36" fill={isNightView ? "#2D3446" : "#8F6A4A"} />
            <rect x="572" y="188" width="10" height="36" fill={isNightView ? "#2D3446" : "#8F6A4A"} />

            {/* Warm Lamp Light Cone when lampOn */}
            {environment.lampOn && (
              <polygon
                points="526,118 446,245 590,245"
                fill="url(#lampGlow)"
                className="pointer-events-none"
              />
            )}

            {/* Interactive Desk Lamp */}
            <g onClick={onToggleLamp} className="cursor-pointer">
              <title>Click desk lamp to toggle light</title>
              <rect x="536" y="168" width="28" height="6" rx="3" fill="#374151" />
              <path d="M 550 168 L 550 132 L 534 118" fill="none" stroke="#374151" strokeWidth="4" strokeLinecap="round" />
              <polygon
                points="514,126 550,126 542,106 522,106"
                fill={environment.lampOn ? "#F4C95D" : "#8892A3"}
                stroke="#2E3746"
                strokeWidth="2"
              />
            </g>

            {/* Interactive Desk Plant */}
            <g onClick={onWaterPlant} className="cursor-pointer">
              <title>Click sprout to water it ({environment.plantHydration}% hydrated)</title>
              <polygon points="466,174 490,174 486,154 470,154" fill="#C26D4A" stroke="#2E3746" strokeWidth="1.8" />
              <path d="M 478 154 L 478 138" stroke="#3A7D5C" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="471" cy="142" rx="7" ry="4" transform="rotate(-24 471 142)" fill="#4D9B73" />
              <ellipse cx="485" cy="140" rx="7" ry="4" transform="rotate(24 485 140)" fill="#5CB285" />
            </g>

            {/* Unlockable Desk Decor: Ginkgo Bonsai */}
            {equipped.has("bonsai_sapling") && (
              <g transform="translate(500, 146)">
                <rect x="0" y="20" width="24" height="8" rx="3" fill="#4A5D8F" />
                <path d="M 12 20 Q 10 10 16 6" fill="none" stroke="#6F4E37" strokeWidth="3" strokeLinecap="round" />
                <circle cx="16" cy="5" r="8" fill={seasonTheme.blossom} opacity="0.9" />
                <circle cx="8" cy="10" r="6" fill={seasonTheme.foliage} opacity="0.9" />
              </g>
            )}
          </g>

          {/* Unlockable Window Decor: Brass Telescope */}
          {equipped.has("brass_telescope") && (
            <g transform="translate(390, 152)">
              <line x1="20" y1="26" x2="10" y2="68" stroke="#475569" strokeWidth="3" />
              <line x1="20" y1="26" x2="32" y2="68" stroke="#475569" strokeWidth="3" />
              <g transform="rotate(-22 20 22)">
                <rect x="2" y="16" width="38" height="10" rx="4" fill="#D99B38" stroke="#2E3746" strokeWidth="1.8" />
                <rect x="36" y="14" width="10" height="14" rx="2" fill="#B6781E" stroke="#2E3746" strokeWidth="1.8" />
              </g>
            </g>
          )}

          {/* Floor Rug */}
          {equipped.has("cozy_rug") && (
            <g>
              <ellipse
                cx="320"
                cy="264"
                rx="145"
                ry="26"
                fill={seasonTheme.rugMain}
                stroke={seasonTheme.rugTrim}
                strokeWidth="3"
              />
              <ellipse
                cx="320"
                cy="264"
                rx="118"
                ry="18"
                fill="none"
                stroke={seasonTheme.rugTrim}
                strokeWidth="1.5"
                strokeDasharray="6 4"
                opacity="0.7"
              />
            </g>
          )}

          {/* Cozy Pet Cushion (clickable to sleep/wake) */}
          <g onClick={onToggleSleep} className="cursor-pointer">
            <title>{isSleeping ? "Click cushion to wake KIBO" : "Click cushion to tuck KIBO in"}</title>
            <ellipse
              cx="320"
              cy="258"
              rx="66"
              ry="16"
              fill={isNightView ? "#3C4866" : "#E6B89C"}
              stroke="#2E3746"
              strokeWidth="2"
            />
          </g>
        </svg>

        {/* Centerpiece Animated KIBO Mascot positioned snugly on cushion */}
        <div className="pointer-events-auto absolute bottom-[11%] left-1/2 -translate-x-1/2 z-20">
          <KiboMascot
            isSleeping={isSleeping}
            isStudying={isStudying}
            energy={energy}
            happiness={happiness}
            dominantTrait={dominantTrait}
            reaction={reaction}
            onPet={onPet}
            scarfColor={scarfColor}
            accessory={accessory}
          />
        </div>
      </div>
    </div>
  );
}
