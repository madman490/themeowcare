// Meowork symbol and app icon, drawn as SVG paths, shared by the site and scripts/build-brand.ts.
// The wordmark itself is the artwork PNG (public/brand/meowork-logo*.png, made by scripts/logo-from-png.mjs).

export type LogoTone = "color" | "dark" | "mono" | "mono-light";

interface Colors { ink: string; accent: string; ear: string; tip: string }

const PALETTE = { espresso: "#3B2A1F", caramel: "#B9895B", ear: "#ECC3A7", cream: "#F5E9DC", ivory: "#FBF7F2" };

/** Colours per tone. "color" follows CSS variables on the site (with the brand hex as fallback). */
function colors(tone: LogoTone, css: boolean): Colors {
  const v = (name: string, hex: string) => (css ? `var(${name}, ${hex})` : hex);
  switch (tone) {
    case "dark": return { ink: PALETTE.ivory, accent: PALETTE.caramel, ear: PALETTE.caramel, tip: PALETTE.ivory };
    case "mono": return { ink: PALETTE.espresso, accent: PALETTE.espresso, ear: PALETTE.espresso, tip: PALETTE.espresso };
    case "mono-light": return { ink: PALETTE.ivory, accent: PALETTE.ivory, ear: PALETTE.ivory, tip: PALETTE.ivory };
    default: return { ink: v("--logo-ink", PALETTE.espresso), accent: v("--logo-accent", PALETTE.caramel), ear: v("--logo-ear", PALETTE.ear), tip: v("--logo-tip", PALETTE.cream) };
  }
}

/** The standalone symbol: a cat's head (ears, heart nose, whiskers) above a caramel W. */
export function symbolSvg({ tone = "color", size, title = "Meowork", css = false, background }: { tone?: LogoTone; size?: number; title?: string; css?: boolean; background?: string } = {}) {
  const c = colors(tone, css);
  const mono = tone === "mono" || tone === "mono-light";
  const dim = size ? ` width="${size}" height="${size}"` : "";
  const bg = background ? `<rect width="100" height="100" rx="23" fill="${background}"/>` : "";
  const ears = mono ? "" : `<path d="M28.5 22 L26.5 46 L41 35 Z M71.5 22 L73.5 46 L59 35 Z" fill="${c.ear}" stroke="${c.ear}" stroke-width="3" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${dim} role="img" aria-label="${title}"><title>${title}</title>${bg}
    ${ears}
    <path d="M24 56 C21 42 22 26 27 15 C35 19 41 25 45 32 Q50 30.5 55 32 C59 25 65 19 73 15 C78 26 79 42 76 56" stroke="${c.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M50 49 C46 46 45.3 43.8 46.6 42.6 C47.8 41.6 49.3 42 50 43.2 C50.7 42 52.2 41.6 53.4 42.6 C54.7 43.8 54 46 50 49 Z" fill="${c.ink}"/>
    <path d="M31 57 L40.5 82 L50 63 L59.5 82 L69 57" stroke="${c.accent}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <g stroke="${c.ink}" stroke-width="2.6" stroke-linecap="round" fill="none">
      <path d="M23 61 L9 58 M23 67 H8 M23 73 L10 76"/>
      <path d="M77 61 L91 58 M77 67 H92 M77 73 L90 76"/>
    </g>
  </svg>`;
}

/** The app icon: the symbol on a warm cream square (legible down to favicon size). */
export function appIconSvg() {
  return symbolSvg({ background: PALETTE.cream });
}
