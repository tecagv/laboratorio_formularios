# Verificação do Laboratório de Formulários

Data: 2 de dezembro de 2026. Aplicação local baseada na Aula 06 fornecida pelo usuário.

## Testes HTTP

**36 testes aprovados, 0 falhas.** Executados com Node.js 24.15.0 usando `node:test`, requisições reais para uma porta temporária e diretórios separados dos dados do usuário.

Cobertura: cadastro multipart e URL-encoded; limites e obrigatoriedade; valores fora das listas; campos repetidos; senha ausente dos registros; seleção múltipla; duplicidade; leitura por GET; protocolo; upload e download com bytes preservados; extensão, tamanho e UTF-8; persistência após recriação do servidor; escape de HTML; arquivos privados; status 400, 403, 405, 409, 413, 415 e 422; pedidos concorrentes; limite de corpo em streaming.

## Testes da interface

**14 cenários aprovados.** Playwright 1.62.1 com Google Chrome 158.0.8127.107 no Windows. Nenhuma exceção JavaScript não tratada.

1. Carregamento, IDs únicos e rótulos associados a todos os controles visíveis.
2. Validação nativa e exigência de ao menos um interesse.
3. Novalidate com rejeição HTTP 422 e resumo de erros.
4. Restauração dos valores iniciais, Tab e botão de senha.
5. Arquivo incompatível rejeitado pelo servidor.
6. Cadastro completo com protocolo, grupos repetidos e download idêntico.
7. Duplicidade HTTP 409 preservando os campos preenchidos.
8. Consulta GET, busca sem resultado, busca por protocolo e recarga.
9. Conteúdo parecido com HTML exibido como texto, sem execução.
10. Target: iframe nomeado, nova aba, mesmo contexto, pai e superior.
11. Ausência de rolagem horizontal nas larguras 375, 768 e 1280 pixels.
12. Falha de conexão com mensagem de erro e botão liberado.
13. Envio HTML nativo com JavaScript desativado.
14. Ausência de exceções JavaScript não tratadas.

## Inspeção visual

Foram abertas e inspecionadas capturas da página completa em desktop e celular. Os registros de interface usam exclusivamente dados fictícios em armazenamento temporário. As capturas incluem `desktop.png`, `celular.png`, `validacao-servidor.png` e `inscricao-confirmada.png`; `visao-inicial.png` apresenta apenas a primeira tela.

## Problema detectado e corrigido

O primeiro teste sem JavaScript encontrou uma rejeição 403 no POST nativo: `Referrer-Policy: no-referrer` podia tornar a origem nula nessa navegação. O cabeçalho foi substituído por `strict-origin-when-cross-origin`, e o cenário passou. Também foram corrigidos o espaçamento do título em celular e a busca pelo protocolo visível.

## Limites da conclusão

Os cenários descritos passaram no ambiente indicado. Isso não constitui prova de ausência de qualquer defeito em todos os navegadores ou sistemas. Trata-se de uma aplicação didática local, sem login, envio de e-mail ou implantação pública. A senha é somente um campo fictício de exercício e é descartada. Os arquivos do projeto incluem os testes para repetir a verificação.
