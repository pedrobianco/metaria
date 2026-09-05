# 09 — Proposta de interface e fluxo do usuário

## 9.1 Fluxo

```
[ Busca ]  "Viracopos" | "Campinas" | "SBKP"
     │
     ├─ 1 candidato  → vai direto
     └─ N candidatos → lista de desambiguação (ICAO · nome · cidade · país)
     │
[ Painel do aeroporto ]
     ├─ seletor de AERONAVE   (A320 Family · A350 · A380 · Genérico)
     ├─ seletor de PISTA      (com sugestão pelo melhor componente de proa)
     └─ conteúdo renderizado pelo perfil selecionado
```

Estado na URL: `/metar/SBKP?ac=a320-family&rwy=15` — compartilhável e recarregável.

---

## 9.2 Estrutura da tela

```
┌──────────────────────────────────────────────────────────────┐
│ SBKP · VIRACOPOS            Campinas / SP · Brasil           │
│ METAR 04/09 02:00Z          há 12 min          [AUTO] [COR]  │
│ ▸ ver METAR bruto                                            │
├──────────────────────────────────────────────────────────────┤
│  ⚠ FAIXA DE DESTAQUES  (só aparece se houver)                │
│  ATENÇÃO  Rajadas de 29 kt   ·   ATENÇÃO  Teto 1.900 ft      │
├──────────────────────────────────────────────────────────────┤
│  BLOCOS — ordem e ênfase definidas pelo AircraftProfile      │
│                                                              │
│  ┌── VENTO ─────────────┐  ┌── VISIBILIDADE ──────────────┐  │
│  │      ↓ rosa           │  │  10 km ou mais              │  │
│  │  100° / 6 kt          │  │  (CAVOK)                    │  │
│  │  verdadeiro           │  │                             │  │
│  └──────────────────────┘  └─────────────────────────────┘  │
│  ┌── TETO E NUVENS ─────┐  ┌── QNH ──────────────────────┐  │
│  │  sem nuvem de         │  │  1016 hPa                   │  │
│  │  significado oper.    │  │  29.99 inHg (convertido)    │  │
│  └──────────────────────┘  └─────────────────────────────┘  │
│  ┌── TEMPERATURA ───────┐  ┌── UMIDADE / SPREAD ─────────┐  │
│  │  20 °C / orvalho 14   │  │  ~ 68 % · spread 6 °C       │  │
│  └──────────────────────┘  └─────────────────────────────┘  │
├──────────────────────────────────────────────────────────────┤
│  COMPONENTES DE VENTO — PISTA [ 15 ▼ ]  rumo verdadeiro 128° │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  diagrama pista + vetor de vento                        │  │
│  │  Proa      +5 kt        Cruzado   3 kt pela esquerda    │  │
│  │  (rajada)  —            (rajada)  —                     │  │
│  └────────────────────────────────────────────────────────┘  │
│  Vento do METAR é VERDADEIRO; rumo de pista também.          │
├──────────────────────────────────────────────────────────────┤
│  DECODIFICAÇÃO GRUPO A GRUPO   (tabela, colapsável)          │
│  SBKP │ estação                                              │
│  040200Z │ dia 04, 02:00 UTC                                 │
│  10006KT │ vento 100° verdadeiro, 6 kt                       │
│  CAVOK │ vis ≥ 10 km, sem nuvem significativa, sem fenômeno  │
│  20/14 │ 20 °C / orvalho 14 °C                               │
│  Q1016 │ QNH 1016 hPa                                        │
├──────────────────────────────────────────────────────────────┤
│  Consulta e simulação. Não substitui documentação            │
│  operacional. Fontes: NOAA/AWC · DECEA/REDEMET · OurAirports │
└──────────────────────────────────────────────────────────────┘
```

---

## 9.3 Como cada perfil muda a tela

Sempre pelo **mesmo** `ViewModel`; muda a política, não o conteúdo disponível.

| | A320 Family | A350 | A380 |
|---|---|---|---|
| Ordem dos blocos | QNH · VENTO · VIS/RVR · TETO · TEMP | QNH · VENTO · VIS/RVR · TETO · **COND. PISTA** · TEMP | QNH · VENTO · **CONVECÇÃO** · VIS/RVR · TETO · COND. PISTA · TEMP |
| Bloco extra | — | "condição de pista provável" | idem + convecção em destaque |
| Nomenclatura do FMS | "MCDU · PERF APPR" | "MFD · FMS" | "MFD · FMS" |
| Bloco de saída de pista | — | informativo (BTV) | informativo (BTV) |
| Tudo o mais | **compartilhado** | **compartilhado** | **compartilhado** |

Cada diferença exibida traz um ícone "ⓘ" que abre a `ProfileDifference` correspondente — com a razão e a **fonte com nível de confiança**. Diferenças de nível **[C]** aparecem com o rótulo *"referência para simulação"*.

---

## 9.4 Regras de interface

- **Idioma padrão pt-BR**, com en-US disponível; toda string vem de arquivo de tradução.
- **METAR bruto sempre acessível** em um clique — o usuário aprende, não só consome.
- **Valores derivados sempre rotulados** como derivados (UR, inHg convertido, altitude-densidade).
- **Estados desconhecidos são explícitos**: `BKN///` vira "nublado, altura da base não determinada", nunca um campo em branco.
- **Idade do informe sempre visível**; acima de 1 h 15 min, com destaque.
- **Nenhuma linguagem de aptidão operacional.** "Teto baixo", nunca "não é seguro pousar".
- **Acessibilidade**: os destaques não dependem só de cor (ícone + texto); contraste AA; navegação por teclado.
- **Estados de erro distintos**: aeroporto não encontrado ≠ aeroporto sem METAR ≠ provedores indisponíveis (com informe em cache marcado como antigo).
