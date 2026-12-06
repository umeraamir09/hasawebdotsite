import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AnalyticsRoot } from "../components/analytics";

export const metadata: Metadata = {
  title: "hasaweb.site",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <AnalyticsRoot />
      </body>
    </html>
  );
}
