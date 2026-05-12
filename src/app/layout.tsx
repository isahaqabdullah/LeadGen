import type { Metadata } from "next";

import "@/app/globals.css";

export const metadata: Metadata = {
  title: "Leadgen Outbound MVP",
  description: "AI-assisted cold outbound workflow dashboard"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
