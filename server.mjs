/**
 * SERVIDOR DA AULA 06 — Node.js 22 ou superior, sem instalar pacotes.
 * O navegador coleta os dados; este arquivo valida e salva a inscrição.
 * Execute: node server.mjs. Os testes importam createApplication sem abrir portas fixas.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";

// Caminhos absolutos permitem iniciar o projeto a partir de qualquer pasta.
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
export const MAX_BODY = 400 * 1024;
export const MAX_FILE = 64 * 1024;
const COURSES = ["html5", "javascript", "acessibilidade"];
const INTERESTS = ["html", "css", "javascript"];
const TRACKS = ["frontend", "backend", "acessibilidade"];

// Um erro esperado carrega o status HTTP e mensagens compreensíveis para o formulário.
class HttpError extends Error {
  constructor(status, message, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

// Estes cabeçalhos evitam cache de dados pessoais e execução de conteúdo como HTML.
function headers(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  // Esta política preserva a origem do POST nativo, inclusive sem JavaScript.
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'",
  );
}

// Todas as respostas da API têm o mesmo formato e informam o tipo de conteúdo.
function json(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

// Texto do usuário é escapado antes de aparecer na página HTML do exercício de target.
function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
}

// O limite é verificado durante a leitura, mesmo sem o cabeçalho Content-Length.
async function readBody(req) {
  if (Number(req.headers["content-length"]) > MAX_BODY) {
    req.resume();
    throw new HttpError(413, "O envio ultrapassou o limite de 400 KB.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY) {
      req.resume();
      throw new HttpError(413, "O envio ultrapassou o limite de 400 KB.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// O próprio Node interpreta multipart e URL-encoded; não criamos um parser de upload.
async function readForm(req) {
  const contentType = req.headers["content-type"] || "";
  if (
    !/^(multipart\/form-data|application\/x-www-form-urlencoded)(;|$)/i.test(
      contentType,
    )
  ) {
    throw new HttpError(
      415,
      "Use multipart/form-data ou application/x-www-form-urlencoded.",
    );
  }
  const body = await readBody(req);
  try {
    return await new Request("http://localhost/api/inscricoes", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body,
    }).formData();
  } catch {
    throw new HttpError(400, "Não foi possível interpretar os dados enviados.");
  }
}

/**
 * Regras independentes do HTML: uma pessoa pode chamar a API sem usar o navegador.
 * A senha é somente um exercício de input password; não criamos contas nem a salvamos.
 */
async function validate(form) {
  const errors = {};
  if ([...form].length > 40)
    throw new HttpError(422, "Há campos demais na requisição.");
  const allowed = new Set([
    "nome",
    "email",
    "idade",
    "senha",
    "curso",
    "turno",
    "nivel",
    "interesses",
    "trilhas",
    "mensagem",
    "termos",
    "origem",
    "anexo",
  ]);
  for (const [key] of form)
    if (!allowed.has(key))
      errors.geral = "A requisição contém um campo desconhecido.";

  // Campos simples aceitam exatamente um texto, nunca um arquivo ou valores duplicados.
  const text = (name) => {
    const values = form.getAll(name);
    if (
      values.length > 1 ||
      values.some((value) => typeof value !== "string")
    ) {
      errors[name] = "Envie apenas um valor de texto para este campo.";
      return "";
    }
    return (values[0] ?? "").trim();
  };
  const record = {
    nome: text("nome"),
    email: text("email").toLowerCase(),
    idade: text("idade"),
    curso: text("curso"),
    turno: text("turno"),
    nivel: text("nivel"),
    mensagem: text("mensagem"),
    origem: text("origem"),
  };
  const senha = text("senha");
  const termos = text("termos");
  if (
    record.nome.length < 3 ||
    record.nome.length > 80 ||
    /[\u0000-\u001f\u007f]/u.test(record.nome)
  )
    errors.nome = "Informe um nome entre 3 e 80 caracteres.";
  if (
    record.email.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(record.email)
  )
    errors.email = "Informe um e-mail válido, como ana@exemplo.com.";
  if (
    !/^\d{1,3}$/.test(record.idade) ||
    Number(record.idade) < 16 ||
    Number(record.idade) > 100
  )
    errors.idade = "Informe uma idade inteira de 16 a 100 anos.";
  if (senha.length < 8 || senha.length > 64)
    errors.senha = "Use uma senha fictícia de 8 a 64 caracteres.";
  if (!COURSES.includes(record.curso))
    errors.curso = "Selecione um dos cursos oferecidos.";
  if (!["manha", "tarde", "noite"].includes(record.turno))
    errors.turno = "Selecione um turno válido.";
  if (!["iniciante", "intermediario"].includes(record.nivel))
    errors.nivel = "Selecione um nível válido.";
  if (record.mensagem.length > 500 || /\u0000/u.test(record.mensagem))
    errors.mensagem =
      "A apresentação deve ter até 500 caracteres, sem caracteres nulos.";
  if (termos !== "sim")
    errors.termos =
      "Confirme que está usando dados fictícios para este exercício.";
  if (record.origem !== "aula06")
    errors.origem = "Origem do exercício inválida. Recarregue a página.";

  // Grupos repetidos usam getAll: assim nenhuma opção marcada se perde.
  for (const [name, choices] of [
    ["interesses", INTERESTS],
    ["trilhas", TRACKS],
  ]) {
    const values = form.getAll(name);
    if (
      !values.length ||
      values.some(
        (value) => typeof value !== "string" || !choices.includes(value),
      ) ||
      new Set(values).size !== values.length
    ) {
      errors[name] = "Selecione ao menos uma opção válida, sem repetições.";
    }
    record[name] = values;
  }

  // O anexo é opcional. Aceitamos apenas texto UTF-8 até 64 KB; nada é executado.
  let attachment = null;
  const files = form.getAll("anexo");
  if (files.length > 1) errors.anexo = "Escolha apenas um arquivo.";
  const file = files[0];
  if (file && typeof file === "string")
    errors.anexo = "Selecione um arquivo .txt usando o campo de upload.";
  if (file && typeof file !== "string" && (file.name || file.size)) {
    if (!file.name.toLowerCase().endsWith(".txt") || file.size > MAX_FILE) {
      errors.anexo = "Use um arquivo .txt de até 64 KB.";
    } else {
      const buffer = Buffer.from(await file.arrayBuffer());
      try {
        const content = new TextDecoder("utf-8", { fatal: true }).decode(
          buffer,
        );
        if (content.includes("\0")) throw new Error("Texto binário");
        const name =
          file.name
            .replace(/\\/g, "/")
            .split("/")
            .pop()
            .replace(/[\u0000-\u001f\u007f]/g, "")
            .slice(-100) || "apresentacao.txt";
        attachment = { name, buffer, size: buffer.length };
      } catch {
        errors.anexo = "O arquivo precisa conter texto UTF-8 válido.";
      }
    }
  }
  if (Object.keys(errors).length)
    throw new HttpError(422, "Confira os campos indicados.", errors);
  record.idade = Number(record.idade);
  return { record, attachment };
}

