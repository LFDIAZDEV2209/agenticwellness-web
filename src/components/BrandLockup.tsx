/**
 * Logotipo textual de Vita by Antares (antes Agentic Wellness AI): el nombre
 * en la primera línea y el descriptor "Agentic Wellness AI" debajo, más
 * pequeño. El separador oculto evita que un lector de pantalla junte ambas
 * líneas en una sola palabra.
 */
export function BrandLockup() {
  return (
    <span className="brand-lockup">
      <span className="brand-lockup-name">Vita by Antares</span>
      <span className="sr-only"> · </span>
      <small className="brand-lockup-tag">
        Agentic Wellness <b className="brand-ai">AI</b>
      </small>
    </span>
  );
}
