# Atlas — materiais planetários, atmosfera e LOD

## Segunda entrega · mapas de missão · 15/12/2026

Antes desta etapa, os três rochosos fora da Terra usavam ruído e crateras simuladas; Júpiter
dependia de bandas e de um vórtice matemático. Agora o Atlas e o foco do Sistema Solar
compartilham quatro conjuntos de mapas locais. Não há alterações na API nem na integração física.
As posições no mapa não definem um polo ou uma rotação no referencial da simulação.

| Corpo | Cor e dados | Explorar no Atlas |
|---|---|---|
| Mercúrio | MESSENGER MDIS (falsa cor) + DEM v2 | Caloris, Debussy, Hokusai |
| Vênus | Radar e altimetria Magellan; a paleta não é cor real | Maxwell Montes, Maat Mons, Sif Mons |
| Marte | Cor Viking MDIM 1 e altímetro MOLA | Valles Marineris, Olympus Mons, Hellas Planitia |
| Júpiter | Nuvens Cassini ISS em cor aproximada; sem DEM | Topo das nuvens |

Escolher o planeta → **Aproximar solo** → **Ir para região…** ou clicar no minimapa.
No celular permanece o seletor. O valor em km é a distância da câmera ao raio de referência,
não a elevação do local. A visita usa luz lateral simulada no Atlas, restaurada em Órbita.
No foco do Sistema Solar, a direção solar continua determinada pelos vetores físicos.
Sobre Vênus, nuvens e névoa perdem opacidade com a aproximação para leitura do radar.

### Produção e integração

1. [Origem, atribuição e limitações](../public/atlas/CREDITS.md). Não há imagens da Poliigon ou dependência de Blender.
   Para regenerar os mapas, executar `node scripts/prepare_rocky_maps.mjs` na raiz com Node e sharp
   (localmente 0.34.5). Só o conversor requer acesso à rede. Sem argumentos transfere cerca de 2,4 GB;
   para limitar, usar índices: 0 MOLA, 1 altimetria Magellan, 2 DEM MESSENGER, 3 Viking,
   4 MDIS, 5 radar Magellan ou `jupiter` para a Cassini. Os TIFFs são específicos das edições
   indicadas; cada SHA-256 é verificado antes da conversão. Blocos HTTP são validados e
   reagrupados em memória por produto. Os dez derivados ocupam 6.969.920 bytes no total.
2. `planetVisualProfiles.ts` concentra raios, codificação, regiões e referências. Centros dos
   DEM de Mercúrio e Marte deslocados em 180° para coincidirem com o albedo. Alturas médias em
   2048×1024, quantização de 128 m. As lacunas não são medições. O retorno de radar é uma
   representação ilustrativa com faixas e descontinuidades residuais; MDIS perde cor junto aos polos.
3. `earthMaps.ts` e `planetLayers.ts` publicam cor e relevo juntos, descartam referências
   tardias e invalidam o terreno antigo. Cor 2K sRGB, promoção opcional a 4K acima de low
   nos três rochosos, dados lineares compartilhados por deslocamento radial e normais.
   Na aproximação, o shader usa diferenças centrais entre texels e um detalhe fino ilustrativo.
   Sem mapas válidos, o material procedural permanece e o seletor de regiões fica indisponível.
   Júpiter carrega somente uma imagem 2K; não há uma segunda mancha procedural sobre o mosaico.
4. Validação: `npm.cmd test` inclui três testes de orientação, extremos, arquivos e continuidade
   em ±180°. `node scripts/check_mission_maps.mjs` usa o mesmo Playwright dos testes abaixo,
   verifica os quatro planetas no Atlas e no foco orbital, troca rápida, 390×844, e falha
   de decodificação da grade. Evidências em [mission-maps](atlas-visuals/mission-maps/).
   `before-*` e `low-*` = antes e depois em low; `after-*` e `region-*` = auto/medium.

### Resultados das missões

Build local, Edge/D3D11, 1440×900. Mesma cena, câmera (0; 0,3; 5,5), nível low,
2,3 s de estabilização por planeta em `check_planet_graphics.mjs`. Tempos indicativos
do contador do visor no instante da captura, não um benchmark isolado de GPU.

