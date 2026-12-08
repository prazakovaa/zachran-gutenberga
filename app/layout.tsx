import type { Metadata } from "next";
import { Fraunces, Figtree, Rubik_Scribble } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/lib/session";

export const metadata: Metadata = {
  title: "Zachraň Gutenberga",
  description: "Dobrodružství mezi knihami.",
};

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const rubikScribble = Rubik_Scribble({
  variable: "--font-rubik-scribble",
  subsets: ["latin", "latin-ext"],
  weight: "400",
  display: "swap",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="cs"
      className={`${fraunces.variable} ${figtree.variable} ${rubikScribble.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
