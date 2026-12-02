/**
 * Verificação real da interface com Playwright; não é necessária para usar a aplicação.
 * Instale o Playwright para repetir: npm install --no-save playwright@1.62.1
 * Depois: npx playwright install chromium; node tests/browser.cjs
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  // Porta aleatória e armazenamento temporário mantêm este teste separado dos dados do aluno.
  const root = path.resolve(__dirname, "..");
  const reportDir = path.join(root, "verificacao");
  fs.mkdirSync(reportDir, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "aula06-browser-"));
  const { createApplication } = await import(
    pathToFileURL(path.join(root, "server.mjs"))
  );
  const server = createApplication({ dataDir: temporary });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const results = [];
  const errors = [];
  let browser;
  const passed = (name) => {
    results.push({ teste: name, resultado: "aprovado" });
    console.log(`OK ${name}`);
  };
  try {
    // Chromium instalado pelo Playwright; CHROME_PATH permite testar um Chrome/Edge existente.
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : {}),
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      locale: "pt-BR",
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    let posts = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().endsWith("/api/inscricoes")
      )
        posts++;
    });
    await page.goto(base);
    await page.locator(".empty-state").waitFor();
    assert.equal(await page.title(), "Laboratório de formulários · Aula 06");
    assert.equal(
      await page.locator("#cadastro").getAttribute("enctype"),
      "multipart/form-data",
    );
    assert.equal(
      await page.evaluate(() => {
        const ids = [...document.querySelectorAll("[id]")].map(
          (element) => element.id,
        );
        return ids.length - new Set(ids).size;
      }),
      0,
    );
    assert.equal(
      await page.evaluate(
        () =>
          [
            ...document.querySelectorAll(
              'input:not([type="hidden"]),select,textarea',
            ),
          ].filter((element) => !element.labels?.length).length,
      ),
      0,
    );
    await page.screenshot({
      path: path.join(reportDir, "desktop.png"),
      fullPage: true,
    });
    await page.screenshot({ path: path.join(reportDir, "visao-inicial.png") });
    // A prévia móvel é registrada antes de criarmos dados de teste de injeção de HTML.
    await page.setViewportSize({ width: 375, height: 900 });
    await page.screenshot({
      path: path.join(reportDir, "celular.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    passed("carregamento, identificação única e rótulos acessíveis");

    // A submissão vazia é barrada pelo HTML, sem chegar à API.
    await page.locator("#enviar").click();
    assert.equal(posts, 0);
    assert.equal(
      await page
        .locator("#nome")
        .evaluate((element) => element.validity.valueMissing),
      true,
    );
    await page.locator("#preencher-exemplo").click();
    await page.locator("#interesse-html").uncheck();
    await page.locator('[name="interesses"][value="css"]').uncheck();
    await page.locator("#enviar").click();
    assert.equal(posts, 0);
    assert.equal(
      await page
        .locator("#interesse-html")
        .evaluate((element) => element.validity.customError),
      true,
    );
    passed("validação nativa e regra de ao menos um interesse");

    // Novalidate pula o cliente, mas a API responde com 422 e mensagens por campo.
    await page.locator('button[type="reset"]').click();
    await page.locator("#pular-validacao").check();
    let responsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/inscricoes") &&
        response.request().method() === "POST",
    );
    await page.locator("#enviar").click();
    assert.equal((await responsePromise).status(), 422);
    await page.locator("#erros-resumo").waitFor();
    assert.match(await page.locator("#erro-nome").textContent(), /3 e 80/);
    assert.equal(
      await page.locator("#cadastro").evaluate((element) => element.noValidate),
      true,
    );
    await page.screenshot({
      path: path.join(reportDir, "validacao-servidor.png"),
      fullPage: true,
    });
    await page.locator("#pular-validacao").uncheck();
    passed("novalidate com rejeição real no servidor e resumo de erros");

    // Reset deve voltar ao padrão, não deixar todos os controles em branco.
    await page.locator("#preencher-exemplo").click();
    await page.locator("#turno").selectOption("tarde");
    await page.locator('[name="nivel"][value="intermediario"]').check();
    await page.locator('button[type="reset"]').click();
    assert.equal(await page.locator("#turno").inputValue(), "noite");
    assert.equal(await page.locator("#nivel-iniciante").isChecked(), true);
    assert.equal(await page.locator("#nome").inputValue(), "");
    await page.locator("#nome").focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "email");
    await page.locator("#mostrar-senha").click();
    assert.equal(await page.locator("#senha").getAttribute("type"), "text");
    await page.locator("#mostrar-senha").click();
    assert.equal(await page.locator("#senha").getAttribute("type"), "password");
    passed("reset dos padrões, navegação por Tab e botão mostrar senha");

    // Upload inválido precisa ser rejeitado pelo servidor, mesmo que accept seja só uma dica.
    await page.locator("#preencher-exemplo").click();
    await page
      .locator("#anexo")
      .setInputFiles({
        name: "programa.exe",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("arquivo de teste"),
      });
    responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/api/inscricoes"),
    );
    await page.locator("#enviar").click();
    assert.equal((await responsePromise).status(), 422);
    await page.locator("#erro-anexo").filter({ hasText: "64 KB" }).waitFor();
    passed("rejeição de arquivo incompatível pela interface");

    // Um cadastro completo deve produzir 201, protocolo, consulta e download do anexo.
    const content = "Olá! Anexo de teste da Aula 06.\nTexto UTF-8.";
    await page
      .locator("#anexo")
      .setInputFiles({
        name: "apresentacao.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(content),
      });
    responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/api/inscricoes"),
    );
    await page.locator("#enviar").click();
    const successResponse = await responsePromise;
    assert.equal(successResponse.status(), 201);
    const saved = (await successResponse.json()).inscricao;
    assert.deepEqual(saved.interesses, ["html", "css"]);
    assert.deepEqual(saved.trilhas, ["frontend", "acessibilidade"]);
    await page.locator("#resultado").waitFor();
    await page.locator(".record").waitFor();
    assert.equal(await page.locator("#senha").inputValue(), "");
    assert.ok(
      !(await page.locator("#requisicao").textContent()).includes("Pratica123"),
    );
    assert.ok(
      !(await page.locator("#resposta").textContent()).includes("Pratica123"),
    );
    const downloadPromise = page.waitForEvent("download");
    await page.locator(".record a[download]").click();
    const download = await downloadPromise;
    assert.equal(fs.readFileSync(await download.path(), "utf8"), content);
    await page.screenshot({
      path: path.join(reportDir, "inscricao-confirmada.png"),
      fullPage: true,
    });
    passed(
      "inscrição completa, grupos múltiplos, protocolo, senha omitida e download",
    );

    // Repetir e-mail e curso é um conflito; o formulário preserva os outros campos.
    await page.locator("#senha").fill("Pratica123");
    responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/api/inscricoes"),
    );
    await page.locator("#enviar").click();
    assert.equal((await responsePromise).status(), 409);
    await page
      .locator("#erro-email")
      .filter({ hasText: "outro e-mail" })
      .waitFor();
    assert.equal(await page.locator("#nome").inputValue(), "Ana de Exemplo");
    passed("duplicidade HTTP 409 preserva os dados para correção");

    // GET permite filtrar sem criar inscrições; o registro continua após recarregar.
    await page.locator("#q").fill("NINGUEM-ENCONTRADO");
    await page.locator("#busca button").click();
    await page
      .locator(".empty-state")
      .filter({ hasText: "Nenhuma inscrição" })
      .waitFor();
    await page.locator("#q").fill("ANA");
    await page.locator("#busca button").click();
    await page.locator(".record").waitFor();
    assert.match(await page.locator("#url-busca").textContent(), /q=ANA/);
    await page.locator("#q").fill(saved.protocolo);
    await page.locator("#busca button").click();
    await page
      .locator("#url-busca")
      .filter({ hasText: saved.protocolo })
      .waitFor();
    await page.locator(".record").waitFor();
    assert.equal(await page.locator(".record").count(), 1);
    await page.reload();
    await page.locator(".record").waitFor();
    passed("busca GET, nenhum resultado e leitura após recarga");

    // Nome e apresentação maliciosos devem aparecer como texto, nunca como HTML executável.
    await page.locator("#preencher-exemplo").click();
    const literal = '<img src=x onerror="window.injecao=true">';
    await page.locator("#nome").fill(literal);
    responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/api/inscricoes"),
    );
    await page.locator("#enviar").click();
    assert.equal((await responsePromise).status(), 201);
    await page.locator(".record strong").filter({ hasText: literal }).waitFor();
    assert.equal(await page.locator('img[src="x"]').count(), 0);
    assert.equal(await page.evaluate(() => window.injecao), undefined);
    passed("dados renderizados como texto, sem injeção HTML");

    // target nomeado usa o name do iframe; _blank abre uma página real separada.
    await page.locator("#pesquisa-demo").fill("<b>Aula 06</b>");
    await page.locator("#exemplo-target button").click();
    await page
      .frameLocator("#quadro-resultado")
      .locator("strong")
      .filter({ hasText: "<b>Aula 06</b>" })
      .waitFor();
    assert.equal(
      await page.frameLocator("#quadro-resultado").locator("b").count(),
      0,
    );
    await page.locator("#destino").selectOption("_blank");
    const popupPromise = page.waitForEvent("popup");
    await page.locator("#exemplo-target button").click();
    const popup = await popupPromise;
    await popup.waitForLoadState();
    assert.match(popup.url(), /\/demonstrar\?q=/);
    await popup.close();
    for (const target of ["_self", "_parent", "_top"]) {
      await page.locator("#destino").selectOption(target);
      await Promise.all([
        page.waitForURL("**/demonstrar?q=*"),
        page.locator("#exemplo-target button").click(),
      ]);
      assert.match(await page.locator("h1").textContent(), /GET recebido/);
      await page.goto(base);
    }
    passed("target em iframe, nova aba, mesmo contexto, pai e superior");

    // Medimos overflow e guardamos imagens em três larguras, incluindo celular estreito.
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        true,
        `overflow em ${width}px`,
      );
    }
    passed("layout sem rolagem horizontal em 375, 768 e 1280 pixels");

    // Uma falha de rede deve liberar o botão e oferecer uma mensagem, sem travar o formulário.
    await page.locator("#preencher-exemplo").click();
    await context.setOffline(true);
    await page.locator("#enviar").click();
    await page.locator("#estado").filter({ hasText: "Sem conexão" }).waitFor();
    assert.equal(await page.locator("#enviar").isEnabled(), true);
    await context.setOffline(false);
    passed("tratamento de falha de conexão e recuperação do botão");

    // O POST nativo também funciona sem JavaScript; nesse caso a resposta JSON vira a página.
    const plainContext = await browser.newContext({ javaScriptEnabled: false });
    const plain = await plainContext.newPage();
    await plain.goto(base);
    await plain.locator("#nome").fill("Aluno sem JavaScript");
    await plain.locator("#email").fill("semjs@exemplo.test");
    await plain.locator("#idade").fill("25");
    await plain.locator("#senha").fill("Pratica123");
    await plain.locator("#curso").selectOption("html5");
    await plain.locator("#interesse-html").check();
    await plain.locator("#trilhas").selectOption(["frontend"]);
    await plain.locator("#termos").check();
    const plainResponse = plain.waitForResponse(
      (response) => response.request().method() === "POST",
    );
    await plain.locator("#enviar").click();
    assert.equal((await plainResponse).status(), 201);
    await plainContext.close();
    passed("envio HTML nativo sem JavaScript");

    assert.deepEqual(errors, []);
    passed("nenhuma exceção JavaScript não tratada");
    fs.writeFileSync(
      path.join(reportDir, "interface.json"),
      JSON.stringify(
        {
          navegador: await browser.version(),
          testes: results,
          excecoesJavaScript: errors,
        },
        null,
        2,
      ),
    );
    console.log(`${results.length} cenários de interface aprovados.`);
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    // A pasta é exclusivamente do teste, criada acima com mkdtemp.
    assert.ok(
      path.resolve(temporary).startsWith(path.resolve(os.tmpdir()) + path.sep),
    );
    fs.rmSync(temporary, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
