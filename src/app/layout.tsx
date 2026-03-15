import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "hnf3",
  description: "Online Hand and Foot MVP",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

