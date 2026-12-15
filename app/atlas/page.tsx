import type { Metadata } from "next";
import SiteSidebar from "@/app/components/SiteSidebar";
import AtlasPlanetaryWorkspace from "@/app/components/atlas/AtlasPlanetaryWorkspace";

export const metadata: Metadata = {
  title: "Atlas Planetário | Orbis Scientia",
  description: "Explore os oito planetas em 3D, seus ambientes de superfície, atmosfera, pressão e propriedades físicas.",
  openGraph: { images: ["/og.png"] },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};

export default function PlanetAtlasPage() {
  return <div className="app-frame"><SiteSidebar active="atlas" /><main className="atlas-shell">
    <header className="atlas-topbar">
      <span>ATLAS PLANETÁRIO · 02</span><span>UM CANVAS · MAPAS E MATERIAIS · FONTES DECLARADAS</span>
    </header>
    <section className="atlas-intro atlas-intro-command">
      <div><p className="eyebrow">NOVE MUNDOS · UMA EXPERIÊNCIA CONTÍNUA</p><h1>Entre em órbita. Leia cada ambiente.</h1><p>Escolha um planeta ou Plutão e explore a superfície ou o topo das nuvens. Na Terra, compare a costa e o relevo com as camadas de atmosfera e nuvens simuladas.</p></div>
      <nav className="atlas-route-actions" aria-label="Continuar exploração"><a href="/atlas/earth">Janela da Terra <span>camadas + observador</span></a><a href="/atlas/earth/constellations">Céu local <span>IAU + Gaia + AltAz</span></a></nav>
    </section>
    <AtlasPlanetaryWorkspace />
    <footer className="atlas-footer">Mercúrio: MESSENGER · Vênus: Magellan · Terra: Blue Marble, Natural Earth e ETOPO5 · Marte: Viking e MOLA · Júpiter: Cassini. Mapas históricos, luz simulada. <a href="/atlas/CREDITS.md">Fontes e limites</a></footer>
  </main></div>;
}
