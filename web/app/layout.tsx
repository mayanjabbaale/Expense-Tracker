import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader" });

export const metadata: Metadata = { title: "Expenses" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        <nav className="mx-auto flex max-w-xl gap-5 px-5 pt-6 text-muted">
          <Link href="/">Expenses</Link>
          <Link href="/loans">Loans</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}