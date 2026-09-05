# 05 — Comparação entre A320 Family, A350 e A380

Este é o documento que responde diretamente ao requisito nº 3 do projeto: **não inventar diferenças**.

---

## 5.1 Conclusão principal

> **O conteúdo meteorológico que um piloto extrai de um METAR é o mesmo nas três famílias.** As diferenças comprovadas publicamente estão em (a) sistemas adjacentes que *consomem* condição de pista e convecção, e (b) o meio de interação com o FMS. Nenhuma diferença encontrada altera *quais campos do METAR importam* nem *o que eles significam*.

Qualquer diferença que o software apresentar entre perfis deve, portanto, se apoiar em um dos itens da tabela 5.2. Não havendo item correspondente, a implementação é **compartilhada**.

---

## 5.2 Matriz de diferenças comprovadas

| Dimensão | A318/A319/A320/A321 | A350 | A380 | Fonte / confiança |
|---|---|---|---|---|
| Filosofia de cockpit (sidestick, FBW, ECAM, FCU, PFD/ND) | comum | comum | comum | Cross Crew Qualification A320→A350 com −78 % de treinamento **[B]** |
| Interface do FMS | **MCDU** | **KCCU + MFD** | **KCCU + MFD** (originou o conceito) | **[B]** |
| Nº de telas / reconfiguração entre telas | menor | 6 telas, 3 *touch*, alta reconfigurabilidade | precursor, menor reconfigurabilidade que o A350 | **[B]** |
| OIS integrado ("OIS on centre") | — | sim | precursor | **[B]** |
| Vertical Display com perfil de meteorologia | — | sim | **[?]** não confirmado | **[B]** para A350 |
| OANS (mapa móvel de aeroporto) | — | sim | sim (primeiro) | **[B]** |
| BTV (Brake to Vacate) | — | **todos** | **todos** | **[A]** Airbus Flight Safety |
| Seletor RWY COND / BRAKING ACTION | — | sim (DRY/WET na EIS) | **[?]** não confirmado | **[B]** para A350 |
| ROPS (ROW/ROP) | disponível — EASA **ago/2013** | **configuração básica** | **primeiro** — EASA **out/2009** | **[B]** |
| Radar meteorológico | WXR com PWS | **[?]** modelo não confirmado | Honeywell RDR-4000 IntuVue 3D, com predição de granizo/raios/turbulência | **[B]** para A380 |
| **Campos do METAR relevantes** | **idênticos** | **idênticos** | **idênticos** | conclusão desta pesquisa |
| **Unidades padrão** | selecionáveis pelo operador | idem | idem | sem base para diferenciar |
| **Significado de QNH / vento / teto / visibilidade** | **idêntico** | **idêntico** | **idêntico** | código METAR é único |

Observação relevante para o requisito nº 3: o **ROPS não é um diferenciador de família**. Ele foi certificado em A380 (2009), A320 (2013), A330 (2015) e é básico no A350 — ou seja, uma diferença que *parecia* natural ("só o A350 tem ROPS") seria **falsa**.

---

## 5.3 Estrutura de perfis que decorre da pesquisa

```
AircraftWeatherProfile              (comum a toda aeronave de transporte)
│   • blocos: vento, visibilidade, teto/nuvens, temp/orvalho, QNH,
│     tempo presente, informação suplementar, tendência
│   • unidades e nomenclatura configuráveis
│   • conjunto base de destaques
│
└── AirbusCommonProfile             (filosofia de cockpit Airbus)
    │   • nomenclatura: QNH, TRANS ALT, VAPP, FLEX
    │   • prioridade: QNH → vento → visibilidade/RVR → teto → temp
    │
    ├── A320FamilyProfile           (A318/A319/A320/A321)
    │       • nomenclatura "MCDU / PERF APPR"
    │       • sem bloco de condição de pista dedicado
    │
    └── AirbusWideBodyModernProfile (KCCU/MFD + BTV + OANS)
        │   • nomenclatura "MFD / FMS"
        │   • bloco "condição de pista provável" (alimenta BTV/ROW/ROP)
        │   • bloco informativo de saída de pista
        │
        ├── A350Profile             (+ VD com perfil de meteorologia)
        └── A380Profile             (+ ênfase em convecção: RDR-4000)
```

O nível `AirbusWideBodyModernProfile` existe justamente porque A350 e A380 **compartilham** BTV, OANS e KCCU/MFD. Criar dois perfis independentes duplicaria a mesma lógica e violaria o requisito nº 3.

---

## 5.4 Mecanismo técnico anti-invenção

Regra de arquitetura, verificável por teste automatizado:

1. Toda diferença entre perfis é declarada como **dado**, não como código:

```ts
interface ProfileDifference {
  id: string;                 // "a350.runway-condition-block"
  field: string;              // caminho no ViewModel afetado
  rationale: string;          // por que existe
  evidence: EvidenceRef[];    // fonte + nível de confiança [A]|[B]|[C]
}
```

2. Um teste (`profile-diff.spec`) compara os `ViewModel` gerados por dois perfis a partir do **mesmo** METAR normalizado. Cada campo divergente **precisa** corresponder a um `ProfileDifference` registrado com pelo menos uma `EvidenceRef`. **Divergência sem evidência = teste vermelho.**

3. Diferenças com evidência de nível **[C]** ou **[?]** são renderizadas na interface com marcação explícita ("valor de referência para simulação, não confirmado em documentação oficial").

Isso transforma o requisito "não invente diferenças" de uma intenção em uma **invariante testável**.
