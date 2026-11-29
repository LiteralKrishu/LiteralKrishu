import { Caveat, DM_Serif_Text, JetBrains_Mono } from 'next/font/google';

export const displayFont = DM_Serif_Text({ subsets: ['latin'], weight: '400', variable: '--desk-display' });
export const monoFont = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '600'], variable: '--desk-mono' });
export const handFont = Caveat({ subsets: ['latin'], weight: ['600'], variable: '--desk-hand' });

// Canvas textures draw text, so they need the real family names next/font generates.
export const families = {
  display: displayFont.style.fontFamily,
  mono: monoFont.style.fontFamily,
  hand: handFont.style.fontFamily,
};
