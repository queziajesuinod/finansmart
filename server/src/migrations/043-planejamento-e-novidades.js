"use strict";

// goals.reforcos: valores extras por mês mandados para a meta (parcelas que acabaram).
// goals.inicioMes: quanto havia guardado no começo do mês ({ mes, atual }).
// users.assinaturasUso: resposta da pessoa ao "ainda usa?" de cada assinatura.
// users.novidadesVistas: última versão cujas novidades a pessoa já viu.
const schema = process.env.DB_SCHEMA || undefined;
const tbl = (name) => (schema ? { tableName: name, schema } : name);

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(tbl("goals"), "reforcos", { type: Sequelize.JSONB, allowNull: false, defaultValue: [] });
    await queryInterface.addColumn(tbl("goals"), "inicioMes", { type: Sequelize.JSONB, allowNull: true });
    await queryInterface.addColumn(tbl("users"), "assinaturasUso", { type: Sequelize.JSONB, allowNull: false, defaultValue: {} });
    await queryInterface.addColumn(tbl("users"), "novidadesVistas", { type: Sequelize.STRING(20), allowNull: true });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn(tbl("users"), "novidadesVistas");
    await queryInterface.removeColumn(tbl("users"), "assinaturasUso");
    await queryInterface.removeColumn(tbl("goals"), "inicioMes");
    await queryInterface.removeColumn(tbl("goals"), "reforcos");
  },
};
