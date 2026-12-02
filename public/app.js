/**
 * CLIENTE DA AULA 06 — melhora a experiência, sem substituir as regras do servidor.
 * Todos os textos recebidos são inseridos com textContent, não com HTML do usuário.
 */
const $ = (selector) => document.querySelector(selector);
const form = $("#cadastro");
const list = $("#lista");
const courseNames = {
  html5: "Formulários com HTML5",
  javascript: "JavaScript no navegador",
  acessibilidade: "Acessibilidade web",
};
let sending = false;

// Escreve uma prévia JSON legível, sem depender de bibliotecas ou serviços externos.
function showJson(selector, data) {
  $(selector).textContent = JSON.stringify(data, null, 2);
}

// Remove somente os erros e as marcações visuais; os dados digitados são preservados.
function clearErrors() {
  $("#erros-resumo").hidden = true;
  $("#erros-resumo").replaceChildren();
  document.querySelectorAll(".field-error").forEach((element) => {
    element.textContent = "";
  });
  form
    .querySelectorAll("[aria-invalid]")
    .forEach((element) => element.removeAttribute("aria-invalid"));
}

// Mensagens do servidor ficam junto ao campo e em um resumo que recebe foco.
function showErrors(payload) {
  const summary = $("#erros-resumo");
  summary.textContent =
    payload.mensagem || "Não foi possível registrar a inscrição.";
  const ul = document.createElement("ul");
  for (const [name, message] of Object.entries(payload.erros || {})) {
    const fieldError = document.getElementById(`erro-${name}`);
    if (fieldError) fieldError.textContent = message;
    form
      .querySelectorAll(`[name="${CSS.escape(name)}"]`)
      .forEach((field) => field.setAttribute("aria-invalid", "true"));
    const li = document.createElement("li");
    li.textContent = message;
    ul.append(li);
  }
  if (ul.childElementCount) summary.append(ul);
  summary.hidden = false;
  summary.focus();
}

// HTML não oferece um atributo para exigir "ao menos um checkbox do grupo"; usamos esta regra.
function updateInterests() {
  const selected = form.querySelectorAll('[name="interesses"]:checked').length;
  $("#interesse-html").setCustomValidity(
    selected ? "" : "Escolha ao menos um interesse.",
  );
}

// Contadores e metadados são auxiliares visuais; o servidor verifica tudo novamente.
function updateHelpers() {
  updateInterests();
  $("#contador").textContent =
    `${$("#mensagem").value.length} de 500 caracteres`;
  const file = $("#anexo").files[0];
  $("#arquivo-info").textContent = file
    ? `${file.name} · ${file.size} bytes`
    : "";
}
form.addEventListener("input", updateHelpers);
form.addEventListener("change", updateHelpers);

// O botão de tipo button não envia o formulário; apenas muda a exibição da senha fictícia.
$("#mostrar-senha").addEventListener("click", () => {
  const show = $("#senha").type === "password";
  $("#senha").type = show ? "text" : "password";
  $("#mostrar-senha").textContent = show ? "Ocultar" : "Mostrar";
  $("#mostrar-senha").setAttribute("aria-pressed", String(show));
});

// Preenche dados de exercício e usa um e-mail novo para permitir repetir a atividade.
$("#preencher-exemplo").addEventListener("click", () => {
  form.reset();
  form.elements.nome.value = "Ana de Exemplo";
  form.elements.email.value = `aluno.${Date.now()}@exemplo.test`;
  form.elements.idade.value = "22";
  form.elements.senha.value = "Pratica123";
  form.elements.curso.value = "html5";
  form.elements.mensagem.value =
    "Quero construir um formulário acessível para um projeto de estudo.";
  form.querySelectorAll('[name="interesses"]').forEach((field) => {
    field.checked = ["html", "css"].includes(field.value);
  });
  [...$("#trilhas").options].forEach((option) => {
    option.selected = ["frontend", "acessibilidade"].includes(option.value);
  });
  $("#termos").checked = true;
  updateHelpers();
  $("#nome").focus();
});

// A propriedade booleana noValidate reflete o atributo novalidate do formulário.
$("#pular-validacao").addEventListener("change", (event) => {
  form.noValidate = event.target.checked;
  $("#modo-validacao").textContent = form.noValidate
    ? "Navegador ignorado; o servidor continua validando."
    : "Validação do navegador ativa.";
});

// O evento reset ocorre antes de os controles voltarem ao padrão; esperamos o próximo ciclo.
form.addEventListener("reset", () => {
  setTimeout(() => {
    clearErrors();
    updateHelpers();
    $("#senha").type = "password";
    $("#mostrar-senha").textContent = "Mostrar";
    $("#mostrar-senha").setAttribute("aria-pressed", "false");
    $("#resultado").hidden = true;
    $("#estado").textContent = "Pronto";
    $("#estado").classList.remove("error-state");
    $("#requisicao").textContent = "Preencha os campos e envie a inscrição.";
    $("#resposta").textContent = "Aguardando a primeira requisição.";
  }, 0);
});

