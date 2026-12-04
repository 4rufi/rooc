import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Niflheim | Portal del gremio', description: 'Integrantes, builds, equipo y actividades del gremio Niflheim en Ragnarok Origin Classic.' };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="es"><body>{children}</body></html>; }
