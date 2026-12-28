import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "KIBO — Intelligent Learning Companion",
  description:
    "An interactive, evolving study companion whose world, personality, and learning guidance grow alongside your real progress.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-emerald-500/20">
        {children}
      </body>
    </html>
  );
}