| Corpo | ms antes → depois | Desenhos / triângulos (iguais) | Texturas antes → depois |
|---|---:|---:|---:|
| [Mercúrio](atlas-visuals/mission-maps/low-mercury.webp) | 16,67 → 16,67 | 2 / 8.800 | 1 → 3 |
| [Vênus](atlas-visuals/mission-maps/low-venus.webp) | 16,71 → 16,71 | 3 / 17.600 | 2 → 4 |
| [Marte](atlas-visuals/mission-maps/low-mars.webp) | 16,67 → 16,82 | 3 / 17.600 | 2 → 4 |
| [Júpiter](atlas-visuals/mission-maps/low-jupiter.webp) | 16,67 → 16,63 | 3 / 17.600 | 2 → 3 |

Em auto/medium, a 1,28 raio do centro, o custo foi maior: [Olympus Mons](atlas-visuals/mission-maps/region-mars.webp)
34,60 ms; [Caloris](atlas-visuals/mission-maps/region-mercury.webp) 21,46 ms;
[Maxwell Montes](atlas-visuals/mission-maps/region-venus.webp) 38,54 ms. No [viewport estreito](atlas-visuals/mission-maps/mobile-mars.webp)
(390×844) Valles Marineris registrou 16,70 ms. O resultado orbital não implica 60 fps no solo.
Os 31 cenários gráficos passaram sem erros ou avisos, com um canvas e um loop ao voltar à rota.
As quatro medições de 30 intervalos na Terra deram medianas de 16,4/16,6/25,3/34,7 ms em low/medium/high/ultra.

## Revisão do frontend · 15/12/2026

Esta seção substitui o estado histórico ao final da página. Não há alterações na API, efemérides,
posições ou velocidades. A base desta revisão já possuía PBR procedural, mas a Terra gerava
continentes fictícios, o refinamento era um plano curvo fixo em +Z e a visão de foco
do Sistema Solar usava cores sólidas. A câmera não sobrevoava regiões e não havia albedo terrestre local.

| Etapa | Alteração e critério |
|---|---|
| 0–2 | Baseline local em 1440×900, guia em DESIGN.md, ciclo de vida em lib/graphics/planetLayers.ts, voo por arco com interrupção manual e movimento reduzido. |
| 3–4 | Cor 2K progressiva para 4K, campo linear de costa/relevo/profundidade, árvore de seis faces em coordenadas unitárias. Até 48/90 células visíveis em medium/high e cache de até duas vezes o orçamento; low usa a esfera base. |
| 5–6 | Cor em sRGB, dados sem correção de gama, normais por derivadas e variação local em 3D. Luz visual fixa no Atlas; no foco orbital a direção vem de Sol menos corpo em SI, convertida para os eixos de exibição. |
| 7–9 | Tabela de transmissão 192×48 com 24 amostras solares, 4/8/12 amostras por raio, contribuição difusa aproximada. Cobertura móvel, sombra projetada e integração de cinco amostras na camada alta de qualidade. Água PBR com brilho rasante, duas ondas e espuma ilustrativa. |
| 10–11 | Anéis e sombra analítica, faixas e vórtices, crateras ilustrativas. Céu AltAz: só estrelas devolvidas acima do horizonte, clique no ponto para Gaia DR3, G, altitude e azimute. A indicação de brilho é didática. |
| 12–14 | ACES, resolução automática com histerese, tela cheia, altitude aproximada em relação ao raio médio e latitude/longitude visuais da câmera. Recuperação WebGL2. Não há dependência de WebGPU ou Blender. |

### Mapas e reprodutibilidade

Origens, termos, crédito e codificação em [CREDITS.md](../public/atlas/CREDITS.md).
Para reproduzir, colocar os três originais identificados lá em `outputs/oge-sources/` como
`earth.jpg`, `land.json` e `etopo5.dat`. Executar `node scripts/prepare_earth_maps.mjs` com
o módulo sharp disponível no ambiente de ferramentas. Os SHA-256 são verificados antes da conversão.
O navegador carrega só os derivados WebP locais. Sem os mapas, a interface informa o modo
procedural e não promete geografia observada. A Poliigon foi referência visual apenas.

