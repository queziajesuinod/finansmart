// Testes de integração do console de admin: presença, liberar/revogar e exclusão.
// Precisam de um Postgres migrado (com os seeders de planos).
const test = require("node:test");
const { after, before } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const app = require("../src/app");
const { sequelize, User, Despesa, Membro, Subscription, RefreshToken } = require("../src/models");

const senha = "senha12345";
const novoEmail = () => `adm_${Date.now()}_${Math.round(Math.random() * 1e6)}@example.com`;
const DIA_MS = 24 * 60 * 60 * 1000;
let admin;

async function criar(nome) {
  const r = await request(app).post("/auth/register").send({ nome, email: novoEmail(), senha });
  assert.equal(r.status, 201);
  return { token: r.body.token, id: r.body.user.id, email: r.body.user.email };
}
const como = (u, metodo, rota) => request(app)[metodo](rota).set("Authorization", `Bearer ${u.token}`);
const definirAcesso = (id, data) => User.update({ ultimoAcessoEm: data }, { where: { id } });

before(async () => {
  admin = await criar("Admin");
  await User.update({ role: "admin" }, { where: { id: admin.id } });
});
after(async () => { await sequelize.close(); });

test("ping registra o acesso e a visão geral separa online, 7 dias e inativos", async () => {
  const [online, recente, antigo] = [await criar("Online"), await criar("Recente"), await criar("Antigo")];
  assert.equal((await como(online, "post", "/auth/ping")).status, 200);
  await definirAcesso(recente.id, new Date(Date.now() - 5 * 60 * 1000));
  await definirAcesso(antigo.id, new Date(Date.now() - 8 * DIA_MS));

  const { status, body } = await como(admin, "get", "/admin/overview");

  assert.equal(status, 200);
  const achar = (u) => body.acessosRecentes.find((x) => x.id === u.id);
  assert.equal(achar(online).online, true);
  assert.equal(achar(recente).online, false);
  assert.equal(achar(antigo), undefined);
  assert.ok(body.onlineAgora >= 1 && body.ativos7d > body.onlineAgora);
});

test("revogar e liberar aparecem na listagem seguinte", async () => {
  const u = await criar("Alvo");
  const liberado = async () => (await como(admin, "get", `/admin/users?q=${u.email}`)).body.users[0].subscription.liberado;
  assert.equal((await como(admin, "post", `/admin/users/${u.id}/revoke`)).status, 200);
  assert.equal(await liberado(), false);
  assert.equal((await como(admin, "post", `/admin/users/${u.id}/grant`).send({ planSlug: "completo", dias: 30 })).status, 200);
  assert.equal(await liberado(), true);
});

test("excluir apaga conta e dados, invalida a sessão e desvincula familiares", async () => {
  const u = await criar("Excluir");
  const familiar = await criar("Familiar");
  await User.update({ householdOwnerId: u.id, householdRole: "member" }, { where: { id: familiar.id } });
  await como(u, "put", "/api/despesas").send([{ descricao: "Mercado", valor: 10, categoria: "alimentacao", data: "2026-11-10", ano: 2026, mes: 10 }]);
  assert.equal(await Despesa.count({ where: { userId: u.id } }), 1);

  const r = await como(admin, "delete", `/admin/users/${u.id}`).send({ confirmacao: u.email });

  assert.equal(r.status, 200);
  assert.equal(await User.findByPk(u.id), null);
  for (const M of [Despesa, Membro, Subscription, RefreshToken]) assert.equal(await M.count({ where: { userId: u.id } }), 0, M.name);
  assert.equal((await como(u, "get", "/auth/me")).status, 401);
  assert.equal((await User.findByPk(familiar.id)).householdOwnerId, null);
});

test("excluir exige confirmação, papel admin, e protege a si mesmo e outros admins", async () => {
  const u = await criar("Protegido");
  const outroAdmin = await criar("Outro admin");
  await User.update({ role: "admin" }, { where: { id: outroAdmin.id } });
  const excluir = (quem, alvo, confirmacao) => como(quem, "delete", `/admin/users/${alvo.id}`).send({ confirmacao });

  assert.equal((await excluir(admin, u, "errado@example.com")).body.code, "confirmation_required");
  assert.equal((await excluir(u, u, u.email)).status, 403);
  assert.equal((await excluir(admin, admin, admin.email)).body.code, "self_delete");
  assert.equal((await excluir(admin, outroAdmin, outroAdmin.email)).body.code, "admin_delete");
  assert.ok(await User.findByPk(u.id));
});
