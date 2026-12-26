# Forma

Estúdio multimodal local para várias contas e visitantes. Requer Bun, uma API compatível com OpenAI Chat Completions com streaming e ferramentas, e ComfyUI. A aplicação não instala pesos nem inicia esses serviços.

## Execução

Rode `bun install` e `bun run dev`. Abra http://127.0.0.1:3197. O comando recompila o front ao iniciar. Para alterar os padrões, copie `.env.example` para `.env`. Sem MODELS, o gateway consulta GET /models. Use VISION=false se o modelo aceitar apenas texto.

## Uso

Use **Criar imagem** para escolher uma proporção e um estilo ou descreva a imagem no chat. Durante a geração, o cartão mostra o estado da fila e permite cancelar.

Abra **Editar imagem** em um anexo ou resultado e descreva a mudança. O botão **Editar imagem** aplica a instrução ao quadro inteiro. Pinte uma região para usar **Editar seleção**. A borracha ajusta a máscara. Mantenha o olho pressionado para ver a imagem sem a seleção.

O canvas envia a instrução diretamente ao ComfyUI e acompanha a fila. Quando a nova versão abrir, clique em **Comparar** e arraste a divisória para conferir o antes e o depois. As miniaturas permitem retomar qualquer versão da mesma imagem. **Usar no chat** leva a imagem e a seleção para uma mensagem que pode usar o contexto da conversa.

A biblioteca de artefatos reúne as imagens e anexos das conversas permanentes. São aceitas imagens de até 14 MB, normalizadas para PNG com lado máximo de 2048 px.

## Componentes

- React, assistant-ui e Konva em src/app.tsx. O navegador fala apenas com o gateway.
- Elysia, AI SDK e bun:sqlite em src/server.ts. O modelo recebe até 30 eventos anteriores e a imagem selecionada ou mais recente. Cada turno pode enfileirar uma operação. A coluna parent guarda o ID da imagem de origem. O worker local processa um job por vez e recoloca os interrompidos na fila ao iniciar. Execute uma única instância. Cancelar descarta o resultado e tenta remover o prompt pendente. Uma execução já iniciada no ComfyUI pode continuar.
- Sharp e ImageProvider em src/images.ts. O adaptador ComfyUI usa WebSocket e consulta /history como contingência. Os grafos JSON em workflows usam Qwen Image 2.1 para geração e edição, inclusive inpainting e outpainting. Krea 2 Turbo tem um grafo próprio de geração. Confira os loaders nos JSON ao trocar de máquina. Definir CHECKPOINT seleciona workflows/sdxl com edição por img2img. A ampliação usa Lanczos ou os modelos de upscale instalados no ComfyUI em 2× ou 4×. Para substituir grafos, exporte no formato API e mantenha os parâmetros $prompt, $image, $seed, $width e $height conforme a operação, com saída SaveImage.
- data/ contém o SQLite e os PNG. Faça backup com o servidor parado. ComfyUI também mantém cópias locais. Mantenha o serviço em loopback.

## Aplicativo e navegação rápida

Abra o Forma em HTTPS ou no endereço local da própria máquina. Use **Configurações → Geral → Aplicativo → Instalar**. No iPhone ou iPad, abra no Safari e use **Compartilhar → Adicionar à Tela de Início**. Os atalhos do ícone para nova conversa, projetos e artefatos dependem do sistema. Uma nova compilação gera o manifesto, os ícones e o service worker em `public/`. O botão **Atualizar Forma** recarrega a aba após confirmação.

A tela sem conexão tenta reabrir o endereço atual quando o servidor volta. Enquanto a aba continua aberta, você pode escrever no campo de mensagem sem enviar. O rascunho fica em memória e se perde ao recarregar. A instalação não disponibiliza inferência ou histórico offline. O cache do service worker guarda apenas o manifesto, ícones e a página sem conexão. Links de publicações e respostas privadas continuam dependendo do servidor.

Pressione **Ctrl K** ou **⌘ K** para buscar nas conversas salvas, projetos e artefatos do workspace. Use as setas e Enter para abrir um resultado. Para pesquisar na internet, ative a busca web nas configurações da instância e selecione o globo no campo de mensagem. O botão vale para um envio. As fontes aparecem acima da resposta com links para os sites consultados.

## Verificação

Execute `bun run check`, `bun test` e `bun run build`. Os testes de máscara e expansão dispensam GPU. Após a compilação, use `bun test-pwa.ts` para validar a instalação, a busca e a reconexão, e `bun test-choices.ts` para as perguntas interativas, os títulos e a busca web com provedores simulados.

Com o app na porta 3197, rode `bun smoke.ts` para validar o canvas no Chromium com respostas simuladas. A variável CHROMIUM permite indicar o executável.

## Administração da instância

Abra a aplicação localmente e crie a primeira conta antes de expor o serviço à rede. Quem concluir esse cadastro será o administrador. Use uma senha de pelo menos 10 caracteres. Se já usava o Forma como visitante, faça o cadastro no mesmo navegador para manter o histórico da sessão.

Em **Configurações → Instância**, o administrador pode permitir visitantes (ativo por padrão), abrir novos cadastros (desativado por padrão) e configurar os serviços. Ao bloquear visitantes, as próximas requisições exigem login. Com visitantes habilitados, entre pela aba **Geral**. Use HTTPS se publicar a aplicação.