### Testes locais

Use `npm.cmd test` (inclui build), `npm.cmd run lint` e `npx.cmd tsc --noEmit --incremental false`.
Com o build pronto, `npm.cmd run start -- --hostname 127.0.0.1 --port 3000` e a API nativa
existente no loopback 8000, rode os scripts Node check_planet_graphics.mjs, check_frontend_browser.mjs
e check_constellations_live.mjs de scripts/. Se Playwright for externo defina ORBIS_PLAYWRIGHT_MODULE
para seu diretório. O segundo teste usa fixtures; o último inspeciona buffers WebGL e não intercepta a API.
Para o ensaio histórico use ORBIS_AUDIT_STAGE=graphics e ORBIS_SKY_YEAR=2025.
Em 15/12/2026 o ensaio padrão (05/08/2026) falhou antes do desenho: HTTP 503 IERS_DATA_UNAVAILABLE,
previsão expirada em 01/11/2026. A consulta histórica é explícita e não muda datas na aplicação.

### Como explorar e ajustar

- Escolher Terra → Aproximar solo → Ir para região. O minimapa é um seletor de posição da câmera,
  não do observador científico; o marcador só mostra a posição radial da câmera. A Terra usa raio visual
  médio de 6.371 km. Setas, + e − funcionam com o foco no canvas. Arrastar ou usar a roda cancela o voo.
- Ajustar orçamento de terreno, escala do buffer e integração em
  `app/components/atlas/planetVisualProfiles.ts`. A opção Ultra, exclusivamente manual, usa
  142 células, 18 amostras e integração nas duas camadas de nuvens. O modo automático ajusta
  o pixel ratio após 24 quadros lentos (>38 ms) ou 240 rápidos (<19 ms), sem trocar a câmera.
- O seletor de exposição controla ACES; os controles de camadas governam também a sombra projetada.
  O Sol possui uma fotosfera procedural, sem vínculo com atividade solar real. A Lua, quando há
  estado explícito, recebe cor LROC e normais derivadas de LOLA, em orientação ilustrativa.
  Somente a posição e a direção ao Sol vêm do estado; não deduzir coordenadas de superfície em J2000.
- Há uma cena por visor. A troca de perfil libera mapas por contagem de referências, inclusive se
  o download terminar atrasado. A LUT é descartada pelo material; a árvore descarta geometria, não
  o material compartilhado. Os testes do navegador inspecionam chamadas reais, não memória total do driver.

### Limites desta primeira entrega do plano

O escopo é de exploração visual, não simulação climática ou pouso ao nível da rua. Além da Terra e
da Lua, ver os quatro mapas de missão da segunda entrega acima. Saturno, Urano, Netuno e Plutão
continuam com feições procedurais, não altimetria observada.
O zoom revela os limites das fontes globais. Não há mosaico regional 8K, luzes urbanas ou KTX2
(sem codificador local toktx, ktx ou basisu). As faces usam saias e cache, não geomorphing temporal.
Não há rochas instanciadas, POM, eclipses calculados, FFT, reconstrução temporal, TAA, simulação de
múltiplo espalhamento integral, processamento HDR em framebuffer separado ou dados inéditos da Via Láctea.
A granulação e a coroa solares são ilustrativas. O modo comparativo existente usa duas vistas do mesmo
corpo, não duas simulações simultâneas.

O Three.js instalado documenta ShaderMaterial como exclusivo do WebGLRenderer
(`node_modules/three/src/materials/ShaderMaterial.js`). A passagem para WebGPURenderer requer
reescrever em TSL os materiais e as extensões onBeforeCompile, não apenas trocar o backend.
Nesta versão mantém-se WebGL2. Blender indisponível; nenhum processo de produção depende dele.

### Resultados · 15/12/2026

