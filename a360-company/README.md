# Accelera 360 — Business Accelerator

> **Agent Company Package** para [Paperclip](https://github.com/paperclipai/paperclip) — schema `agentcompanies/v1`

Empresa de IA que estrutura, vende e implementa infraestrutura de IA por nicho usando a metodologia **Growth AI™**. Este pacote define uma empresa completa com 5 agentes especializados, 9 skills referenciadas e 5 pipelines pré-definidos, prontos para importação no Paperclip.

---

## Organograma

| Agente | Título | Reports To | Skills |
|---|---|---|---|
| CEO | Coordenador Geral | — | `a360-framework-lite` |
| Market Researcher | Pesquisador de Mercado | CEO | `nicho-explorer`, `mapear-nicho-lite` |
| Client Analyst | Analista de Clientes | CEO | `cliente-radar` |
| Content Producer | Produtor de Conteúdo | CEO | `lp-builder`, `pitch-deck-builder` |
| Commercial Strategist | Estrategista Comercial | CEO | `gtm-architect`, `playbook-vendas`, `meeting-prep` |

O CEO opera como coordenador hub-and-spoke: recebe solicitações em linguagem natural, identifica o pipeline correto e delega sub-issues aos especialistas. Não executa skills diretamente.

---

## Pipelines

| # | Pipeline | Etapas | Trigger |
|---|---|---|---|
| 1 | **Prospect Meeting** | `cliente-radar` → `mapear-nicho-lite` → `pitch-deck-builder` → `meeting-prep` | "Vou apresentar pra cliente X" |
| 2 | **Business Foundation** | `nicho-explorer` → `mapear-nicho-lite` → `gtm-architect` → `lp-builder` | "Quero estruturar minha empresa pra [nicho]" |
| 3 | **Client Deliverable** | `cliente-radar` → `mapear-nicho-lite` → `lp-builder` → `pitch-deck-builder` | "Quero entregar pacote completo pro cliente" |
| 4 | **Niche Discovery** | `nicho-explorer` → `mapear-nicho-lite` | "Não sei que nicho escolher" |
| 5 | **Quick Pitch Deck** | `mapear-nicho-lite` → `pitch-deck-builder` | "Só preciso do deck pra amanhã" |

Cada pipeline é orquestrado pelo CEO, que cria sub-issues na ordem sequencial e passa o contexto entre etapas automaticamente.

---

## Importação

Para importar este pacote no Paperclip:

```bash
paperclipai company import --from a360-company/
```

Após a importação, a empresa estará disponível com todos os agentes, skills e projetos configurados.

---

## Links

- [Spec Agent Companies](docs/companies/companies-spec.md)
- [Paperclip](https://github.com/paperclipai/paperclip)

---

## Accelera 360

Pacote criado e mantido pela **Accelera 360**.

- 🌐 [accelera360.com.br](https://accelera360.com.br)
- 📋 [Formulário de contato](https://yayforms.link/4bRG5aE)
