// Usuário / cliente (B2C). Cada usuário tem a própria assinatura.
module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    "User",
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      nome: { type: DataTypes.STRING, allowNull: false },
      email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: true } },
      // Nulo quando o usuário entrou só pelo Google.
      senhaHash: { type: DataTypes.STRING, allowNull: true },
      googleId: { type: DataTypes.STRING, allowNull: true, unique: true },
      role: { type: DataTypes.ENUM("admin", "cliente"), allowNull: false, defaultValue: "cliente" },
      // Dados de cobrança coletados no cadastro.
      cpf: { type: DataTypes.STRING, allowNull: true },
      telefone: { type: DataTypes.STRING, allowNull: true },
      stripeCustomerId: { type: DataTypes.STRING, allowNull: true },
      ativo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      // Login familiar: null = titular do próprio household; senão aponta pro titular.
      householdOwnerId: { type: DataTypes.UUID, allowNull: true },
      householdRole: { type: DataTypes.STRING(20), allowNull: true },
      membroId: { type: DataTypes.STRING, allowNull: true },
      // Presença (ver services/presence.js).
      ultimoAcessoEm: { type: DataTypes.DATE, allowNull: true },
      // Última retrospectiva mensal aberta ("YYYY-MM").
      retroVista: { type: DataTypes.STRING(7), allowNull: true },
      // "Ainda usa?" por assinatura: { chave: { uso: "sim" | "nao", em } }.
      assinaturasUso: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      // Última versão cujas novidades a pessoa viu ("1.2.0").
      novidadesVistas: { type: DataTypes.STRING(20), allowNull: true },
    },
    { tableName: "users" }
  );

  User.associate = (db) => {
    User.hasMany(db.Subscription, { foreignKey: "userId", as: "subscriptions" });
    User.hasMany(db.Income, { foreignKey: "userId", as: "incomes" });
    User.hasMany(db.Despesa, { foreignKey: "userId", as: "despesas" });
    User.hasMany(db.Emprestimo, { foreignKey: "userId", as: "emprestimos" });
    User.hasMany(db.Parcelado, { foreignKey: "userId", as: "parcelados" });
    User.hasMany(db.Cartao, { foreignKey: "userId", as: "cartoes" });
    User.hasMany(db.Goal, { foreignKey: "userId", as: "goals" });
    User.hasMany(db.RefreshToken, { foreignKey: "userId", as: "refreshTokens" });
    User.hasMany(db.WebauthnCredential, { foreignKey: "userId", as: "passkeys" });
  };

  // Nunca serializa segredos. temSenha/temGoogle informam ao front quais métodos
  // de login a conta já tem (ex: conta só-passkey não mostra "senha atual").
  // isOwner/householdRole/membroId: papel do próprio usuário no household (lidos
  // direto da linha dele — o front não precisa resolver o dono).
  User.prototype.toSafeJSON = function toSafeJSON() {
    const { id, nome, email, role, cpf, telefone, ativo, googleId, senhaHash, householdOwnerId, householdRole, membroId, retroVista, assinaturasUso, novidadesVistas, createdAt } = this;
    return {
      id, nome, email, role, cpf, telefone, ativo,
      temGoogle: Boolean(googleId), temSenha: Boolean(senhaHash),
      isOwner: !householdOwnerId,
      householdRole: householdOwnerId ? (householdRole || "member") : "owner",
      membroId: membroId || null,
      retroVista: retroVista || null,
      assinaturasUso: assinaturasUso || {},
      novidadesVistas: novidadesVistas || null,
      createdAt,
    };
  };

  return User;
};
