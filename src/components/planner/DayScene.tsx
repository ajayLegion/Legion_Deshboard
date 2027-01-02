"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Block } from "./store";

/**
 * Hero background: layered city rooftops with glowing windows, string lights,
 * drifting clouds, weather effects, and three animated cats perched across the
 * skyline. Preserves mouse parallax and time-of-day colour palettes.
 */

export type Phase = "dawn" | "day" | "dusk" | "night";
export type Weather = "clear" | "cloudy" | "rain" | "snow";

export const DAY_START = 6 * 60;
export const DAY_END = 22 * 60;

export function phaseFor(minutes: number): Phase {
  const hr = minutes / 60;
  if (hr < 5.5 || hr >= 20.5) return "night";
  if (hr < 8) return "dawn";
  if (hr >= 17.5) return "dusk";
  return "day";
}

/** A typical hour for each phase, used when the sky is pinned. */
export const PHASE_HOUR: Record<Phase, number> = {
  dawn: 7 * 60,
  day: 12 * 60 + 30,
  dusk: 18 * 60 + 30,
  night: 21 * 60 + 40,
};

type Pal = {
  sky: [string, string];
  far: string;
  mid: string;
  near: string;
  ledge: string;
  ledgeTop: string;
  sun: [string, string];
  cloud: string;
  windowLit: string;
  windowDim: string;
  catPrimary: string;
  catSecondary: string;
  catOrange: string;
  catEye: string;
  accent: string;
};

const PAL: Record<Phase, Pal> = {
  dawn: {
    sky: ["#ff9a9e", "#fad0c4"],
    far: "#9d7bb0",
    mid: "#6e528c",
    near: "#473366",
    ledge: "#2c1f45",
    ledgeTop: "#5c427d",
    sun: ["#fff3c4", "#ffb07c"],
    cloud: "#fff1f2",
    windowLit: "#ffe69c",
    windowDim: "#7d5f99",
    catPrimary: "#1d142e",
    catSecondary: "#3d2d59",
    catOrange: "#e88b5a",
    catEye: "#ffe680",
    accent: "#ff758f",
  },
  day: {
    sky: ["#56b4f5", "#d4f1ff"],
    far: "#7ba7d6",
    mid: "#517cb0",
    near: "#355582",
    ledge: "#263b5c",
    ledgeTop: "#4a6b99",
    sun: ["#fff9d6", "#ffd15c"],
    cloud: "#ffffff",
    windowLit: "#d8f3ff",
    windowDim: "#688cb8",
    catPrimary: "#1c2536",
    catSecondary: "#4b5b73",
    catOrange: "#f08c4b",
    catEye: "#8ef5b4",
    accent: "#ff6b6b",
  },
  dusk: {
    sky: ["#3a2d80", "#f2846b"],
    far: "#694585",
    mid: "#4a2e69",
    near: "#2f1c4a",
    ledge: "#1b102e",
    ledgeTop: "#432863",
    sun: ["#ffe0a3", "#ff7b54"],
    cloud: "#ffc8b8",
    windowLit: "#ffd97d",
    windowDim: "#3f275c",
    catPrimary: "#120a21",
    catSecondary: "#2c1c45",
    catOrange: "#d97248",
    catEye: "#ffe066",
    accent: "#ffd166",
  },
  night: {
    sky: ["#090e26", "#1f2e66"],
    far: "#1b2654",
    mid: "#141c40",
    near: "#0e1430",
    ledge: "#080b1c",
    ledgeTop: "#202b59",
    sun: ["#faf6e1", "#dbd5b8"],
    cloud: "#2a386b",
    windowLit: "#ffd970",
    windowDim: "#1c274f",
    catPrimary: "#050712",
    catSecondary: "#192142",
    catOrange: "#b8623b",
    catEye: "#ffe57f",
    accent: "#ffd977",
  },
};

const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Building = {
  x: number;
  w: number;
  h: number;
  roof: "flat" | "pitched" | "step";
  antenna: boolean;
  seed: number;
};


