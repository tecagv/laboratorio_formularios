# Laboratório de formulários — Aula 06

Aplicação didática criada a partir das 12 páginas de **Aula 06 — Criação e validação de formulários com HTML5**, de Programação Web II. O exercício é um cadastro de participantes com validação no navegador **e** no servidor, consulta por GET, upload, download e persistência local.

O código HTML, CSS, JavaScript, servidor e testes contém comentários em português por trecho lógico. Não há frameworks nem pacotes necessários para executar o aplicativo.

## Comece aqui

**Requisito:** Node.js 22 ou superior. O projeto foi executado com Node.js 24.15.0.

1. Extraia o ZIP, caso esteja usando o pacote.
2. Abra a pasta `laboratorio-formularios`.
3. No Windows, dê dois cliques em **Iniciar.cmd**. A janela do servidor deve continuar aberta.
4. Acesse **http://127.0.0.1:3000**. O iniciador também tenta abrir essa página automaticamente.
5. Clique em **Preencher exemplo**, escolha um arquivo `.txt` se desejar e pressione **Registrar inscrição**.

Também é possível iniciar pelo terminal, dentro da pasta do projeto:

```powershell
# Confere se o Node está disponível e inicia o servidor HTTP local.
node --version
node server.mjs
```

Não é preciso executar `npm install`. **Abrir somente `public/index.html` por duplo clique não inicia o servidor**: use a URL HTTP acima para testar o fluxo completo. Ctrl+C na janela do terminal encerra o servidor.

Se a porta 3000 estiver ocupada por outro programa, encerre a instância anterior ou configure outra porta antes de iniciar:

```powershell
# Use outra porta; mantenha somente uma instância por pasta de dados.
$env:PORT = '3001'
node server.mjs
# Nesse caso, abra http://127.0.0.1:3001.
```

## O problema que vamos resolver

Uma atividade de extensão precisa registrar nome, e-mail, idade, curso, turno, nível, interesses e trilhas de estudo. O participante pode anexar sua apresentação em texto. Ao concluir, recebe um protocolo e consegue consultar a inscrição.

A senha é **fictícia e usada apenas para praticar `input type="password"` e suas restrições**. Ela é validada, descartada pelo servidor e nunca salva nos registros. Este exemplo não cria contas e não implementa login.

## Roteiro didático, passo a passo

### 1. Observe a estrutura HTML

Abra `public/index.html` e localize o formulário `cadastro`.

| Elemento ou atributo | O que observar no exercício |
|---|---|
| `form`, `id`, `name` | Agrupamento dos controles e identificação do formulário |
| `action="/api/inscricoes"` | Caminho que recebe o POST |
| `method="post"` | Envia os campos no corpo da requisição |
| `enctype="multipart/form-data"` | Transporta texto e arquivo no mesmo envio |
| `autocomplete` | Sugestões específicas para nome, e-mail e senha nova |
| `label`, `fieldset`, `legend` | Rótulos e grupos que fazem sentido também com leitor de tela |
| `required`, `minlength`, `maxlength`, `min`, `max`, `step` | Restrições nativas dos campos |
| `radio` com o mesmo `name` | Apenas um nível por participante |
| `checkbox` com o mesmo `name` | Vários interesses na mesma chave |
| `select multiple` | Uma ou mais trilhas de estudo |
| `textarea`, `rows`, `cols` | Apresentação em várias linhas |
| `input type="hidden"` | Origem do exercício: `aula06` |
| `button`, `submit`, `reset` | Ação programada, envio e restauração do estado inicial |

O formulário usa CSS Grid para se adaptar ao celular, mantendo a ordem lógica dos elementos no HTML.

### 2. Teste as restrições do navegador

Tente enviar o formulário vazio. Depois use **Preencher exemplo** e experimente um e-mail sem `@`, idade 15, senha curta ou nenhuma opção de interesse. O navegador deve impedir o envio antes de fazer o POST.

No grupo de interesses, `setCustomValidity()` complementa o HTML para exigir ao menos uma caixa marcada. O contador da apresentação e o botão Mostrar senha são melhorias em JavaScript.

### 3. Veja os valores antes de enviar

Abra as ferramentas do navegador (F12), selecione **Console** e execute uma linha por vez:

