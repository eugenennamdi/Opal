import React from "react";
import { cn } from "../../lib/utils";

/* -------------------------------------------------------------------------- */
/* Opal 04A Aperture Monolith — Exact Mathematical Vector Geometry            */
/*                                                                            */
/* Outer silhouette : Continuous-curvature superellipse (Apple squircle,      */
/*                    4-fold symmetric k=13.6 on 32x32 grid)                  */
/* Primary portal   : 26.57° (1:2 optical slope) sheared vertical aperture    */
/* Auditor channel  : Detached parallel Opal Viridian refraction blade        */
/*                    separated by a 2.2-unit channel so 1-color monochrome   */
/*                    preserves the dual-channel story down to 16px favicons. */
/* -------------------------------------------------------------------------- */

const SQUIRCLE_PATH =
  "M 16 1 C 29.6 1 31 2.4 31 16 C 31 29.6 29.6 31 16 31 C 2.4 31 1 29.6 1 16 C 1 2.4 2.4 1 16 1 Z";

// Primary optical window: x in [9.0, 17.6], exact 1:2 parallel shear, softly machined corners
const PRIMARY_PORTAL_PATH =
  "M 9.0 12.1 C 9.0 11.6 9.3 11.2 9.7 11.0 L 16.9 7.4 C 17.3 7.2 17.6 7.5 17.6 8.0 L 17.6 19.9 C 17.6 20.4 17.3 20.8 16.9 21.0 L 9.7 24.6 C 9.3 24.8 9.0 24.5 9.0 24.0 Z";

// Detached parallel Auditor refraction blade: x in [19.8, 23.0], exact 1:2 shear
const AUDITOR_BLADE_PATH =
  "M 19.8 10.2 C 19.8 9.7 20.1 9.3 20.5 9.1 L 22.3 8.2 C 22.7 8.0 23.0 8.3 23.0 8.8 L 23.0 20.6 C 23.0 21.1 22.7 21.5 22.3 21.7 L 20.5 22.6 C 20.1 22.8 19.8 22.5 19.8 22.0 Z";

export type OpalMarkVariant = "obsidian" | "porcelain" | "mono" | "glass";

export function OpalMark({
  variant = "obsidian",
  className,
}: {
  variant?: OpalMarkVariant;
  className?: string;
}) {
  if (variant === "mono") {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={cn("h-7 w-7 shrink-0", className)}
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d={`${SQUIRCLE_PATH} ${PRIMARY_PORTAL_PATH} ${AUDITOR_BLADE_PATH}`}
          fill="currentColor"
        />
      </svg>
    );
  }

  if (variant === "glass") {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={cn("h-7 w-7 shrink-0", className)}
      >
        <defs>
          <linearGradient id="opal-glass-bg" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#E6ECF1" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="opal-glass-rim" x1="16" y1="1" x2="16" y2="31" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#0B0D11" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0B0D11" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path d={SQUIRCLE_PATH} fill="url(#opal-glass-bg)" stroke="url(#opal-glass-rim)" strokeWidth="1" />
        <path d={PRIMARY_PORTAL_PATH} fill="#0B0D11" />
        <path d={AUDITOR_BLADE_PATH} fill="#0A6B63" />
      </svg>
    );
  }

  if (variant === "porcelain") {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={cn("h-7 w-7 shrink-0", className)}
      >
        <path d={SQUIRCLE_PATH} fill="#FFFFFF" />
        <path d={PRIMARY_PORTAL_PATH} fill="#0B0D11" />
        <path d={AUDITOR_BLADE_PATH} fill="#0D9488" />
      </svg>
    );
  }

  // Default: "obsidian" — Volcanic Obsidian stone with optical white portal & bright Opal Viridian blade
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <path d={SQUIRCLE_PATH} fill="#0B0D11" />
      <path d={PRIMARY_PORTAL_PATH} fill="#FFFFFF" />
      <path d={AUDITOR_BLADE_PATH} fill="#14B8A6" />
    </svg>
  );
}

export function OpalWordmark({
  variant = "obsidian",
  subtitle,
  size = "md",
  className,
}: {
  variant?: OpalMarkVariant;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const isDarkSurface = variant === "porcelain";
  const markSize =
    size === "lg" ? "h-8 w-8" : size === "sm" ? "h-6 w-6" : "h-7 w-7";
  const titleSize =
    size === "lg"
      ? "text-[17px] tracking-[-0.038em]"
      : size === "sm"
        ? "text-[14px] tracking-[-0.032em]"
        : "text-[15.5px] tracking-[-0.035em]";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <OpalMark variant={variant} className={markSize} />
      <span className="leading-tight">
        <span
          className={cn(
            "block font-semibold",
            titleSize,
            isDarkSurface ? "text-white" : "text-[#0B0D11]",
          )}
        >
          Opal
        </span>
        {subtitle && (
          <span
            className={cn(
              "block text-[11px] font-normal",
              isDarkSurface ? "text-[#98A2B3]" : "text-[#667085]",
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
