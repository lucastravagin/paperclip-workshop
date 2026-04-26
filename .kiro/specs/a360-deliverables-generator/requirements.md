# Documento de Requisitos — a360-deliverables-generator

## Introdução

Este documento define os requisitos para o **a360-deliverables-generator**, um projeto Node.js dentro do monorepo Paperclip que converte os outputs produzidos pelos agentes da Accelera 360 (Markdown, HTML Reveal.js, HTML de landing pages) em entregáveis profissionais formatados: PDF, PPTX, proposta comercial consolidada, email de follow-up, one-pager e site deployável. O projeto expõe uma CLI que agentes Paperclip (via adapter `claude_local`) chamam como última etapa de um pipeline, recebendo caminhos de arquivos ou buscando outputs via Paperclip API, e produzindo um diretório organizado por cliente/data com todos os entregáveis gerados, aplicando branding Accelera 360 (logo, paleta, CTA padrão) em todos os artefatos.

## Glossário

- **Generator**: O módulo principal do projeto `a360-deliverables-generator` que orquestra a conversão de inputs em entregáveis finais
- **Deliverable**: Artefato final produzido pelo Generator em formato profissional (PDF, PPTX, HTML deployável, Markdown formatado)
- **Input_Source**: Origem dos dados para conversão — pode ser caminhos de arquivos locais ou referências a comentários/artefatos de issues do Paperclip via API
- **Output_Directory**: Diretório de saída organizado no padrão `entregaveis/{cliente}-{data}/` contendo todos os Deliverables gerados
- **Brand_Config**: Configuração de branding Accelera 360 contendo logo, paleta de cores, tipografia e CTA padrão, aplicada a todos os Deliverables
- **CLI**: Interface de linha de comando exposta pelo Generator que agentes Paperclip chamam para iniciar a geração de entregáveis
- **PDF_Renderer**: Componente que converte Markdown ou HTML em PDF formatado usando headless browser (Puppeteer ou Playwright)
- **PPTX_Builder**: Componente que converte HTML Reveal.js (20 slides) em arquivo PowerPoint (.pptx) usando pptxgenjs
- **Site_Deployer**: Componente que prepara e opcionalmente deploya a landing page HTML como site estático
- **Proposta_Comercial**: Documento PDF consolidado que combina briefing do prospect + mapeamento de nicho + pitch deck em um único documento com capa branded
- **Email_Followup**: Template de email de follow-up pós-reunião gerado a partir dos dados do meeting-prep
- **One_Pager**: Versão condensada do mapeamento de nicho em PDF de uma página, formatada para envio a prospects
- **CTA_Padrao**: Bloco de texto/HTML fixo da Accelera 360 que deve aparecer em todos os Deliverables conforme regras de branding
- **Paperclip_API**: API REST do Paperclip (`/api`) usada para buscar outputs de issues quando o Input_Source é uma referência de issue

## Requisitos

### Requisito 1: Estrutura do Projeto e CLI

**User Story:** Como agente Paperclip (CEO ou agente dedicado), quero chamar um comando CLI para gerar entregáveis a partir dos outputs de um pipeline, para que a geração de documentos profissionais seja automatizada como última etapa do fluxo.

#### Critérios de Aceitação

1. THE Generator SHALL ser um pacote Node.js dentro do monorepo Paperclip, configurado com pnpm e compatível com Node.js >= 20
2. THE CLI SHALL aceitar um comando principal `generate` com as seguintes opções: `--client` (nome do cliente, obrigatório), `--date` (data no formato YYYY-MM-DD, opcional com default para data atual), `--input-dir` (diretório contendo os arquivos de input), `--output-dir` (diretório de saída, default `entregaveis/`), e `--types` (lista de tipos de entregáveis a gerar, default todos)
3. WHEN o CLI recebe o comando `generate` com parâmetros válidos, THE Generator SHALL criar o Output_Directory no padrão `{output-dir}/{client}-{date}/` e gerar os Deliverables solicitados dentro dele
4. THE CLI SHALL aceitar também um comando `generate --from-issue <issue-id>` que busca os outputs de uma issue do Paperclip via Paperclip_API e usa esses dados como Input_Source
5. IF um parâmetro obrigatório estiver ausente, THEN THE CLI SHALL exibir mensagem de erro descritiva em PT-BR e o código de uso correto
6. THE CLI SHALL retornar código de saída 0 em caso de sucesso e código diferente de 0 em caso de erro, com mensagem descritiva no stderr

