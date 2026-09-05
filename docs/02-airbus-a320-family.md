# 02 — Airbus A318/A319/A320/A321: uso da meteorologia no cockpit

> **Aviso de proveniência.** A documentação primária da Airbus (FCOM, FCTM, QRH, AFM) **não é pública**. O que existe publicamente é: (a) documentação institucional da Airbus (site corporativo, revistas *Safety First* e *FAST*, *Flight Operations Briefing Notes*), (b) documentação regulatória (OACI, EASA, FAA, DECEA), e (c) documentação derivada de terceiros (projetos de simulação de código aberto, compilações de operadores). Cada afirmação abaixo traz o **nível de confiança** da fonte. Nada aqui foi inferido de fóruns.

Níveis usados:
- **[A]** — norma ou publicação oficial (OACI / EASA / FAA / DECEA / Airbus institucional).
- **[B]** — imprensa técnica especializada ou documentação de fabricante de aviônicos.
- **[C]** — documentação derivada (simuladores de código aberto, compilações de operador). Suficiente para um produto de simulação; **não** suficiente para afirmar como o sistema real se comporta.
- **[?]** — **não confirmado publicamente**. Sinalizado como tal no produto.

---

## 2.1 Onde a meteorologia aparece no cockpit da família A320

| Sistema | O que consome do METAR | Confiança |
|---|---|---|
| **PFD** | Referência barométrica (QNH em hPa ou inHg / STD). O METAR fornece o QNH; a altitude de transição vem da carta, não do METAR. | **[A]** conceito padrão OACI |
| **ND** | Vento: seta (direção **magnética**) + valor digital (direção tipicamente **verdadeira**) e velocidade, com origem no IRS/FMS — **não** no METAR. O METAR serve de *comparação* com o vento real medido a bordo. | **[A]** FSF ALAR BN 8.6 |
| **ND — overlay WXR** | Imagem do radar meteorológico de bordo (não vem do METAR). O METAR contextualiza: `TS`, `CB`, `+RA`. | **[A]** conceito |
| **MCDU — PERF APPR** | **QNH**, **TEMP**, **MAG WIND**, **TRANS ALT**, mínimos (DH/MDA). É o ponto de entrada mais direto de dados de METAR/ATIS no FMS. | **[C]** |
| **MCDU — PERF TAKE OFF** | `FLEX TO TEMP` (temperatura assumida), que depende da temperatura real e do OAT. | **[C]** |
| **MCDU — CLB/CRZ/DES WIND** | Ventos previstos por nível (origem: plano de voo / TAF / GRIB, não METAR). | **[C]** |
| **MCDU — RAD NAV** | ILS/VOR sintonizados. **O METAR não informa pista em uso nem ILS** — isso vem do ATIS/ATC. Consequência de produto importante (ver 2.4). | **[A]** por definição do código |
| **PWS (Predictive Windshear)** | Alerta preditivo do radar; correlaciona-se com `TS`, `+RA`, `SQ`, `WS` no METAR. | **[B]** |
| **ROPS (ROW/ROP)** | Disponível na família A320: **certificado pela EASA em agosto de 2013**; instalável em linha e em retrofit. Usa condição de pista e estado da aeronave. | **[B]** |

### 2.1.1 Campos da página PERF APPR

| Campo | Origem no METAR |
|---|---|
| `QNH` | Grupo `Qnnnn` ou `Annnn`. Aceita hPa (ex. `1010`) ou inHg (ex. `30.22`). **[C]** |
| `TEMP` | Grupo `T'T'` (temperatura do ar). **[C]** |
| `MAG WIND` | Grupo de vento — **mas referido ao norte magnético**, enquanto o METAR é **verdadeiro**. É necessário aplicar a declinação magnética. **[A]** para a diferença de referencial; **[C]** para o campo. |
| `TRANS ALT` | Não vem do METAR (carta/AIP). |
| `VAPP` | Calculado pelo FMGS a partir do VLS e do vento. Regra amplamente documentada: **VAPP = VLS + 1/3 do componente de proa**, com piso VLS+5 e teto VLS+15. **[C]** |

