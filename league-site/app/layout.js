import Link from 'next/link';
import Nav from '@/components/Nav';
import { data, league } from '@/lib/data';
import './globals.css';

export const metadata = {
  title: { default: league.name, template: `%s · ${league.name}` },
  description: `History, trades, rivalries and storylines from ${league.name}.`,
};

export default function RootLayout({ children }) {
  const updated = new Date(data.generatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' });
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" />
      </head>
      <body>
        {data.mock && <div className="mock-flag">Showing a made-up test league. Real data loads when the site builds with internet access.</div>}
        <header className="bar">
          <div className="bar-inner">
            <Link href="/" className="brand">{league.name}</Link>
            <Nav />
          </div>
        </header>
        <main>{children}</main>
        <footer>
          <div className="inner">
            <span>{league.teams}-team {league.scoring} {league.type.toLowerCase()} league on Sleeper</span>
            <span>Data updated {updated} CT</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
