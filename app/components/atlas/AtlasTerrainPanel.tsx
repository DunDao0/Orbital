"use client";

import type { OrbitalSceneStateV1 } from "@/lib/atlas/scene/contracts";
import { PLANET_VISUAL_PROFILES } from "./planetVisualProfiles";

type Props = { scene: OrbitalSceneStateV1; onSceneChange: (scene: OrbitalSceneStateV1) => void };

export default function AtlasTerrainPanel({ scene, onSceneChange }: Props) {
  const surface = scene.camera.mode === "surface";
  const earth = scene.target.type === "body" && scene.target.id === "earth";
  const { survey, cloudMap } = (scene.target.type === "body" && PLANET_VISUAL_PROFILES[scene.target.id]?.surface) || {};
  return <section className="atlas-tool-panel" aria-labelledby="terrain-title">
    <div><p className="eyebrow">SUPERFÍCIE E TERRENO</p><h2 id="terrain-title">Da órbita à aproximação</h2>
      <p>{survey ? "Na aproximação, escolha uma região no mapa para vê-la com luz simulada lateral." : earth ? "O relevo global é histórico e simplificado. A imagem não representa condições atuais." : "A câmera visita o terreno ilustrativo ou o topo das nuvens, conforme o corpo."}</p>
    </div>
    <div className="atlas-tool-grid">
      <article className="atlas-tool-card"><h3>Modo de câmera</h3>
        <div className="atlas-next-actions">
          <button type="button" className={surface ? "quiet" : ""} onClick={() => onSceneChange({ ...scene, camera: { ...scene.camera, mode: "surface", distance: 1.62 }, panel: "terrain" })}>Entrar na superfície</button>
          <button type="button" className={!surface ? "quiet" : ""} onClick={() => onSceneChange({ ...scene, camera: { ...scene.camera, mode: "orbit", distance: 5.5 }, panel: "overview" })}>Voltar à órbita</button>
        </div><p aria-live="polite">Modo atual: {surface ? "aproximação" : "órbita"}.</p>
      </article>
      <article className="atlas-tool-card"><h3>Origem do terreno</h3>
        <p>{cloudMap ? cloudMap + ". Mosaico histórico com animação ilustrativa, sem terreno sólido." : survey ? survey.label + ". " + survey.description : earth ? "NOAA ETOPO5 · grade histórica reamostrada. Costa Natural Earth e cor NASA Blue Marble (agosto de 2004). Se os mapas falharem, o visor indica o modo procedural." : "Modelo procedural com parâmetros próprios do corpo, sem medição topográfica."}</p>
        <a href="/atlas/CREDITS.md">Fontes e limitações</a>
      </article>
      <article className="atlas-tool-card"><h3>Limites de uso</h3><p>O relevo serve para exploração visual. Não substitui a elevação do observador, nem participa dos cálculos do céu.</p></article>
    </div>
  </section>;
}
