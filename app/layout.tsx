import type { Metadata } from 'next';
import { school } from '../data/school';
import './globals.css';
export const metadata: Metadata = {
  title: school.pageTitle,
  description: school.pageDescription,
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}