### Requisito 2: Conversão de Markdown para PDF

**User Story:** Como operador da Accelera 360, quero converter os outputs em Markdown (briefings, mapeamentos de nicho, playbooks, meeting prep) em PDFs formatados com branding, para que os entregáveis tenham aparência profissional.

#### Critérios de Aceitação

1. WHEN o Generator recebe um arquivo Markdown como input para conversão PDF, THE PDF_Renderer SHALL converter o Markdown em HTML intermediário usando um parser Markdown (marked ou equivalente) e aplicar uma folha de estilos CSS com a Brand_Config da Accelera 360
2. WHEN o HTML intermediário está pronto, THE PDF_Renderer SHALL renderizar o HTML em PDF usando headless browser (Puppeteer ou Playwright) com formato A4, margens padronizadas e cabeçalho/rodapé com logo Accelera 360
3. THE PDF_Renderer SHALL aplicar a tipografia Inter como fonte principal, a paleta de cores Accelera 360 (cinza neutro com acentos de alto contraste) e o logo no cabeçalho de cada página
4. THE PDF_Renderer SHALL incluir o CTA_Padrao da Accelera 360 como última seção de cada PDF gerado
5. WHEN o Markdown contém tabelas, listas, blocos de código ou imagens referenciadas, THE PDF_Renderer SHALL renderizar esses elementos com formatação preservada no PDF final
6. THE PDF_Renderer SHALL gerar os seguintes PDFs a partir dos inputs correspondentes: `01-briefing-prospect.pdf` (de cliente-radar), `02-mapeamento-nicho.pdf` (de mapear-nicho-lite), `04-briefing-reuniao.pdf` (de meeting-prep)

### Requisito 3: Conversão de Pitch Deck HTML para PPTX

**User Story:** Como operador da Accelera 360, quero converter o pitch deck em HTML Reveal.js (20 slides) para formato PowerPoint (.pptx), para que o vendedor possa editar e apresentar o deck em ambientes corporativos que exigem PowerPoint.

#### Critérios de Aceitação

1. WHEN o Generator recebe um arquivo HTML Reveal.js como input, THE PPTX_Builder SHALL parsear a estrutura de slides do HTML e extrair o conteúdo de cada um dos 20 slides
2. THE PPTX_Builder SHALL gerar um arquivo .pptx usando pptxgenjs com um slide master que aplica a Brand_Config da Accelera 360: logo no canto, paleta de cores, tipografia Inter
3. WHEN um slide Reveal.js contém título, subtítulo, listas, texto e imagens, THE PPTX_Builder SHALL mapear esses elementos para objetos PowerPoint equivalentes preservando a hierarquia visual
4. THE PPTX_Builder SHALL gerar exatamente o mesmo número de slides presentes no HTML Reveal.js de input
5. THE PPTX_Builder SHALL salvar o arquivo como `03-pitch-deck.pptx` no Output_Directory
6. IF o HTML Reveal.js não puder ser parseado corretamente, THEN THE PPTX_Builder SHALL reportar erro descritivo indicando quais slides falharam e gerar os slides que foram parseados com sucesso

### Requisito 4: Conversão de Pitch Deck HTML para PDF

**User Story:** Como operador da Accelera 360, quero também gerar uma versão PDF do pitch deck para envio por email ou impressão, para que o prospect tenha uma versão estática do deck.

#### Critérios de Aceitação

1. WHEN o Generator recebe um arquivo HTML Reveal.js como input para conversão PDF, THE PDF_Renderer SHALL renderizar o deck em PDF usando headless browser com cada slide ocupando uma página completa em formato landscape (16:9)
2. THE PDF_Renderer SHALL preservar a formatação visual do Reveal.js no PDF, incluindo cores, tipografia e layout de cada slide
3. THE PDF_Renderer SHALL salvar o arquivo como `03-pitch-deck.pdf` no Output_Directory

### Requisito 5: Geração da Proposta Comercial Consolidada

**User Story:** Como operador da Accelera 360, quero consolidar o briefing do prospect, o mapeamento de nicho e o pitch deck em um único documento PDF branded com capa, para que o prospect receba uma proposta comercial profissional e completa.

