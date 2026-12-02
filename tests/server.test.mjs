/** Testes HTTP reais: cada cenário usa uma porta livre e dados temporários. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { createApplication, MAX_BODY, MAX_FILE } from "../server.mjs";

// Esta função cria os mesmos nomes e valores que um formulário HTML válido enviaria.
function validData(email = "ana@exemplo.test") {
  const data = new FormData();
  const values = {
    nome: "Ana de Exemplo",
    email,
    idade: "22",
    senha: "Pratica123",
    curso: "html5",
    turno: "noite",
    nivel: "iniciante",
    interesses: "html",
    trilhas: "frontend",
    mensagem: "Projeto de estudo.",
    termos: "sim",
    origem: "aula06",
  };
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

// O fechamento de conexões e a remoção da pasta acontecem mesmo quando um teste falha.
async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aula06-test-"));
  const server = createApplication({ dataDir: dir });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    // dir é criado por mkdtemp nesta função; nunca aponta para os dados do usuário.
    assert.ok(
      path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep),
    );
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return {
    dir,
    server,
    base,
    send: (data) =>
      fetch(`${base}/api/inscricoes`, { method: "POST", body: data }),
  };
}

// O caminho feliz também prova que seleções repetidas são preservadas e senha é descartada.
test("cadastro multipart salva, consulta por GET e não persiste senha", async (t) => {
  const { send, base, dir } = await fixture(t);
  const data = validData();
  data.append("interesses", "css");
  data.append("trilhas", "acessibilidade");
  const response = await send(data);
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.deepEqual(body.inscricao.interesses, ["html", "css"]);
  assert.deepEqual(body.inscricao.trilhas, ["frontend", "acessibilidade"]);
  assert.equal(body.inscricao.idade, 22);
  assert.match(body.inscricao.protocolo, /^A06-/);
  assert.ok(!JSON.stringify(body).includes("Pratica123"));
  const disk = fs.readFileSync(path.join(dir, "inscricoes.json"), "utf8");
  assert.ok(!disk.includes("senha"));
  assert.ok(!disk.includes("Pratica123"));
  const found = await (await fetch(`${base}/api/inscricoes?q=ANA`)).json();
  assert.equal(found.total, 1);
  assert.equal(
    (
      await (
        await fetch(`${base}/api/inscricoes?q=${body.inscricao.protocolo}`)
      ).json()
    ).total,
    1,
  );
  assert.equal(
    (await (await fetch(`${base}/api/inscricoes?q=ninguemaqui`)).json()).total,
    0,
  );
});

// Sem upload, URLSearchParams demonstra o enctype padrão URL-encoded.
test("aceita application/x-www-form-urlencoded sem arquivo", async (t) => {
  const { send } = await fixture(t);
  assert.equal((await send(new URLSearchParams([...validData()]))).status, 201);
});

// Os valores extremos são aceitos quando satisfazem a regra declarada.
test("aceita limites de idade, nome, senha e mensagem", async (t) => {
  const { send } = await fixture(t);
  for (const [index, age] of ["16", "100"].entries()) {
    const data = validData(`limite${index}@exemplo.test`);
    data.set("idade", age);
    data.set("nome", "A".repeat(index ? 80 : 3));
    data.set("senha", "x".repeat(index ? 64 : 8));
    data.set("mensagem", "m".repeat(500));
    assert.equal((await send(data)).status, 201);
  }
});

// Cada variação envia um POST direto: a validação do navegador não participa deste teste.
const invalidCases = [
  ["nome", ""],
  ["nome", "ab"],
  ["nome", "a".repeat(81)],
  ["nome", "Ana\u0000Silva"],
  ["email", "invalido"],
  ["email", "a@"],
  ["email", "x".repeat(121) + "@exemplo.com"],
  ["idade", "15"],
  ["idade", "101"],
  ["idade", "22.5"],
  ["idade", "abc"],
  ["senha", "curta"],
  ["senha", "x".repeat(65)],
  ["curso", "curso-inventado"],
  ["turno", "madrugada"],
  ["nivel", "administrador"],
  ["mensagem", "x".repeat(501)],
  ["termos", "nao"],
  ["origem", "outra"],
  ["interesses", "sql-inventado"],
  ["trilhas", "trilha-inventada"],
];
for (const [field, value] of invalidCases) {
  test(`rejeita ${field} inválido: ${JSON.stringify(value).slice(0, 32)}`, async (t) => {
    const { send, base } = await fixture(t);
    const data = validData();
    data.set(field, value);
    const response = await send(data);
    assert.equal(response.status, 422);
    assert.ok((await response.json()).erros[field]);
    assert.equal(
      (await (await fetch(`${base}/api/inscricoes`)).json()).total,
      0,
    );
  });
}

test("rejeita campos obrigatórios ausentes, grupos vazios e campos desconhecidos", async (t) => {
  const { send } = await fixture(t);
  const response = await send(new FormData());
  assert.equal(response.status, 422);
  const errors = (await response.json()).erros;
  for (const field of [
    "nome",
    "email",
    "idade",
    "senha",
    "curso",
    "nivel",
    "interesses",
    "trilhas",
    "termos",
  ])
    assert.ok(errors[field]);
  const data = validData();
  data.set("administrador", "sim");
  assert.equal((await send(data)).status, 422);
});

test("rejeita campos simples duplicados, arquivo no lugar de texto e opções repetidas", async (t) => {
  const { send } = await fixture(t);
  for (const field of ["email", "interesses", "trilhas"]) {
    const data = validData();
    data.append(field, data.get(field));
    assert.equal((await send(data)).status, 422);
  }
  const data = validData();
  data.set("nome", new Blob(["Ana"]), "nome.txt");
  assert.equal((await send(data)).status, 422);
});

test("detecta inscrição duplicada, inclusive e-mail com maiúsculas", async (t) => {
  const { send } = await fixture(t);
  assert.equal((await send(validData())).status, 201);
  assert.equal((await send(validData("ANA@EXEMPLO.TEST"))).status, 409);
  const otherCourse = validData();
  otherCourse.set("curso", "javascript");
  assert.equal((await send(otherCourse)).status, 201);
});

test("arquivo UTF-8 é persistido e pode ser baixado com conteúdo idêntico", async (t) => {
  const { send, base } = await fixture(t);
  const content = "Olá! Projeto acessível.\nSegunda linha.";
  const data = validData();
  data.set(
    "anexo",
    new Blob([content], { type: "text/plain" }),
    "apresentação.txt",
  );
  const response = await send(data);
  assert.equal(response.status, 201);
  const entry = (await response.json()).inscricao;
  const download = await fetch(base + entry.anexo.url);
  assert.equal(download.status, 200);
  assert.equal(await download.text(), content);
  assert.match(download.headers.get("content-disposition"), /^attachment;/);
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
});

test("rejeita extensão indevida, arquivo grande, bytes inválidos e dois arquivos", async (t) => {
  const { send } = await fixture(t);
  for (const [name, bytes] of [
    ["programa.exe", "texto"],
    ["grande.txt", "a".repeat(MAX_FILE + 1)],
    ["binario.txt", new Uint8Array([0xff, 0xfe, 0])],
  ]) {
    const data = validData();
    data.set("anexo", new Blob([bytes]), name);
    const response = await send(data);
    assert.equal(response.status, 422);
    assert.ok((await response.json()).erros.anexo);
  }
  const data = validData();
  data.append("anexo", new Blob(["um"]), "um.txt");
  data.append("anexo", new Blob(["dois"]), "dois.txt");
  assert.equal((await send(data)).status, 422);
});

test("aceita arquivo exatamente no limite e normaliza nome com diretórios", async (t) => {
  const { send } = await fixture(t);
  const data = validData();
  data.set("anexo", new Blob(["a".repeat(MAX_FILE)]), "../apresentacao.txt");
  const response = await send(data);
  assert.equal(response.status, 201);
  assert.equal(
    (await response.json()).inscricao.anexo.nome,
    "apresentacao.txt",
  );
});

test("persiste ao recriar o servidor na mesma pasta", async (t) => {
  const { send, dir } = await fixture(t);
  await send(validData());
  const second = createApplication({ dataDir: dir });
  second.listen(0, "127.0.0.1");
  await once(second, "listening");
  t.after(async () => {
    second.closeAllConnections();
    await new Promise((resolve) => second.close(resolve));
  });
  const response = await fetch(
    `http://127.0.0.1:${second.address().port}/api/inscricoes`,
  );
  assert.equal((await response.json()).total, 1);
});

test("HTML refletido é escapado, e arquivos privados não são publicados", async (t) => {
  const { base } = await fixture(t);
  const response = await fetch(
    `${base}/demonstrar?q=${encodeURIComponent("<script>alert(1)</script>")}`,
  );
  const html = await response.text();
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(response.headers.get("content-security-policy"));
  for (const route of [
    "/server.mjs",
    "/data/inscricoes.json",
    "/nao-existe",
    "/anexos/00000000-0000-0000-0000-000000000000",
  ])
    assert.equal((await fetch(base + route)).status, 404);
});

test("retorna 413, 415, 400, 403 e 405 para pedidos inadequados", async (t) => {
  const { base } = await fixture(t);
  assert.equal(
    (
      await fetch(`${base}/api/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "x".repeat(MAX_BODY + 1),
      })
    ).status,
    413,
  );
  assert.equal(
    (
      await fetch(`${base}/api/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
    415,
  );
  assert.equal(
    (
      await fetch(`${base}/api/inscricoes`, {
        method: "POST",
        headers: { "Content-Type": "multipart/form-data; boundary=quebrado" },
        body: "dados inválidos",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await fetch(`${base}/api/inscricoes`, {
        method: "POST",
        headers: { Origin: "https://outro.example" },
        body: validData(),
      })
    ).status,
    403,
  );
  assert.equal(
    (await fetch(`${base}/api/inscricoes`, { method: "DELETE" })).status,
    405,
  );
  assert.equal(
    (await fetch(`${base}/api/inscricoes?q=${"a".repeat(101)}`)).status,
    422,
  );
});

test("arquivos públicos e saúde são acessíveis", async (t) => {
  const { base } = await fixture(t);
  for (const file of ["/", "/styles.css", "/app.js"])
    assert.equal((await fetch(base + file)).status, 200);
  assert.equal(
    (await (await fetch(`${base}/api/saude`)).json()).app,
    "laboratorio-aula06",
  );
});

// Pedidos simultâneos devem produzir só um registro para o mesmo e-mail e curso.
test("envios concorrentes não duplicam nem perdem registros", async (t) => {
  const { send, base } = await fixture(t);
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => send(validData())),
  );
  assert.equal(
    responses.filter((response) => response.status === 201).length,
    1,
  );
  assert.equal(
    responses.filter((response) => response.status === 409).length,
    7,
  );
  assert.equal((await (await fetch(`${base}/api/inscricoes`)).json()).total, 1);
});

// Sem Content-Length, o limite deve continuar valendo durante a leitura dos blocos.
test("limita corpo em streaming e mantém o servidor funcionando", async (t) => {
  const { base } = await fixture(t);
  async function* chunks() {
    yield "x".repeat(MAX_BODY);
    yield "mais";
  }
  const response = await fetch(`${base}/api/inscricoes`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: chunks(),
    duplex: "half",
  });
  assert.equal(response.status, 413);
  assert.equal((await fetch(`${base}/api/saude`)).status, 200);
});