- **Modelo de linguagem** aceita uma API compatível com OpenAI, lista de modelos e suporte a visão.
- **ComfyUI** aceita endereço, token Bearer opcional e checkpoint.
- **Busca e recuperação** permite desligar a recuperação local ou escolher texto, vetores ou busca híbrida. Os embeddings enviam trechos ao provedor configurado. A busca web vem desligada. Com Brave Search ou SearXNG habilitado, use `/search consulta`. O SearXNG precisa aceitar saída JSON.

As alterações salvas no SQLite têm prioridade sobre o ambiente e valem para novas requisições. Ao mudar o endereço, informe a chave correspondente. Proteja e inclua `data/instance.key` no backup quando existir. Sem esse arquivo não será possível decifrar as chaves salvas. Para testar o fluxo em um banco temporário com Chromium, execute `bun test-instance.ts`.

## Ferramentas MCP

Como administrador, abra **Settings → Instance → MCP servers** e clique em **Add server**. Informe um nome curto e a URL completa do endpoint Streamable HTTP acessível pelo servidor Forma. Use HTTPS fora da rede local. Se necessário, informe o token Bearer sem o prefixo. Clique em **Discover tools**, selecione as ferramentas permitidas e salve. A configuração aceita até 12 servidores e 100 ferramentas habilitadas por servidor. Trocar o nome ou a URL exige informar o token novamente.

Digite `/mcp` no chat para escolher uma ferramenta. Exemplos para um servidor fictício chamado `library`:

- `/mcp library/lookup find books about design` usa o modelo para preparar os argumentos quando o servidor declara `readOnlyHint: true`.
- `/mcp library/change {"tag":"new"}` envia os argumentos informados. Ferramentas sem a indicação de somente leitura exigem um objeto JSON explícito. Use `{}` para uma ação sem argumentos. O envio autoriza a execução. Se a resposta falhar após a tentativa, verifique o estado no serviço externo antes de enviar uma nova mensagem.

Apenas administradores acessam o MCP. Cadastre servidores confiáveis, pois eles declaram as próprias permissões de leitura. O servidor recebe os argumentos, e o modelo recebe até 24 mil caracteres do resultado textual ou estruturado. O token fica criptografado no SQLite usando a chave da instância. A integração funciona como cliente de ferramentas via Streamable HTTP, com autenticação Bearer opcional. O teste `bun test-mcp.ts` usa uma instância isolada e servidores simulados.

## Visitantes e histórico anterior

O FingerprintJS roda no navegador com monitoramento desativado. O servidor armazena um hash do identificador e usa um cookie aleatório HttpOnly SameSite=Strict por um ano para validar o acesso. Perfis distintos têm espaços independentes mesmo se o fingerprint coincidir. Quem compartilha o mesmo perfil do navegador compartilha o histórico. Limpar o cookie cria outro espaço. Não há login ou recuperação de contas.

As conversas anteriores à migração ficam sem proprietário. Para vinculá-las, clique em Visitante no navegador de destino para copiar o ID. No terminal da máquina que hospeda a aplicação, execute `bun src/import-legacy.ts ID_COPIADO`. O comando atribui todas as conversas ainda sem dono ao visitante escolhido. Recarregue a página.

## Configurações e memória pessoal

Abra a engrenagem no rodapé da barra lateral. Em **Memória**, o controle fica ativo por padrão. Desligue para interromper o aprendizado e o uso das memórias nas próximas respostas. Você pode adicionar, corrigir e excluir itens ou apagar tudo. Em **Geral**, ajuste o modelo e o esforço de raciocínio.

O servidor identifica declarações pessoais em novas mensagens por regras locais, sem uma segunda chamada de IA. Exemplos incluem “Meu nome é Ana”, “Trabalho com React”, “Prefiro respostas curtas” e “Lembre que meu cachorro se chama Max”. O reconhecimento é limitado e pode errar. Evite compartilhar dados sensíveis. O limite é de 60 memórias por perfil. Até 16 itens são incluídos no contexto do modelo escolhido, priorizando o perfil, a relevância e a atualização recente.

As memórias são separadas por visitante no SQLite. Conversas temporárias não usam nem alimentam a memória. As mensagens anteriores, instruções de projeto e arquivos continuam seguindo as regras próprias de contexto. Excluir uma memória não remove as mensagens de origem e excluir uma conversa não apaga as memórias já salvas.

## Projetos e privacidade

Abra **Projetos** para buscar ou criar um espaço. A barra lateral oferece atalhos para os quatro projetos mais recentes. A página do projeto reúne conversas, artefatos e instruções. A descrição e as instruções são enviadas ao modelo em cada nova mensagem do projeto.

Use **Nova conversa** para continuar no projeto atual ou **Todas as conversas** para sair dele. No menu da conversa, escolha **Mover conversa** para mudar de projeto ou selecionar **Sem projeto**. A mudança altera o contexto usado nas próximas respostas. Excluir um projeto mantém as conversas e seus arquivos fora dele. Apagar uma conversa remove suas versões associadas.

Use o balão tracejado no cabeçalho para iniciar uma conversa temporária. Para excluir o conteúdo imediatamente, use **Encerrar conversa temporária** e confirme. Ao trocar de conversa ou fechar a aba, o conteúdo fica indisponível no histórico e segue o prazo automático. O modo temporário dura TEMP_MINUTES (30 por padrão) a partir do primeiro envio, anexo ou abertura de documento. Não aparece nos recentes, na galeria ou no RAG. O gateway bloqueia acesso ao vencer o prazo e remove registros e arquivos locais na próxima varredura de 10 segundos ou ao iniciar. A lixeira permite apagar antes. A limpeza não abrange backups, registros dos provedores ou cópias do ComfyUI. Para material sensível verifique a retenção desses serviços.

