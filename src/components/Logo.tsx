import { symbolSvg, type LogoTone } from "../brand/logo";

// The wordmark is the Meowork artwork (public/brand/meowork-logo*.png, transparent, made by scripts/logo-from-png.mjs).
const FILES = { color: "meowork-logo", dark: "meowork-logo-dark", mono: "meowork-logo-mono", "mono-light": "meowork-logo-mono-light" } as const;
const RATIO = 1104 / 247; // width / height of the artwork

/** The "MEOWORK" wordmark with the cat M and the tail W. */
export function Logo({ height = 30, tone = "color" }: { height?: number; tone?: LogoTone }) {
  const f = FILES[tone];
  return (
    <img className="logo-img" src={`/brand/${f}@300.png`} srcSet={`/brand/${f}@300.png 300w, /brand/${f}@600.png 600w, /brand/${f}.png 1104w`}
      sizes={`${Math.round(height * RATIO)}px`} height={height} width={Math.round(height * RATIO)} alt="Meowork" />
  );
}

/** The standalone symbol (cat head over the W), for small square spots. */
export function LogoMark({ size = 36, tone = "color" }: { size?: number; tone?: LogoTone }) {
  return <span className="logo-lockup" style={{ height: size }} dangerouslySetInnerHTML={{ __html: symbolSvg({ tone, size, css: tone === "color" }) }} />;
}