function generateSkyline(W: number, baseH: number, minW: number, maxW: number, minH: number, maxH: number, seed: number): Building[] {
  const list: Building[] = [];
  let x = -30;
  let idx = 0;
  while (x < W + 40) {
    const r1 = rand(seed + idx * 3.1);
    const r2 = rand(seed + idx * 7.3);
    const r3 = rand(seed + idx * 11.7);
    const w = minW + r1 * (maxW - minW);
    const h = minH + r2 * (maxH - minH);
    const roof: Building["roof"] = r3 < 0.28 ? "pitched" : r3 < 0.5 ? "step" : "flat";
    list.push({ x, w, h: baseH - h, roof, antenna: r3 > 0.82, seed: seed + idx * 19 });
    x += w - 4;
    idx++;
  }
  return list;
}

function SoftCloud({ y, s, dur, delay, fill, W }: { y: number; s: number; dur: number; delay: number; fill: string; W: number }) {
  return (
    <g className="dl-cloud2" style={{ animationDuration: `${dur}s`, animationDelay: `${delay}s`, ["--w" as string]: `${W + 320}px` }}>
      <g transform={`translate(0 ${y}) scale(${s})`} opacity="0.88">
        <path d="M-76 24 C -76 10, -58 4, -42 9 C -34 -12, -4 -18, 14 -3 C 26 -14, 52 -10, 56 8 C 72 6, 82 16, 80 24 Z" fill={fill} />
      </g>
    </g>
  );
}

/** Sitting cat looking over the city with animated tail & blinking eyes. */
function SittingCat({ x, y, scale = 1, fill, eye, earInner }: { x: number; y: number; scale?: number; fill: string; eye: string; earInner: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Swishing tail */}
      <path
        className="cat-tail"
        d="M 18 -8 C 46 -10, 56 -36, 40 -58 C 34 -66, 44 -76, 52 -66"
        fill="none"
        stroke={fill}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      {/* Body */}
      <path d="M -22 2 C -24 -24, -15 -50, -1 -56 C 14 -52, 23 -24, 21 2 Z" fill={fill} />
      {/* Front paws */}
      <ellipse cx="-8" cy="1" rx="6.5" ry="4" fill={fill} />
      <ellipse cx="6" cy="1" rx="6.5" ry="4" fill={fill} />
      {/* Head */}
      <circle cx="0" cy="-65" r="17.5" fill={fill} />
      {/* Ears */}
      <path d="M -16 -74 L -20 -96 L -3 -80 Z" fill={fill} />
      <path d="M 16 -74 L 20 -96 L 3 -80 Z" fill={fill} />
      <path d="M -14 -77 L -16 -90 L -6 -80 Z" fill={earInner} opacity="0.45" />
      <path d="M 14 -77 L 16 -90 L 6 -80 Z" fill={earInner} opacity="0.45" />
      {/* Blinking eyes */}
      <g className="cat-blink">
        <ellipse cx="-6.5" cy="-66" rx="3.2" ry="3.8" fill={eye} />
        <ellipse cx="6.5" cy="-66" rx="3.2" ry="3.8" fill={eye} />
        <ellipse cx="-6.5" cy="-66" rx="1.1" ry="3" fill="#090d1a" />
        <ellipse cx="6.5" cy="-66" rx="1.1" ry="3" fill="#090d1a" />
      </g>
      {/* Nose */}
      <path d="M -2 -60 L 2 -60 L 0 -58 Z" fill={earInner} opacity="0.85" />
      {/* Whiskers */}
      <g stroke={fill} strokeWidth="1.2" opacity="0.7" strokeLinecap="round">
        <line x1="-14" y1="-61" x2="-28" y2="-63" />
        <line x1="-14" y1="-58" x2="-27" y2="-57" />
        <line x1="14" y1="-61" x2="28" y2="-63" />
        <line x1="14" y1="-58" x2="27" y2="-57" />
      </g>
    </g>
  );
}