## Endereços privados e publicação

Conversas salvas usam `/chat/<id>`. O menu da conversa permite copiar o link privado. Artefatos usam `/artifact/<id>` e documentos aceitam `?v=2` para abrir uma revisão específica. Sem esse parâmetro, abre a mais recente. Projetos e pastas também podem ser reabertos pela barra de endereços. Novos registros usam UUIDv7 e os IDs existentes continuam válidos. O servidor confere o proprietário a cada acesso. Para visitantes, abrir o link privado depende do cookie do navegador original.

A URL acompanha a visualização atual. Em Artefatos, use **Copiar link desta visualização** para guardar o endereço com os filtros. Os links privados continuam restritos ao proprietário. Os termos de busca da biblioteca e da lista de projetos aparecem no endereço e podem ficar no histórico do navegador. Rascunhos, credenciais e IDs de conversas temporárias ficam fora da URL.

- `/workspace/artifacts/<folder>?view=list&sort=name&favorites=1` abre uma pasta em lista, por nome, com favoritos. Também aceita `project`, `type`, `tag`, `published=1` e `q`.
- `/workspace/projects?q=caf%C3%A9` filtra os projetos.
- `/chat/<id>?panel=artifacts` abre o painel da conversa.
- `/artifact/<id>?v=2&mode=split&device=mobile&expanded=1` abre a segunda versão de um site em modo dividido com simulação de celular. Use `mode=code` para o código. O padrão é a prévia.
- `?settings=memory`, `?settings=general` e `?settings=instance` abrem a aba correspondente sobre a página atual. A última requer uma conta administradora.

Digitar uma pesquisa ou trocar o modo do editor substitui a entrada atual. Voltar e Avançar percorrem as telas visitadas. Para testar a navegação com uma base temporária, execute `bun test-routes.ts` após o build.

Em **Artefatos**, escolha **Compartilhar e publicar** no menu do item ou use o botão de compartilhar no painel aberto. O filtro **Publicados** mostra os itens com links ativos. Documentos e sites permitem selecionar uma versão salva. Publicar outra versão no mesmo endereço permite atualizar o site ou voltar a uma versão anterior. Os links públicos em `/public/<token>` funcionam sem conta, mesmo com visitantes bloqueados. Qualquer pessoa com o link pode repassá-lo. Despublicar ou apagar o original revoga o acesso futuro, sem apagar cópias que alguém já baixou. Uma nova publicação após a revogação gera outro endereço. Conversas temporárias ficam fora desse recurso.

Sites abrem em uma página isolada com JavaScript habilitado. O navegador restringe cookies, armazenamento, envio de formulários e acesso ao workspace. Use recursos incorporados ou URLs externas públicas. Arquivos privados referenciados pelo HTML continuam privados. Anexos publicados são baixados no formato original.

Para acesso externo, configure um proxy reverso HTTPS apontando para `127.0.0.1:3197` e defina `PUBLIC_URL=https://seu-dominio` no ambiente antes de reiniciar. Para expor apenas as publicações, encaminhe apenas GET e HEAD de `/public/*` e mantenha as outras rotas privadas. Preserve os cabeçalhos de segurança e desative cache nesse caminho. A variável define o endereço usado nos links externos. Ela não cria DNS nem abre uma porta. Sem domínio configurado, o app usa o endereço de acesso atual. Rode `bun test-publish.ts` para verificar publicação e navegação no Chromium em uma instância temporária.

## Biblioteca de artefatos

Abra **Artefatos** na barra lateral. Em um projeto, a lista mostra os artefatos das conversas dele. As pastas pertencem ao usuário e podem conter itens de vários projetos. A organização não altera o contexto das conversas. A busca considera a pasta atual e as subpastas, incluindo nomes, tags e o texto indexado dos documentos e arquivos.

Use **Nova pasta** dentro de outra pasta para criar uma subpasta. Arraste itens para uma pasta ou para o caminho acima da grade. No celular, use **Mover para** no menu de três pontos. Clique no ícone à esquerda do nome para selecionar vários itens e aplicar tags, mover, favoritar ou excluir. Para aplicar várias tags, separe os nomes por vírgulas.

O botão **Enviar arquivos** e o arraste do computador importam os arquivos para a pasta aberta. Cada lote cria uma conversa de origem sem acionar o modelo. O menu de cada item permite voltar à conversa. O histórico de versões fica disponível no cartão do documento.

A exclusão de artefatos é permanente e inclui todas as versões de um documento. As mensagens da conversa permanecem. Ao excluir uma pasta, o conteúdo sobe um nível. Quando duas subpastas ficariam com o mesmo nome, a pasta movida recebe um sufixo numérico.

## Diagnóstico de geração

O limite de tempo vale por chamada ao modelo do chat ou do estúdio. Configure no ambiente do servidor e reinicie o serviço. Os padrões são `MODEL_TIMEOUT_SECONDS=600`, `CHAT_OUTPUT_TOKENS=16384` e `SITE_OUTPUT_TOKENS=16384` para implementação e reparos. O planejamento continua limitado a 1050 tokens. Ajuste os orçamentos ao contexto disponível no provedor. Durante o processamento o servidor emite sinais de atividade a cada 15 segundos sem dados. O navegador reconecta após 90 segundos de inatividade.