Build e testes oficiais: 33 JS + 79 TS aprovados, lint e verificação de tipos aprovados.
O build ainda avisa sobre tamanho de chunks e tempos de plugins. No Edge com
`ORBIS_EDGE=1`, Intel HD Graphics 620 / ANGLE D3D11, viewport 1440×900, Terra
em `[0, 0.3, 5.5]`, 2,3 s de estabilização e 30 intervalos
de requestAnimationFrame por perfil, sem outras suítes de navegador em paralelo:

| Qualidade | Mediana (ms) | p95 (ms) | Chamadas | Triângulos | Texturas |
|---|---:|---:|---:|---:|---:|
| Low | 16,6 | 17,5 | 4 | 26.400 | 4 |
| Medium | 16,5 | 17,8 | 5 | 67.200 | 4 |
| High | 16,7 | 17,6 | 6 | 156.560 | 4 |
| Ultra | 16,7 | 18,2 | 6 | 156.560 | 4 |

Intervalos de apresentação, não tempo exclusivo de GPU. No perfil médio, amostras
do contador da cena: aproximação 28,31 ms (41 chamadas, 74.080 triângulos); Andes
24,06 ms com nuvens e 17,96 ms sem; sobrevoo 16,66 ms. Em órbita, mesmo número
de chamadas e triângulos de antes em low/medium/high. Antes: 1 textura; depois: 4,
incluindo relevo, cor e LUT. Estimativa apenas para cor + relevo RGBA8 com mipmaps:
21,3 MiB em 2K, 53,3 MiB em 4K, fora buffers, dados CPU e alocações transitórias.
A referência inicial usou Chromium SwiftShader (393,7 ms na imagem medium).
O mesmo software apresentou grande variabilidade, inclusive timeout de interação e
avisos ReadPixels ao capturar a tela. Não comparar seu tempo com Edge acelerado
como ganho de FPS. Não foi medido telefone físico.

- Verificação gráfica: 31 capturas (1440×900, 1920×1080, 390×844), sem erros ou
  avisos no Edge. Conferidos zoom, exposição, nuvens, minimapa por região, tela
  cheia, 9 corpos do Atlas, Terra dedicada, foco orbital, perda/restauração de contexto,
  retorno com 1 canvas e 1 callback de desenho. Exclusões de textura observadas na
  troca de perfil. Não é prova de ausência de vazamentos em sessões de muitas horas.
- Oito regressões com fixtures aprovadas, incluindo formulários, busca, projeto salvo,
  redução de movimento e indisponibilidade simulada (503 esperado).
- Teste separado com as solicitações WebP terrestres bloqueadas no Edge: aviso de
  mapas indisponíveis exibido, esfera procedural ativa, 5 chamadas, 67.200 triângulos,
  2 texturas e nenhuma exceção JavaScript. O minimapa fica oculto nesse estado.
- API nativa, 05/08/2025: sete cenários aprovados sem erro ou aviso no Edge.
  Pontos acima do horizonte/enquadrados: Andrômeda 0, 57 no horário favorável,
  57 no celular e 32 no recorte parcial; Escorpião 68; Órion 81 de dia; Ursa Menor 19.
  Buffer, projeção, identificação por clique e recorte das fronteiras IAU verificados.
  Sem substituição de horário no produto; a indisponibilidade IERS de 2026 persiste.

As [23 capturas](atlas-visuals/oge/) foram exportadas por `node scripts/atlas_evidence.mjs`
com ORBIS_EDGE=1 usando outputs/oge-before, outputs/oge-edge e outputs/constellations-live-graphics
da estação. O script é opcional e exige esses dados locais não versionados. Os testes de navegador
não precisam desse diretório de baseline.

| Cena | Antes | Depois |
|---|---|---|
| Terra | [Original](atlas-visuals/oge/before-earth-medium.webp) | [Atlas](atlas-visuals/oge/after-earth-medium.webp) · [Terminador](atlas-visuals/oge/after-terminator.webp) |
| Aproximação | [Original](atlas-visuals/oge/before-earth-surface.webp) | [Andes](atlas-visuals/oge/after-andes-clear.webp) · [Voo](atlas-visuals/oge/after-fly.webp) |
| Celular | [Original](atlas-visuals/oge/before-mobile.webp) | [Atlas](atlas-visuals/oge/after-earth-390.webp) · [Andrômeda](atlas-visuals/oge/sky-andromeda.webp) |
| Saturno | [Original](atlas-visuals/oge/before-Saturno.webp) | [Atlas](atlas-visuals/oge/after-Saturno.webp) · [Foco](atlas-visuals/oge/after-orbital-Saturn.webp) |

