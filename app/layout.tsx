import type { Metadata } from "next";
import { Anton, Geist, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Condensed display face for headlines.
const display = Anton({
  variable: "--font-display-face",
  weight: "400",
  subsets: ["latin"],
});

// Monospace for nav, labels, and buttons.
const mono = JetBrains_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Tallyline — Doorman demo",
  description: "Demo landing page for Doorman, an open-source demo-form lead router.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${display.variable} ${mono.variable} h-full antialiased`}>
      <body className="grain min-h-full flex flex-col">{children}</body>
    </html>
  );
}
