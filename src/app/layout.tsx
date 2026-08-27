import type { Metadata, Viewport } from "next";
import "./globals.css";
import { I18nProvider } from "@/i18n/provider";
import { ToastProvider } from "@/components/Toast";
import { AnalystsProvider } from "@/components/AnalystsProvider";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  title: "Yuanta Analyst Work Board",
  description: "Research publication tracker and analyst meeting schedule for the research team.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#16305f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body className="min-h-screen antialiased">
        <I18nProvider>
          <ToastProvider>
            <AnalystsProvider>
              <Header />
              <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7">{children}</main>
              <footer className="mx-auto max-w-7xl px-4 pb-8 text-center text-[11px] text-slate-400 sm:px-6">
                Yuanta Analyst Work Board · Internal use only
              </footer>
            </AnalystsProvider>
          </ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
