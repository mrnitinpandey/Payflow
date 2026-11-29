import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PayFlow — Payments made simple. Security made smarter.',
  description: 'Simulated payment processing and digital wallet platform.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
