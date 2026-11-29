import type { Metadata } from 'next';
import '@ovenbird/react/style.css';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { CapabilitiesProvider } from '@/context/CapabilitiesContext';
import { QueryProvider } from '@/context/QueryProvider';
import { ToastProvider } from '@/context/ToastContext';

export const metadata: Metadata = {
  title: '¿Han visto a Blue? — Collar IoT',
  description: 'Portal de seguimiento IoT inspirado en Las Pistas de Blue con Ovenbird Cloud.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen text-slate-900 antialiased">
        <QueryProvider>
          <ToastProvider>
            <CapabilitiesProvider>
              <AuthProvider>
                <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
              </AuthProvider>
            </CapabilitiesProvider>
          </ToastProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
