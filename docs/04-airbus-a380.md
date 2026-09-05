# 04 — Airbus A380: sistemas e apresentação meteorológica

> Mesma escala de confiança dos documentos 02 e 03.

---

## 4.1 O A380 como origem do paradigma que o A350 herdou

O A380 foi o primeiro Airbus a introduzir o conjunto que hoje se associa ao A350:

| Item | A380 | Confiança |
|---|---|---|
| **KCCU + MFD** | O A380 introduziu o par KCCU/MFD que substituiu o MCDU; o A350 herdou e ampliou. A diferença citada do A350 em relação ao A380 é a **maior capacidade de mover informação entre telas**. | **[B]** |
| **OANS** | Mapa móvel de aeroporto baseado em GPS e base de dados de aeroportos, combinado com autopiloto e autobrake para dar visibilidade em tempo real de distâncias realistas de frenagem até a saída escolhida. | **[B]** |
| **BTV** | Disponível em **todos** os A380 (e A350). | **[A]** Airbus Flight Safety |
| **ROPS (ROW/ROP)** | **Primeira aprovação EASA foi no A380, em outubro de 2009** — antes de A320 (2013) e A330 (2015). | **[B]** |
| **Radar meteorológico** | Honeywell **RDR-4000 IntuVue**, com varredura volumétrica 3D do solo até 60.000 ft, alerta preditivo de *windshear*, e — segundo a Honeywell — o primeiro radar certificado com predição de granizo e raios, além do primeiro certificado pela FAA no MOPS de detecção de turbulência. Integrado ao AESS junto com TCAS, Mode-S e EGPWS. | **[B]** |

---

## 4.2 O que **não** é diferente

Do ponto de vista do **conteúdo meteorológico consumido**, o A380 lê o mesmo METAR que o A320 e o A350: QNH, temperatura, vento, visibilidade/RVR, teto, tempo presente, CB/TCU, cortante. Não há evidência pública de:

- interpretação distinta do código METAR;
- unidades padrão distintas;
- campos meteorológicos exclusivos.

O radar RDR-4000 é uma diferença **de sensor de bordo**, não de leitura do METAR. Ele influencia o produto apenas no sentido de tornar mais útil destacar convecção (`TS`, `CB`, `TCU`, `+SHRA`) como bloco correlacionável.

---

## 4.3 O que muda concretamente no perfil de software

O `A380Profile` herda tudo do perfil comum e do bloco compartilhado com o A350 (condição de pista + BTV + nomenclatura MFD/FMS), acrescentando **uma única** diferença justificável:

1. **Ênfase em convecção e fenômenos severos.** O RDR-4000 tem predição documentada de granizo, raios e turbulência; portanto, no perfil A380, `TS`, `GR`, `CB` e `+SHRA` sobem de prioridade no agrupamento visual, com o rótulo indicando correlação com o radar de bordo.

Nada além disso. Em particular, **não** se deve inventar diferença de unidades, de ordem de campos de vento, ou de nomenclatura de QNH entre A350 e A380 — não há base pública para isso.

---

## 4.4 Incertezas declaradas **[?]**

- O número exato e o arranjo das telas do A380 não foram confirmados em fonte oficial durante esta pesquisa (a contagem citada em fontes secundárias varia). O software **não deve** depender disso.
- Limites de vento (cruzado demonstrado, cauda, autoland) do A380 **não foram confirmados** em fonte primária pública. Valores que circulam em fontes secundárias são inconsistentes. Não embutir no código.
- Não foi possível confirmar publicamente se o A380 possui um seletor de condição de pista equivalente ao do A350 e com os mesmos estados.
