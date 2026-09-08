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
    // 1. أيقونة المتصفح وشريط المهام (الشفافة بدون خلفية)
    icon: [
      { url: '/Logo.png', type: 'image/png' },
    ],
    // 2. أيقونة أجهزة آبل والآيفون والآيباد (بالخلفية الكاملة)
    apple: [
      { url: '/Logo1.jpeg', sizes: '180x180', type: 'image/jpeg' },
    ],
    // 3. أيقونة الاختصارات
    shortcut: '/Logo.png',
  },
  // ربط ملف التثبيت الذي سيتحكم بأيقونة الشاشة الرئيسية وسطح المكتب
  manifest: '/manifest.json',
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
