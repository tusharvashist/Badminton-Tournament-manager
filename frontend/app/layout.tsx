import type { Metadata, Viewport } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import PwaRegister from '@/components/PwaRegister';
import Footer from '@/components/Footer';
import { AuthProvider } from '@/context/AuthContext';

export const viewport: Viewport = {
  themeColor: '#10b981',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'Badminton Tournament Platform | Multi-Tenant Knockout Engine',
  description: 'Enterprise multi-tournament badminton management, cutoff age calculations, dynamic UPI payments, and seeded knockout draws.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ShuttlePro',
  },
  icons: {
    icon: '/icons/icon-192x192.png',
    apple: '/icons/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      </head>
      <body className="antialiased min-h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-emerald-500 selection:text-slate-950 overflow-x-clip">
        <AuthProvider>
          <PwaRegister />
          <Navbar />
          <main className="flex-1 flex flex-col min-w-0">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
