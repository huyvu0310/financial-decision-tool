import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Loan Optimization & Financial Decision Planner",
  description:
    "Simulate home loans, compare strategies, and decide whether to repay early or invest.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
