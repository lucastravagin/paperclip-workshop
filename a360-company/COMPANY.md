---
schema: agentcompanies/v1
slug: a360-company
name: Accelera 360 — Business Accelerator
description: >
  Empresa de IA que estrutura, vende e implementa infraestrutura de IA por nicho
  usando a metodologia Growth AI™ da Accelera 360.
version: 0.1.0
license: MIT
authors:
  - name: Accelera 360
goals:
  - Estruturar empresas de IA por nicho usando a metodologia Growth AI™
  - Pesquisar e validar nichos de mercado para IA aplicada
  - Preparar materiais de vendas e reuniões para prospects
  - Gerar landing pages e pitch decks parametrizados por nicho/cliente
---

# Accelera 360 — Business Accelerator

A Accelera 360 é uma empresa de IA que estrutura, vende e implementa infraestrutura de IA por nicho usando a metodologia **Growth AI™**. Operando dentro do Paperclip como um Agent Company Package, a empresa automatiza fluxos de trabalho completos — da pesquisa de nicho à entrega de materiais de vendas — por meio de agentes especializados coordenados por inteligência artificial.

## Missão

Estruturar, vender e implementar infraestrutura de IA por nicho usando a metodologia Growth AI™, tornando acessível para qualquer empreendedor a criação de uma empresa de IA aplicada ao seu mercado.

## Como Opera

A empresa utiliza uma topologia **hub-and-spoke** com 5 agentes de IA:

- **CEO (Coordenador)** — Recebe solicitações em linguagem natural, identifica o pipeline correto e delega tarefas aos especialistas. Não executa skills diretamente; apenas coordena.
- **Market Researcher** — Pesquisa e valida nichos de mercado usando as skills `nicho-explorer` e `mapear-nicho-lite`.
- **Client Analyst** — Pesquisa prospects específicos e gera briefings de clientes usando a skill `cliente-radar`.
- **Content Producer** — Gera landing pages e pitch decks usando as skills `lp-builder` e `pitch-deck-builder`.
- **Commercial Strategist** — Elabora estratégias GTM, playbooks de vendas e preparações de reunião usando as skills `gtm-architect`, `playbook-vendas` e `meeting-prep`.

O CEO recebe issues de alto nível, classifica a intenção do usuário, identifica qual dos 5 pipelines pré-definidos deve ser executado e cria sub-issues para cada etapa, atribuindo-as ao agente especializado responsável. O output de cada etapa alimenta a próxima, garantindo contexto contínuo ao longo do pipeline.

## Pipelines Disponíveis

1. **Prospect Meeting** — Preparação completa para reunião com prospect
2. **Business Foundation** — Estruturação de empresa de IA para um nicho
3. **Client Deliverable** — Pacote completo de entregáveis para cliente
4. **Niche Discovery** — Descoberta e validação de nicho de mercado
5. **Quick Pitch Deck** — Geração rápida de pitch deck para apresentação
