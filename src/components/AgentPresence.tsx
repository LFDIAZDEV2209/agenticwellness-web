import type { CSSProperties } from "react";

export type AgentState = "idle" | "listening" | "thinking" | "speaking";
type AgentSize = 24 | 40 | 64 | 120 | 184 | "hero";

export function AgentPresence({
  size,
  state = "idle",
  label,
  src = "/logo-symbol.svg",
}: {
  size: AgentSize;
  state?: AgentState;
  label?: string;
  src?: string;
}) {
  return (
    <span
      className="aw-presence"
      data-size={size}
      data-state={state}
      style={size === "hero" ? undefined : ({ "--presence-size": `${size}px` } as CSSProperties)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <img src={src} alt="" width={64} height={64} loading="lazy" decoding="async" />
    </span>
  );
}