Em uma resposta interrompida, expanda a atividade e abra **Technical details** para consultar etapa, modelo, limites, duração, motivo de término e erros de validação. O número de tokens aparece quando o provedor o informa antes da falha. Esses diagnósticos só existem para novas falhas.

Para comparar a gramática de documentos, use `DOCUMENT_TOOL_SCHEMA=native` ou `compact`. A variante compacta simplifica o esquema de blocos exposto ao modelo e mantém a validação completa antes de salvar. Compare em conversas isoladas com os mesmos blocos, modelo, pedido e esforço. Registre o caminho rejeitado e a duração. O teste `DOCUMENT_TOOL_SCHEMA=compact bun test src/workspace.test.ts` usa um provedor simulado.

## Documentos e respostas

Use Artefatos → Documento para criar texto com BlockNote ou peça ao modelo para criar um documento. Abra Artefatos na barra lateral para encontrar os documentos do projeto e escolher uma versão. O botão Artefatos no cabeçalho abre o painel da conversa atual com documentos, páginas HTML, imagens e arquivos. Arraste a divisória para redimensionar o painel ou use o botão de expansão. O histórico no editor permite alternar entre as revisões. Cada gravação gera uma revisão. Abrir uma revisão anterior e salvá-la cria uma nova versão. Abrir um documento no painel seleciona sua revisão mais recente como contexto da conversa. A ferramenta save_document recebe blocos BlockNote. Cada versão persiste o JSON nativo no SQLite e mantém uma representação textual para busca. O modelo pode reutilizar blocos pelo ID. As revisões antigas são convertidas na inicialização, preservando o texto original. O modelo pode gerar Markdown GFM e chamar show_data para tabelas e gráficos. A área expansível apresenta justificativas públicas, ações e trechos recuperados quando disponíveis.

## Gráficos interativos

Peça ao modelo uma visualização com dados da conversa ou de um arquivo. Por exemplo, “Compare receita e despesas por mês em um gráfico de linhas usando o CSV anexado”. A ferramenta `show_data` aceita até 500 linhas. A primeira coluna representa o eixo X ou as categorias e as demais representam séries numéricas na mesma unidade. O cartão oferece linhas, áreas, barras agrupadas ou empilhadas, rosca e dispersão conforme os dados. Dados mistos continuam disponíveis como tabela. Valores ausentes usam `null` e são distintos de zero.

Use a legenda para mostrar ou ocultar séries, passe o ponteiro ou toque para consultar valores e expanda o cartão para ver detalhes. A aba **Dados** ordena as colunas e exporta o CSV na ordem escolhida. O PNG inclui o conjunto completo no tipo de gráfico selecionado. A mensagem guarda os dados e a visualização original. Mudar o tipo no cartão não faz chamadas ao modelo. Execute `bun test-charts.ts` após o build para validar o fluxo no Chromium com um modelo simulado.

## Busca

O indexador agrupa linhas por página ou seção, inclui a origem em cada trecho e divide linhas longas com sobreposição onde há limites de palavras. A recuperação considera a conversa e o projeto do visitante. Para ativar a parte vetorial, configure EMBEDDING_MODEL e, se necessário, EMBEDDING_URL e EMBEDDING_KEY para uma API compatível com POST /embeddings. Reinicie para indexar o conteúdo existente. A busca combina ranking textual e distância cosseno do sqlite-vec por Reciprocal Rank Fusion. Por padrão, mantém até cinco trechos no contexto. Sem serviço de embeddings, a busca textual continua disponível.

O histórico é virtualizado no navegador com React Virtuoso. A sincronização ainda recebe os eventos completos do visitante. O teste de integração em src/workspace.test.ts inicia uma instância isolada com banco temporário e serviços de inferência simulados.

## Páginas HTML

O planejamento de sites usa o último arquivo `DESIGN.md` anexado à conversa (até 16 mil caracteres) como referência visual. Em revisões, também extrai do HTML a linguagem, os títulos, as variáveis CSS e amostras de estilos. O plano interno segue a estrutura do [DESIGN.md](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md). O projeto não exige um arquivo para começar. A revisão estática verifica, entre outros pontos, zoom, referências ARIA, nomes acessíveis e ordem de foco. Contraste real, leitores de tela e funcionamento do teclado requerem validação no navegador.

Use Artefatos → HTML no cabeçalho ou peça ao modelo uma página web. A ferramenta save_page salva um arquivo completo em um bloco de código HTML versionado. Os blocos HTML no chat oferecem Visualizar HTML e podem ser salvos como documentos. Cada página e versão abre na Prévia. Use Código para editar no CodeMirror ou Dividido para acompanhar o resultado lado a lado. A barra também permite simular a largura de um celular e baixar o HTML. A prévia atualiza após uma pausa na digitação.

A prévia substitui referências ao Three.js r128 clássico de cdnjs, jsDelivr e unpkg pela cópia local. O HTML salvo e o download preservam o endereço original. Para visualizar tudo localmente, mantenha CSS e JavaScript embutidos e use dados inline para imagens. A prévia usa iframe com sandbox sem acesso à origem do app e uma política que bloqueia recursos remotos. O HTML baixado é o código original e não inclui as proteções da prévia. Revise arquivos de terceiros antes de abri-los diretamente.

Com o serviço ativo, rode `bun test-web.ts` para validar a prévia no Chromium.

## Anexos

