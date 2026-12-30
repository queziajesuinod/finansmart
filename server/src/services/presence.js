// Presença: registra o último acesso de cada usuário. O front envia um ping por
// minuto enquanto a aba está visível (POST /auth/ping).
const { Op } = require("sequelize");
const { User } = require("../models");

const INTERVALO_MIN_MS = 30 * 1000;        // grava no máximo 1x a cada 30s por usuário
const JANELA_ONLINE_MS = 3 * 60 * 1000;    // tolera até 2 pings perdidos
const JANELA_ATIVOS_MS = 7 * 24 * 60 * 60 * 1000;
const LIMITE_LISTA = 50;

// Falha aqui nunca pode derrubar a requisição do usuário: só registra no log.
async function registrarAcesso(user) {
  const agora = Date.now();
  if (user.ultimoAcessoEm && agora - new Date(user.ultimoAcessoEm).getTime() < INTERVALO_MIN_MS) return;
  try {
    // silent: acessar o app não é uma edição do cadastro (preserva updatedAt).
    await User.update({ ultimoAcessoEm: new Date(agora) }, { where: { id: user.id }, silent: true });
  } catch (err) {
    console.error("Falha ao registrar último acesso:", err.message);
  }
}

// Resumo para a visão geral do admin.
async function resumoAcessos(agora = new Date()) {
  const inicioOnline = new Date(agora.getTime() - JANELA_ONLINE_MS);
  const desde = (data) => ({ ultimoAcessoEm: { [Op.gte]: data } });
  const [onlineAgora, ativos7d, recentes] = await Promise.all([
    User.count({ where: desde(inicioOnline) }),
    User.count({ where: desde(new Date(agora.getTime() - JANELA_ATIVOS_MS)) }),
    User.findAll({
      where: desde(new Date(agora.getTime() - JANELA_ATIVOS_MS)),
      attributes: ["id", "nome", "email", "ultimoAcessoEm"],
      order: [["ultimoAcessoEm", "DESC"]],
      limit: LIMITE_LISTA,
    }),
  ]);
  return {
    onlineAgora,
    ativos7d,
    acessosRecentes: recentes.map((u) => ({
      id: u.id, nome: u.nome, email: u.email, ultimoAcessoEm: u.ultimoAcessoEm,
      online: u.ultimoAcessoEm >= inicioOnline,
    })),
  };
}

module.exports = { registrarAcesso, resumoAcessos };
