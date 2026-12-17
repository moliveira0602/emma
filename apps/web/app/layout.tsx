import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

const sans = Manrope({ subsets: ["latin"], variable: "--f-sans" });
export const metadata: Metadata = { title: "Emma · Secretariado telefónico", description: "Secretariado telefónico inteligente" };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="pt-PT" className={sans.variable} suppressHydrationWarning>
    {/* antes de pintar, para não piscar no tema errado */}
    <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("emma-theme");if(t)document.documentElement.dataset.theme=t}catch(e){}` }} /></head>
    <body className="font-sans antialiased">{children}</body>
  </html>;
}
