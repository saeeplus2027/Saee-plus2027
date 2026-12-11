import type { Metadata } from 'next';

const siteUrl = 'https://sai-plus.us.ci/';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'سعي بلس | المنصة الجامعية للطلبة في الأردن',
    template: '%s | سعي بلس',
  },
  description:
    'سعي بلس (Saee Plus) منصة أردنية تجمع الخدمات والخصومات والفرص والمشاريع الطلابية في مكان واحد.',
  applicationName: 'سعي بلس',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'ar_JO',
    siteName: 'سعي بلس',
    title: 'سعي بلس | المنصة الجامعية للطلبة في الأردن',
    description:
      'سعي بلس منصة أردنية للخدمات والخصومات والفرص والمشاريع الطلابية.',
    url: siteUrl,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
