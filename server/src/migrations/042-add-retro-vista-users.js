"use strict";

// Último mês ("YYYY-MM") cuja retrospectiva a pessoa já abriu. Fica no servidor
// para o cartão sumir em todos os aparelhos dela.
const schema = process.env.DB_SCHEMA || undefined;
const tbl = (name) => (schema ? { tableName: name, schema } : name);

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(tbl("users"), "retroVista", { type: Sequelize.STRING(7), allowNull: true });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn(tbl("users"), "retroVista");
  },
};
