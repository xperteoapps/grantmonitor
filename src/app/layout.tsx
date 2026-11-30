import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin', 'latin-ext'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin', 'latin-ext'] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://grantmonitor.pl'),
  title: 'Grant Monitor — wszystkie dotacje UE i krajowe dla firm w jednym miejscu',
  description:
    'Grant Monitor: darmowa wyszukiwarka naborów na dotacje UE i krajowe dla firm w Polsce. Wkrótce start — zapisz się, a damy znać.',
  openGraph: {
    type: 'website',
    locale: 'pl_PL',
    siteName: 'Grant Monitor',
    title: 'Grant Monitor — wszystkie dotacje dla firm w jednym miejscu',
    description: 'Nabory z funduszy UE i krajowych, dopasowane do Twojej firmy po NIP. Wkrótce start.',
    images: [
      {
        url: 'https://d8j0ntlcm91z4.cloudfront.net/user_3FXNGw8f2f1hQm0DlDovEN823AQ/hf_20261130_072421_1e752b4b-48e3-4b5f-9551-65934443558e.webp',
        width: 2688,
        height: 1520,
        alt: 'Grant Monitor — mapa naborów w Polsce',
      },
    ],
  },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pl" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