> A regra do VAPP é o ponto onde o **componente de proa** derivado do METAR tem efeito numérico direto. É a justificativa funcional mais forte para o cálculo de componentes de vento (documento 06, seção de crosswind).

---

## 2.2 Quais campos do METAR realmente importam para o piloto de A320/A321

Em ordem de impacto operacional, com o motivo:

1. **QNH** — ajuste altimétrico; entrada obrigatória em PERF APPR.
2. **Vento (direção verdadeira, velocidade, rajada)** — componentes de proa/cauda/cruzado; entra no VAPP; define pista provável.
3. **Visibilidade / RVR** — determina qual categoria de aproximação é praticável (ver 2.3).
4. **Teto** — base da camada `BKN`/`OVC` mais baixa, ou `VV` — comparado com DH/MDA.
5. **Temperatura** — desempenho (FLEX/TOGA), correção altimétrica em baixa temperatura, risco de gelo.
6. **Tempo presente** — `TS`, `+RA`, `SN`, `FZRA`, `FG` afetam contaminação de pista, gelo, desvio de rota.
7. **CB / TCU** — convecção; correlação com o radar de bordo e com o PWS.
8. **`WS` (cortante)** — informação suplementar diretamente operacional.
9. **Ponto de orvalho** — *spread* T−Td pequeno indica risco de nevoeiro/formação de gelo no solo.
10. **Estado da pista / `RE`** — condição de frenagem e tempo recente.

---

## 2.3 Visibilidade/RVR e categoria de aproximação

Definições regulatórias (EASA / OACI), usadas apenas para **informar** o usuário — nunca para declarar que uma aproximação é possível ou segura:

| Categoria | Altura de decisão | RVR mínimo |
|---|---|---|
| CAT I | ≥ 60 m (200 ft) | ≥ 550 m (ou visibilidade ≥ 800 m) |
| CAT II | < 60 m e ≥ 30 m (100 ft) | ≥ 300 m |
| CAT IIIA | < 30 m ou sem DH | ≥ 175 m |
| CAT IIIB | < 15 m (50 ft) ou sem DH | < 175 m e ≥ 50 m |

**[A]** — definições EASA/OACI. **Limitação importante:** os mínimos reais dependem do aeródromo, do operador, do equipamento e da aprovação — o METAR sozinho **não** determina categoria. O produto deve apresentar isto como "faixa de referência", não como decisão.

**Limites de vento para aproximação automática (autoland) na família A320** — valores amplamente citados: proa 30 kt, cauda 10 kt, cruzado 20 kt. **[C]** — não confirmado em fonte primária pública. **Recomendação: tratar como dado configurável com proveniência declarada, não como constante embutida no código.**

---

## 2.4 Consequências de produto (o que este estudo muda no software)

1. **O METAR não diz a pista em uso.** Ele traz vento verdadeiro; a pista em uso vem do ATIS/ATC. → A UI precisa de **seleção explícita de pista** (ou sugestão automática pelo melhor componente de proa, claramente rotulada como sugestão).
2. **Referencial de vento.** METAR = **verdadeiro**; designador de pista e MAG WIND do FMS = **magnético**. O cálculo de componentes deve ser feito em **referencial verdadeiro**, usando o rumo verdadeiro da pista.
   - Exemplo concreto, SBKP: a pista designada **15/33** tem rumos **verdadeiros 128°/308°** (base OurAirports). Usar "150" derivado do designador introduziria **22° de erro** no cálculo de componente cruzado.
3. **VAPP depende do componente de proa** → o cálculo de componentes não é um extra, é o elo entre o METAR e a preparação da aproximação no A320.
4. **A família A318/A319/A320/A321 se comporta de forma equivalente** para todos os itens acima. Não há evidência pública de diferença na *apresentação de meteorologia* entre os quatro modelos — apenas em desempenho (peso, velocidades, comprimento de pista), que está fora do escopo de um decodificador de METAR. → **Um único perfil `A320FamilyProfile`** é a modelagem correta.
