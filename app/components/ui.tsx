import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/* Shape system (locked for the whole page):
     plates, cards, illustration frames -> rounded-2xl (16px)
     buttons                            -> rounded-full
   Nothing else introduces a new radius. */

type CtaProps = {
  href: string;
  children: ReactNode;
  tone?: "solid" | "outline";
  className?: string;
};

export function Cta({ href, children, tone = "solid", className = "" }: CtaProps) {
  const tones = {
    // Token-driven: navy/paper on light (12.9:1), periwinkle/ink on dark (6.3:1)
    solid: "bg-cta text-cta-fg hover:brightness-110 border border-transparent",
    // Brand ink on the page surface, always bordered so it reads on any tint
    outline:
      "text-text-brand border border-line-strong hover:border-accent hover:bg-surface-tint",
  } as const;

  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 py-3 text-[0.95rem] font-medium transition-[transform,background-color,border-color,filter] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-px ${tones[tone]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-[0.7rem] uppercase tracking-[0.2em] text-text-muted">
      {children}
    </p>
  );
}

/* Illustration frame. The plate stays light in both themes so the navy mascot
   never loses contrast, and it reserves layout space to keep CLS at zero.
   next/image handles the raster sources: WebP negotiation plus a width-matched
   srcset, so the browser never downloads the full 1024px original. */
export function Plate({
  src,
  alt,
  width,
  height,
  sizes,
  priority = false,
  className = "",
  imgClassName = "",
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl bg-plate ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        className={`h-full w-full object-contain ${imgClassName}`}
      />
    </div>
  );
}