Use o clipe, cole arquivos no campo de mensagem ou arraste-os para a conversa. Cada mensagem aceita até 6 documentos de até 50 MB cada e 1 imagem de até 14 MB. O envio sem pergunta solicita um resumo. Em Artefatos, clique no nome para baixar o original ou abra a conversa de origem.

A extração local requer Python 3 e, para PDF, os comandos `pdftotext` e `pdftoppm` do pacote poppler-utils. Páginas sem texto selecionável passam por OCR local em português e inglês com Tesseract. Cada PDF pode ter até 100 páginas que exijam OCR. O processamento do PDF tem um limite de 210 segundos. Divida documentos mais demorados antes do envio. Páginas com texto e imagens usam apenas a camada textual. Confira os valores extraídos de digitalizações ou tabelas com layout complexo.

Também são aceitos DOCX, ODT, PPTX, TXT, Markdown (.md), CSV, TSV, XLSX, JSON e JSONL. Use UTF-8 para arquivos de texto. A primeira linha preenchida de cada tabela fornece os nomes das colunas. As planilhas usam valores armazenados, sem recalcular fórmulas ou aplicar formatos de data e moeda. A extração estruturada é limitada a 5 milhões de caracteres por arquivo, incluindo os rótulos de contexto. Anexe novamente arquivos antigos para obter a nova extração.

O SQLite guarda os originais e o texto extraído. A conversa recebe até 40 mil caracteres divididos entre os seis arquivos mais recentes. Para arquivos maiores, seleciona trechos pela pergunta e usa o espaço restante para amostrar outras partes do documento. Conversas permanentes também usam a busca de trechos no projeto. A exclusão da conversa remove os arquivos e o índice. Uploads que não chegam a ser associados a uma mensagem expiram em 30 minutos.

Rode `bun test-files.ts` com o serviço ativo e um modelo de linguagem disponível para testar a leitura de PDF pelo chat no Chromium.

### Estúdio de sites

Abra Artefatos → Criar site com IA ou digite `/site` seguido do pedido. Para revisar o site selecionado, use `/edit-site` seguido da alteração. Esses atalhos funcionam sem tool calling. Em conversa livre, o modelo pode chamar `save_page` com título, ação e briefing.

O servidor separa planejamento visual, implementação e análise estática. Se houver achados, tenta uma correção e conserva a candidata válida com menos sugestões. Só faz uma segunda correção quando o código mudou e ainda há erros bloqueantes sem candidata válida. Se nenhuma versão passar, preserva a anterior. A geração usa o modelo da conversa por padrão. As variáveis opcionais `SITE_DESIGN_MODEL`, `SITE_BUILD_MODEL` e `SITE_REPAIR_MODEL` selecionam modelos por função no mesmo endpoint OpenAI compatível. Quando há uma lista de modelos permitidos, nomes fora dela usam o modelo da conversa.

Use **Editar visualmente** para selecionar elementos estáticos, ajustar texto simples e estilos, desfazer e refazer. **Revisar** analisa o código do rascunho. Na versão atual salva é possível preparar o pedido de correção no chat e conferir antes de enviar. A análise estática não executa o site no servidor. Confirme os fluxos interativos e o visual em diferentes larguras na prévia antes de publicar.

Execute `bun test-studio.ts` com Chromium para verificar o editor, a correção automática e o histórico em um banco temporário com provedor simulado.


## Personalização

Em **Settings → General → Theme**, selecione Cotton Candy (padrão), Deep Ocean, Steel Sky, Grape Soda, Midnight Bloom, Lilac Haze, Neon Citrus ou Aurora Night. O tema é salvo automaticamente por usuário no SQLite. A aparência do workspace não altera o conteúdo dos artefatos publicados.

O inglês é o idioma inicial. **Settings → General → Language** e a tela de acesso permitem escolher português brasileiro. Essa preferência fica no navegador por um ano. A troca recarrega a página após confirmação. Os comandos e endereços continuam em inglês nos dois idiomas.

## Modelos de imagem

O gateway adapta a descrição no momento de montar o workflow, depois de escolher o modelo. Qwen Image recebe instruções de edição e preservação, Krea 2 recebe uma cena com enquadramento e SDXL prioriza o resultado visual em frases compactas. Os campos opcionais de composição, luz, preservação e resultado são preparados pelo modelo do chat. O editor direto usa a instrução original com os ajustes da família. O upscale mantém o prompt intacto.

Em **Create image → Image model and LoRAs**, escolha o modelo para o pedido. Em **Settings → General → Image generation**, salve o padrão do usuário. A lista vem do catálogo do ComfyUI e considera as famílias com workflows implementados. Os nomes dos arquivos indicam quais LoRAs sugerir para cada família. Confira a compatibilidade dos pesos. É possível combinar até quatro LoRAs com intensidade individual de −2 a 2. Sem uma preferência de edição, a instância usa Qwen Image 2.1 quando o checkpoint SDXL está vazio.

Em **Settings → General → Image generation → Automatic selection**, escolha um modelo de edição para o canvas, as máscaras e as edições pelo chat. Krea 2 Turbo está disponível apenas para geração. Marque os modelos de geração desejados e descreva quando usar cada um, por exemplo “retratos fotográficos com luz natural” ou “ilustrações de fantasia”. Em **Automatic LoRAs**, configure a intensidade e o contexto de cada LoRA por modelo e operação. Até quatro podem ser aplicados juntos.