/** Curled sleeping cat with gentle breathing & floating Zs. */
function SleepingCat({ x, y, scale = 1, fill, stripe, zColor }: { x: number; y: number; scale?: number; fill: string; stripe: string; zColor: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="cat-breathe">
        {/* Curled body */}
        <path d="M -28 2 C -30 -20, -10 -30, 10 -25 C 26 -21, 30 -8, 26 2 Z" fill={fill} />
        {/* Subtle tabby stripes */}
        <path d="M -4 -26 Q 0 -17 3 -25 M 6 -25 Q 10 -16 13 -23" stroke={stripe} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.4" />
        {/* Tucked head */}
        <circle cx="-13" cy="-9" r="10.5" fill={fill} />
        {/* Ears */}
        <path d="M -21 -16 L -23 -26 L -14 -19 Z" fill={fill} />
        <path d="M -10 -19 L -8 -28 L -3 -18 Z" fill={fill} />
        {/* Closed eyes */}
        <path d="M -19 -9 Q -16.5 -6.5 -14 -9 M -11 -9 Q -8.5 -6.5 -6 -9" stroke={stripe} strokeWidth="1.4" fill="none" strokeLinecap="round" />
        {/* Wrapped tail */}
        <path d="M 24 -2 C 15 4, 2 4, -8 -1" stroke={fill} strokeWidth="5.5" fill="none" strokeLinecap="round" />
      </g>
      {/* Floating Zzz */}
      <g fill={zColor} fontFamily="system-ui, sans-serif" fontWeight="700">
        <text x="-22" y="-32" fontSize="9" className="cat-z1">z</text>
        <text x="-14" y="-44" fontSize="11" className="cat-z2">z</text>
      </g>
    </g>
  );
}

/** Walking / prowling cat silhouette on a distant rooftop. */
function ProwlingCat({ x, y, scale = 1, fill, eye }: { x: number; y: number; scale?: number; fill: string; eye: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Curved high tail */}
      <path className="cat-tail-slow" d="M 16 -18 C 28 -22, 28 -44, 38 -42" fill="none" stroke={fill} strokeWidth="4.2" strokeLinecap="round" />
      {/* Body */}
      <path d="M -18 -14 C -10 -24, 8 -24, 18 -16 L 16 -8 C 6 -12, -8 -12, -16 -8 Z" fill={fill} />
      {/* Legs */}
      <path d="M -15 -10 L -18 2 M -9 -10 L -7 2 M 9 -10 L 7 2 M 15 -10 L 18 2" stroke={fill} strokeWidth="4" strokeLinecap="round" />
      {/* Head + ears */}
      <circle cx="-22" cy="-21" r="8" fill={fill} />
      <path d="M -28 -26 L -29 -36 L -22 -28 Z" fill={fill} />
      <path d="M -21 -28 L -17 -36 L -15 -25 Z" fill={fill} />
      {/* Eye */}
      <circle cx="-25" cy="-22" r="1.4" fill={eye} />
    </g>
  );
}

