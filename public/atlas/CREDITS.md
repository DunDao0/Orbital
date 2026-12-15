# Atlas Orbis Scientia — referências científicas de renderização

## Lua · foco no Sistema Solar

NASA Scientific Visualization Studio / Ernie Wright, [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/),
LRO/LROC (Arizona State University) e LOLA. [Domínio público conforme o SVS](https://svs.gsfc.nasa.gov/help/),
sem indicação de exceção para os dois mapas. Consulta: 15/12/2026.
Cor [LROC de 2025](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg)
2K sRGB com complemento monocromático nos polos. [LOLA 4 pixels/grau](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_4_uint.tif)
de 2019, 1440×720, referência 1.727.400 m e unidade original de meio metro.
Os dois mapas são cilíndricos centrados em 0°. O derivado local usa passos de 82 m para normais,
não determina posição, rotação ou altura observável. Conversão: `node scripts/prepare_moon_maps.mjs`
com os arquivos originais em outputs/oge-sources; hashes SHA-256 no script.

## Mapas de missão · 15/12/2026

Derivados WebP locais para exploração educativa. Produtos USGS Astrogeology em domínio
público e dados de missão da NASA conforme [diretrizes de uso](https://www.nasa.gov/nasa-brand-center/images-and-media/).
Não há endosso das missões. Fontes e SHA-256 dos originais no conversor `scripts/prepare_rocky_maps.mjs`.

- **Marte:** USGS / NASA Viking Orbiter VIS, [MDIM 1, cor a 925 m](https://astrogeology.usgs.gov/search/map/mars_viking_global_color_mosaic_925m).
  NASA Mars Global Surveyor, equipe MOLA, David E. Smith et al., PDS Geosciences Node,
  [MEGDR L3, grade topográfica a 16 pixels/grau](https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.lbl).
  Metros relativos ao areoide. O mosaico pode conter diferenças de iluminação e registro entre passagens.
- **Mercúrio:** NASA / Johns Hopkins APL / Carnegie Institution of Washington, equipe MESSENGER,
  [MDIS WAC v3](https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_global_color_mosaic_665m),
  canais 1000/750/430 nm (falsa cor), e K. Becker et al., USGS,
  [modelo de elevação v2, outubro de 2016](https://www.usgs.gov/media/images/mercury-messenger-global-dem-665m-64ppd-v2-oct-2016).
  Unidade original de 0,5 m. Áreas escuras sem sinal e extremos polares recebem cor neutra aproximada.
- **Vênus:** NASA / Magellan, PDS Geosciences Node / USGS, [mosaico C3-MDIR de radar a 2025 m](https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_mosaic_2025m)
  e Peter Ford, Gordon Pettengill, Fang Liu e Joan Quigley, [altimetria GTDR v2 a 4641 m](https://astrogeology.usgs.gov/search/map/venus_magellan_global_topography_4641m).
  Cor ilustrativa baseada no retorno do radar; zero de radar substituído por tom médio.
  A altimetria tem lacunas: 166.494 células de 2.097.152 não contêm amostras válidas.
  Nessas células, as bordas são suavizadas em direção ao nível de referência de 6051 km.
- **Júpiter:** NASA/JPL/Space Science Institute, Cassini ISS, [PIA07782, 11–12 de dezembro de 2000](https://www.jpl.nasa.gov/images/pia07782-cassinis-best-maps-of-jupiter-cylindrical-map/).
  [Política de imagens do JPL](https://www.jpl.nasa.gov/jpl-image-use-policy/). Cor aproximada, base histórica de nuvens
  com animação ilustrativa independente. Não é um mapa de elevação nem meteorologia atual.

Grades de Mercúrio, Vênus e Marte: norte acima, longitude leste positiva, centro 0°.
Em relief.webp, R = presença de amostras, G = altura em passos de 128 m com zero em 64.
Os raios visuais não substituem os valores científicos. Detalhe fino, luz e atmosfera são simulados.

## Mapas terrestres redistribuídos localmente

- Cor: [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/), Reto Stöckli, NASA Earth Observatory / GSFC. [Agosto de 2004, base sem relevo sombreado](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/august/world.200408.3x5400x2700.jpg), reamostrada para WebP. [Uso educacional e informativo NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/), sem endosso.
- Costa: [Natural Earth Land 1:50m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson), [domínio público](https://www.naturalearthdata.com/about/terms-of-use/). Máscara rasterizada, não delimita todas as águas interiores.
- Relevo: National Geophysical Data Center, 1993. [5-minute Gridded Global Relief Data (ETOPO5)](https://doi.org/10.7289/V5D798BF), NOAA/NCEI, [domínio público](https://www.ncei.noaa.gov/products/etopo-global-relief-model). [Grade histórica](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO5/TOPO/ETOPO5/ETOPO5.DAT), descontinuada, resolução de origem variável até 1°. Reamostrada para visualização, não usar para navegação nem medição de altitude. Consulta: 15/12/2026.

As origens são estáticas e de épocas distintas. Em relief.webp, R = terra, G = altura positiva / 32 m e B = profundidade / 48 m, com saturação em 255. O mapa não altera o observador físico nem os cálculos da API.
Referências complementares de paleta, formas e névoa dos materiais procedurais e de contingência.

| Corpo | Referência | Características transformadas em renderização |
| --- | --- | --- |
| Mercúrio | [MESSENGER](https://science.nasa.gov/photojournal/full-global-mercury-mosaic/) | crateras, escarpas e sombras profundas |
| Vênus | [Magellan](https://science.nasa.gov/image-detail/venus-2/) | planícies vulcânicas, domos e atmosfera opaca |
| Terra | [Blue Marble](https://science.nasa.gov/resource/blue-marble/) | oceano, continente, relevo e atmosfera úmida |
| Marte | [Curiosity Mastcam](https://science.nasa.gov/photojournal/rovers-panorama-taken-amid-murray-buttes-on-mars/) | poeira oxidada, dunas e mesas erodidas |
| Júpiter | [Voyager 2](https://science.nasa.gov/photojournal/jupiter/) | faixas de nuvem, jatos e grande vórtice |
| Saturno | [Hubble](https://science.nasa.gov/image-detail/hubble-saturn-visible-light/) | bandas pálidas e névoa atmosférica |
| Urano | [Voyager 2](https://science.nasa.gov/photojournal/uranus/) | névoa azul-esverdeada e contraste baixo |
| Netuno | [Voyager 2](https://science.nasa.gov/asset/webb/neptune-voyager-2/) | nuvens altas, faixas azuis e vórtice escuro |
| Plutão | [New Horizons](https://science.nasa.gov/photojournal/sputnik-planum-in-detail/) | planícies de gelo celular e maciços de gelo d'água |

O cenário é uma visualização educativa procedural, não uma reconstrução
fotogramétrica nem uma previsão operacional.

## Observatório de constelações

O observatório local não reutiliza imagens, interface ou assets de outros
planetários. Ele mostra somente o subconjunto Gaia DR3 offline e as fronteiras
formais IAU/Roman–Delporte transformadas pelo pipeline documentado em
`docs/atlas-next-phase-f-constellations.md`. Linhas culturais e nomes de
estrelas sem cross-match oficial não são desenhados nem inferidos.
