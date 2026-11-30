# Portfólio — Pedro Pimenta

Site estático de portfólio, organizado por responsabilidade para facilitar manutenção e revisões visuais.

## Estrutura

```text
.
├── index.html                  # Conteúdo e estrutura semântica da página
├── assets/
│   ├── README.md               # Catálogo dos arquivos visuais
│   └── images/                 # Imagens usadas pelo site
├── css/
│   ├── main.css                # Tokens, reset, navegação e hero
│   ├── selected-work.css       # Projetos selecionados e GitHub
│   └── portfolio-sections.css  # Sobre, stacks, notas e contato
├── js/
│   ├── hero-effects.js         # Interações do hero
│   ├── selected-work.js        # Interações e previews dos projetos
│   └── portfolio-sections.js   # Reveals, acordeão e menu mobile
└── tests/visual/
    ├── capture.mjs             # Utilitário de captura via Chrome DevTools
    ├── smoke-test.mjs          # Verificação de recursos e erros no navegador
    └── snapshots/              # Imagens de referência de QA
```

## Como revisar localmente

Os arquivos-fonte funcionam sem build para desenvolvimento local; a publicação otimizada possui uma etapa de build descrita abaixo. Abra o projeto com um servidor estático para testar os recursos corretamente.

No VS Code, a configuração do Live Server usa a porta `5501`. Depois de iniciar o servidor, acesse `http://127.0.0.1:5501/`.

## Convenções de manutenção

- Preserve a ordem dos CSS declarada em `index.html`: estilos gerais primeiro, estilos de seções depois.
- Mantenha seletores, scripts e marcação da mesma seção nos arquivos correspondentes.
- Coloque novas imagens em `assets/images/` e registre o propósito delas em `assets/README.md`.
- Coloque artefatos de teste visual em `tests/visual/snapshots/`, não na raiz.
- Ao criar uma nova seção, use um `id` único, um título associado com `aria-labelledby` e comentários de separação coerentes com os existentes.
- Respeite `prefers-reduced-motion` em qualquer nova animação.

## Versão de produção (GitHub Pages)

O código-fonte continua funcionando como site estático via Live Server,
sem instalar dependências. O deploy usa uma etapa de otimização independente.

```bash
python -m pip install -r requirements-build.txt
python scripts/build.py
python scripts/check_build.py
python -m http.server 5501 --directory dist
```

- `scripts/build.py` cria `dist/`, converte os PNG do projeto para WebP
  (qualidade 88), ajusta referências do HTML/CSS e gera `robots.txt`,
  `sitemap.xml` e `.nojekyll`.
- As fontes Bodoni Moda e IBM Plex Mono são locais, com licenças OFL em `assets/fonts/`. O build combina e minifica os quatro CSS na ordem original, sem alterar os fontes editáveis.
- O fundo do hero tem preload e o retrato mantém prioridade alta. Os dois assets históricos sem referências são omitidos de `dist/`, sem apagar os originais.
- As imagens PNG de origem são preservadas no repositório e continuam
  disponíveis para desenvolvimento sem build; **não edite `dist/`**.
- `.github/workflows/portfolio.yml` valida HTML, scripts, responsividade
  e interações com um Chrome real no GitHub Actions.
- Push na `main` publica a pasta `dist/` pelo GitHub Pages **apenas se
  os testes passarem**. Em `Settings > Pages > Build and deployment`,
  selecione **Source: GitHub Actions**. Se o repositório estiver configurado
  para publicação a partir de branch, será necessário mudar essa opção.
- URL planejada:
  https://pedruzz30.github.io/MeuNovoPortifolio/

Os previews ao vivo são ativados quando seus frames chegam a até 600 px da viewport. Após ativados, permanecem carregados para evitar reinicializações ao voltar. Os links diretos dos projetos continuam disponíveis mesmo sem JavaScript.

## Teste no navegador

