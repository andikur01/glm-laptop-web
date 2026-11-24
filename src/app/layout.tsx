import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Inter, Roboto } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  title: "GLM - Toko Laptop Original & Bergaransi",
  description:
    "Toko laptop premium: ASUS ROG, MacBook, Lenovo Legion, Acer Predator, HP Omen, MSI. Garansi resmi, harga bersih dan transparan, gratis ongkir, dan konsultasi gratis.",
  keywords: ["toko laptop", "laptop gaming", "MacBook", "ASUS ROG", "laptop kerja", "GLM"],
  openGraph: {
    title: "GLM - Toko Laptop Original & Bergaransi",
    description: "Laptop impian kamu, ready stok hari ini. Garansi resmi & harga bersih.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <body className={`${spaceGrotesk.variable} ${inter.variable} ${roboto.variable} antialiased bg-[#0A0A0A] text-[#F5F5F5]`}>
        {children}
        <Toaster
          position="top-center"
          theme="dark"
          toastOptions={{
            style: {
              background: "#141414",
              border: "1px solid rgba(255,255,255,0.09)",
              color: "#F5F5F5",
            },
          }}
        />
      </body>
    </html>
  );
}
