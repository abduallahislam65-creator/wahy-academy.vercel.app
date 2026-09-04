import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "أكاديمية وحي | Wahy Academy",
  description: "النظام الإداري الشامل لأكاديمية وحي",
  icons: {
    icon: '/Logo1.jpeg',       // تم التغيير من Logo.png إلى Logo1.jpeg
    apple: '/Logo1.jpeg',      // أيقونة هواتف الآيفون والآيباد
    shortcut: '/Logo1.jpeg',   // أيقونة التثبيت
  },
  manifest: '/manifest.json',  // السطر المُضاف لربط ملف التثبيت
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
