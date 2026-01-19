import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/NavBar";
import { CommandBar } from "@/components/features/CommandBar";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Baby Budget 2026",
  description: "Financial HUD for Expectant Parents",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${fraunces.variable} ${outfit.variable}`}>
        <NavBar />
        {children}
        <CommandBar />
      </body>
    </html>
  );
}
