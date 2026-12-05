import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, before, test } from "node:test";

process.env.NODE_ENV = "test";
process.env.STORAGE_PROVIDER = "local";

const [{ default: app }, { prisma }, { takeTestLoginEmail }, { deleteStoredImage }] = await Promise.all([
  import("../src/app.ts"),
  import("../src/lib/prisma.ts"),
  import("../src/lib/email.ts"),
  import("../src/lib/storage.ts"),
]);

const runTag = `s12-${Date.now()}-${randomBytes(3).toString("hex")}`;
const createdUserIds = [];
const createdCourseIds = [];
const createdPageIds = [];
const createdPublicationIds = [];
const createdImageIds = [];
let server;
let baseUrl;

function uniqueEmail(label) { return `${runTag}-${label}@example.invalid`; }
function tokenHash(token) { return createHash("sha256").update(token).digest("hex"); }

async function jsonRequest(path, { token, method = "GET", body, headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (token) requestHeaders.set("Cookie", `session=${token}`);
  let requestBody = body;
  if (body !== undefined && !(body instanceof FormData) && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${path}`, { method, headers: requestHeaders, body: requestBody });
  const payload = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : undefined;
  return { response, payload };
}

async function createUser(role = "VISITOR", label = role.toLowerCase()) {
  const user = await prisma.user.create({
    data: { name: `${runTag} ${label}`, email: uniqueEmail(label), role },
    select: { id: true, name: true, email: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

async function createSession(user, expiresAt = new Date(Date.now() + 60 * 60_000)) {
  const token = randomBytes(32).toString("base64url");
  await prisma.userSession.create({
    data: { userId: user.id, tokenHash: tokenHash(token), expiresAt },
  });
  return token;
}

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  const testUsers = await prisma.user.findMany({ where: { email: { startsWith: `${runTag}-` } }, select: { id: true } }).catch(() => []);
  const allUserIds = [...new Set([...createdUserIds, ...testUsers.map(user => user.id)])];
  if (allUserIds.length) await prisma.chatMensagen.deleteMany({ where: { autorID: { in: allUserIds } } }).catch(() => {});

  const testPublications = await prisma.publication.findMany({
    where: { OR: [{ title: { contains: runTag } }, { summary: { contains: runTag } }, { category: { contains: runTag } }] },
    select: { id: true },
  }).catch(() => []);
  const allPublicationIds = [...new Set([...createdPublicationIds, ...testPublications.map(item => item.id)])];
  if (allPublicationIds.length) await prisma.publication.deleteMany({ where: { id: { in: allPublicationIds } } }).catch(() => {});

  const testPages = await prisma.paginaInstitucional.findMany({ where: { slug: { startsWith: runTag } }, select: { id: true } }).catch(() => []);
  const allPageIds = [...new Set([...createdPageIds, ...testPages.map(item => item.id)])];
  if (allPageIds.length) await prisma.paginaInstitucional.deleteMany({ where: { id: { in: allPageIds } } }).catch(() => {});

  const testCourses = await prisma.curso.findMany({ where: { name: { startsWith: runTag } }, select: { id: true } }).catch(() => []);
  const allCourseIds = [...new Set([...createdCourseIds, ...testCourses.map(item => item.id)])];
  if (allCourseIds.length) await prisma.curso.deleteMany({ where: { id: { in: allCourseIds } } }).catch(() => {});

  const testImages = await prisma.imagemGaleria.findMany({ where: { caption: { contains: runTag } }, select: { id: true, file: true } }).catch(() => []);
  const allImageIds = [...new Set([...createdImageIds, ...testImages.map(item => item.id)])];
  const images = allImageIds.length
    ? await prisma.imagemGaleria.findMany({ where: { id: { in: allImageIds } }, select: { file: true } }).catch(() => [])
    : [];
  if (allImageIds.length) await prisma.imagemGaleria.deleteMany({ where: { id: { in: allImageIds } } }).catch(() => {});
  await Promise.all(images.map(image => deleteStoredImage(image.file).catch(() => {})));

  if (allUserIds.length) await prisma.user.deleteMany({ where: { id: { in: allUserIds } } }).catch(() => {});
  if (server) await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

test("registration issues a hidden one-time token; expiration, reuse, logout and revocation are enforced", async () => {
  const email = uniqueEmail("registration");
  const { response, payload } = await jsonRequest("/auth/register", {
    method: "POST",
    body: { name: `${runTag} visitor`, email },
  });
  assert.equal(response.status, 202);
  assert.ok(payload.message);
  assert.equal(JSON.stringify(payload).includes("token"), false, "response must not expose a token");

  const user = await prisma.user.findUnique({ where: { email } });
  assert.ok(user);
  createdUserIds.push(user.id);
  assert.equal(user.role, "VISITOR");

  const emailMessage = takeTestLoginEmail();
  assert.equal(emailMessage?.to, email);
  assert.ok(emailMessage?.token);
  const storedToken = await prisma.emailLoginToken.findUnique({ where: { tokenHash: tokenHash(emailMessage.token) } });
  assert.ok(storedToken);
  assert.notEqual(storedToken.tokenHash, emailMessage.token);

  const confirmed = await jsonRequest("/auth/confirm", { method: "POST", body: { token: emailMessage.token } });
  assert.equal(confirmed.response.status, 200);
  const cookie = confirmed.response.headers.get("set-cookie");
  assert.match(cookie || "", /^session=[^;]+; HttpOnly/);
  const sessionToken = cookie.split(";")[0].slice("session=".length);
  const me = await jsonRequest("/auth/me", { token: sessionToken });
  assert.equal(me.response.status, 200);
  assert.equal(me.payload.user.role, "VISITOR");

  const replay = await jsonRequest("/auth/confirm", { method: "POST", body: { token: emailMessage.token } });
  assert.equal(replay.response.status, 401, "a token must be single use");

  const logout = await jsonRequest("/auth/logout", { method: "POST", token: sessionToken });
  assert.equal(logout.response.status, 200);
  const afterLogout = await jsonRequest("/auth/me", { token: sessionToken });
  assert.equal(afterLogout.response.status, 401, "logout must revoke the session");

  const expiredRawToken = randomBytes(32).toString("base64url");
  await prisma.emailLoginToken.create({
    data: { userId: user.id, tokenHash: tokenHash(expiredRawToken), expiresAt: new Date(Date.now() - 1000) },
  });
  const expired = await jsonRequest("/auth/confirm", { method: "POST", body: { token: expiredRawToken } });
  assert.equal(expired.response.status, 401, "expired tokens must be rejected");

  const expiredSessionToken = await createSession(user, new Date(Date.now() - 1000));
  const expiredSession = await jsonRequest("/auth/me", { token: expiredSessionToken });
  assert.equal(expiredSession.response.status, 401, "expired sessions must be rejected");
});

test("ADMIN, MEMBER and VISITOR sessions receive the correct route permissions", async () => {
  const cases = [
    { role: "ADMIN", admin: 200, visitor: 403, member: 200, adminArea: 200 },
    { role: "MEMBER", admin: 403, visitor: 403, member: 200, adminArea: 403 },
    { role: "VISITOR", admin: 403, visitor: 200, member: 403, adminArea: 403 },
  ];

  const unauthenticated = await jsonRequest("/admin/publications");
  assert.equal(unauthenticated.response.status, 401);

  for (const expected of cases) {
    const user = await createUser(expected.role, `role-${expected.role.toLowerCase()}`);
    const token = await createSession(user);
    const [me, admin, visitor, member, adminArea, chat] = await Promise.all([
      jsonRequest("/auth/me", { token }),
      jsonRequest("/admin/publications", { token }),
      jsonRequest("/visitor/area", { token }),
      jsonRequest("/member/area", { token }),
      jsonRequest("/admin/area", { token }),
      jsonRequest("/chat/messages?limit=1", { token }),
    ]);
    assert.equal(me.response.status, 200);
    assert.equal(me.payload.user.role, expected.role);
    assert.equal(admin.response.status, expected.admin);
    assert.equal(visitor.response.status, expected.visitor);
    assert.equal(member.response.status, expected.member);
    assert.equal(adminArea.response.status, expected.adminArea);
    assert.equal(chat.response.status, 200);
  }
});

test("publication drafts stay private through publish, unpublish and deletion", async () => {
  const admin = await createUser("ADMIN", "publication-admin");
  const token = await createSession(admin);
  const title = `${runTag} lifecycle item`;
  const created = await jsonRequest("/admin/publications", {
    method: "POST",
    token,
    body: { title, summary: `${runTag} summary`, category: `${runTag} category`, status: "NEWS" },
  });
  assert.equal(created.response.status, 201);
  const publication = created.payload.publication;
  createdPublicationIds.push(publication.id);
  assert.equal(publication.type, "DRAFT");

  const publicDrafts = await jsonRequest("/publications");
  assert.ok(!publicDrafts.payload.publications.some(item => item.id === publication.id));
  const adminDrafts = await jsonRequest("/admin/publications", { token });
  assert.equal(adminDrafts.payload.publications.find(item => item.id === publication.id)?.type, "DRAFT");

  const publish = await jsonRequest(`/admin/publications/${publication.id}/publish`, { method: "PATCH", token, body: { published: true } });
  assert.equal(publish.response.status, 200);
  const published = await jsonRequest("/publications?status=NEWS");
  assert.ok(published.payload.publications.some(item => item.id === publication.id));

  const unpublish = await jsonRequest(`/admin/publications/${publication.id}/publish`, { method: "PATCH", token, body: { published: false } });
  assert.equal(unpublish.response.status, 200);
  const hiddenAgain = await jsonRequest("/publications");
  assert.ok(!hiddenAgain.payload.publications.some(item => item.id === publication.id));

  const deleted = await jsonRequest(`/admin/publications/${publication.id}`, { method: "DELETE", token });
  assert.equal(deleted.response.status, 204);
  const absent = await jsonRequest("/admin/publications", { token });
  assert.ok(!absent.payload.publications.some(item => item.id === publication.id));
});

test("gallery accepts a valid image and rejects invalid format and files over 5 MiB", async () => {
  const admin = await createUser("ADMIN", "gallery-admin");
  const token = await createSession(admin);
  const validForm = new FormData();
  validForm.append("image", new Blob([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "tiny.png");
  validForm.append("caption", `${runTag} image`);
  validForm.append("category", "OTHER");
  const uploaded = await jsonRequest("/admin/gallery", { method: "POST", token, body: validForm });
  assert.equal(uploaded.response.status, 201);
  const image = uploaded.payload.image;
  createdImageIds.push(image.id);

  const publicFile = await fetch(new URL(image.file, baseUrl));
  assert.equal(publicFile.status, 200, "uploaded file should be publicly readable");

  const invalidForm = new FormData();
  invalidForm.append("image", new Blob(["not an image"], { type: "text/plain" }), "bad.txt");
  invalidForm.append("caption", `${runTag} invalid`);
  invalidForm.append("category", "OTHER");
  const invalid = await jsonRequest("/admin/gallery", { method: "POST", token, body: invalidForm });
  assert.equal(invalid.response.status, 400);

  const forgedForm = new FormData();
  forgedForm.append("image", new Blob(["invalid signature"], { type: "image/png" }), "forged.png");
  forgedForm.append("caption", `${runTag} forged`);
  forgedForm.append("category", "OTHER");
  const forged = await jsonRequest("/admin/gallery", { method: "POST", token, body: forgedForm });
  assert.equal(forged.response.status, 400, "declared MIME type cannot replace binary signature validation");

  const oversizedForm = new FormData();
  oversizedForm.append("image", new Blob([Buffer.alloc(5 * 1024 * 1024 + 1)], { type: "image/png" }), "large.png");
  oversizedForm.append("caption", `${runTag} oversized`);
  oversizedForm.append("category", "OTHER");
  const oversized = await jsonRequest("/admin/gallery", { method: "POST", token, body: oversizedForm });
  assert.equal(oversized.response.status, 413);

  const removed = await jsonRequest(`/admin/gallery/${image.id}`, { method: "DELETE", token });
  assert.equal(removed.response.status, 204);
  const missingFile = await fetch(new URL(image.file, baseUrl));
  assert.equal(missingFile.status, 404);
});

test("chat allows author removal and ADMIN moderation, but not removal by another member", async () => {
  const visitor = await createUser("VISITOR", "chat-author");
  const member = await createUser("MEMBER", "chat-member");
  const admin = await createUser("ADMIN", "chat-admin");
  const visitorToken = await createSession(visitor);
  const memberToken = await createSession(member);
  const adminToken = await createSession(admin);

  const ownMessage = await jsonRequest("/chat/messages", { method: "POST", token: visitorToken, body: { content: `${runTag} own message` } });
  assert.equal(ownMessage.response.status, 201);
  const removedByAuthor = await jsonRequest(`/chat/messages/${ownMessage.payload.message.id}`, { method: "DELETE", token: visitorToken });
  assert.equal(removedByAuthor.response.status, 200);

  const moderatedMessage = await jsonRequest("/chat/messages", { method: "POST", token: visitorToken, body: { content: `${runTag} moderation target` } });
  assert.equal(moderatedMessage.response.status, 201);
  const denied = await jsonRequest(`/chat/messages/${moderatedMessage.payload.message.id}`, { method: "DELETE", token: memberToken });
  assert.equal(denied.response.status, 404);
  const removedByAdmin = await jsonRequest(`/chat/messages/${moderatedMessage.payload.message.id}`, { method: "DELETE", token: adminToken });
  assert.equal(removedByAdmin.response.status, 200);
  const list = await jsonRequest("/chat/messages?limit=100", { token: visitorToken });
  const removed = list.payload.messages.find(message => message.id === moderatedMessage.payload.message.id);
  assert.equal(removed.content, "[Mensagem removida]");
});

test("search filters, paginates, and excludes drafts", async () => {
  const admin = await createUser("ADMIN", "search-admin");
  const token = await createSession(admin);
  for (let index = 1; index <= 3; index += 1) {
    const result = await jsonRequest("/admin/courses", {
      method: "POST",
      token,
      body: { name: `${runTag} course ${index}`, type: "Test", modality: "Online", duration: 10 + index },
    });
    assert.equal(result.response.status, 201);
    createdCourseIds.push(result.payload.course.id);
  }

  const firstPage = await jsonRequest(`/search?q=${runTag}&kind=COURSE&page=1&limit=2`);
  assert.equal(firstPage.response.status, 200);
  assert.equal(firstPage.payload.total, 3);
  assert.equal(firstPage.payload.totalPages, 2);
  assert.equal(firstPage.payload.results.length, 2);
  assert.ok(firstPage.payload.results.every(result => result.kind === "COURSE"));
  const secondPage = await jsonRequest(`/search?q=${runTag}&kind=COURSE&page=2&limit=2`);
  assert.equal(secondPage.payload.results.length, 1);
  assert.equal((await jsonRequest(`/search?q=${runTag}&kind=COURSE&limit=0`)).response.status, 400);

  const draft = await jsonRequest("/admin/publications", {
    method: "POST",
    token,
    body: { title: `private-${runTag}`, summary: "Draft search check", category: "Test", status: "NEWS" },
  });
  assert.equal(draft.response.status, 201);
  createdPublicationIds.push(draft.payload.publication.id);
  const hiddenDraftSearch = await jsonRequest(`/search?q=private-${runTag}&kind=NEWS`);
  assert.equal(hiddenDraftSearch.response.status, 200);
  assert.equal(hiddenDraftSearch.payload.total, 0);

  const event = await jsonRequest("/admin/publications", {
    method: "POST",
    token,
    body: { title: `${runTag} public event`, summary: "Search filter check", category: `cat-${runTag}`, status: "EVENT" },
  });
  assert.equal(event.response.status, 201);
  createdPublicationIds.push(event.payload.publication.id);
  await jsonRequest(`/admin/publications/${event.payload.publication.id}/publish`, { method: "PATCH", token, body: { published: true } });
  const filteredEvent = await jsonRequest(`/search?q=${runTag}&kind=EVENT&category=cat-${runTag}`);
  assert.equal(filteredEvent.response.status, 200);
  assert.equal(filteredEvent.payload.total, 1);
  assert.equal(filteredEvent.payload.results[0].kind, "EVENT");
});

test("access routes reject malformed bodies and enforce the shared request limit", async () => {
  await prisma.accessRequestLimit.deleteMany();
  const invalidJson = await fetch(`${baseUrl}/auth/request-access`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{invalid json",
  });
  assert.equal(invalidJson.status, 400);

  const oversizedJson = await fetch(`${baseUrl}/auth/request-access`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `${"a".repeat(33 * 1024)}@example.invalid` }),
  });
  assert.equal(oversizedJson.status, 413);

  const malformed = await jsonRequest("/auth/request-access", { method: "POST", body: [] });
  assert.equal(malformed.response.status, 400);

  await prisma.accessRequestLimit.deleteMany();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const allowed = await jsonRequest("/auth/request-access", {
      method: "POST",
      body: { email: `${runTag}-unknown@example.invalid` },
    });
    assert.equal(allowed.response.status, 202);
  }
  const limited = await jsonRequest("/auth/request-access", {
    method: "POST",
    body: { email: `${runTag}-unknown@example.invalid` },
  });
  assert.equal(limited.response.status, 429);
  await prisma.accessRequestLimit.deleteMany();
});
