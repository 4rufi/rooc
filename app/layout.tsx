import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'ROOC | Mi equipo', description: 'Tu registro de equipo para Ragnarok Origin Classic.' };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="es"><body>{children}</body></html>; }