As regras são individuais. A escolha manual tem prioridade. Com a seleção automática ativa, uma chamada adicional ao LLM compara as descrições ao pedido, ao prompt e, nas edições, à descrição disponível da imagem de origem. O canvas usa o LLM preferido do usuário ou o primeiro disponível. Se o LLM falhar, a seleção compara palavras. Se nenhum modelo de geração corresponder, o perfil padrão volta a valer. A seleção é salva na tarefa antes da execução pelo ComfyUI.

Abra uma imagem e use **Upscale** para escolher o ampliador e o tamanho da nova versão. Limpe a máscara antes de ampliar. A saída admite até 33.554.432 pixels e 16.384 pixels por lado. O RealESRGAN Anime é voltado a ilustrações. Lanczos oferece uma alternativa para interpolação sem IA.

Para publicar o serviço na rede local, defina `LAN_HOST` com o IP da interface de rede. O servidor continua disponível em loopback. Em HTTP, use apenas redes confiáveis. Para instalação do PWA em outros dispositivos use HTTPS.

Os testes `bun test-themes.ts`, `bun test-i18n.ts` e `bun test-image-picker.ts` usam Chromium e bancos temporários. O último simula a área visível com teclado aberto e usa serviços de inferência simulados.

## Generative UI

O chat renderiza Markdown incremental com Streamdown e fórmulas com KaTeX. Blocos de código recebem destaque com Shiki ou Highlight.js. Diagramas Mermaid abrem em um iframe isolado. Os recursos são servidos pela própria instância.

Modelos com suporte a chamadas de ferramentas podem usar `render_ui` para combinar até 12 blocos em uma resposta. O registro aceita `markdown`, `metrics`, `checklist`, `timeline`, `comparison`, `details`, `data` e `suggestions`. O servidor valida os blocos antes de exibi-los. O modelo recebe o progresso das listas de tarefas e cronogramas nas mensagens seguintes. As sugestões só enviam uma nova mensagem quando o usuário clica nelas.

Para testar, peça um plano de lançamento com uma lista de tarefas interativa e indicadores de prazo. Marque uma tarefa e reabra a conversa. Para validar o fluxo com um provedor simulado, execute `bun run build && bun test-generative-ui.ts` com o Chromium instalado.

### Compactação automática de conversas

O Forma resume mensagens antigas quando o histórico ultrapassa 30 mensagens elegíveis ou o orçamento de histórico. O padrão é `CHAT_HISTORY_TOKENS=12000`, configurável entre 2048 e 64000. A estimativa usa três bytes UTF-8 por token e uma margem por mensagem. O orçamento cobre o histórico e seu resumo. A solicitação atual, o documento ativo, as ferramentas, as imagens e os trechos recuperados entram separadamente.

Após a compactação, até 12 mensagens recentes continuam em contexto direto. Mensagens muito grandes podem ter trechos abreviados. O modelo selecionado recebe o resumo anterior e trechos do histórico ainda não resumido, sem ferramentas. Se o resumo falhar, vier vazio ou exceder 45 segundos, o Forma usa trechos selecionados. O histórico original permanece disponível e a busca continua usando os dados originais.

O SQLite mantém um resumo por conversa em `chat_context`. Alterar ou apagar mensagens invalida o resumo. A remoção da conversa, inclusive por expiração, elimina o registro. O resumo não é salvo na memória pessoal.

### Citações

Cada resposta recebe sua própria numeração de fontes. Ao tocar em `[1]`, é possível ler o trecho correspondente e abrir a origem. A lista de fontes recuperadas inclui também os trechos disponíveis ao modelo que ele não citou. Os marcadores aparecem quando a resposta termina e é salva. As respostas anteriores à implementação mantêm os trechos e links antigos.

Para fontes locais, o servidor verifica a propriedade das duas conversas e compara o SHA-256 do trecho com o registrado durante a geração. A conferência comprova a integridade do trecho, sem garantir que a interpretação do modelo esteja correta. Para a web, o painel apresenta o resultado fornecido pelo buscador e um link para a página original. A página pode mudar após a pesquisa.

### Busca em conversas

Use Ctrl+K ou ⌘K para procurar mensagens de conversas salvas. O Forma combina busca textual, FTS5 e similaridade de cosseno. Cada resultado aponta para a mensagem mais relevante da conversa. Conversas temporárias não entram no índice e a busca não injeta o histórico de outros chats no prompt.

Nos modos híbrido e vetorial, a consulta também é enviada ao provedor de embeddings configurado na instância. No modo texto, a instalação opcional abaixo ativa busca semântica local apenas para o histórico. A recuperação para o chat continua textual. O modo desligado desativa a consulta ao índice. Sem vetores disponíveis, a busca por palavras continua funcionando.

Para instalar o encoder local na CPU em Linux, execute na raiz do projeto com o usuário do serviço e reinicie o Forma.

```sh
uv venv --python 3.12 .venv-search
uv pip install --python .venv-search/bin/python torch --index-url https://download.pytorch.org/whl/cpu
uv pip install --python .venv-search/bin/python 'transformers>=4.45,<5' numpy
.venv-search/bin/python -c 'from huggingface_hub import snapshot_download; snapshot_download("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",allow_patterns=["*.json","model.safetensors","sentencepiece.bpe.model"])'
```

O processo Python lê o modelo do cache local, sem baixar arquivos durante a busca. Os vetores são persistidos no SQLite e preenchidos em lotes. Para testar o caminho local com frases em português, use `TEST_LOCAL_SEARCH=1 bun test-delivery.ts`.

### Revisão de documentos

