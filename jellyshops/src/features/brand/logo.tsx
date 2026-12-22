import { MascotIcon } from "@/features/mascot/flat-mascot";
import { BASELINE, JELLY, LOGO_WIDTH, SHOP, TEXT_X, WORD_GAP, WORD_STROKE } from "@/features/mascot/wordmark.generated";

// The Jellyshop logo for the marketing, sign-in and setup pages: the mascot icon in its own colours and the name in the
// current text colour, so it follows dark and light mode (same shapes as public/brand/jellyshop.svg).
export function JellyShopLogo({ height = 28, className }: { height?: number; className?: string }) {
  return (
    <span className={className} role="img" aria-label="Jellyshop" style={{ display: "inline-flex", height }}>
      <MascotIcon size={height} />
      <svg viewBox={`72 0 ${LOGO_WIDTH - 72} 72`} height={height} width={(height * (LOGO_WIDTH - 72)) / 72} aria-hidden="true" focusable="false">
        <g fill="currentColor" stroke="currentColor" strokeWidth={WORD_STROKE} strokeLinejoin="round">
          <path transform={`translate(${TEXT_X} ${BASELINE})`} d={JELLY.d} />
          <path transform={`translate(${TEXT_X + JELLY.width + WORD_GAP} ${BASELINE})`} d={SHOP.d} />
        </g>
      </svg>
    </span>
  );
}
