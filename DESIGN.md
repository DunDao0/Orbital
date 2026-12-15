# Orbis Scientia · Visores planetários

Direção de trabalho do frontend, não aprovação visual final. O produto é uma bancada científica: primeiro o objeto, depois os controles e a interpretação. Preservar a identidade de app/globals.css: fundo #02060d, painel #071321, texto #eef6ff, informação #83c5ff, confirmação #82e6bf e seleção #e5c474, cantos de 2 px. Usar Inter/system-ui para leitura e mono do sistema para unidades, coordenadas e telemetria. Não usar apenas cor para identificar estado.

- Sistema Solar: marcadores distantes legíveis, perfis detalhados no foco. A escala visual altera somente a apresentação. O anel de seleção não é um anel natural.
- Atlas/Terra: preservar o centro do quadro e a continuidade do ponto observado. Controles agrupados nas bordas, compactos no celular, alvos de toque separados e foco visível. Manter fontes e limites fora da área de interesse. Permitir interromper viagens e respeitar movimento reduzido.
- Distinguir imagem histórica, máscara cartográfica, elevação, atmosfera ilustrativa e estado calculado. A falta de mapas deve ser informada; não simular dados da API nem substituir o céu local por um fundo decorativo.
- Testar órbita, aproximação, horizonte rasante, contraluz, retorno e interrupção manual em 1440×900, 1920×1080 e 390×844. Verificar inclusive entre os quadros: costuras, mudanças de escala, interseções, sombras desalinhadas e perda de foco.
- Comparar mesma câmera, qualidade, duração e aquecimento, com e sem cache. Separar validação no browser, teste automatizado, avaliação humana e medições em hardware físico.
