# 12 — Fontes, níveis de confiança e questões em aberto

## 12.1 Fontes utilizadas

### Normativas e oficiais **[A]**

| Fonte | Uso |
|---|---|
| **ICA 105-16 "Códigos Meteorológicos"**, DECEA/COMAER, 2017 (Portaria DECEA nº 27/DGCEA; modificação Portaria nº 107/DGCEA de 2018) — seção 3.2 e Tabela 4678 | **Base de todo o documento 01.** Transcrição brasileira do FM 15-XIV Ext. da OMM referendado pelo Anexo 3 da OACI. Obtida em `abul.org.br/biblioteca/57.pdf` e lida na íntegra. |
| **ICAO Annex 3 — Meteorological Service for International Air Navigation** | Referenciado; o PDF público testado retornou 404, e a especificação foi obtida pela ICA 105-16, que a transcreve. |
| **WMO-No. 306, Manual on Codes, Vol. I.1 — FM 15-XIV METAR** | Origem do código; citado como fonte-raiz. |
| **NOAA / NWS Aviation Weather Center — Data API** (`aviationweather.gov/data/api/`) | Especificação de endpoints, formatos, limites e boas práticas. Testada ao vivo. |
| **REDEMET / DECEA — API de mensagens METAR** (`ajuda.decea.mil.br`) | Endpoint, parâmetros, histórico desde 2003, exigência de cadastro. |
| **OurAirports — Data dictionary e data dump** (`ourairports.com/help/data-dictionary.html`) | Estrutura de `airports.csv` e `runways.csv`; confirmação de que `*_heading_degT` é verdadeiro. Domínio público. |
| **Airbus Flight Safety — "BTV Operations Briefing"** (`flightsafety.airbus.com`) | *"Brake to Vacate (BTV) is a function that is currently available for all A350 and A380 aircraft."* |
| **EASA / OACI — definições de CAT I / II / IIIA / IIIB** | Tabela de DH e RVR do documento 02.3. |
| **Federal Meteorological Handbook No. 1 (FMH-1), cap. 12** | Particularidades norte-americanas (SM, `A`, RMK). |

### Imprensa técnica e fabricantes de aviônicos **[B]**

| Fonte | Uso |
|---|---|
| Leeham News — comparação do cockpit do A350 com A320/A330 | 6 telas, 3 *touch*, KCCU substituindo MCDU, MFD concentrando FMS/COM/SURV/checklists, OIS "on centre", reconfiguração entre telas, VD com terreno e meteorologia. |
| Airbus (site institucional) — *5 reasons pilots love flying the A350* | Cross Crew Qualification A320/A330-340/A380 → A350 com redução de até 78 % no treinamento. |
| Aviation Week / Airways / Skies Mag / World Airline News — certificações do ROPS | **A380: EASA out/2009 · A320 Family: EASA ago/2013 · A330: 2015 · A350: configuração básica.** |
| Military Aerospace — certificação EASA de BTV e ROW/ROP no A380 | Confirmação. |
| Flight Global e Honeywell — RDR-4000 IntuVue no A380 | Varredura volumétrica 3D até 60.000 ft; *windshear* preditivo; predição de granizo e raios; integração ao AESS. |
| **Flight Safety Foundation — ALAR Briefing Note 8.6, "Wind Information"** | METAR = média de 10 min + pico de 10 min; ATIS/torre = média de 2 min; **METAR referido ao norte verdadeiro, ATIS/torre ao magnético**; natureza do "máximo vento cruzado demonstrado" (não é limitação, aplica-se a vento estável). |

### Derivadas **[C]**

| Fonte | Uso |
|---|---|
| FlyByWire Simulations — documentação do A32NX; compilações de operadores | Campos da página PERF APPR (`QNH`, `TEMP`, `MAG WIND`, `TRANS ALT`), regra do VAPP, limites de autoland da família A320. **Usadas apenas para modelar um produto de simulação e sempre rotuladas.** |

---

## 12.2 O que **não** foi possível confirmar **[?]**

Registrado explicitamente, conforme o requisito nº 14:

