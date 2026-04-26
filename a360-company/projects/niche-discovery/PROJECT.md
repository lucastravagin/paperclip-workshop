---
name: Niche Discovery
slug: niche-discovery
owner: ceo
description: >
  Descoberta e validação de nicho de mercado para IA aplicada —
  do top 10 ao mapeamento detalhado do nicho escolhido.
---

# Niche Discovery

Pipeline de descoberta e validação de nicho de mercado. O CEO coordena
2 etapas sequenciais, com pausa entre elas para o usuário escolher o nicho.

**Trigger:** "Não sei que nicho escolher"
**Tempo estimado:** 10-15 min

> **Nota:** A etapa 2 executa após o usuário escolher um nicho da lista do top 10.

---

## Etapas

### 1. `nicho-explorer` modo A — Market Researcher (Pesquisador de Mercado)

Geração do top 10 nichos ranqueados.

- **Input:** contexto geral do usuário (experiência, interesses)
- **Output:** lista ranqueada de 10 nichos com análise comparativa

### 2. `mapear-nicho-lite` — Market Researcher (Pesquisador de Mercado)

Mapeamento detalhado do nicho escolhido pelo usuário.

- **Input:** nicho escolhido pelo usuário (após análise do top 10)
- **Output:** mapeamento detalhado do nicho
