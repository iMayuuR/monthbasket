import type { Metadata, Viewport } from "next";
import { Mukta } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

// Mukta is drawn for Devanagari and Latin together, so Marathi and English names match.
const mukta = Mukta({
  subsets: ["devanagari", "latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-mukta",
});

export const metadata: Metadata = {
  title: "MonthBasket",
  description: "The family's monthly grocery list, in Marathi and English",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "MonthBasket" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

// Runs before the first paint, so the page never flashes the wrong theme.
const themeScript = `(function () {
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  var dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle("dark", dark);
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${mukta.variable} font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
