import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PlayerProvider } from "@/components/PlayerProvider";
import PwaRegister from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "Prism",
  description: "Liquid glass music player",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Prism",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#050508",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[--bg] text-white">
        <PlayerProvider>{children}</PlayerProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