/** Cria uma aplicação isolada; testes usam uma pasta temporária para não tocar nos seus dados. */
export function createApplication({
  dataDir = process.env.DATA_DIR || path.join(ROOT, "data"),
} = {}) {
  fs.mkdirSync(path.join(dataDir, "anexos"), { recursive: true });
  const database = path.join(dataDir, "inscricoes.json");
  let records = fs.existsSync(database)
    ? JSON.parse(fs.readFileSync(database, "utf8"))
    : [];
  if (!Array.isArray(records))
    throw new Error(
      "Arquivo de inscrições inválido. Preserve o arquivo e confira seu conteúdo.",
    );

  // Gravamos em um arquivo temporário e renomeamos: uma leitura nunca vê JSON incompleto.
  function save(next) {
    const temporary = path.join(dataDir, `inscricoes-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporary, JSON.stringify(next, null, 2), {
        encoding: "utf8",
        flag: "wx",
      });
      fs.renameSync(temporary, database);
      records = next;
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }

  const server = http.createServer(async (req, res) => {
    headers(res);
    try {
      const url = new URL(req.url, "http://localhost");
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`)
        throw new HttpError(
          403,
          "Esta demonstração aceita envios da própria página.",
        );

      // A verificação de saúde também identifica uma instância já aberta do laboratório.
      if (req.method === "GET" && url.pathname === "/api/saude") {
        return json(res, 200, { app: "laboratorio-aula06", status: "ok" });
      }

      // GET consulta os registros sem alterar os dados. O filtro fica na query string.
      if (req.method === "GET" && url.pathname === "/api/inscricoes") {
        const query = (url.searchParams.get("q") || "").trim();
        if (query.length > 100)
          throw new HttpError(422, "A busca aceita até 100 caracteres.");
        const found = records.filter((item) =>
          `${item.nome} ${item.email} ${item.id} ${item.protocolo}`
            .toLocaleLowerCase("pt-BR")
            .includes(query.toLocaleLowerCase("pt-BR")),
        );
        return json(res, 200, {
          ok: true,
          total: found.length,
          inscricoes: [...found].reverse(),
        });
      }

      // POST interpreta, valida e salva. Os dados de senha nunca entram no registro.
      if (req.method === "POST" && url.pathname === "/api/inscricoes") {
        const { record, attachment } = await validate(await readForm(req));
        if (
          records.some(
            (item) =>
              item.email === record.email && item.curso === record.curso,
          )
        ) {
          throw new HttpError(
            409,
            "Este e-mail já está inscrito neste curso.",
            { email: "Use outro e-mail fictício ou selecione outro curso." },
          );
        }
        if (records.length >= 1000)
          throw new HttpError(
            409,
            "O laboratório atingiu o limite de 1.000 inscrições.",
          );
        const id = randomUUID();
        const entry = {
          ...record,
          id,
          protocolo: `A06-${id.slice(0, 8).toUpperCase()}`,
          criadoEm: new Date().toISOString(),
          anexo: attachment
            ? {
                nome: attachment.name,
                tamanho: attachment.size,
                url: `/anexos/${id}`,
              }
            : null,
        };
        const destination = path.join(dataDir, "anexos", `${id}.txt`);
        try {
          if (attachment)
            fs.writeFileSync(destination, attachment.buffer, { flag: "wx" });
          save([...records, entry]);
        } catch (error) {
          if (attachment && fs.existsSync(destination))
            fs.unlinkSync(destination);
          throw error;
        }
        return json(res, 201, {
          ok: true,
          mensagem: "Inscrição registrada com sucesso.",
          inscricao: entry,
        });
      }

      // Anexos são entregues como download. A URL usa um UUID, nunca um caminho do usuário.
      const download = url.pathname.match(/^\/anexos\/([a-f0-9-]{36})$/);
      if (req.method === "GET" && download) {
        const entry = records.find((item) => item.id === download[1]);
        if (!entry?.anexo) throw new HttpError(404, "Anexo não encontrado.");
        const content = fs.readFileSync(
          path.join(dataDir, "anexos", `${entry.id}.txt`),
        );
        res.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(entry.anexo.nome)}`,
        });
        return res.end(content);
      }

      // Esta pequena página torna target/iframe observáveis sem gravar uma inscrição.
      if (req.method === "GET" && url.pathname === "/demonstrar") {
        const query = (url.searchParams.get("q") || "").slice(0, 100);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(
          `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><title>Resposta GET</title><body class="response-page"><main><p class="eyebrow">RESPOSTA DO SERVIDOR · HTTP 200</p><h1>GET recebido.</h1><p>${query ? `Você pesquisou: <strong>${escapeHtml(query)}</strong>` : "Preencha a pesquisa e envie para este quadro."}</p><p>A consulta veio na URL. Nenhuma inscrição foi alterada.</p></main></body></html>`,
        );
      }

      // Só estes arquivos públicos podem ser acessados; data/ e o código do servidor não são publicados.
      const assets = {
        "/": ["index.html", "text/html"],
        "/index.html": ["index.html", "text/html"],
        "/styles.css": ["styles.css", "text/css"],
        "/app.js": ["app.js", "text/javascript"],
      };
      if (req.method === "GET" && assets[url.pathname]) {
        const [file, type] = assets[url.pathname];
        res.writeHead(200, { "Content-Type": `${type}; charset=utf-8` });
        return res.end(fs.readFileSync(path.join(PUBLIC, file)));
      }
      if (["/api/inscricoes", "/api/saude"].includes(url.pathname)) {
        res.setHeader(
          "Allow",
          url.pathname === "/api/saude" ? "GET" : "GET, POST",
        );
        throw new HttpError(405, "Método HTTP não permitido nesta rota.");
      }
      throw new HttpError(404, "Página ou recurso não encontrado.");
    } catch (error) {
      // Erros internos não revelam caminhos ou dados recebidos; o console ajuda o desenvolvedor.
      if (!(error instanceof HttpError))
        console.error("Falha interna:", error.message);
      if (!res.headersSent)
        json(res, error.status || 500, {
          ok: false,
          mensagem: error.status
            ? error.message
            : "Não foi possível concluir a operação. Tente novamente.",
          erros: error.errors || {},
        });
      else res.end();
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return server;
}

// A execução direta abre somente uma interface local; importar o módulo não inicia o servidor.
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (Number(process.versions.node.split(".")[0]) < 22)
    throw new Error("Use Node.js 22 ou superior.");
  const port = Number(process.env.PORT || 3000);
  const address = `http://127.0.0.1:${port}`;
  const server = createApplication();
  server.on("error", async (error) => {
    if (error.code === "EADDRINUSE") {
      try {
        const response = await fetch(`${address}/api/saude`);
        if ((await response.json()).app === "laboratorio-aula06") {
          console.log(`O laboratório já está aberto em ${address}`);
          if (process.argv.includes("--open") && process.platform === "win32")
            spawn("cmd.exe", ["/c", "start", "", address], {
              windowsHide: true,
              stdio: "ignore",
            }).unref();
          return;
        }
      } catch {
        /* Uma porta ocupada por outro programa não deve ser usada silenciosamente. */
      }
    }
    console.error(
      `Não foi possível iniciar: ${error.message}. Escolha outra PORT se necessário.`,
    );
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(
      `Laboratório da Aula 06: ${address}\nCtrl+C encerra o servidor. Dados em ${process.env.DATA_DIR || path.join(ROOT, "data")}`,
    );
    if (process.argv.includes("--open") && process.platform === "win32")
      spawn("cmd.exe", ["/c", "start", "", address], {
        windowsHide: true,
        stdio: "ignore",
      }).unref();
  });
}