#### Critérios de Aceitação

1. WHEN o Generator recebe inputs de briefing (cliente-radar), mapeamento (mapear-nicho-lite) e pitch deck (pitch-deck-builder), THE Generator SHALL consolidar esses três artefatos em um único PDF chamado `05-proposta-comercial.pdf`
2. THE Proposta_Comercial SHALL conter uma capa com logo Accelera 360, nome do cliente, data, e título "Proposta Comercial" estilizada com a Brand_Config
3. THE Proposta_Comercial SHALL conter um sumário (índice) após a capa listando as seções do documento com números de página
4. THE Proposta_Comercial SHALL organizar o conteúdo na seguinte ordem: capa → sumário → briefing do prospect → mapeamento de nicho → slides do pitch deck (1 por página, landscape) → CTA_Padrao
5. THE Proposta_Comercial SHALL aplicar numeração de páginas no rodapé (exceto na capa) e cabeçalho com logo Accelera 360 em todas as páginas
6. IF algum dos três inputs estiver ausente, THEN THE Generator SHALL gerar a Proposta_Comercial com os inputs disponíveis e incluir uma nota indicando a seção ausente

### Requisito 6: Geração do Email de Follow-up

**User Story:** Como operador da Accelera 360, quero gerar um template de email de follow-up pós-reunião usando os dados do meeting-prep, para que o vendedor envie um email profissional ao prospect logo após a reunião.

#### Critérios de Aceitação

1. WHEN o Generator recebe o output do meeting-prep como input, THE Generator SHALL gerar um arquivo `06-email-followup.md` contendo um template de email de follow-up em Markdown
2. THE Email_Followup SHALL conter: linha de assunto sugerida, saudação personalizada com nome do prospect, recapitulação dos pontos discutidos (extraídos do meeting-prep), próximo passo concreto com data sugerida, e assinatura com dados da Accelera 360
3. THE Email_Followup SHALL ser escrito em PT-BR com tom profissional e direto
4. THE Email_Followup SHALL incluir o CTA_Padrao da Accelera 360 na versão compacta (1 linha) na assinatura
5. IF o meeting-prep não contiver dados suficientes para personalização, THEN THE Generator SHALL gerar o template com placeholders marcados como `{{campo}}` e uma nota indicando quais campos precisam ser preenchidos manualmente

### Requisito 7: Geração do One-Pager

**User Story:** Como operador da Accelera 360, quero gerar uma versão condensada do mapeamento de nicho em PDF de uma página, para que o vendedor envie um resumo executivo ao prospect antes ou depois da reunião.

#### Critérios de Aceitação

1. WHEN o Generator recebe o output do mapear-nicho-lite como input, THE Generator SHALL gerar um arquivo `07-one-pager.pdf` contendo uma versão condensada do mapeamento em uma única página A4
2. THE One_Pager SHALL conter: título do nicho, 3 principais dores identificadas, mecanismo proprietário proposto, ROI estimado, e CTA da Accelera 360
3. THE One_Pager SHALL aplicar a Brand_Config com layout visual compacto: logo no topo, seções com ícones ou bullets, e CTA no rodapé
4. THE One_Pager SHALL ter conteúdo que caiba em exatamente 1 página A4 sem overflow

### Requisito 8: Preparação e Deploy de Site

**User Story:** Como operador da Accelera 360, quero que a landing page HTML gerada pelo lp-builder seja preparada para deploy como site estático, para que o prospect possa acessar a página online.

#### Critérios de Aceitação

1. WHEN o Generator recebe um arquivo HTML de landing page (output do lp-builder) como input, THE Site_Deployer SHALL copiar o arquivo para o subdiretório `site/` dentro do Output_Directory como `index.html`
2. THE Site_Deployer SHALL validar que o HTML é um arquivo standalone funcional (contém tags `<html>`, `<head>`, `<body>`) antes de copiar
3. WHEN a opção `--deploy` é passada ao CLI, THE Site_Deployer SHALL fazer deploy do site para um serviço de hospedagem estática (GitHub Pages ou equivalente) e retornar a URL pública no output do CLI
4. IF a opção `--deploy` não for passada, THEN THE Site_Deployer SHALL apenas preparar os arquivos no subdiretório `site/` sem fazer deploy
5. IF o HTML de input não for um arquivo standalone válido, THEN THE Site_Deployer SHALL reportar erro descritivo e pular a etapa de site sem abortar a geração dos demais Deliverables