Selecione texto ou posicione o cursor em um parágrafo e escolha **Reescrever**. A ferramenta envia cada parágrafo inteiro e a instrução ao modelo de conversa selecionado. O resultado substitui o texto do bloco, podendo perder estilos internos e links. Aceite ou rejeite cada sugestão. **Comparar** mostra o rascunho em vermelho e a versão escolhida em verde. Aceitar aplica aquele bloco ao rascunho. **Salvar versão** registra uma nova revisão.

Comentários e notas são privados, ficam no SQLite e acompanham o documento entre versões. O trecho original continua visível mesmo se o bloco for removido. A exclusão do documento também apaga as notas. **Exportar** usa o conteúdo atual, inclusive alterações ainda não salvas, sem notas ou comentários. PDF requer Chromium no PATH ou CHROMIUM_PATH e Word (.docx) requer o comando zip. O foco da exportação é texto, listas e tabelas. Execute `bun run build && bun test-documents.ts` para testar em uma instância temporária.

### Estúdio de imagem

Em **Criar imagem → Lote**, escolha de 1 a 8 imagens e uma seed inicial opcional. A fila executa os itens separadamente, incrementando a seed. Adicione até cinco referências para usar o Qwen Image 2.1. **Ferramentas → Reutilizar** reaproveita a receita salva e permite mudar o prompt ou a seed. O resultado também depende dos pesos, workflows e ambiente de execução. Para imagens antigas, o servidor tenta recuperar a seed pelo ID do trabalho no histórico do ComfyUI.

Na imagem aberta, use **Ferramentas** para selecionar por ponto ou nome (SAM 3), selecionar o assunto (BiRefNet), remover o fundo ou ampliar a tela arrastando as bordas. A seleção pode ser refinada com pincel e borracha. **Camadas** usa a máscara e o Ideogram 4.6 para reconstruir o fundo. Ajuste posição, escala, opacidade e visibilidade antes de salvar a composição. Preserve as imagens de origem para continuar editando. **Upscale** oferece 2×, 4×, 8× e alvos de 3840 ou 7680 px no lado maior, respeitando 33.554.432 pixels e 16.384 px por lado. O ampliador neural tem fator nativo próprio e a etapa final usa Lanczos.

A guia de contornos nativa requer checkpoint SDXL configurado, Canny e um ControlNet cujo nome contenha canny e xl. A de estilo requer SDXL, CLIP Vision e ComfyUI_IPAdapter_plus com IPAdapterUnifiedLoader, preset STANDARD e os respectivos pesos. Na ausência desses nós, a interface identifica o Qwen como guia por referência. A intensidade nesse modo ajusta a instrução em três níveis. Rode `bun run build && bun test-studio.ts` com o ComfyUI local preparado para testar em um banco temporário. O teste usa a GPU e cria arquivos de teste no ComfyUI.

## Projetos React

Crie um **Website** em **Artifacts → New** ou peça no chat `/site Crie um dashboard em React, TypeScript e Tailwind`. Cada versão guarda arquivos, dependências e testes. A entrada é `src/main.tsx`. Use caminhos relativos dentro de `src/` e classes Tailwind estáticas. O limite é de 80 arquivos e 450 mil caracteres serializados. O esbuild transpila TypeScript sem checar tipos. A prévia recompila ao editar e reinicia o estado do app.

O projeto executa no navegador em um iframe com sandbox. A política de conteúdo restringe scripts externos, conexões e formulários. Use recursos embutidos. Em **Packages**, instale pacotes npm para navegador pelo nome ou com versão exata. Lucide React, Motion e UUID têm versões locais. Outros pacotes usam o registro npm e esm.sh para obter módulos ESM sem executar scripts de instalação. A versão direta fica no projeto. A compilação desses módulos requer rede quando não estão em cache.

No editor, Ctrl/Cmd+K abre a assistência de IA. Selecione um trecho ou use o arquivo inteiro. Ative sugestões automáticas para enviar ao modelo configurado contexto do cursor e trechos dos arquivos do site. Tab aceita e Esc descarta. Não há runtime Node para o código do usuário.

Em **Tests**, execute testes de interação definidos em `tests.json`. Cada caso começa em uma nova página Chromium offline. Por exemplo,

```json
[{"name":"Counter","steps":[{"visible":"button"},{"click":"button"},{"selector":"button","text":"Clicks: 1"}]}]
```

Para preencher campos, use `{"selector":"input","fill":"Forma"}`. Instale Chromium com sandbox funcional ou indique o executável em `CHROMIUM_PATH`. A inspeção visual envia capturas de 390 e 1280 px ao modelo com visão selecionado ou a `SITE_VISION_MODEL` no provedor da instância. Se ele for remoto, as imagens sairão da máquina.

- **Git** exporta versões salvas de conversas permanentes. Clone o arquivo baixado com `git clone caminho/arquivo.bundle app`. Para enviar ao GitHub, salve o destino `org/repo` em Git no próprio site. Administradores podem usar o GitHub CLI do serviço. Outros usuários usam um token de escrita no repositório via HTTPS ou localhost. O envio exige confirmação para a branch `forma/<id>` sem force push. O fluxo é de exportação.
- **Publicação** permite restaurar uma versão publicada mantendo a URL. Reserve hosts exclusivos em `SITE_DOMAINS`, separados por vírgula. Configure DNS e HTTPS no proxy reverso preservando o cabeçalho Host. Reinicie o serviço e associe o domínio no compartilhamento. Use outro domínio para o próprio Forma.
- **Verificação** com `bun test-project.ts` usa banco temporário e visão simulada. Para testar um modelo local, execute com `TEST_VISION_MODEL` contendo o identificador do modelo no servidor local da porta 11434.