export default function DayScene({
  phase,
  minutes,
  weather = "clear",
  hop = 0,
  className = "h-[320px] sm:h-[360px] lg:h-[400px]",
  children,
}: {
  phase: Phase;
  minutes: number;
  blocks?: Block[];
  hop?: number;
  weather?: Weather;
  className?: string;
  children?: React.ReactNode;
}) {
  const uid = useId().replace(/:/g, "");
  const id = (n: string) => `${n}${uid}`;
  const boxRef = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(2.4);
  const p = PAL[phase];
  const night = phase === "night";
  const lit = phase === "night" || phase === "dusk";

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setAspect(el.clientWidth / Math.max(1, el.clientHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onMove = (e: React.MouseEvent) => {
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", String(((e.clientX - r.left) / r.width - 0.5) * 2));
    el.style.setProperty("--my", String(((e.clientY - r.top) / r.height - 0.5) * 2));
  };
  const onLeave = () => {
    boxRef.current?.style.setProperty("--mx", "0");
    boxRef.current?.style.setProperty("--my", "0");
  };
  const px = (depth: number) => ({
    transform: `translate(calc(var(--mx, 0) * ${depth * -14}px), calc(var(--my, 0) * ${depth * -6}px))`,
    transition: "transform 0.6s cubic-bezier(0.22,1,0.36,1)",
  });

  const H = 640;
  const W = Math.max(1, Math.round(H * (Number.isFinite(aspect) ? aspect : 2.4)));

  const f = Math.max(0, Math.min(1, (minutes - DAY_START) / (DAY_END - DAY_START)));
  const sun = night
    ? { x: W * 0.62, y: H * 0.2 }
    : { x: W * (0.12 + 0.76 * f), y: H * (0.56 - 0.38 * Math.sin(Math.PI * f)) };

  const city = useMemo(() => {
    const far = generateSkyline(W, H, 65, 130, 170, 290, 13);
    const mid = generateSkyline(W, H, 85, 160, 120, 230, 47);
    const near = generateSkyline(W, H, 110, 195, 85, 165, 89);

    // Pick a flat mid-left building for the prowling cat
    const flatMid = mid.filter((b) => b.roof === "flat" && b.x > W * 0.12 && b.x + b.w < W * 0.48);
    const prowlHost = flatMid[0] ?? mid[Math.floor(mid.length * 0.25)];
    const prowlCat = prowlHost ? { x: prowlHost.x + prowlHost.w * 0.55, y: prowlHost.h } : { x: W * 0.25, y: H - 170 };

    // Chimney perch on a near building for the sleeping cat
    const sleepHost = near.find((b) => b.x > W * 0.42 && b.x + b.w < W * 0.72) ?? near[Math.floor(near.length * 0.5)];
    const chimney = sleepHost
      ? { x: sleepHost.x + sleepHost.w * 0.5, y: sleepHost.h - 28 }
      : { x: W * 0.52, y: H - 150 };

    return { far, mid, near, prowlCat, chimney };
  }, [W]);

  const ledgeY = H - 64;
  const stepX = W * 0.64;
  const stepY = ledgeY - 22;

  const [meowing, setMeowing] = useState(false);
  const meowTimer = useRef<number | null>(null);

  const triggerMeow = () => {
    setMeowing(false);
    requestAnimationFrame(() => setMeowing(true));
    if (meowTimer.current) window.clearTimeout(meowTimer.current);
    meowTimer.current = window.setTimeout(() => setMeowing(false), 1200);

    // Optional: tiny synthesized meow (no audio files needed)
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(860, ctx.currentTime + 0.12);
      osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.34);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.38);
    } catch {
      // Ignore if audio is blocked
    }
  };

  return (
    <div
      ref={boxRef}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`relative overflow-hidden rounded-[28px] ${className}`}
      style={{ background: p.sky[1] }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 block h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={id("catFur")} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#f3f5fc" />
            <stop offset="100%" stopColor="#d9e0f0" />
          </linearGradient>
          <linearGradient id={id("catEar")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffd1dc" />
            <stop offset="100%" stopColor="#f29cb4" />
          </linearGradient>
          <radialGradient id={id("eyeBrown")} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#d99b52" />
            <stop offset="65%" stopColor="#8b5a2b" />
            <stop offset="100%" stopColor="#4e2e12" />
          </radialGradient>
          <radialGradient id={id("eyeBlue")} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#8ce0ff" />
            <stop offset="65%" stopColor="#3b9eff" />
            <stop offset="100%" stopColor="#1652a8" />
          </radialGradient>
          <filter id={id("shadow")} x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#050817" floodOpacity="0.28" />
          </filter>
          <style>{`
          .cat-interactive { cursor: pointer; }
.cat-body-wrap { transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
.cat-interactive:hover .cat-body-wrap { transform: translateY(-3px); }
.cat-interactive:hover .cat-tail { animation-duration: 1.4s; }
.cat-interactive.is-meowing .cat-body-wrap { animation: catHop 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
.cat-bubble { animation: meowPop 1.2s ease-out forwards; }
.cat-interactive:focus { outline: none; }
@keyframes catHop {
  0%, 100% { transform: translateY(0); }
  40% { transform: translateY(-10px) scaleY(1.04); }
  75% { transform: translateY(1px) scaleY(0.97); }
}
@keyframes meowPop {
  0% { opacity: 0; transform: translateY(6px) scale(0.75); }
  18% { opacity: 1; transform: translateY(-2px) scale(1.05); }
  30% { opacity: 1; transform: translateY(0px) scale(1); }
  80% { opacity: 1; transform: translateY(-4px) scale(1); }
  100% { opacity: 0; transform: translateY(-10px) scale(0.95); }
}
            .cat-tail { transform-origin: 18px -8px; animation: catTailWag 4.2s ease-in-out infinite; }
            .cat-blink { transform-origin: 0px -66px; animation: catBlink 5.4s ease-in-out infinite; }
            @keyframes catTailWag {
              0%, 100% { transform: rotate(0deg); }
              35% { transform: rotate(12deg); }
              70% { transform: rotate(-7deg); }
            }
            @keyframes catBlink {
              0%, 92%, 100% { transform: scaleY(1); }
              96% { transform: scaleY(0.08); }
            }
          `}</style>
        </defs>

        {/* Sky */}
        <rect width={W} height={H} fill={`url(#${id("sky")})`} />

        {/* Stars (night & dusk) */}
        {(night || phase === "dusk") &&
          Array.from({ length: night ? 65 : 22 }, (_, i) => {
            const x = rand(i + 5) * W;
            const y = rand(i + 95) * H * 0.5;
            const r = 1 + rand(i + 17) * 2;
            return (
              <circle
                key={i}
                className="dl-star"
                cx={x}
                cy={y}
                r={r}
                fill="#fff7d6"
                opacity={night ? 0.9 : 0.45}
                style={{ animationDelay: `${rand(i + 3) * 3}s` }}
              />
            );
          })}

        {/* Sun / Crescent Moon */}
        <g style={px(0.25)}>
          <g style={{ transform: `translate(${sun.x}px, ${sun.y}px)`, transition: "transform 1.4s cubic-bezier(0.22,1,0.36,1)" }}>
            <g key={hop} className={hop ? "dl-hop" : undefined}>
              <circle r="135" fill={`url(#${id("glow")})`} opacity={night ? 0.45 : 0.65} />
              {night ? (
                <g filter={`url(#${id("shadow")})`}>
                  <circle r="34" fill={p.sun[0]} />
                  <circle cx="-10" cy="-7" r="6" fill={p.sun[1]} opacity="0.7" />
                  <circle cx="10" cy="9" r="4.5" fill={p.sun[1]} opacity="0.6" />
                  <circle cx="8" cy="-13" r="3" fill={p.sun[1]} opacity="0.5" />
                </g>
              ) : (
                <g filter={`url(#${id("shadow")})`}>
                  <circle r="46" fill={p.sun[0]} />
                  <circle r="34" fill={p.sun[1]} />
                </g>
              )}
            </g>
          </g>
        </g>

        {/* Clouds */}
        <g style={px(0.45)}>
          <SoftCloud y={H * 0.13} s={1.15} dur={145} delay={-35} fill={p.cloud} W={W} />
          <SoftCloud y={H * 0.27} s={0.78} dur={105} delay={-75} fill={p.cloud} W={W} />
          <SoftCloud y={H * 0.2} s={0.58} dur={125} delay={-10} fill={p.cloud} W={W} />
          {weather !== "clear" && <SoftCloud y={H * 0.08} s={1.55} dur={90} delay={-50} fill={p.cloud} W={W} />}
          {weather !== "clear" && <SoftCloud y={H * 0.34} s={1.25} dur={80} delay={-18} fill={p.cloud} W={W} />}
        </g>

        {/* Far Skyline */}
        <g style={px(0.65)}>
          {city.far.map((b, i) => (
            <g key={i}>
              <rect x={b.x} y={b.h} width={b.w} height={H - b.h + 20} fill={p.far} />
              {b.roof === "pitched" && <polygon points={`${b.x},${b.h} ${b.x + b.w / 2},${b.h - 24} ${b.x + b.w},${b.h}`} fill={p.far} />}
              {b.roof === "step" && <rect x={b.x + b.w * 0.2} y={b.h - 14} width={b.w * 0.6} height={15} fill={p.far} />}
              {b.antenna && <line x1={b.x + b.w * 0.5} y1={b.h} x2={b.x + b.w * 0.5} y2={b.h - 28} stroke={p.far} strokeWidth="2" />}
            </g>
          ))}
        </g>

        {/* Mid Skyline + Windows */}
        <g style={px(1.0)}>
          {city.mid.map((b, i) => {
            const cols = Math.max(2, Math.floor((b.w - 20) / 22));
            const rows = Math.min(6, Math.max(2, Math.floor((H - b.h - 80) / 28)));
            return (
              <g key={i}>
                <rect x={b.x} y={b.h} width={b.w} height={H - b.h + 20} fill={p.mid} />
                {b.roof === "pitched" && <polygon points={`${b.x - 4},${b.h} ${b.x + b.w / 2},${b.h - 28} ${b.x + b.w + 4},${b.h}`} fill={p.mid} />}
                {b.roof === "step" && <rect x={b.x + b.w * 0.16} y={b.h - 16} width={b.w * 0.68} height={17} fill={p.mid} />}
                {Array.from({ length: rows }, (_, r) =>
                  Array.from({ length: cols }, (_, c) => {
                    const isLit = rand(b.seed + r * 13 + c * 5) > (night ? 0.52 : 0.72);
                    const wx = b.x + 12 + c * ((b.w - 24) / cols);
                    const wy = b.h + 18 + r * 26;
                    return (
                      <rect
                        key={`${r}-${c}`}
                        x={wx}
                        y={wy}
                        width={9}
                        height={14}
                        rx={1.5}
                        fill={lit && isLit ? p.windowLit : p.windowDim}
                        opacity={lit && isLit ? 0.9 : 0.35}
                      />
                    );
                  }),
                )}
              </g>
            );
          })}
        </g>

        {/* Near Rooftops + Chimney */}
        <g style={px(1.4)}>
          {city.near.map((b, i) => (
            <g key={i}>
              <rect x={b.x} y={b.h} width={b.w} height={H - b.h + 20} fill={p.near} />
              {b.roof === "pitched" && <polygon points={`${b.x - 5},${b.h} ${b.x + b.w / 2},${b.h - 32} ${b.x + b.w + 5},${b.h}`} fill={p.near} />}
              {rand(b.seed + 2) > 0.35 && (
                <rect
                  x={b.x + b.w * 0.35}
                  y={b.h + 26}
                  width={18}
                  height={24}
                  rx={3}
                  fill={lit ? p.windowLit : p.windowDim}
                  opacity={lit ? 0.85 : 0.3}
                />
              )}
            </g>
          ))}

          {/* Chimney */}
          <g>
            <rect x={city.chimney.x - 32} y={city.chimney.y} width={64} height={90} fill={p.near} />
            <rect x={city.chimney.x - 37} y={city.chimney.y - 6} width={74} height={10} rx={2} fill={p.ledgeTop} />
          </g>
        </g>

        {/* Foreground Rooftop Parapet, String Lights & Single Center White Cat */}
        <g style={px(1.85)}>
          {/* Subtle string lights hanging across the upper-right foreground */}
          <path
            d={`M ${W * 0.56} ${H - 135} Q ${W * 0.78} ${H - 95}, ${W + 20} ${H - 150}`}
            fill="none"
            stroke={p.ledge}
            strokeWidth="1.6"
            opacity="0.65"
          />
          {[0.18, 0.36, 0.54, 0.72, 0.88].map((t, i) => {
            const x0 = W * 0.56;
            const y0 = H - 135;
            const cx = W * 0.78;
            const cy = H - 95;
            const x1 = W + 20;
            const y1 = H - 150;
            const bx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
            const by = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
            return (
              <g key={i}>
                {lit && <circle cx={bx} cy={by + 4} r="9" fill={p.windowLit} opacity="0.25" />}
                <circle cx={bx} cy={by + 4} r="3.2" fill={lit ? p.windowLit : p.cloud} />
              </g>
            );
          })}

          {/* Foreground ledge */}
          <rect x={-40} y={ledgeY} width={W + 80} height={H - ledgeY + 30} fill={p.ledge} />
          <rect x={-40} y={ledgeY} width={W + 80} height={8} fill={p.ledgeTop} />

          {/* Raised right parapet */}
          <rect x={stepX} y={stepY} width={W - stepX + 40} height={H - stepY + 30} fill={p.ledge} />
          <rect x={stepX - 4} y={stepY} width={W - stepX + 44} height={9} rx={2} fill={p.ledgeTop} />

          {/* Small potted plant on the left side of the raised parapet */}
          <g transform={`translate(${stepX + 38} ${stepY})`}>
            <path d="M -11 0 L -14 -20 L 14 -20 L 11 0 Z" fill={p.accent} opacity="0.85" />
            <path d="M 0 -20 C -14 -34, -18 -46, -4 -42 C -2 -52, 6 -52, 8 -40 C 20 -44, 16 -30, 0 -20 Z" fill={p.ledgeTop} />
          </g>

          {/* Single Center White Cat with Hover & Click Meow */}
          <g
            transform={`translate(${W / 2} ${ledgeY}) scale(2)`}
            filter={`url(#${id("shadow")})`}
            className={`cat-interactive ${meowing ? "is-meowing" : ""}`}
            onClick={triggerMeow}
            role="button"
            tabIndex={0}
            aria-label="Pet the cat"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") triggerMeow();
            }}
          >
          
            <g className="cat-body-wrap">
              {/* Transparent hitbox */}
              

              {/* Fluffy swishing tail */}
              <path
                className="cat-tail"
                d="M 17 -8 C 44 -8, 56 -32, 42 -54 C 35 -64, 46 -76, 54 -64"
                fill="none"
                stroke={`url(#${id("catFur")})`}
                strokeWidth="8.5"
                strokeLinecap="round"
              />

              {/* Back haunches & seated body */}
              <path
                d="M -23 2 C -26 -22, -18 -46, -1 -54 C 16 -46, 25 -22, 22 2 Z"
                fill={`url(#${id("catFur")})`}
              />
              {/* Subtle belly/chest fluff highlight */}
              <path
                d="M -9 -46 C -13 -32, -11 -16, 0 -10 C 11 -16, 13 -32, 9 -46 C 5 -42, 2 -45, 0 -41 C -2 -45, -5 -42, -9 -46 Z"
                fill="#ffffff"
                opacity="0.9"
              />

              {/* Front legs & paws with subtle toe lines */}
              <path d="M -11 -26 L -12 0 C -12 3, -3 3, -3 0 L -4 -24 Z" fill="#ffffff" stroke="#dce3f2" strokeWidth="0.7" />
              <path d="M 11 -26 L 12 0 C 12 3, 3 3, 3 0 L 4 -24 Z" fill="#ffffff" stroke="#dce3f2" strokeWidth="0.7" />
              <path d="M -9 0.5 L -9 2.5 M -6.5 0.5 L -6.5 2.5 M 6.5 0.5 L 6.5 2.5 M 9 0.5 L 9 2.5" stroke="#c7d2e8" strokeWidth="0.8" strokeLinecap="round" />

              {/* Ribbon collar + gold bell */}
              <path d="M -12 -51 Q 0 -46 12 -51" fill="none" stroke="#e85d75" strokeWidth="3.4" strokeLinecap="round" />
              <circle cx="0" cy="-46.5" r="3.2" fill="#ffd15c" stroke="#d99a26" strokeWidth="0.7" />
              <circle cx="-0.9" cy="-47.4" r="0.9" fill="#fff7d6" />
              <line x1="-1.5" y1="-45.2" x2="1.5" y2="-45.2" stroke="#b37814" strokeWidth="0.7" />

              {/* Organic ears */}
              <path d="M -17 -72 Q -22 -90 -18 -96 Q -9 -90 -3 -80 Z" fill={`url(#${id("catFur")})`} />
              <path d="M 17 -72 Q 22 -90 18 -96 Q 9 -90 3 -80 Z" fill={`url(#${id("catFur")})`} />
              <path d="M -14.5 -76 Q -17.5 -87 -15.5 -91 Q -9.5 -86 -6 -79.5 Z" fill={`url(#${id("catEar")})`} />
              <path d="M 14.5 -76 Q 17.5 -87 15.5 -91 Q 9.5 -86 6 -79.5 Z" fill={`url(#${id("catEar")})`} />

              {/* Soft cat head with cheek fluff */}
              <path
                d="M 0 -83 C 12 -83, 19 -76, 19 -66 C 21 -63, 20 -58, 17 -57 C 14 -51, 7 -49, 0 -49 C -7 -49, -14 -51, -17 -57 C -20 -58, -21 -63, -19 -66 C -19 -76, -12 -83, 0 -83 Z"
                fill={`url(#${id("catFur")})`}
              />

              {/* Soft cheek blush */}
              <ellipse cx="-11.5" cy="-60.5" rx="3.5" ry="1.8" fill="#ff9eb5" opacity="0.38" />
              <ellipse cx="11.5" cy="-60.5" rx="3.5" ry="1.8" fill="#ff9eb5" opacity="0.38" />

              {/* Blinking heterochromia eyes: Brown (left) & Blue (right) */}
              <g className="cat-blink">
                {/* Brown eye */}
                <ellipse cx="-7.2" cy="-66" rx="3.9" ry="4.4" fill={`url(#${id("eyeBrown")})`} />
                <ellipse cx="-7.2" cy="-66" rx="1.4" ry="3.4" fill="#0b0f1c" />
                <circle cx="-8.5" cy="-67.8" r="1.15" fill="#ffffff" />
                <circle cx="-6" cy="-64.4" r="0.55" fill="#ffffff" opacity="0.8" />
                <path d="M -11.4 -67.2 Q -7.2 -71.2 -3.3 -67.6" fill="none" stroke="#2d3548" strokeWidth="1.1" strokeLinecap="round" />

                {/* Blue eye */}
                <ellipse cx="7.2" cy="-66" rx="3.9" ry="4.4" fill={`url(#${id("eyeBlue")})`} />
                <ellipse cx="7.2" cy="-66" rx="1.4" ry="3.4" fill="#0b0f1c" />
                <circle cx="5.9" cy="-67.8" r="1.15" fill="#ffffff" />
                <circle cx="8.4" cy="-64.4" r="0.55" fill="#ffffff" opacity="0.8" />
                <path d="M 3.3 -67.6 Q 7.2 -71.2 11.4 -67.2" fill="none" stroke="#2d3548" strokeWidth="1.1" strokeLinecap="round" />
              </g>

              {/* Cute pink nose */}
              <path d="M -2.4 -60.6 Q 0 -61.4 2.4 -60.6 Q 1.6 -58.4 0 -58 Q -1.6 -58.4 -2.4 -60.6 Z" fill="#f28ca6" />

              {/* Mouth: ":3" when idle, open oval when meowing */}
              {meowing ? (
                <ellipse cx="0" cy="-54.8" rx="2.7" ry="3.3" fill="#e06c88" stroke="#c95672" strokeWidth="0.6" />
              ) : (
                <path
                  d="M -3.8 -56.6 Q -1.9 -54.5 0 -56.5 Q 1.9 -54.5 3.8 -56.6"
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
              )}

              {/* Delicate curved whiskers */}
              <g stroke="#cbd5e1" strokeWidth="1.05" opacity="0.85" fill="none" strokeLinecap="round">
                <path d="M -15 -61.5 Q -23 -63 -30 -62" />
                <path d="M -15.5 -58.5 Q -23 -58.5 -29 -56.5" />
                <path d="M 15 -61.5 Q 23 -63 30 -62" />
                <path d="M 15.5 -58.5 Q 23 -58.5 29 -56.5" />
              </g>
            </g>

            {/* Speech bubble on click */}
            {meowing && (
              <g className="cat-bubble" transform="translate(28 -110)">
                <rect x="-24" y="-14" width="54" height="22" rx="11" fill="#ffffff" />
                <polygon points="-14,6 -20,13 -6,7" fill="#ffffff" />
                <text
                  x="3"
                  y="1"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="system-ui, sans-serif"
                  fill="#1e293b"
                >
                  meow!
                </text>
              </g>
            )}
          </g>
        </g>

        {/* Weather */}
        {weather === "rain" && (
          <g className="dl-rain" stroke="#ffffff" strokeWidth="2" opacity="0.48" strokeLinecap="round">
            {Array.from({ length: 90 }, (_, i) => {
              const x = rand(i + 1000) * W;
              const y = rand(i + 1100) * 220;
              return <line key={i} x1={x} y1={y} x2={x - 6} y2={y + 16} style={{ animationDelay: `${(i % 10) * -0.09}s` }} />;
            })}
          </g>
        )}
        {weather === "snow" && (
          <g className="dl-snow" fill="#fff">
            {Array.from({ length: 80 }, (_, i) => (
              <circle
                key={i}
                cx={rand(i + 1200) * W}
                cy={rand(i + 1300) * 300}
                r={rand(i) * 2.4 + 1.6}
                style={{ animationDelay: `${(i % 12) * -0.5}s`, animationDuration: `${5 + (i % 4)}s` }}
              />
            ))}
          </g>
        )}
        {weather !== "clear" && <rect width={W} height={H} fill="#1d2445" opacity={weather === "cloudy" ? 0.12 : 0.22} />}
      </svg>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090e26]/40 via-[#090e26]/10 to-transparent" />
      <div className="pointer-events-none relative h-full [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto">
        {children}
      </div>
    </div>
  );
}