### Requisito 9: Branding Accelera 360

**User Story:** Como parceiro da Accelera 360, quero que todos os entregáveis gerados sigam a identidade visual da marca, para que os documentos transmitam profissionalismo e consistência.

#### Critérios de Aceitação

1. THE Generator SHALL carregar a Brand_Config de um arquivo de configuração (`brand.config.json` ou equivalente) contendo: caminho do logo, paleta de cores (primária, secundária, acento, fundo, texto), tipografia (fonte principal Inter, fonte de títulos), e texto do CTA_Padrao nas versões Markdown, HTML e compacta
2. THE Generator SHALL aplicar a Brand_Config em todos os Deliverables gerados: logo no cabeçalho de PDFs, paleta de cores em estilos CSS, tipografia Inter em todos os textos renderizados, e CTA_Padrao no final de cada documento
3. WHEN o Generator gera um PDF, THE PDF_Renderer SHALL incluir o logo Accelera 360 no cabeçalho e o texto "Accelera 360 — Business Accelerator" no rodapé de cada página
4. THE Generator SHALL usar Português Brasil como idioma em todos os textos gerados (labels, cabeçalhos, rodapés, mensagens), mantendo termos de mercado em inglês quando consagrados (CRM, GTM, ICP, pitch deck, landing page)
5. WHEN a Brand_Config não for encontrada no caminho esperado, THE Generator SHALL usar valores default hardcoded que correspondem à identidade Accelera 360 e emitir um aviso no stderr

### Requisito 10: Organização do Output Directory

**User Story:** Como operador da Accelera 360, quero que os entregáveis sejam organizados em uma estrutura de diretório padronizada por cliente e data, para que eu encontre facilmente os artefatos de cada prospect.

#### Critérios de Aceitação

1. THE Generator SHALL criar o Output_Directory no padrão `{output-dir}/{client-slug}-{YYYY-MM-DD}/` onde `client-slug` é o nome do cliente normalizado (lowercase, hifenizado, sem caracteres especiais)
2. THE Generator SHALL nomear os arquivos com prefixo numérico sequencial conforme a ordem: `01-briefing-prospect.pdf`, `02-mapeamento-nicho.pdf`, `03-pitch-deck.pptx`, `03-pitch-deck.pdf`, `04-briefing-reuniao.pdf`, `05-proposta-comercial.pdf`, `06-email-followup.md`, `07-one-pager.pdf`, `site/index.html`
3. WHEN a geração é concluída com sucesso, THE Generator SHALL imprimir no stdout um sumário listando todos os arquivos gerados com seus caminhos relativos e tamanhos
4. IF o Output_Directory já existir, THEN THE Generator SHALL emitir um aviso e adicionar um sufixo incremental ao nome do diretório (ex: `acme-corp-2026-04-26-2/`) para evitar sobrescrever entregáveis anteriores
5. THE Generator SHALL gerar apenas os Deliverables para os quais existem inputs disponíveis, sem abortar a execução por falta de inputs opcionais

### Requisito 11: Integração com Paperclip API

**User Story:** Como agente Paperclip, quero que o Generator busque automaticamente os outputs de um pipeline a partir de uma issue do Paperclip, para que eu não precise extrair e passar manualmente cada arquivo.

#### Critérios de Aceitação

1. WHEN o CLI recebe `--from-issue <issue-id>`, THE Generator SHALL conectar à Paperclip_API usando a URL base configurada em variável de ambiente (`PAPERCLIP_API_URL`) e buscar os comentários e artefatos da issue e suas sub-issues
2. THE Generator SHALL identificar o tipo de cada output (briefing, mapeamento, deck HTML, meeting-prep, landing page, playbook) pelo conteúdo ou metadados dos comentários da issue
3. WHEN os outputs são identificados, THE Generator SHALL extrair o nome do cliente da issue pai e usar como valor do parâmetro `--client`
4. THE Generator SHALL salvar os outputs extraídos como arquivos temporários no Input_Source antes de iniciar a conversão
5. IF a Paperclip_API não estiver acessível ou a issue não for encontrada, THEN THE Generator SHALL reportar erro descritivo com a URL tentada e o status HTTP recebido
6. IF a issue não contiver outputs suficientes para gerar entregáveis, THEN THE Generator SHALL reportar quais tipos de output foram encontrados e quais estão ausentes

