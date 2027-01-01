import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lucid World — The Mind\'s Sandbox Simulation',
  description:
    'An infinite blank-canvas 3D lucid dream sandbox for world generation, alternative physics, autonomous dream characters, editable SVG layers, and cross-session dream memory.',
  openGraph: {
    title: 'Lucid World — The Mind\'s Sandbox Simulation',
    description:
      'An infinite blank-canvas 3D lucid dream sandbox where consciousness shapes its own universe from nothing.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Lucid World — The Mind\'s Sandbox Simulation',
    description:
      'An infinite blank-canvas 3D lucid dream sandbox where consciousness shapes its own universe from nothing.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#eef0f4] text-[#14171f] overflow-hidden select-none"
      >
        {children}
      </body>
    </html>
  );
}