### Arquivos da revisão

Alterados na árvore local existente:

- `app/atlas/page.tsx`, `app/globals.css`, `app/components/PlanetSurfaceExplorer.tsx`,
  `app/components/SolarSystemScene.tsx`, `app/components/earth/EarthAtlasWorkspace.tsx`.
- Em `app/components/atlas/`: AtlasTerrainPanel.tsx, cameraTransition.ts, observerBackdrop.ts,
  planetMaterials.ts e planetVisualProfiles.ts.
- `tests/constellations.test.ts`, `scripts/check_frontend_browser.mjs`,
  `scripts/check_constellations_live.mjs`, `public/atlas/CREDITS.md` e este guia.

Novos:

- `DESIGN.md`; em `lib/graphics/`: atmosphere.ts, earthMaps.ts, photosphere.ts,
  planetLayers.ts, rings.ts e terrain.ts.
- Em `scripts/`: prepare_earth_maps.mjs, prepare_moon_maps.mjs, check_planet_graphics.mjs
  e atlas_evidence.mjs.
- `public/atlas/earth/` (3 WebP), `public/atlas/moon/` (2 WebP) e `docs/atlas-visuals/oge/` (23 WebP).

## Histórico anterior à revisão

## Diagnóstico inicial

O Atlas usava uma esfera `MeshStandardMaterial` com um mapa `CanvasTexture` e
um halo `MeshBasicMaterial` de opacidade constante. Ao escolher **Aproximar
solo**, a esfera era removida e trocada por um plano de terreno separado. Essa
troca quebrava a continuidade da câmera, do relevo, da luz e da atmosfera. Não
havia configuração de qualidade nem telemetria do renderer.

Baseline visual, em `1440 × 900`, usava um canvas de `1078 × 700` e não
produzia erros ou avisos no console. O projeto não expunha `renderer.info`,
então draw calls, triângulos e texturas não estavam disponíveis antes da
instrumentação de desenvolvimento.

## Arquitetura entregue

`app/components/atlas/planetVisualProfiles.ts` centraliza os perfis tipados de
superfície, atmosfera, oceano, nuvens e qualidade. Cada planeta possui paleta,
escalas de ruído, relevo, roughness, parâmetros atmosféricos e, quando cabível,
camada de oceano e nuvens. Os números físicos estão concentrados nos perfis,
e não distribuídos no loop de renderização.

`app/components/atlas/planetMaterials.ts` cria materiais PBR reutilizáveis:

- Superfície `MeshStandardMaterial` com albedo procedural de escala
  planetária, regional e microdetalhe, normal procedural e roughness variável.
- Oceano `MeshPhysicalMaterial` separado, com máscara contínua de água,
  clearcoat, Fresnel/specular do material físico e ondas em duas frequências.
- Nuvens em uma ou duas camadas procedurais independentes; no nível `high`, a
  primeira camada também reduz a luz da superfície.
- Atmosfera de single scattering aproximado com Rayleigh, Mie, anisotropia,
  altura de escala, absorção, direção do Sol e posição da câmera. O shader
  intensifica o horizonte, reduz o lado noturno e aquece a luz rasante.

`PlanetSurfaceExplorer` preserva um canvas, uma cena e uma fonte solar
direcional. Órbita e aproximação passam a interpolar a mesma câmera; a esfera
global permanece presente. Em qualidade `high`, planetas rochosos recebem um
patch curvo local de maior densidade, derivado da mesma função de relevo da
esfera, sem subdividir o planeta inteiro.

A lâmina do oceano fica acima do deslocamento máximo da esfera global. A
máscara procedural descarta a casca sobre os continentes; isso elimina as
interseções triangulares de profundidade que apareceriam em uma aproximação da
costa, sem adicionar uma geometria local desconexa.

