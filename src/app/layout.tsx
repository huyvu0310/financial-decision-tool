import type { Metadata } from "next";
import { Calistoga, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

/**
 * Fonts (Minimalist Modern design system):
 * - Display: Calistoga — warm characterful serif for headlines → var(--font-display)
 * - Body/UI: Inter                                            → var(--font-body)
 * - Mono:    JetBrains Mono — section labels / badges         → var(--font-mono)
 * All `display: "swap"`.
 */
const fontDisplay = Calistoga({
  subsets: ["latin", "vietnamese"],
  weight: "400",
  variable: "--font-display",
  display: "swap",
});

const fontBody = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-body",
  display: "swap",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Công cụ Tối ưu Khoản vay & Hỗ trợ Quyết định Tài chính",
  description:
    "Mô phỏng khoản vay mua nhà, so sánh các chiến lược và quyết định trả nợ trước hạn hay đầu tư.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body
        className={`${fontDisplay.variable} ${fontBody.variable} ${fontMono.variable} min-h-screen bg-background font-sans text-foreground antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