/**
 * Interceptamos o envio para mostrar a resposta na mesma tela.
 * O navegador monta o boundary do multipart: não definimos Content-Type manualmente.
 */
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (sending) return;
  updateHelpers();
  if (!form.noValidate && !form.reportValidity()) return;
  clearErrors();
  $("#resultado").hidden = true;
  const data = new FormData(form);
  const preview = {};
  for (const [key, value] of data) {
    const safe =
      key === "senha"
        ? "[não exibida nem armazenada]"
        : value instanceof File
          ? { nome: value.name || "(nenhum)", bytes: value.size }
          : value;
    if (Object.hasOwn(preview, key))
      preview[key] = Array.isArray(preview[key])
        ? [...preview[key], safe]
        : [preview[key], safe];
    else preview[key] = safe;
  }
  showJson("#requisicao", {
    metodo: form.method.toUpperCase(),
    destino: form.getAttribute("action"),
    formato: form.enctype,
    campos: preview,
  });
  sending = true;
  $("#enviar").disabled = true;
  form.setAttribute("aria-busy", "true");
  $("#estado").textContent = "Enviando";
  $("#estado").classList.remove("error-state");
  try {
    const response = await fetch(form.action, { method: "POST", body: data });
    const payload = await response.json();
    showJson("#resposta", { statusHTTP: response.status, ...payload });
    $("#estado").textContent = `HTTP ${response.status}`;
    if (!response.ok) {
      $("#estado").classList.add("error-state");
      showErrors(payload);
      return;
    }
    const entry = payload.inscricao;
    $("#resultado").textContent =
      `Inscrição confirmada! Protocolo ${entry.protocolo}. A consulta abaixo já foi atualizada.`;
    $("#resultado").hidden = false;
    // Leva a confirmação ao usuário mesmo quando o painel estava fora da área visível.
    $("#resultado").focus();
    // A senha deixa o campo após o sucesso e nunca entra nos registros armazenados.
    $("#senha").value = "";
    await loadRecords();
  } catch {
    $("#estado").textContent = "Sem conexão";
    $("#estado").classList.add("error-state");
    showJson("#resposta", {
      erro: "Não foi possível receber a resposta. Confira se o servidor continua aberto.",
    });
    showErrors({
      mensagem: "Falha de comunicação. Confira o servidor e tente novamente.",
    });
  } finally {
    sending = false;
    $("#enviar").disabled = false;
    form.removeAttribute("aria-busy");
  }
});

// Criamos elementos DOM em vez de interpolar os dados em innerHTML: nomes são apenas texto.
function recordCard(entry) {
  const article = document.createElement("article");
  article.className = "record";
  const content = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = entry.nome;
  const email = document.createElement("p");
  email.textContent = entry.email;
  const course = document.createElement("p");
  course.textContent = `${courseNames[entry.curso] || entry.curso} · ${entry.turno} · ${entry.nivel}`;
  const choices = document.createElement("p");
  choices.textContent = `Interesses: ${entry.interesses.join(", ")}. Trilhas: ${entry.trilhas.join(", ")}.`;
  content.append(name, email, course, choices);
  if (entry.mensagem) {
    const message = document.createElement("p");
    message.textContent = entry.mensagem;
    content.append(message);
  }
  if (entry.anexo) {
    const link = document.createElement("a");
    link.href = entry.anexo.url;
    link.textContent = `Baixar ${entry.anexo.nome} (${entry.anexo.tamanho} bytes)`;
    link.setAttribute("download", "");
    content.append(link);
  }
  const meta = document.createElement("div");
  meta.className = "record-meta";
  const protocol = document.createElement("strong");
  protocol.textContent = entry.protocolo;
  const date = document.createElement("p");
  date.textContent = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(entry.criadoEm));
  meta.append(protocol, date);
  article.append(content, meta);
  return article;
}

// Uma sequência impede que uma busca antiga substitua a resposta de uma busca mais recente.
let searchSequence = 0;
async function loadRecords() {
  const sequence = ++searchSequence;
  const params = new URLSearchParams();
  if ($("#q").value.trim()) params.set("q", $("#q").value.trim());
  const url = `/api/inscricoes${params.size ? `?${params}` : ""}`;
  $("#url-busca").textContent = `GET ${url}`;
  try {
    const response = await fetch(url);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.mensagem);
    if (sequence !== searchSequence) return;
    $("#total").textContent = payload.total;
    list.replaceChildren();
    if (!payload.inscricoes.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = params.size
        ? "Nenhuma inscrição corresponde à sua busca."
        : "Sua primeira inscrição aparecerá aqui. Comece pelo formulário acima.";
      list.append(empty);
    } else
      payload.inscricoes.forEach((entry) => list.append(recordCard(entry)));
  } catch {
    if (sequence !== searchSequence) return;
    list.replaceChildren();
    const error = document.createElement("p");
    error.className = "notice error";
    error.textContent =
      "Não foi possível consultar as inscrições. Verifique o servidor e clique em Atualizar.";
    list.append(error);
  }
}
$("#busca").addEventListener("submit", (event) => {
  event.preventDefault();
  loadRecords();
});
$("#atualizar").addEventListener("click", loadRecords);

// Este segundo formulário faz navegação real: target não é simulado pelo fetch do cadastro.
$("#destino").addEventListener("change", (event) => {
  $("#exemplo-target").target = event.target.value;
});

// A primeira renderização prepara a regra dos checkboxes e recupera os dados persistidos.
updateHelpers();
loadRecords();