### Requisito 12: Geração de Playbook de Vendas em PDF

**User Story:** Como operador da Accelera 360, quero converter o playbook de vendas (output do playbook-vendas) em PDF formatado, para que o vendedor tenha um documento profissional com scripts e objeções.

#### Critérios de Aceitação

1. WHEN o Generator recebe o output do playbook-vendas como input, THE PDF_Renderer SHALL converter o Markdown em PDF formatado seguindo as mesmas regras de branding dos demais PDFs
2. THE PDF_Renderer SHALL preservar a estrutura do playbook: scripts de abordagem, tratamento de objeções, e framework de qualificação, com formatação visual que facilite consulta rápida durante ligações
3. THE PDF_Renderer SHALL salvar o arquivo em uma posição adequada na sequência numérica do Output_Directory

### Requisito 13: Tratamento de Erros e Resiliência

**User Story:** Como agente Paperclip executando o Generator automaticamente, quero que falhas em um tipo de entregável não impeçam a geração dos demais, para que o pipeline produza o máximo de artefatos possível mesmo com inputs parciais.

#### Critérios de Aceitação

1. IF a conversão de um Deliverable específico falhar, THEN THE Generator SHALL registrar o erro no stderr com detalhes (tipo do entregável, input esperado, mensagem de erro) e continuar a geração dos demais Deliverables
2. WHEN a geração é concluída, THE Generator SHALL imprimir um relatório final indicando quais Deliverables foram gerados com sucesso e quais falharam, com motivo da falha
3. IF nenhum input válido for encontrado, THEN THE Generator SHALL retornar código de saída diferente de 0 e mensagem explicando que nenhum input foi fornecido
4. IF o headless browser (Puppeteer/Playwright) não estiver disponível no ambiente, THEN THE Generator SHALL reportar erro claro indicando a dependência ausente e instruções de instalação

### Requisito 14: Parser de HTML Reveal.js

**User Story:** Como desenvolvedor do Generator, quero um parser robusto que extraia a estrutura de slides do HTML Reveal.js, para que a conversão para PPTX e PDF seja confiável.

#### Critérios de Aceitação

1. THE Generator SHALL incluir um parser que recebe HTML Reveal.js e retorna uma estrutura de dados representando cada slide com: índice, título, conteúdo (texto, listas, imagens), e notas do apresentador
2. THE Generator SHALL incluir um serializer que converte a estrutura de dados de slides de volta para HTML Reveal.js válido
3. FOR ALL HTML Reveal.js válidos, parsear e depois serializar SHALL produzir um HTML que renderiza os mesmos slides com o mesmo conteúdo (propriedade round-trip)
4. WHEN o HTML contém slides com fragmentos (animações Reveal.js), THE parser SHALL tratar cada fragmento como parte do slide pai, consolidando o conteúdo completo do slide
5. IF o HTML não contiver a estrutura esperada de Reveal.js (seções `<section>` dentro de `.reveal .slides`), THEN THE parser SHALL retornar erro descritivo indicando o formato esperado

### Requisito 15: Configuração e Extensibilidade

**User Story:** Como desenvolvedor, quero que o Generator seja configurável para diferentes cenários de uso (tipos de entregáveis, branding customizado, diretórios), para que o projeto possa ser adaptado a diferentes clientes ou marcas no futuro.

#### Critérios de Aceitação

1. THE Generator SHALL aceitar um arquivo de configuração (`a360-deliverables.config.json` ou equivalente) que permite sobrescrever: diretório de output, tipos de entregáveis habilitados, caminhos de assets de branding, e URL da Paperclip_API
2. WHEN a opção `--types` é passada ao CLI, THE Generator SHALL gerar apenas os tipos de entregáveis listados, ignorando os demais
3. THE Generator SHALL suportar os seguintes valores para `--types`: `pdf`, `pptx`, `site`, `proposta`, `email`, `one-pager`, `playbook`, e `all` (default)
4. WHEN um tipo de entregável é solicitado mas o input correspondente não está disponível, THE Generator SHALL emitir aviso e pular aquele tipo sem erro fatal
