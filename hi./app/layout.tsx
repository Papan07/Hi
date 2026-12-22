import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { IntroSplash } from "@/components/intro-splash";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hiee! — Real-Time Chat",
  description: "Sign up or log in to Hiee! to start chatting in real time.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <IntroSplash />
        {children}
      </body>
    </html>
  );
}
