import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--f-sans" });
const serif = Newsreader({ subsets: ["latin"], variable: "--f-serif" });
export const metadata: Metadata = { title: "Emma · Secretariado telefónico", description: "Secretariado telefónico inteligente" };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="pt-PT" className={`${sans.variable} ${serif.variable}`}><body className="font-sans antialiased">{children}</body></html>;
}
