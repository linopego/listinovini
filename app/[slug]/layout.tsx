import { Cormorant_Garamond, Jost } from "next/font/google";
import "./vetrina.css";

// Font della carta stampata, caricati solo dalla vetrina (il retro non li scarica).
const cormorant = Cormorant_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400"],
  variable: "--font-cormorant",
  display: "swap",
});

const cormorantItalic = Cormorant_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: "300",
  style: "italic",
  variable: "--font-cormorant-italic",
  display: "swap",
  preload: false,
});

const jost = Jost({
  subsets: ["latin", "latin-ext"],
  weight: ["200", "300", "400"],
  variable: "--font-jost",
  display: "swap",
});

export default function VetrinaLayout({ children }: LayoutProps<"/[slug]">) {
  return <div className={`${cormorant.variable} ${cormorantItalic.variable} ${jost.variable}`}>{children}</div>;
}