1. **Layout e rótulos exatos** das páginas de performance do FMS do A350 e do A380 — não há documentação primária pública.
2. **Limites de vento** (cruzado demonstrado, cauda, autoland) de A320, A350 e A380 em fonte primária. As fontes secundárias encontradas são **mutuamente inconsistentes** (ex.: A350 com proa 30 ou 40 kt, cauda 10 ou 15 kt, dependendo da fonte). → **Decisão: não embutir nenhum limite de aeronave no código.**
3. **Contagem e arranjo exatos das telas do A380**; fontes secundárias divergem.
4. **Modelo do radar meteorológico do A350** (o do A380 está documentado).
5. **Se o A380 possui seletor de condição de pista** equivalente ao do A350 e com os mesmos estados.
6. **Se estados além de DRY/WET** foram acrescentados ao seletor do A350 após a entrada em serviço.
7. **Estrutura da página metar-taf.com/pt/metar/SBKP**: o acesso programático retornou HTTP 403 e o acesso pelo navegador caiu em verificação anti-bot da Cloudflare, que **não foi contornada**. A proposta de interface se baseia no enunciado e em convenções conhecidas, não em análise da página.

---

## 12.3 Achados que mudam decisões de projeto

| Achado | Consequência |
|---|---|
| A API do AWC **não envia cabeçalhos CORS** (verificado) | Backend próprio é **obrigatório**, não opcional. |
| Vento do METAR é **verdadeiro**; designador de pista é **magnético** | Cálculo de componentes deve usar rumo **verdadeiro** de pista. Em SBKP, a pista "15" tem rumo verdadeiro **128°** — 22° de diferença. |
| OurAirports fornece `heading_degT` (verdadeiro); AWC fornece `alignment` (magnético) | O repositório de pistas precisa declarar o referencial por valor. Nunca assumir. |
| Campos decodificados do AWC são *lossy* (`visib: "6+"` em CAVOK) | Parsear sempre o `rawOb`; usar o decodificado só como oráculo. |
| ROPS está certificado em **todas** as famílias Airbus (A380 primeiro, 2009) | "Só o A350 tem ROPS" seria uma **diferença falsa** — exatamente o tipo de invenção que o requisito nº 3 proíbe. |
| ICA 105-16 registra que o **Brasil não adota** tendência nem estado de pista | Confirmado empiricamente (SBKP/SBGR sem `NOSIG`; LFPG/RJTT com). O parser precisa dos dois casos. |
| METAR = média de 10 min; ATIS = média de 2 min | A interface deve declarar isso ao mostrar vento — o usuário de simulador compara com o ATIS do simulador. |

---

## 12.4 Questão em aberto para decisão do usuário

> **Resolvida em 04/09/2026.** Escolhido **TypeScript**, e o produto passou a ser uma **aplicação de desktop para Windows (`.exe`)** em vez de web — ver `DEC-5` em [SDD-00](sdd/SDD-00-visao-e-principios.md) e [SDD-14](sdd/SDD-14-empacotamento-e-distribuicao.md). A tabela abaixo fica como registro do momento da decisão; a menção a "backend Fastify" está superada.

**Stack de implementação.** O enunciado traz um trecho em sintaxe Java (`aircraft.equals("A320")`), mas a referência de produto é um site. As opções viáveis:

| Opção | Prós | Contras |
|---|---|---|
| **TypeScript** (monorepo: `core` puro + backend Fastify + front React) — *recomendada* | Parser compartilhado entre servidor e navegador; um só idioma; deploy barato; ecossistema de testes maduro (Vitest + fast-check para *property-based*) | — |
| **Java** (Spring Boot + front separado) | Se o usuário já domina Java; tipagem forte; JUnit + jqwik | Parser não roda no navegador; dois idiomas se o front for web |
| **Python** (FastAPI + front separado) | Ótimo ferramental de dados; Hypothesis para *property-based* | Mesma questão do Java |

A arquitetura dos documentos 06 e 07 é **independente de linguagem** — as camadas e o modelo se traduzem diretamente para qualquer uma das três.
