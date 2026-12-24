import vita from "../assets/vita/vita.webp";

/** Vita by Antares: Vita, el Bubble Buddy. Misma imagen que la app y el ERP. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <img
      className={`brand-mark ${className}`}
      src={vita}
      alt=""
      width={256}
      height={256}
      draggable={false}
    />
  );
}
