import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Moodify — AI Mood-Based Music & Streaming",
  description:
    "Spotify-inspired mood-adaptive music streaming powered by AI facial expression detection and live YouTube search.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-black text-white">
        {children}
      </body>
    </html>
  );
}
