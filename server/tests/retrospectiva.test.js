// Testes de integração: marcar a retrospectiva do mês como vista (por pessoa).
const test = require("node:test");
const { after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const app = require("../src/app");
const { sequelize } = require("../src/models");

after(async () => { await sequelize.close(); });

test("retrospectiva vista fica salva, não volta para trás e recusa mês inválido", async () => {
  const email = `retro_${Date.now()}_${Math.round(Math.random() * 1e6)}@example.com`;
  const reg = await request(app).post("/auth/register").send({ nome: "Retro", email, senha: "senha12345" });
  const marcar = (mes) => request(app).post("/auth/retrospectiva/vista").set("Authorization", `Bearer ${reg.body.token}`).send({ mes });
  const vista = async () => (await request(app).get("/auth/me").set("Authorization", `Bearer ${reg.body.token}`)).body.user.retroVista;

  assert.equal(await vista(), null);
  assert.equal((await marcar("2025-03")).status, 200);
  assert.equal(await vista(), "2025-03");
  assert.equal((await marcar("2025-01")).status, 200);
  assert.equal(await vista(), "2025-03");
  for (const ruim of ["2025-13", "marco", undefined, "2999-01"]) assert.equal((await marcar(ruim)).status, 400);
  assert.equal((await request(app).post("/auth/retrospectiva/vista").send({ mes: "2025-04" })).status, 401);
});
