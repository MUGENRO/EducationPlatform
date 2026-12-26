import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'London School — запись на пробное занятие',
  description: 'Подберите направление обучения и запишитесь на бесплатное пробное занятие в London School.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}

