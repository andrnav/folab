import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/fira-sans/300.css";
import "@fontsource/fira-sans/400.css";
import "@fontsource/fira-sans/500.css";
import "@fontsource/fira-sans/600.css";
import "@fontsource/fira-sans/700.css";
import "@fontsource/fira-sans/800.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "FotoLab Sandėlis",
  description: "Foto laboratorijos sandėlio valdymo sistema",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#7c3aed" };

// Applies the saved theme before first paint (no flash).
const themeScript = `(function(){try{var p=JSON.parse(localStorage.getItem('fl_prefs')||'{}');var d=document.documentElement;
var m=p.mode||'auto';if(m==='auto'){var n=new Date(),c=n.getHours()*60+n.getMinutes();var f=(p.darkFrom||'18:00').split(':'),t=(p.darkTo||'09:00').split(':');
var a=+f[0]*60+ +f[1],b=+t[0]*60+ +t[1];m=(a<=b?(c>=a&&c<b):(c>=a||c<b))?'dark':'light';}
d.dataset.mode=m;d.dataset.theme=p.theme||'emerald';}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="lt" data-theme="emerald" data-mode="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