## Qualidade e recursos

| Nível | Esfera | Patch local | Nuvens | Sombra de nuvens | DPR máximo |
| --- | ---: | ---: | ---: | --- | ---: |
| `low` | 80 × 56 | 72 | 0 | não | 1.0 |
| `medium` | 112 × 76 | 108 | 1 | não | 1.5 |
| `high` | 152 × 104 | 156 | 2 | sim | 2.0 |

`auto` inicia em `medium` para não causar divergência de hidratação e decide
no cliente: reduz para `low` somente em hardware muito limitado e usa `high`
somente em máquinas com ao menos 12 núcleos lógicos e DPR até 2.

Em `localhost`, o HUD expõe `renderer.info` uma vez por segundo. Em uma mesma
cena Terra, `1440 × 900`, após aquecimento, as leituras observadas foram:

| Nível | Draw calls | Triângulos | Texturas internas | Frame time médio* |
| --- | ---: | ---: | ---: | ---: |
| `low` | 4 | 26.400 | 1 | 23,49 ms |
| `medium` | 5 | 67.200 | 1 | 29,55 ms |
| `high` | 6 | 156.560 | 1 | 34,01 ms |

\* A medição inclui o navegador de automação e serve para comparação local,
não como benchmark universal. O contador de texturas reporta somente recursos
do renderer; o sistema não carrega mapas raster externos.

## Licença, assets e Blender

Nenhuma imagem, normal map, height map, modelo ou asset externo foi baixado ou
incorporado. A página de texturas Earth da Poliigon foi consultada apenas como
referência visual de variedade PBR — solo, areia, rocha, neve e vegetação — e
nenhum download, scraping ou automação de assets foi executado.

As referências científicas por planeta continuam em `public/atlas/CREDITS.md`.
O comando `blender --version` não encontrou Blender no ambiente. Por isso não
foi criado pipeline Blender e o runtime não depende dele.

## Marcos e validação

1. Auditoria e baseline: screenshots e console limpo registrados.
2. Perfis e materiais: superfície multiescala, oceano, nuvens e atmosfera
   parametrizados por planeta.
3. Continuidade: uma cena/canvas, interpolação de câmera e LOD por qualidade.
4. Recursos: materiais e geometrias são descartados nas trocas de planeta,
   qualidade e unmount; uniformes são atualizados sem recriar materiais por
   frame.
5. Validação: `npm.cmd run lint`, `npm.cmd run build` e `npm.cmd test`.

Na rodada final, `lint` terminou com 0 erros (permanece um aviso preexistente
de dependência de hook em `app/page.tsx`), `build` passou e `test` passou com
7 de 7 testes. A verificação manual em `1440 × 900` e `390 × 844` não mostrou
erros nem avisos de console. A troca por todos os nove planetas e a navegação
para fora e de volta a `/atlas` mantiveram exatamente um `canvas.atlas-webgl`.

## Evidências visuais

- `docs/atlas-visuals/baseline-earth-orbital-1440x900.png`
- `docs/atlas-visuals/baseline-earth-surface-1440x900.png`
- `docs/atlas-visuals/after-earth-orbital-1440x900.png`
- `docs/atlas-visuals/after-earth-approach-1440x900.png`
- `docs/atlas-visuals/after-earth-surface-1440x900.png`
- `docs/atlas-visuals/after-earth-terminator-1440x900.png`
- `docs/atlas-visuals/after-earth-mobile-390x844.png`

Para reproduzir a inspeção, execute `npm.cmd run dev`, abra
`http://localhost:3000/atlas`, selecione Terra, alterne Órbita/Aproximar solo
e percorra os níveis de qualidade. Navegue para outra rota e volte para
confirmar que permanece apenas um canvas e um loop de animação.

## Janela especializada da Terra

`/atlas/earth` é uma ficha científica da Terra sobre o mesmo
`PlanetSurfaceExplorer`; ela não cria um segundo renderer ou uma segunda cena.
Além dos perfis procedurais já descritos, a rota oferece camadas visuais
efetivas para atmosfera, nuvens, grade latitude/longitude e marcador de
observador. A grade e o marcador são linhas/geometrias locais descartadas
junto com as demais camadas do planeta no unmount ou na troca de perfil.

