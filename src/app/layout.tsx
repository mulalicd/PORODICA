import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Inter, JetBrains_Mono, Libre_Baskerville } from 'next/font/google';
import 'reactflow/dist/style.css';
import 'yet-another-react-lightbox/styles.css';
import './globals.css';

const libreBaskerville = Libre_Baskerville({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--font-libre'
});

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-inter'
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-mono'
});

export const metadata: Metadata = {
  title: 'Porodica',
  description: 'Digitalni porodični atlas, arhivski zapisi i dokazi',
  icons: [
    { url: '/logo.png', type: 'image/png' },
    { url: '/Favicon.png', type: 'image/png' },
    { url: '/favicon.svg', type: 'image/svg+xml' }
  ]
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bs" className={`${libreBaskerville.variable} ${inter.variable} ${jetBrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
