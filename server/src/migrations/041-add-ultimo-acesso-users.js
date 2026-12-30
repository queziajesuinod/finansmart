"use strict";

// Último acesso do usuário (presença no console de admin: "online agora" e
// "ativos nos últimos 7 dias"). O histórico inicial vem dos refresh tokens, que
// são emitidos a cada login/renovação de sessão.
const schema = process.env.DB_SCHEMA || undefined;
const tbl = (name) => (schema ? { tableName: name, schema } : name);

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(tbl("users"), "ultimoAcessoEm", { type: Sequelize.DATE, allowNull: true });
    await queryInterface.addIndex(tbl("users"), ["ultimoAcessoEm"]);
    await queryInterface.sequelize.query(
      `UPDATE "users" u SET "ultimoAcessoEm" = t.ultimo
       FROM (SELECT "userId", MAX("createdAt") AS ultimo FROM "refresh_tokens" GROUP BY "userId") t
       WHERE t."userId" = u.id;`
    );
  },
  async down(queryInterface) {
    await queryInterface.removeColumn(tbl("users"), "ultimoAcessoEm");
  },
};