Os cálculos de céu e eclipses são pedidos somente ao serviço científico. A
interface valida faixas de latitude, longitude, altitude e UTC, cancela
requisições antigas, mantém o último resultado confirmado durante a espera e
declara indisponibilidade sem estimativa no navegador. A localização permanece
apenas no estado da sessão: não é serializada em URL, armazenamento local ou
logs da aplicação.

O carregamento do visualizador é feito por `PlanetSurfaceLoader`, um ponto de
montagem cliente que preserva o shell HTML das rotas e evita uma fronteira
`Suspense` de servidor incompleta no modo de desenvolvimento. Ele não cria um
segundo canvas: após a montagem continua existindo apenas
`canvas.atlas-webgl` por rota visual.

Evidências desta rota:

- `docs/atlas-visuals/earth-window-desktop-1440x900.png`
- `docs/atlas-visuals/earth-window-mobile-390x844.png`

Na inspeção local atual, ambas as resoluções apresentaram exatamente um
`canvas.atlas-webgl` e console sem novas mensagens. O bundle ainda produz o
aviso conhecido de chunk acima de 500 kB; o `SolarSystemScene` e a cena do
Atlas permanecem carregados sob demanda e não foram adicionadas dependências
de produção para esta entrega.

### Estado de cena e comparador

Na ficha da Terra, `OrbitalSceneStateV1` é a única origem para vista de câmera
e camadas renderizáveis. Ao restaurar o fragmento da URL, a mesma configuração
de atmosfera, nuvens, grade, marcador e aproximação é reaplicada ao canvas;
as coordenadas do observador continuam fora do link.

O comparador mantém um único renderer com dois viewports. Os dois modos
oferecidos têm semântica visual verificável: **referência relativa** mantém o
globo em escala de referência com enquadramento mais aberto no viewport direito
e **ampliação visual**
aumenta apenas esse globo. Não há modos que afirmem mostrar dados físicos,
rotação ou órbita sem uma representação própria.

### Resultado da validação final

| Verificação | Resultado |
| --- | --- |
| `npx.cmd tsc --noEmit` | passou |
| `npm.cmd run lint` | 0 erros; 1 aviso preexistente de dependência de hook em `app/page.tsx` |
| Build e suítes Node | build passou; 11 testes de integração/SSR e 18 testes TypeScript passaram |
| `backend\\.venv\\Scripts\\python.exe -m pytest backend\\tests` | 14 testes passaram; um aviso preexistente de depreciação do `TestClient` |
| Serviço científico local | consulta de céu retornou 9 objetos; consulta de eclipse retornou `none`, sem fallback no navegador |
| Estado compartilhável | um link com atmosfera e nuvens ocultas, grade e marcador ativos, vista de superfície e UTC alterado restaurou todos esses valores após recarga |
| Navegação e responsividade | `/atlas` → `/atlas/earth` em desktop e os registros móveis em `390 × 844`: 1 canvas por rota visual, sem erros no console |
| Comparador | `ampliação visual` foi validada em dois viewports e um único renderer; os modos sem implementação foram removidos |

Na Terra em `1440 × 900`, após aquecimento e em `auto/medium`, o HUD local
reportou 5 draw calls, 67.200 triângulos, 1 textura interna e cerca de 17,2 ms
por quadro. Essa leitura é comparativa no navegador local; não é um benchmark
universal.

## Limitações e próximos passos opcionais

- As máscaras de continente, bioma, relevo e nuvem são procedurais e
  interpretativas, não mapas cartográficos nem dados de missão.
- A atmosfera é single scattering aproximado; uma LUT de múltiplo scattering
  seria uma evolução futura caso haja orçamento de GPU e dados de calibração.
- O patch local só é ativado em `high`; isso preserva o frame time previsível
  no modo padrão.
- Mapas licenciados de albedo, normal, roughness, altura, bioma, oceano e
  cobertura de nuvens podem ser conectados aos perfis no futuro, desde que sua
  procedência e licença sejam documentadas.