```javascript
// Localiza o formulário já presente na página.
const cadastro = document.querySelector('#cadastro');
// Verifica as restrições e apresenta as mensagens nativas.
cadastro.reportValidity();
// FormData é uma fotografia dos valores atuais: recrie após novas alterações.
const dados = new FormData(cadastro);
// Um campo simples fornece um único valor.
dados.get('nome');
// Uma chave repetida pode fornecer várias escolhas.
dados.getAll('interesses');
dados.getAll('trilhas');
// O upload é representado por um objeto File, não pelo caminho real do computador.
dados.get('anexo');
```

O painel da aplicação omite a senha. Evite usar senhas reais nos exercícios do Console.

### 4. Envie e acompanhe a resposta

Registre os dados preenchidos. O painel mostra o método, o destino, os campos e o status HTTP. O servidor retorna **201**, gera um protocolo, salva a inscrição e atualiza a consulta. Se houver um `.txt`, o link de download aparece no registro.

Na aba **Rede/Network**, abra a requisição para `/api/inscricoes` e compare o corpo do pedido com a resposta JSON. POST não torna os dados invisíveis. No ambiente local usamos HTTP em loopback; HTTPS é necessário para proteger o tráfego quando houver implantação em rede.

### 5. Prove que o servidor valida independentemente

Marque **Pular a validação do navegador**. Esse controle ativa a propriedade `noValidate`, que reflete o atributo booleano `novalidate`.

Envie com o nome vazio. O servidor deve responder **422**, indicar o campo e manter os outros dados na tela. As regras de negócio não dependem da validação da página.

No PowerShell, esta chamada direta também é rejeitada, porque faltam campos obrigatórios:

```powershell
# A API pode ser chamada sem abrir o formulário; ela ainda deve validar tudo.
curl.exe -i -d "nome=Ana&email=invalido" http://127.0.0.1:3000/api/inscricoes
```

Para um cadastro válido pelo terminal, use valores fictícios e um e-mail ainda não usado para esse curso:

```powershell
# Monta um formulário URL-encoded. O anexo é opcional neste exemplo.
$campos = 'nome=Ana+Exemplo&email=terminal%40exemplo.test&idade=22&senha=Pratica123&curso=html5&turno=noite&nivel=iniciante&interesses=html&interesses=css&trilhas=frontend&mensagem=Meu+projeto&termos=sim&origem=aula06'
curl.exe -i --data-raw $campos http://127.0.0.1:3000/api/inscricoes
```

### 6. Consulte por GET

Busque por nome, e-mail, UUID ou protocolo na seção **Inscrições registradas**. A consulta exibe a URL usada e não altera os registros.

```powershell
# O parâmetro fica na URL; consultar não cria nem modifica inscrições.
curl.exe "http://127.0.0.1:3000/api/inscricoes?q=Ana"
```

### 7. Compare os contextos de target

Em **Explore a aula**, envie a pesquisa primeiro para o quadro nomeado `resultado`. Depois selecione `_blank` para abrir outra aba/janela. `_self` substitui a página atual. Nesta página sem quadros aninhados, `_parent` e `_top` também levam ao contexto principal.

O `name` do iframe precisa corresponder ao destino. O cadastro principal usa `fetch` para exibir a resposta na mesma interface; o formulário de demonstração de target usa navegação nativa, sem essa interceptação.

### 8. Teste reset e persistência

Altere o turno e o nível, depois clique em **Restaurar formulário**. O turno volta a **Noite** e o nível a **Iniciante**: restaurar não significa esvaziar todos os controles.

Recarregue a página ou reinicie o servidor. As inscrições permanecem em `data/inscricoes.json`, e os anexos em `data/anexos/`. A primeira execução cria essas pastas. Os testes usam pastas temporárias e não preenchem o cadastro do usuário.

## Regras verificadas pelo servidor

| Campo | Regra |
|---|---|
| Nome | 3 a 80 caracteres após retirar espaços nas pontas; sem controles invisíveis |
| E-mail | Formato básico válido e até 120 caracteres; armazenado em minúsculas |
| Idade | Inteiro entre 16 e 100 |
| Senha de exercício | 8 a 64 caracteres após retirar espaços nas pontas; descartada |
| Curso, turno e nível | Valores da lista permitida |
| Interesses e trilhas | Ao menos uma opção válida, sem duplicações |
| Apresentação | Opcional, até 500 caracteres |
| Anexo | Opcional, um `.txt` UTF-8, sem bytes nulos, até 65.536 bytes |
| Confirmação | Valor `sim` |
| Origem | Valor `aula06`; hidden também pode ser alterado e precisa ser conferido |
| Inscrição | O mesmo e-mail não pode se repetir no mesmo curso |

