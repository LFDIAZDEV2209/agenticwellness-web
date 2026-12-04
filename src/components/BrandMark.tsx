import { useId } from "react";

/**
 * Símbolo de Agentic Wellness AI: orbe Aurora clara con ojos, sin anillo.
 * Misma composición que la presencia de la web y el avatar del ERP/móvil.
 * Identificadores de degradado únicos por instancia.
 */
export function BrandMark({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  const gradient = (name: string, stops: Array<[number, string, number?]>) => (
    <radialGradient key={name} id={`${id}-${name}`} cx="50%" cy="50%" r="50%">
      {stops.map(([offset, color, opacity]) => (
        <stop
          key={offset}
          offset={offset}
          stopColor={color}
          stopOpacity={opacity}
        />
      ))}
    </radialGradient>
  );
  return (
    <svg
      className={`brand-mark ${className}`}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        {gradient("base", [
          [0, "#fffdfe"],
          [0.3, "#fdf9ff"],
          [0.6, "#f6eeff"],
          [0.84, "#eee1fd"],
          [1, "#e6d6f9"],
        ])}
        {gradient("lilac", [
          [0, "#a678e8", 1],
          [0.45, "#b78df0", 0.62],
          [1, "#c9acf6", 0],
        ])}
        {gradient("band", [
          [0, "#4a58dd", 0.98],
          [0.45, "#6572e9", 0.7],
          [1, "#8f9bfa", 0],
        ])}
        {gradient("indigo", [
          [0, "#3b46c4", 0.9],
          [0.5, "#5460da", 0.5],
          [1, "#6f7cf0", 0],
        ])}
        {gradient("rose", [
          [0, "#ec8fc0", 0.95],
          [0.5, "#f0a7cd", 0.55],
          [1, "#f5c3de", 0],
        ])}
        {gradient("sky", [
          [0, "#82b2ff", 0.8],
          [0.55, "#a8cbff", 0.42],
          [1, "#cfe3ff", 0],
        ])}
        {gradient("shade", [
          [0, "#5b4a9a", 0],
          [0.9, "#5b4a9a", 0.1],
          [1, "#4a3b86", 0.22],
        ])}
        <clipPath id={`${id}-clip`}>
          <circle cx="32" cy="32" r="29" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="29" fill={`url(#${id}-base)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <ellipse
          cx="18"
          cy="23"
          rx="18"
          ry="16"
          transform="rotate(-16 18 23)"
          fill={`url(#${id}-lilac)`}
        />
        <ellipse
          cx="36"
          cy="36"
          rx="23"
          ry="10"
          transform="rotate(-19 36 36)"
          fill={`url(#${id}-band)`}
        />
        <ellipse
          cx="49"
          cy="30"
          rx="10"
          ry="7"
          transform="rotate(-22 49 30)"
          fill={`url(#${id}-indigo)`}
        />
        <ellipse
          cx="48"
          cy="15"
          rx="11"
          ry="8"
          transform="rotate(16 48 15)"
          fill={`url(#${id}-rose)`}
        />
        <ellipse
          cx="19"
          cy="49"
          rx="16"
          ry="8"
          transform="rotate(10 19 49)"
          fill={`url(#${id}-sky)`}
        />
        <circle cx="32" cy="32" r="29" fill={`url(#${id}-shade)`} />
      </g>
      <circle
        cx="32"
        cy="32"
        r="28.5"
        stroke="#fff"
        strokeOpacity=".5"
        strokeWidth=".8"
      />
      <ellipse
        cx="25"
        cy="29"
        rx="2.7"
        ry="4"
        fill="#413875"
        fillOpacity=".8"
      />
      <ellipse
        cx="39"
        cy="29"
        rx="2.7"
        ry="4"
        fill="#413875"
        fillOpacity=".8"
      />
      <circle cx="24.2" cy="27.6" r=".9" fill="#fff" fillOpacity=".8" />
      <circle cx="38.2" cy="27.6" r=".9" fill="#fff" fillOpacity=".8" />
    </svg>
  );
}