## Skills

Em **Settings → Skills**, cole um link de repositório público do GitHub, pasta (`/tree/main/skills/nome`) ou arquivo (`/blob/main/skills/nome/SKILL.md`). Também é possível arrastar um ZIP com uma ou várias pastas. Experimente [brief-review.zip](examples/brief-review.zip). Confira as instruções, marque os itens desejados e instale. Reinstalar substitui a skill de mesmo nome e volta ao modo manual.

Cada pasta usa um `SKILL.md` com cabeçalho YAML delimitado por `---`, campos `name` (até 64 caracteres, letras minúsculas, números e hífens) e `description`, seguido das instruções em Markdown. [Exemplo completo](examples/skills/brief-review/SKILL.md). Links relativos para arquivos Markdown e TXT em `references/` e `assets/` são incorporados durante a importação. Scripts, binários e permissões declaradas pelo pacote não são executados ou concedidos.

Digite `/skill` para escolher no chat, ou escreva `$brief-review` no pedido. O modo automático compara palavras de quatro ou mais caracteres do pedido com o nome e a descrição, exigindo duas coincidências. Uma seleção explícita tem prioridade. A biblioteca fica no SQLite de cada usuário. As instruções da skill escolhida são enviadas ao modelo do chat e aos especialistas web da solicitação. Revise a origem e o conteúdo antes de habilitar.

O servidor usa Python 3 com a biblioteca padrão em Linux. A importação baixa o ZIP inteiro do repositório via codeload.github.com, inclusive para subpastas. Limites de 20 MB por ZIP, 200 entradas de skills e 2 milhões de caracteres por importação, 64 KB por SKILL.md, 100 skills e 3 milhões de caracteres serializados por usuário. O contexto recebe até 16 mil caracteres da skill. Para repositórios privados ou maiores, envie apenas as pastas desejadas em ZIP.

## Agentes em segundo plano

Abra o ícone de fluxo ao lado de Configurações. A tarefa de texto recebe apenas a descrição fornecida. O servidor planeja, escreve, revisa e corrige com o modelo selecionado. A pesquisa profunda exige Brave ou SearXNG na instância. Ela envia consultas ao mecanismo configurado, compara trechos de até 25 resultados e faz uma busca adicional para preencher lacunas. A numeração das citações é validada automaticamente. Confira o conteúdo nas fontes vinculadas.

Os registros e resultados pertencem ao usuário e ficam em SQLite até exclusão. A fila processa uma tarefa por vez e aceita até cinco pendentes por usuário. Fechar a aba não interrompe a execução. Após reinício ou nova tentativa, o servidor reaproveita as etapas concluídas. Uma chamada interrompida pode ser repetida.

## Revisão de sites

O Chromium usa capturas de 390 e 1280 pixels. Para HTML, o JavaScript fica desativado durante a inspeção. O React usa o executor isolado e os testes de `tests.json`. Defina `SITE_VISION_MODEL` para escolher o revisor. Com visão habilitada, o Forma também detecta suporte a imagens em `architecture.input_modalities` do modelo selecionado. Sem revisor visual, continuam disponíveis as verificações locais.

## Media Studio

Abra o Media Studio pela conversa ou pela área de artefatos. A montagem e a exportação de MP4 usam FFmpeg com drawtext e FFprobe no PATH. O storyboard e a montagem são salvos por usuário. A exportação cria uma versão e preserva os clipes originais.

Para gerar vídeos, configure o ComfyUI da instância com os nós MiniMax H3. Os nomes dos pesos podem ser definidos por `H3_MODEL`, `H3_FRAMES_MODEL`, `H3_CLIP`, `H3_VAE`, `H3_AUDIO_VAE` e `H3_SAM`. A seleção de objetos requer SAM 3. Controle de movimento e ampliação espacial dependem dos respectivos pesos no ComfyUI.

A transcrição local usa `VIDEO_WHISPER_PYTHON` (padrão `.venv-search/bin/python`) e `VIDEO_WHISPER_MODEL` (padrão `openai/whisper-large-v3-turbo`). Mantenha o modelo no cache local. A revisão visual usa `SITE_VISION_MODEL`. Para receber notificações no celular, use HTTPS e mantenha a página aberta.

### Música com ACE Music Flash

Em **Media Studio → Music**, descreva gênero, instrumentos e andamento. Deixe a letra vazia para uma faixa instrumental. Escolha o limite de duração de 10 a 240 segundos e, se desejar, uma seed. O modelo pode terminar antes do limite. A faixa fica disponível em MP3 na biblioteca privada. Em conversas permanentes, o modelo também pode chamar `generate_music` para pedidos explícitos de composição.

O ComfyUI precisa dos nós `TextEncodeAceMusicFlash`, `EmptyAceMusicFlashLatentAudio`, `VAEDecodeAudio` e `SaveAudioMP3`, do sampler `ab3` e do checkpoint `ace_music_v1_flash_int8_convrot.safetensors` em `models/checkpoints`. A variável `ACE_MUSIC_MODEL` permite escolher outro checkpoint compatível com Flash.

## Licença

O Forma é distribuído sob a [GNU Affero General Public License, versão 3](../LICENSE) (`AGPL-3.0-only`).