O laboratório limita o corpo a 400 KB e o conjunto a 1.000 inscrições. Não envia e-mails nem verifica a existência de caixas postais. A persistência JSON foi escolhida para tornar o fluxo legível em uma aplicação local de processo único.

## Organização do código

```text
laboratorio-formularios/
  Iniciar.cmd                  # Início rápido no Windows
  server.mjs                   # HTTP, validação, gravação e download
  package.json                 # Comandos do projeto; execução sem dependências
  public/
    index.html                 # Campos, rótulos, grupos e textos didáticos
    styles.css                 # Estilo, foco e layout responsivo
    app.js                     # Interação, FormData, fetch e mensagens
  tests/
    server.test.mjs            # 36 testes automatizados da API
    browser.cjs                # 14 cenários reais de interface
  exemplos/
    apresentacao.txt           # Anexo válido para praticar o upload
  verificacao/
    RELATORIO.md               # Escopo e resultados verificados
    interface.json             # Evidência gerada pelo navegador
    *.png                      # Capturas da interface testada
  data/                        # Criada no primeiro uso; fora do ZIP original
```

## Repetir os testes

Os testes HTTP usam somente módulos nativos do Node:

```powershell
# Execute dentro da pasta do projeto. Não precisa manter outro servidor aberto.
node --test tests/server.test.mjs
```

Para repetir os testes da interface, instale o Playwright **apenas no ambiente de desenvolvimento**:

```powershell
# Esta dependência é opcional e não é necessária para usar o aplicativo.
npm install --no-save playwright@1.62.1
npx playwright install chromium
node tests/browser.cjs
```

Também é possível usar Chrome ou Edge já instalado:

```powershell
# Informe o caminho real do navegador disponível no seu computador.
$env:CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node tests/browser.cjs
```

O teste de interface cria uma porta e um armazenamento próprios, testa e limpa somente os dados temporários que ele criou. As capturas e o relatório são escritos em `verificacao/`.

## Correspondência com a aula e esclarecimentos

| Trecho do PDF | Aplicação no projeto |
|---|---|
| Páginas 2–4: comunicação e validação | Cadastro, requisição real, processamento e resposta visível |
| Páginas 5–7: atributos de form | Formulário principal e laboratório de target/novalidate |
| Páginas 8–9: inputs e botões | Campos, upload, senha fictícia, hidden, radio, checkbox e ações |
| Páginas 9–10: textarea, select e layout | Apresentação, listas simples/múltiplas e CSS Grid |

Algumas formulações do material foram atualizadas tecnicamente: POST envia no corpo da **requisição** e pode ser inspecionado; `autocomplete="off"` pode ser ignorado; `reset` restaura valores iniciais; `pattern` valida formato, mas não aplica uma máscara; `novalidate="false"` continua ativo pela presença do atributo. Tabelas ficam reservadas a dados tabulares, e o layout usa CSS.

Referência fornecida pelo usuário: **AULA 06 - PROGRAMAÇÃO WEB II.pdf**, 12 páginas. Referências técnicas de apoio: [Formulários na MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/form), [FormData](https://developer.mozilla.org/en-US/docs/Web/API/FormData/FormData), [Node.js: objetos globais](https://nodejs.org/api/globals.html).

## Propostas de continuação para o aluno

1. Inclua um campo de data e defina a mesma regra no navegador e no servidor.
2. Crie um segundo grupo de campos com `fieldset` e `legend`.
3. Adicione uma opção de curso ao HTML e à lista permitida do servidor; escreva um teste.
4. Explique por que a API rejeita um POST inválido mesmo com `novalidate` ativo.
5. Identifique onde `getAll` preserva as escolhas e onde a senha deixa de ser armazenada.

No Codex, a pasta inteira pode ser usada como projeto de estudo: os arquivos estão separados por responsabilidade e os testes permitem conferir alterações de comportamento.
