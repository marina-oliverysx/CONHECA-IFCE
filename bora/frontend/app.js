(() => {
  "use strict";

  const DEFAULT_API = "http://localhost:3000";
  const state = {
    api: (localStorage.getItem("ifce.apiBase") || DEFAULT_API).replace(/\/$/, ""),
    user: null,
    authMode: "login",
    authStage: "request",
    searchQuery: "",
    searchPage: 1,
    searchTotalPages: 1,
    publications: [],
    courses: [],
    pages: [],
    gallery: [],
    chatTimer: null,
    detail: null,
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = (value = "") => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const dateText = value => value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(value)) : "";
  let toastTimer;

  function toast(message, isError = false) {
    const node = $("#toast");
    node.textContent = message;
    node.style.background = isError ? "#853b32" : "#123d2c";
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 3800);
  }

  function stateMarkup(message, kind = "loading", retry = "") {
    const icon = kind === "loading" ? "…" : kind === "error" ? "!" : "✓";
    return `<div class="inline-state ${kind}" role="status"><span class="state-icon">${icon}</span><span>${esc(message)}</span>${retry ? `<button class="text-button" data-retry="${retry}">Tentar novamente</button>` : ""}</div>`;
  }

  function setBusy(button, busy, pendingText) {
    if (!button) return;
    if (busy) {
      button.dataset.idleText = button.textContent;
      button.textContent = pendingText;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
    } else {
      button.textContent = button.dataset.idleText || button.textContent;
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }

  function handleProtectedError(error) {
    if (error.status === 401) {
      state.user = null;
      updateAccountUI();
      toast("Sua sessão expirou ou foi encerrada. Entre novamente para continuar.", true);
    } else if (error.status === 403) {
      toast("Seu perfil não tem permissão para esta ação.", true);
    } else {
      toast(error.message, true);
    }
  }

  function apiUrl(path) { return `${state.api}${path.startsWith("/") ? path : `/${path}`}`; }
  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    let response;
    try {
      response = await fetch(apiUrl(path), { ...options, headers, credentials: "include" });
    } catch {
      throw new Error("Não foi possível conectar à API. Confira se o servidor está iniciado e se o endereço está correto.");
    }
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json().catch(() => ({})) : null;
    if (!response.ok) {
      const error = new Error(payload?.error || `A API respondeu com erro ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function imageUrl(value) {
    if (!value || typeof value !== "string") return "";
    try {
      const url = new URL(value, `${state.api}/`);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function navTo(page) {
    if (page === "admin" && state.user?.role !== "ADMIN") page = "admin";
    $$("[data-view]").forEach(section => section.classList.toggle("active", section.dataset.view === page));
    $$(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.page === page));
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
    window.scrollTo({ top: 0, behavior: "smooth" });
    clearInterval(state.chatTimer);
    state.chatTimer = null;
    if (page === "publications") loadPublications();
    if (page === "courses") loadCourses();
    if (page === "pages") loadPages();
    if (page === "gallery") loadGallery();
    if (page === "chat") {
      loadChat();
      state.chatTimer = setInterval(() => { if (state.user && $("#view-chat").classList.contains("active")) loadChat(); }, 15000);
    }
    if (page === "admin") loadAdmin();
  }

  function showAuth() {
    setAuthStage("request");
    $("#authDialog").showModal();
    $("#authEmail").focus();
  }

  function setAuthStage(stage) {
    state.authStage = stage;
    const registering = state.authMode === "register";
    $("#registerNameField").hidden = !registering || stage !== "request";
    $("#authName").required = registering && stage === "request";
    $("#requestAccessForm").hidden = stage !== "request";
    $("#confirmAccessForm").hidden = stage !== "confirm";
    $("#requestAnotherCode").hidden = stage !== "confirm";
    $("#authModeToggle").hidden = stage === "confirm";
    $("#authTitle").textContent = stage === "confirm" ? "Confira seu e-mail" : registering ? "Crie seu acesso" : "Entre na comunidade";
    $("#authDescription").textContent = stage === "confirm"
      ? "Digite o token de uso único enviado para seu e-mail. Ele expira em 10 minutos."
      : registering ? "Informe seu nome e e-mail. Não é necessário criar uma senha." : "Vamos enviar um código de acesso para seu e-mail.";
    $("#requestAccessButton").textContent = registering ? "Cadastrar e enviar código" : "Enviar código por e-mail";
    $("#authModeToggle").textContent = registering ? "Já tem acesso? Entrar por e-mail" : "Ainda não tem conta? Cadastre-se";
  }

  async function refreshUser() {
    try {
      const data = await api("/auth/me");
      state.user = data.user;
    } catch { state.user = null; }
    updateAccountUI();
  }

  function updateAccountUI() {
    const authenticated = Boolean(state.user);
    $("#authButton").hidden = authenticated;
    $("#logoutButton").hidden = !authenticated;
    $("#userBadge").hidden = !authenticated;
    $("#userBadge").textContent = state.user ? (window.matchMedia("(max-width: 500px)").matches ? state.user.role : `${state.user.name} · ${state.user.role}`) : "";
    $("#userBadge").title = state.user ? `${state.user.name} — perfil ${state.user.role}` : "";
    $("[data-page='chat']").textContent = authenticated ? "Comunidade" : "Chat";
    if (state.user?.role === "ADMIN") {
      let adminLink = $("#adminNavLink");
      if (!adminLink) {
        adminLink = document.createElement("button");
        adminLink.id = "adminNavLink";
        adminLink.className = "nav-link";
        adminLink.dataset.page = "admin";
        adminLink.textContent = "Admin";
        $("#mainNav").append(adminLink);
      }
    } else {
      $("#adminNavLink")?.remove();
      if ($("#view-admin").classList.contains("active")) navTo("home");
    }
    $("#chatGate").hidden = authenticated;
    $("#chatPanel").hidden = !authenticated;
    $("#adminGate").hidden = state.user?.role === "ADMIN";
    $("#adminPanel").hidden = state.user?.role !== "ADMIN";
    if (state.user && state.user.role !== "ADMIN") {
      $("#adminGateTitle").textContent = "Sua conta não tem perfil ADMIN";
      $("#adminGateMessage").textContent = `Seu perfil atual é ${state.user.role}. O painel de gestão só pode ser usado por uma conta ADMIN.`;
      $("#adminGateButton").textContent = "Acessar outra conta";
    } else {
      $("#adminGateTitle").textContent = "Acesso administrativo";
      $("#adminGateMessage").textContent = "Entre com uma conta ADMIN para gerenciar o conteúdo.";
      $("#adminGateButton").textContent = "Entrar como ADMIN";
    }
  }

  async function requestAccess(event) {
    event.preventDefault();
    const email = $("#authEmail").value.trim().toLowerCase();
    const body = state.authMode === "register" ? { name: $("#authName").value.trim(), email } : { email };
    const endpoint = state.authMode === "register" ? "/auth/register" : "/auth/request-access";
    const button = $("#requestAccessButton");
    setBusy(button, true, "Enviando…");
    try {
      const result = await api(endpoint, { method: "POST", body: JSON.stringify(body) });
      $("#authEmail").value = email;
      setAuthStage("confirm");
      toast(result?.message || "Se o e-mail estiver cadastrado, você receberá as instruções de acesso.");
    } catch (error) { toast(error.message, true); }
    finally { setBusy(button, false); }
  }

  async function confirmAccess(event) {
    event.preventDefault();
    const button = $("#confirmAccessForm button[type='submit'], #confirmAccessForm button:not([type])");
    setBusy(button, true, "Confirmando…");
    try {
      await api("/auth/confirm", { method: "POST", body: JSON.stringify({ token: $("#authToken").value.trim() }) });
      $("#authDialog").close();
      $("#authToken").value = "";
      await refreshUser();
      toast("Acesso confirmado. Boas-vindas à comunidade!");
      if (state.user?.role === "ADMIN") loadAdmin();
    } catch (error) { toast(error.message, true); }
    finally { setBusy(button, false); }
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      state.user = null;
      updateAccountUI();
      toast("Você saiu da sua conta.");
      if ($("#view-chat").classList.contains("active")) navTo("chat");
    } catch (error) {
      if (error.status === 401) {
        state.user = null;
        updateAccountUI();
        toast("Sua sessão já tinha expirado. A conta foi desconectada.");
      } else toast(error.message, true);
    }
  }

  function publicationCard(item) {
    const kind = item.status === "EVENT" ? "EVENTO" : "NOTÍCIA";
    const image = item.imagem?.file ? `<img class="card-image" src="${esc(imageUrl(item.imagem.file))}" alt="${esc(item.imagem.caption || item.title)}" loading="lazy">` : `<div class="card-image-placeholder" aria-hidden="true">✳</div>`;
    return `<article class="content-card"><button class="card-main" data-detail="publication" data-id="${item.id}">${image}<div class="content-card-body"><span class="pill">${kind}</span><h3>${esc(item.title)}</h3><p>${esc(item.summary)}</p><div class="card-meta">${esc(item.category)}${item.timepublished ? ` · ${dateText(item.timepublished)}` : ""}</div></div></button></article>`;
  }
  function courseCard(item) {
    return `<article class="content-card"><button class="card-main" data-detail="course" data-id="${item.id}"><div class="card-image-placeholder" aria-hidden="true">⌘</div><div class="content-card-body"><span class="pill">${esc(item.type)}</span><h3>${esc(item.name)}</h3><p>${esc(item.modality)} · ${Number(item.duration)} horas</p><div class="card-meta">Ver detalhes →</div></div></button></article>`;
  }
  function pageCard(item) {
    return `<article class="content-card"><button class="card-main" data-detail="page" data-slug="${esc(item.slug)}"><div class="card-image-placeholder" aria-hidden="true">⌂</div><div class="content-card-body"><span class="pill">CAMPUS</span><h3>${esc(item.title)}</h3><p>${esc(item.content.slice(0, 145))}${item.content.length > 145 ? "…" : ""}</p><div class="card-meta">/${esc(item.slug)}</div></div></button></article>`;
  }

  async function loadHome() {
    $("#homePublications").innerHTML = stateMarkup("Carregando notícias e eventos…");
    $("#homeCourses").innerHTML = stateMarkup("Carregando cursos…");
    try {
      const [pubData, courseData] = await Promise.all([api("/publications"), api("/courses")]);
      state.publications = pubData.publications || [];
      state.courses = courseData.courses || [];
      $("#homePublications").innerHTML = state.publications.slice(0, 3).map(publicationCard).join("") || `<p class="muted">Ainda não há publicações disponíveis.</p>`;
      $("#homeCourses").innerHTML = state.courses.slice(0, 3).map(courseCard).join("") || `<p class="muted">Os cursos serão exibidos aqui.</p>`;
    } catch (error) {
      $("#homePublications").innerHTML = stateMarkup(error.message, "error", "home");
      $("#homeCourses").innerHTML = stateMarkup("Não foi possível carregar os cursos.", "error", "home");
    }
  }

  async function loadPublications() {
    const status = $("#publicationFilter").value;
    $("#publicationsList").innerHTML = stateMarkup("Carregando publicações…");
    try {
      const data = await api(`/publications${status ? `?status=${encodeURIComponent(status)}` : ""}`);
      state.publications = data.publications || [];
      $("#publicationsList").innerHTML = state.publications.map(publicationCard).join("") || `<p class="muted">Nenhuma notícia ou evento encontrado.</p>`;
    } catch (error) { $("#publicationsList").innerHTML = stateMarkup(error.message, "error", "publications"); }
  }

  async function loadCourses() {
    $("#coursesList").innerHTML = stateMarkup("Carregando cursos…");
    try {
      const data = await api("/courses");
      state.courses = data.courses || [];
      $("#coursesList").innerHTML = state.courses.map(courseCard).join("") || `<p class="muted">Nenhum curso cadastrado ainda.</p>`;
    } catch (error) { $("#coursesList").innerHTML = stateMarkup(error.message, "error", "courses"); }
  }

  async function loadPages() {
    $("#pagesList").innerHTML = stateMarkup("Carregando páginas…");
    try {
      const data = await api("/institutional-pages");
      state.pages = data.pages || [];
      $("#pagesList").innerHTML = state.pages.map(pageCard).join("") || `<p class="muted">As páginas institucionais serão exibidas aqui.</p>`;
    } catch (error) { $("#pagesList").innerHTML = stateMarkup(error.message, "error", "pages"); }
  }

  async function loadGallery() {
    const category = $("#galleryFilter").value;
    $("#galleryList").innerHTML = stateMarkup("Carregando imagens…");
    try {
      const data = await api(`/gallery${category ? `?category=${encodeURIComponent(category)}` : ""}`);
      state.gallery = data.images || [];
      $("#galleryList").innerHTML = state.gallery.map(item => `<article class="gallery-tile"><img src="${esc(imageUrl(item.file))}" alt="${esc(item.caption)}" loading="lazy"><div class="gallery-caption">${esc(item.caption)}</div></article>`).join("") || `<p class="muted">Ainda não há imagens nesta categoria.</p>`;
    } catch (error) { $("#galleryList").innerHTML = stateMarkup(error.message, "error", "gallery"); }
  }

  async function openDetail(kind, id, slug) {
    const routes = { publication: `/publications/${id}`, course: `/courses/${id}`, page: `/institutional-pages/${encodeURIComponent(slug)}` };
    state.detail = { kind, id, slug };
    $("#detailContent").innerHTML = stateMarkup("Carregando detalhes…");
    $("#detailDialog").showModal();
    try {
      const data = await api(routes[kind]);
      const item = data.publication || data.course || data.page;
      let image = "";
      let label = "";
      let description = "";
      let meta = "";
      if (kind === "publication") {
        label = item.status === "EVENT" ? "EVENTO" : "NOTÍCIA";
        description = item.summary;
        meta = `${item.category}${item.timepublished ? ` · ${dateText(item.timepublished)}` : ""}`;
        if (item.imagem?.file) image = `<img src="${esc(imageUrl(item.imagem.file))}" alt="${esc(item.imagem.caption || item.title)}">`;
      } else if (kind === "course") {
        label = item.type;
        description = `${item.modality} · ${item.duration} horas de formação.`;
      } else {
        label = item.slug;
        description = item.content;
      }
      $("#detailContent").innerHTML = `${image}<span class="pill">${esc(label)}</span><h2>${esc(item.title || item.name)}</h2><p class="detail-text">${esc(description)}</p><div class="card-meta">${esc(meta)}</div>`;
    } catch (error) { $("#detailContent").innerHTML = stateMarkup(error.message, "error", "detail"); }
  }

  async function search(page = 1) {
    const query = $("#searchQuery").value.trim();
    if (query.length < 2) return;
    state.searchQuery = query;
    state.searchPage = page;
    $("#searchResultsBlock").hidden = false;
    $("#searchResults").innerHTML = stateMarkup("Buscando no portal…");
    try {
      const data = await api(`/search?q=${encodeURIComponent(query)}&page=${page}&limit=9`);
      state.searchTotalPages = Math.max(1, data.totalPages || 1);
      $("#searchTitle").textContent = `${data.total} resultado${data.total === 1 ? "" : "s"} para “${query}”`;
      $("#searchResults").innerHTML = (data.results || []).map(result => {
        const detail = result.kind === "COURSE" ? "course" : result.kind === "PAGE" ? "page" : "publication";
        const label = { COURSE: "CURSO", PAGE: "PÁGINA", NEWS: "NOTÍCIA", EVENT: "EVENTO" }[result.kind] || result.kind;
        const click = detail === "page" ? `data-detail="page" data-slug="${esc(result.path.split("/").pop())}"` : `data-detail="${detail}" data-id="${result.id}"`;
        const img = result.image?.file ? `<img class="card-image" src="${esc(imageUrl(result.image.file))}" alt="${esc(result.image.caption || result.title)}" loading="lazy">` : `<div class="card-image-placeholder" aria-hidden="true">⌕</div>`;
        return `<article class="content-card"><button class="card-main" ${click}>${img}<div class="content-card-body"><span class="pill">${label}</span><h3>${esc(result.title)}</h3><p>${esc(result.description)}</p><div class="card-meta">Abrir conteúdo →</div></div></button></article>`;
      }).join("") || `<p class="muted">Não encontramos conteúdo para essa busca.</p>`;
      $("#searchResultsBlock").hidden = false;
      $("#searchPageLabel").textContent = `Página ${data.page} de ${state.searchTotalPages}`;
      $("#searchPrev").disabled = page <= 1;
      $("#searchNext").disabled = page >= state.searchTotalPages;
      $("#searchResultsBlock").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) { $("#searchResults").innerHTML = stateMarkup(error.message, "error", "search"); }
  }

  async function loadChat() {
    if (!state.user) { $("#chatGate").hidden = false; $("#chatPanel").hidden = true; return; }
    $("#chatGate").hidden = true;
    $("#chatPanel").hidden = false;
    if (!$("#chatMessages").dataset.loaded) $("#chatMessages").innerHTML = stateMarkup("Carregando conversa…");
    try {
      const data = await api("/chat/messages?limit=50");
      $("#chatMessages").dataset.loaded = "true";
      $("#chatMessages").innerHTML = (data.messages || []).map(message => {
        const mine = message.autor?.id === state.user.id;
        const canRemove = message.status !== "REMOVED" && (mine || state.user.role === "ADMIN");
        return `<article class="message ${mine ? "mine" : ""}"><div class="message-head"><strong>${esc(message.autor?.name || "Pessoa da comunidade")}</strong><span>${esc(message.autor?.role || "")}</span><time>${dateText(message.createdAt)}</time></div><p>${esc(message.content)}</p>${canRemove ? `<button class="message-remove" data-action="remove-message" data-id="${message.id}">Remover mensagem</button>` : ""}</article>`;
      }).join("") || `<p class="muted">A conversa começa com você. Mande um oi!</p>`;
    } catch (error) {
      if (error.status === 401) {
        state.user = null;
        delete $("#chatMessages").dataset.loaded;
        updateAccountUI();
        toast("Sua sessão expirou ou foi encerrada. Entre novamente para usar o chat.", true);
      } else {
        $("#chatMessages").innerHTML = stateMarkup(error.message, "error", "chat");
      }
    }
  }

  async function loadAdmin() {
    if (state.user?.role !== "ADMIN") { updateAccountUI(); return; }
    $("#adminPublicationList").innerHTML = stateMarkup("Carregando publicações…");
    $("#adminCourseList").innerHTML = stateMarkup("Carregando cursos…");
    $("#adminPageList").innerHTML = stateMarkup("Carregando páginas…");
    $("#adminGalleryList").innerHTML = stateMarkup("Carregando imagens…");
    try {
      const [pub, courses, pages, images] = await Promise.all([api("/admin/publications"), api("/courses"), api("/institutional-pages"), api("/gallery")]);
      state.publications = pub.publications || [];
      state.courses = courses.courses || [];
      state.pages = pages.pages || [];
      state.gallery = images.images || [];
      renderAdminLists();
    } catch (error) {
      if (error.status === 401) {
        state.user = null;
        updateAccountUI();
        toast("Sua sessão expirou. Entre novamente para continuar.", true);
      } else if (error.status === 403) {
        $("#adminGate").hidden = false;
        $("#adminPanel").hidden = true;
        toast("Seu perfil não tem permissão para abrir o painel ADMIN.", true);
      } else {
        const message = stateMarkup(error.message, "error", "admin");
        ["#adminPublicationList", "#adminCourseList", "#adminPageList", "#adminGalleryList"].forEach(selector => $(selector).innerHTML = message);
      }
    }
  }

  function renderAdminLists() {
    $("#adminPublicationList").innerHTML = state.publications.map(item => `<div class="admin-row"><div class="admin-row-info"><strong>${esc(item.title)}</strong><small>${item.status === "EVENT" ? "Evento" : "Notícia"} · ${item.type === "PUBLISHED" ? "Publicado" : "Rascunho"}</small></div><div class="admin-row-actions"><button class="small-action" data-action="edit-publication" data-id="${item.id}">Editar</button><button class="small-action" data-action="toggle-publication" data-id="${item.id}" data-published="${item.type !== "PUBLISHED"}">${item.type === "PUBLISHED" ? "Despublicar" : "Publicar"}</button><button class="small-action danger" data-action="delete-publication" data-id="${item.id}">Excluir</button></div></div>`).join("") || `<p class="muted">Nenhum conteúdo cadastrado.</p>`;
    $("#adminCourseList").innerHTML = state.courses.map(item => `<div class="admin-row"><div class="admin-row-info"><strong>${esc(item.name)}</strong><small>${esc(item.type)} · ${esc(item.modality)}</small></div><div class="admin-row-actions"><button class="small-action" data-action="edit-course" data-id="${item.id}">Editar</button><button class="small-action danger" data-action="delete-course" data-id="${item.id}">Excluir</button></div></div>`).join("") || `<p class="muted">Nenhum curso cadastrado.</p>`;
    $("#adminPageList").innerHTML = state.pages.map(item => `<div class="admin-row"><div class="admin-row-info"><strong>${esc(item.title)}</strong><small>/${esc(item.slug)}</small></div><div class="admin-row-actions"><button class="small-action" data-action="edit-page" data-id="${item.id}">Editar</button><button class="small-action danger" data-action="delete-page" data-id="${item.id}">Excluir</button></div></div>`).join("") || `<p class="muted">Nenhuma página cadastrada.</p>`;
    $("#adminGalleryList").innerHTML = state.gallery.map(item => `<div class="admin-row"><div class="admin-row-info"><strong>${esc(item.caption)}</strong><small>${esc(item.category)}</small></div><div class="admin-row-actions"><button class="small-action" data-action="edit-image" data-id="${item.id}">Legenda</button><button class="small-action danger" data-action="delete-image" data-id="${item.id}">Excluir</button></div></div>`).join("") || `<p class="muted">Nenhuma imagem cadastrada.</p>`;
    $("#publicationImage").innerHTML = `<option value="">Sem imagem</option>` + state.gallery.map(item => `<option value="${item.id}">${esc(item.caption)} · ${esc(item.category)}</option>`).join("");
  }

  function resetForm(id, titleId, title, formId) {
    $(formId).reset();
    $(id).value = "";
    $(titleId).textContent = title;
  }
  function fillPublication(item) {
    $("#publicationId").value = item.id;
    $("#publicationTitle").value = item.title;
    $("#publicationSummary").value = item.summary;
    $("#publicationCategory").value = item.category;
    $("#publicationStatus").value = item.status;
    $("#publicationImage").value = item.imagemId || "";
    $("#publicationFormTitle").textContent = `Editar publicação #${item.id}`;
    $("#view-admin").scrollIntoView({ behavior: "smooth" });
  }

  async function submitPublication(event) {
    event.preventDefault();
    const submitButton = $("#publicationForm button[type='submit'], #publicationForm button:not([type])");
    setBusy(submitButton, true, "Salvando…");
    const id = $("#publicationId").value;
    const body = { title: $("#publicationTitle").value.trim(), summary: $("#publicationSummary").value.trim(), category: $("#publicationCategory").value.trim(), status: $("#publicationStatus").value };
    if ($("#publicationImage").value) body.imagemId = Number($("#publicationImage").value);
    else if (id) body.imagemId = null;
    try {
      await api(id ? `/admin/publications/${id}` : "/admin/publications", { method: id ? "PATCH" : "POST", body: JSON.stringify(body) });
      toast(id ? "Publicação atualizada." : "Rascunho criado.");
      resetForm("#publicationId", "#publicationFormTitle", "Criar rascunho", "#publicationForm");
      await loadAdmin();
      loadPublications();
      loadHome();
    } catch (error) { handleProtectedError(error); }
    finally { setBusy(submitButton, false); }
  }

  async function submitCourse(event) {
    event.preventDefault();
    const submitButton = $("#courseForm button[type='submit'], #courseForm button:not([type])");
    setBusy(submitButton, true, "Salvando…");
    const id = $("#courseId").value;
    const body = { name: $("#courseName").value.trim(), type: $("#courseType").value.trim(), modality: $("#courseModality").value.trim(), duration: Number($("#courseDuration").value) };
    try {
      await api(id ? `/admin/courses/${id}` : "/admin/courses", { method: id ? "PATCH" : "POST", body: JSON.stringify(body) });
      toast(id ? "Curso atualizado." : "Curso cadastrado.");
      resetForm("#courseId", "#courseFormTitle", "Cadastrar curso", "#courseForm");
      await loadAdmin(); loadCourses(); loadHome();
    } catch (error) { handleProtectedError(error); }
    finally { setBusy(submitButton, false); }
  }

  async function submitPage(event) {
    event.preventDefault();
    const submitButton = $("#pageForm button[type='submit'], #pageForm button:not([type])");
    setBusy(submitButton, true, "Salvando…");
    const id = $("#pageId").value;
    const body = { title: $("#pageTitle").value.trim(), slug: $("#pageSlug").value.trim(), content: $("#pageContent").value.trim() };
    try {
      await api(id ? `/admin/institutional-pages/${id}` : "/admin/institutional-pages", { method: id ? "PATCH" : "POST", body: JSON.stringify(body) });
      toast(id ? "Página atualizada." : "Página cadastrada.");
      resetForm("#pageId", "#pageFormTitle", "Criar página", "#pageForm");
      await loadAdmin(); loadPages();
    } catch (error) { handleProtectedError(error); }
    finally { setBusy(submitButton, false); }
  }

  async function submitGallery(event) {
    event.preventDefault();
    const submitButton = $("#galleryForm button[type='submit'], #galleryForm button:not([type])");
    const file = $("#galleryFile").files[0];
    if (!file) return toast("Escolha um arquivo de imagem.", true);
    if (file.size > 5 * 1024 * 1024) return toast("A imagem deve ter no máximo 5 MiB.", true);
    const body = new FormData();
    body.append("image", file);
    body.append("caption", $("#galleryCaption").value.trim());
    body.append("category", $("#galleryCategory").value);
    setBusy(submitButton, true, "Enviando imagem…");
    try {
      await api("/admin/gallery", { method: "POST", body });
      $("#galleryForm").reset();
      toast("Imagem enviada para a galeria.");
      await loadAdmin(); loadGallery();
    } catch (error) { handleProtectedError(error); }
    finally { setBusy(submitButton, false); }
  }

  async function adminAction(button) {
    const { action, id } = button.dataset;
    if (["delete-publication", "delete-course", "delete-page", "delete-image"].includes(action) && !confirm("Quer mesmo excluir este item?")) return;
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Aguarde…";
    try {
      if (action === "edit-publication") {
        const item = state.publications.find(record => record.id === Number(id));
        if (item) fillPublication(item);
      } else if (action === "toggle-publication") {
        await api(`/admin/publications/${id}/publish`, { method: "PATCH", body: JSON.stringify({ published: button.dataset.published === "true" }) });
        toast(button.dataset.published === "true" ? "Publicação publicada." : "Publicação despublicada.");
        await loadAdmin(); loadPublications(); loadHome();
      } else if (action === "delete-publication") {
        await api(`/admin/publications/${id}`, { method: "DELETE" }); toast("Publicação removida."); await loadAdmin(); loadPublications(); loadHome();
      } else if (action === "edit-course") {
        const item = state.courses.find(record => record.id === Number(id)); if (!item) return;
        $("#courseId").value = item.id; $("#courseName").value = item.name; $("#courseType").value = item.type; $("#courseModality").value = item.modality; $("#courseDuration").value = item.duration; $("#courseFormTitle").textContent = `Editar curso #${item.id}`;
      } else if (action === "delete-course") {
        await api(`/admin/courses/${id}`, { method: "DELETE" }); toast("Curso removido."); await loadAdmin(); loadCourses(); loadHome();
      } else if (action === "edit-page") {
        const item = state.pages.find(record => record.id === Number(id)); if (!item) return;
        $("#pageId").value = item.id; $("#pageTitle").value = item.title; $("#pageSlug").value = item.slug; $("#pageContent").value = item.content; $("#pageFormTitle").textContent = `Editar página #${item.id}`;
      } else if (action === "delete-page") {
        await api(`/admin/institutional-pages/${id}`, { method: "DELETE" }); toast("Página removida."); await loadAdmin(); loadPages();
      } else if (action === "edit-image") {
        const item = state.gallery.find(record => record.id === Number(id)); if (!item) return;
        const caption = prompt("Nova legenda:", item.caption); if (caption === null) return;
        await api(`/admin/gallery/${id}`, { method: "PATCH", body: JSON.stringify({ caption }) }); toast("Legenda atualizada."); await loadAdmin(); loadGallery();
      } else if (action === "delete-image") {
        await api(`/admin/gallery/${id}`, { method: "DELETE" }); toast("Imagem removida."); await loadAdmin(); loadGallery();
      } else if (action === "remove-message") {
        await api(`/chat/messages/${id}`, { method: "DELETE" }); toast("Mensagem removida."); await loadChat();
      }
    } catch (error) { handleProtectedError(error); }
    finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  }

  function bindEvents() {
    document.addEventListener("click", event => {
      const close = event.target.closest("[data-close-dialog]");
      if (close) close.closest("dialog").close();
      const auth = event.target.closest("[data-open-auth]");
      if (auth) showAuth();
      const page = event.target.closest("[data-page]");
      if (page) { event.preventDefault(); navTo(page.dataset.page); }
      const detail = event.target.closest("[data-detail]");
      if (detail) openDetail(detail.dataset.detail, detail.dataset.id, detail.dataset.slug);
      const action = event.target.closest("[data-action]");
      if (action) adminAction(action);
      const retry = event.target.closest("[data-retry]");
      if (retry) {
        const retries = { home: loadHome, publications: loadPublications, courses: loadCourses, pages: loadPages, gallery: loadGallery, chat: loadChat, admin: loadAdmin, search: () => search(state.searchPage), detail: () => openDetail(state.detail?.kind, state.detail?.id, state.detail?.slug) };
        retries[retry.dataset.retry]?.();
      }
    });
    $("#menuToggle").addEventListener("click", () => {
      const opened = $("#mainNav").classList.toggle("open");
      $("#menuToggle").setAttribute("aria-expanded", String(opened));
    });
    $("#authButton").addEventListener("click", showAuth);
    $("#logoutButton").addEventListener("click", logout);
    $("#requestAccessForm").addEventListener("submit", requestAccess);
    $("#confirmAccessForm").addEventListener("submit", confirmAccess);
    $("#authModeToggle").addEventListener("click", () => { state.authMode = state.authMode === "register" ? "login" : "register"; setAuthStage("request"); });
    $("#requestAnotherCode").addEventListener("click", () => setAuthStage("request"));
    $("#searchForm").addEventListener("submit", event => { event.preventDefault(); search(1); });
    $("#searchPrev").addEventListener("click", () => search(state.searchPage - 1));
    $("#searchNext").addEventListener("click", () => search(state.searchPage + 1));
    $("#clearSearch").addEventListener("click", () => { $("#searchResultsBlock").hidden = true; $("#searchQuery").value = ""; });
    $("#publicationFilter").addEventListener("change", loadPublications);
    $("#galleryFilter").addEventListener("change", loadGallery);
    $("#chatForm").addEventListener("submit", async event => {
      event.preventDefault();
      const content = $("#chatContent").value.trim();
      if (!content) return;
      const submitButton = $("#chatForm button[type='submit'], #chatForm button:not([type])");
      setBusy(submitButton, true, "Enviando…");
      try { await api("/chat/messages", { method: "POST", body: JSON.stringify({ content }) }); $("#chatContent").value = ""; toast("Mensagem enviada."); await loadChat(); }
      catch (error) { handleProtectedError(error); }
      finally { setBusy(submitButton, false); }
    });
    $("#refreshChat").addEventListener("click", loadChat);
    $("#publicationForm").addEventListener("submit", submitPublication);
    $("#courseForm").addEventListener("submit", submitCourse);
    $("#pageForm").addEventListener("submit", submitPage);
    $("#galleryForm").addEventListener("submit", submitGallery);
    $("#resetPublication").addEventListener("click", () => resetForm("#publicationId", "#publicationFormTitle", "Criar rascunho", "#publicationForm"));
    $("#resetCourse").addEventListener("click", () => resetForm("#courseId", "#courseFormTitle", "Cadastrar curso", "#courseForm"));
    $("#resetPage").addEventListener("click", () => resetForm("#pageId", "#pageFormTitle", "Criar página", "#pageForm"));
    $$("[data-admin-tab]").forEach(button => button.addEventListener("click", () => {
      $$("[data-admin-tab]").forEach(tab => tab.classList.toggle("active", tab === button));
      $$("[data-admin-pane]").forEach(pane => pane.classList.toggle("active", pane.dataset.adminPane === button.dataset.adminTab));
    }));
    $("#apiBaseInput").value = state.api;
    $("#apiForm").addEventListener("submit", async event => {
      event.preventDefault();
      try {
        const url = new URL($("#apiBaseInput").value.trim());
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("Use um endereço HTTP ou HTTPS válido.");
        state.api = url.origin.replace(/\/$/, "");
        localStorage.setItem("ifce.apiBase", state.api);
        $("#apiStatus").textContent = "Testando conexão…";
        await api("/health");
        $("#apiStatus").textContent = "API conectada";
        toast("Endereço salvo e API respondeu.");
        await refreshUser(); loadHome();
      } catch (error) { $("#apiStatus").textContent = error.message; toast(error.message, true); }
    });
    $("#authToken").addEventListener("input", event => { event.target.value = event.target.value.replace(/\s/g, ""); });
    window.addEventListener("focus", async () => {
      const wasAuthenticated = Boolean(state.user);
      await refreshUser();
      if (wasAuthenticated && !state.user) toast("Sua sessão expirou ou foi encerrada.", true);
    });
    window.addEventListener("resize", () => {
      if (state.user) $("#userBadge").textContent = window.matchMedia("(max-width: 500px)").matches ? state.user.role : `${state.user.name} · ${state.user.role}`;
    });
    document.addEventListener("keydown", event => { if (event.key === "Escape") $$("dialog[open]").forEach(dialog => dialog.close()); });
  }

  async function init() {
    bindEvents();
    const queryToken = new URLSearchParams(location.search).get("token");
    if (queryToken) {
      state.authStage = "confirm";
      $("#authToken").value = queryToken;
      $("#requestAccessForm").hidden = true;
      $("#confirmAccessForm").hidden = false;
      $("#authModeToggle").hidden = true;
      $("#authTitle").textContent = "Confirme seu acesso";
      $("#authDescription").textContent = "Confirme para iniciar sua sessão.";
      $("#authDialog").showModal();
      history.replaceState({}, "", location.pathname);
    }
    await refreshUser();
    await loadHome();
    try { await api("/health"); $("#apiStatus").textContent = "API conectada"; }
    catch (error) { $("#apiStatus").textContent = error.message; }
  }

  init();
})();
