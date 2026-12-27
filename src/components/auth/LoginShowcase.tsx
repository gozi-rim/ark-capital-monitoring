"use client";

import { useEffect, useState } from "react";
import { ArkLogoMark } from "@/components/brand/ArkLogo";

interface ShowcaseSlide {
  id: string;
  indexLabel: string;
  title: string;
  description: string;
}

const SLIDES: ShowcaseSlide[] = [
  {
    id: "ingestion",
    indexLabel: "01 / 03",
    title: "Structured bank alert ingestion",
    description:
      "Convert raw bank emails into a reconciled ledger with full source traceability.",
  },
  {
    id: "controls",
    indexLabel: "02 / 03",
    title: "Deterministic liquidity and risk controls",
    description:
      "Compare estimated and reported balances and flag threshold breaches automatically.",
  },
  {
    id: "intelligence",
    indexLabel: "03 / 03",
    title: "Grounded financial intelligence",
    description:
      "Review company briefs and query transactions backed by exact reference citations.",
  },
];

function IngestionVisual() {
  return (
    <svg
      viewBox="0 0 420 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-full max-w-[400px] h-auto"
    >
      {/* Subtle baseline guides */}
      <line x1="20" y1="218" x2="400" y2="218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <line x1="20" y1="32" x2="400" y2="32" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

      {/* Incoming bank email cards (left column) */}
      {[50, 104, 158].map((y, idx) => (
        <g key={y}>
          <rect
            x="28"
            y={y}
            width="112"
            height="42"
            rx="6"
            fill={idx === 1 ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.03)"}
            stroke={idx === 1 ? "rgba(255,255,255,0.65)" : "rgba(226,232,240,0.32)"}
            strokeWidth="1"
          />
          <circle
            cx="42"
            cy={y + 15}
            r="3"
            fill={idx === 1 ? "#FFFFFF" : "rgba(226,232,240,0.5)"}
          />
          <line
            x1="52"
            y1={y + 15}
            x2={idx === 0 ? 104 : idx === 1 ? 124 : 96}
            y2={y + 15}
            stroke={idx === 1 ? "#FFFFFF" : "rgba(226,232,240,0.5)"}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="40"
            y1={y + 27}
            x2={idx === 2 ? 114 : 108}
            y2={y + 27}
            stroke="rgba(226,232,240,0.28)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      ))}

      {/* Orthogonal routing lines into validation gate */}
      <path
        d="M140 71H168V125H186"
        stroke="rgba(226,232,240,0.35)"
        strokeWidth="1.1"
      />
      <path d="M140 125H186" stroke="#FFFFFF" strokeWidth="1.25" />
      <path
        d="M140 179H168V125H186"
        stroke="rgba(226,232,240,0.35)"
        strokeWidth="1.1"
      />

      {/* Central deterministic validation gate */}
      <rect
        x="186"
        y="99"
        width="52"
        height="52"
        rx="10"
        fill="rgba(255,255,255,0.08)"
        stroke="#FFFFFF"
        strokeWidth="1.25"
      />
      <path
        d="M203 125L209.5 131.5L222 118.5"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Output connector to ledger */}
      <line x1="238" y1="125" x2="268" y2="125" stroke="#FFFFFF" strokeWidth="1.25" />
      <circle cx="268" cy="125" r="2.75" fill="#7CB1DE" />

      {/* Reconciled ledger matrix (right column) */}
      <rect
        x="268"
        y="50"
        width="124"
        height="150"
        rx="8"
        fill="rgba(255,255,255,0.04)"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.1"
      />
      {/* Table header bar */}
      <line
        x1="268"
        y1="78"
        x2="392"
        y2="78"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1"
      />
      <line x1="282" y1="64" x2="314" y2="64" stroke="rgba(226,232,240,0.6)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="350" y1="64" x2="378" y2="64" stroke="rgba(226,232,240,0.4)" strokeWidth="1.5" strokeLinecap="round" />

      {/* Ledger rows */}
      {[100, 134, 168].map((rowY, idx) => (
        <g key={rowY}>
          {idx > 0 && (
            <line
              x1="280"
              y1={rowY - 17}
              x2="380"
              y2={rowY - 17}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
          )}
          <rect
            x="282"
            y={rowY - 5}
            width="10"
            height="10"
            rx="2.5"
            stroke={idx === 1 ? "#7CB1DE" : "rgba(226,232,240,0.5)"}
            strokeWidth="1.1"
            fill={idx === 1 ? "rgba(124,177,222,0.22)" : "none"}
          />
          <line
            x1="300"
            y1={rowY}
            x2={idx === 1 ? 334 : 326}
            y2={rowY}
            stroke={idx === 1 ? "#FFFFFF" : "rgba(226,232,240,0.65)"}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="354"
            y1={rowY}
            x2="378"
            y2={rowY}
            stroke={idx === 1 ? "#7CB1DE" : "rgba(226,232,240,0.45)"}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}

function ControlsVisual() {
  return (
    <svg
      viewBox="0 0 420 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-full max-w-[400px] h-auto"
    >
      {/* Coordinate frame */}
      <rect
        x="32"
        y="34"
        width="356"
        height="156"
        rx="8"
        fill="rgba(255,255,255,0.03)"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1"
      />

      {/* Horizontal grid guides */}
      {[68, 102, 136, 170].map((y) => (
        <line
          key={y}
          x1="32"
          y1={y}
          x2="388"
          y2={y}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
      ))}

      {/* Vertical ticks */}
      {[92, 152, 212, 272, 332].map((x) => (
        <line
          key={x}
          x1={x}
          y1="34"
          x2={x}
          y2="190"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />
      ))}

      {/* Liquidity floor threshold line */}
      <line
        x1="32"
        y1="132"
        x2="388"
        y2="132"
        stroke="rgba(124,177,222,0.75)"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />
      <rect x="44" y="114" width="54" height="13" rx="3" fill="rgba(15,41,66,0.9)" stroke="rgba(124,177,222,0.45)" strokeWidth="0.8" />
      <text
        x="71"
        y="123"
        fill="#E2E8F0"
        fontSize="7.5"
        fontFamily="monospace"
        textAnchor="middle"
      >
        FLOOR
      </text>

      {/* Stepped balance trajectory crossing below floor and recovering */}
      <path
        d="M46 72H96V86H136V108H176V154H212V164H250V142H292V112H334V94H374"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Breach zone subtle highlight */}
      <rect
        x="176"
        y="132"
        width="74"
        height="32"
        fill="rgba(124,177,222,0.12)"
      />

      {/* Highlighted trough ring marker */}
      <circle cx="212" cy="164" r="9" stroke="rgba(124,177,222,0.5)" strokeWidth="1" />
      <circle cx="212" cy="164" r="4" fill="#0F2942" stroke="#FFFFFF" strokeWidth="1.75" />

      {/* Recovery marker */}
      <circle cx="374" cy="94" r="3.5" fill="#7CB1DE" />

      {/* Reconciliation alignment bar */}
      <rect
        x="32"
        y="202"
        width="356"
        height="22"
        rx="5"
        fill="rgba(255,255,255,0.04)"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="1"
      />
      {[68, 126, 184, 242, 300, 358].map((x) => (
        <g key={x}>
          <line
            x1={x}
            y1="208"
            x2={x}
            y2="218"
            stroke="rgba(226,232,240,0.45)"
            strokeWidth="1"
          />
          <circle cx={x} cy="213" r="2" fill={x === 184 ? "#7CB1DE" : "#FFFFFF"} />
        </g>
      ))}
    </svg>
  );
}

function IntelligenceVisual() {
  return (
    <svg
      viewBox="0 0 420 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-full max-w-[400px] h-auto"
    >
      {/* Left executive brief document */}
      <rect
        x="32"
        y="38"
        width="176"
        height="174"
        rx="8"
        fill="rgba(255,255,255,0.04)"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.1"
      />
      {/* Document title bar */}
      <line x1="50" y1="62" x2="132" y2="62" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <line x1="50" y1="74" x2="178" y2="74" stroke="rgba(226,232,240,0.28)" strokeWidth="1" />

      {/* Brief text bars */}
      <line x1="50" y1="94" x2="188" y2="94" stroke="rgba(226,232,240,0.5)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="50" y1="108" x2="162" y2="108" stroke="rgba(226,232,240,0.35)" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="168" y="103" width="22" height="10" rx="3" fill="rgba(124,177,222,0.25)" stroke="#7CB1DE" strokeWidth="0.9" />

      <line x1="50" y1="136" x2="182" y2="136" stroke="rgba(226,232,240,0.5)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="50" y1="150" x2="148" y2="150" stroke="rgba(226,232,240,0.35)" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="50" y1="164" x2="162" y2="164" stroke="rgba(226,232,240,0.35)" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="168" y="159" width="22" height="10" rx="3" fill="rgba(255,255,255,0.16)" stroke="#FFFFFF" strokeWidth="0.9" />

      <line x1="50" y1="188" x2="138" y2="188" stroke="rgba(226,232,240,0.28)" strokeWidth="1.5" strokeLinecap="round" />

      {/* Orthogonal elbow citation connectors */}
      <path d="M190 108H236V96H264" stroke="#7CB1DE" strokeWidth="1.2" />
      <path d="M190 164H236V158H264" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="264" cy="96" r="2.75" fill="#7CB1DE" />
      <circle cx="264" cy="158" r="2.75" fill="#FFFFFF" />

      {/* Right verified source ledger cards */}
      <rect
        x="264"
        y="64"
        width="124"
        height="58"
        rx="7"
        fill="rgba(255,255,255,0.06)"
        stroke="rgba(124,177,222,0.65)"
        strokeWidth="1.1"
      />
      <text x="278" y="86" fill="#E2E8F0" fontSize="9.5" fontFamily="monospace">
        TXN026
      </text>
      <line x1="278" y1="98" x2="366" y2="98" stroke="rgba(226,232,240,0.45)" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="278" y1="108" x2="342" y2="108" stroke="rgba(226,232,240,0.28)" strokeWidth="1.2" strokeLinecap="round" />

      <rect
        x="264"
        y="134"
        width="124"
        height="58"
        rx="7"
        fill="rgba(255,255,255,0.04)"
        stroke="rgba(255,255,255,0.5)"
        strokeWidth="1.1"
      />
      <text x="278" y="156" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace">
        HB009
      </text>
      <line x1="278" y1="168" x2="362" y2="168" stroke="rgba(226,232,240,0.45)" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="278" y1="178" x2="336" y2="178" stroke="rgba(226,232,240,0.28)" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const SLIDE_VISUALS = [IngestionVisual, ControlsVisual, IntelligenceVisual];

export function LoginShowcase() {
  const [activeIndex, setActiveIndex] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => ((prev + 1) % SLIDES.length) as 0 | 1 | 2);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [activeIndex]);

  const current = SLIDES[activeIndex];
  const ActiveVisual = SLIDE_VISUALS[activeIndex];

  return (
    <aside className="hidden lg:flex bg-[#0F2942] p-8 xl:p-12 items-center justify-center">
      <div className="relative w-full h-full max-h-[720px] rounded-2xl border border-white/15 bg-white/[0.04] p-8 xl:p-10 flex flex-col justify-between overflow-hidden">
        {/* Architectural line-grid backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.9) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        {/* Frame Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ArkLogoMark size="sm" inverted />
            <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-white/65">
              Portfolio Monitoring
            </span>
          </div>
          <span className="font-mono text-[11px] text-white/45 tabular-nums">
            {current.indexLabel}
          </span>
        </div>

        {/* Center Architectural SVG Visual */}
        <div
          key={`visual-${current.id}`}
          className="relative z-10 flex-1 flex items-center justify-center py-8 motion-page"
        >
          <ActiveVisual />
        </div>

        {/* Bottom Slide Copy & Indicator */}
        <div className="relative z-10 space-y-5">
          <div key={`copy-${current.id}`} className="motion-page">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-white">
              {current.title}
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#E2E8F0]/80 max-w-[38ch]">
              {current.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Showcase slides">
            {SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(idx as 0 | 1 | 2)}
                  aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                  aria-pressed={isActive}
                  className="group py-2 px-0.5 cursor-pointer"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? "w-6 bg-white"
                        : "w-1.5 bg-white/35 group-hover:bg-white/60"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