Na integração contínua, os scripts executam com servidor estático e Chrome
com depuração remota na porta `9222`:

```bash
node tests/visual/smoke-test.mjs http://127.0.0.1:5501/
node tests/visual/responsive-test.mjs http://127.0.0.1:5501/
```

O teste cobre 12 viewports de 320×568 a 3440×1440 px, menu mobile,
movimento reduzido, estudos de caso e ausência de rolagem horizontal.
O teste aguarda efetivamente `document.fonts.ready` e registra uma amostra inicial em 390 e 1440 px no artifact `portfolio-visual-qa/performance-baseline.json`: LCP e CLS provisórios, FCP, tarefas longas, recursos e status das fontes. São dados de laboratório sem controle de cache/rede, não métricas de campo, INP ou pontuação Lighthouse. Compare futuras animações sob condições equivalentes.

Uma aprovação automatizada não substitui revisão humana de tipografia,
composição e direitos das imagens de terceiros.

## Conteúdo dos cases

- **StockOS** é apresentado como sistema em desenvolvimento, sem alegar
  uso externo em produção.
- **Yunk Vino** é um estudo de design **não oficial**, sem afiliação
  ao artista. Verifique as licenças de imagens antes de publicá-las.
- A seção Contato encaminha à Space Underground e seu formulário.

## Motion design

A abertura editorial usa GSAP 3.15.1 (core, hospedado localmente em `js/vendor/gsap.min.js`), sem CDN em runtime. Fonte oficial: https://github.com/greensock/GSAP/tree/5e6c35ff8eedea12d4f229129def635277d8b0f2 ; licença: https://gsap.com/standard-license/ . Preserve o cabeçalho de licença do fornecedor. O script `hero-motion.js` controla apenas a entrada da tipografia e dos detalhes decorativos; o retrato e os efeitos de ponteiro continuam sob `hero-effects.js`. A página permanece legível sem a biblioteca, sem preloader e com `prefers-reduced-motion`. A abertura não deve ser repetida ao navegar por âncoras. ScrollTrigger 3.15.1 também é local, carregado sob demanda somente em desktop ao alcançar Projetos; o IntersectionObserver mantém as mesmas revelações em mobile: linhas tipográficas, detalhes e entrada leve do frame decorativo. Quando disponível, substitui os reveals CSS e o deslocamento de título por scroll do script anterior; os hovers, escala e carregamento dos iframes permanecem independentes. Sem a biblioteca, o fallback anterior continua funcional. Um observador de viewport complementa os gatilhos para saltos por âncora e rolagem restaurada, com uma única execução por capítulo. A animação usa um tween por capítulo, sem máscara sobre documentos ao vivo, para limitar trabalho de composição. Não há pinning ou scroll hijacking.

`section-motion.js` aplica entradas individuais e discretas em Sobre, Stacks, Notas e Contato, preservando conteúdo visível antes da animação, links, acordeões e foco. Desativa os reveals CSS quando GSAP está disponível; sem GSAP, permanece o fallback original. A preferência de movimento reduzido é observada durante a sessão.

A auditoria Lighthouse 13.5.0 roda separadamente em mobile e desktop sobre o build, gera relatórios JSON no artifact `portfolio-lighthouse` e registra os scores e métricas nos logs. A execução bem-sucedida é exigida antes do deploy, sem impor notas artificiais a uma única amostra. O resultado é laboratorial; INP de campo exige dados reais. Microinterações de ponteiro são limitadas a uma atualização por frame e desabilitadas em touch, abas ocultas ou movimento reduzido.

A granulação dos capítulos é estática e repetida em tiles de 180 px, evitando superfícies gigantes animadas. Apenas o hero desktop mantém uma camada de ruído animada, com pausa fora da viewport; o mobile conserva textura estática. O letreiro de Sobre anima apenas enquanto visível. ScrollTrigger não é baixado no carregamento inicial ou no mobile, onde GSAP e IntersectionObserver mantêm as entradas.
