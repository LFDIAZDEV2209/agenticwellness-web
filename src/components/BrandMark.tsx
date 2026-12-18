/**
 * Símbolo de Agentic Wellness AI: la Perla Viva de Vita en reposo (fotograma
 * del motor de antares-paciente). Imagen estática: en cabecera y pie no hace
 * falta el motor Canvas, y así pesa unos pocos KB.
 */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <img
      className={`brand-mark ${className}`.trim()}
      src="/brand/vita-pearl-mark-64.webp"
      srcSet="/brand/vita-pearl-mark-64.webp 1x, /brand/vita-pearl-mark-128.webp 2x"
      width={64}
      height={64}
      alt=""
      aria-hidden="true"
      decoding="async"
    />
  );
}
