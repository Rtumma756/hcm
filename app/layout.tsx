import type { Metadata, Viewport } from "next";
import "./globals.css";
import VersionCheck from "../components/VersionCheck";

export const metadata: Metadata = {
  title: "HCM — People, leave & time for small teams (Demo)",
  description:
    "Human capital management for small businesses: employee directory, onboarding, leave and time tracking. Demo with synthetic data only.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "HCM",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/icon-192.png" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
      </head>
      <body>
        <VersionCheck />
        {children}
      </body>
    </html>
  );
}
