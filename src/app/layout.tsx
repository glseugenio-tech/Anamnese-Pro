import type { Metadata } from "next";
import { PilotBanner } from "@/components/PilotBanner";
import { Providers } from "@/components/providers";
import { PRODUCT_NAME } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: "SaaS para anamnese, transcrição e nota clínica SOAP revisável por médico."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>
        <Providers>
          <PilotBanner />
          {children}
        </Providers>
      </body>
    </html>
  );
}
