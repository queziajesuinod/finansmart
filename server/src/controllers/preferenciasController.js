// Preferências da própria pessoa (valem para qualquer papel da família).

const MAX_ASSINATURAS = 300;
const partes = (v) => v.split(".").map(Number);
const maisNova = (a, b) => {
  const [x, y] = [partes(a), partes(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};

// POST /auth/novidades/vistas — { versao: "1.2.0" }. Nunca volta para uma versão antiga.
async function marcarNovidadesVistas(req, res, next) {
  try {
    const versao = String((req.body || {}).versao || "");
    if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(versao)) {
      return res.status(400).json({ error: "Versão inválida.", code: "invalid_version" });
    }
    const { user } = req;
    if (!user.novidadesVistas || maisNova(versao, user.novidadesVistas)) {
      user.novidadesVistas = versao;
      await user.save({ fields: ["novidadesVistas"] });
    }
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

// POST /auth/assinaturas/uso — { chave, uso: "sim" | "nao" | null }. null apaga a resposta.
async function responderAssinatura(req, res, next) {
  try {
    const { chave, uso } = req.body || {};
    if (typeof chave !== "string" || !/^[a-z]{1,24}$/.test(chave) || !["sim", "nao", null].includes(uso)) {
      return res.status(400).json({ error: "Resposta inválida.", code: "invalid_answer" });
    }
    const { user } = req;
    const outras = Object.entries(user.assinaturasUso || {}).filter(([k]) => k !== chave);
    // Lista cheia: descarta as respostas mais antigas.
    const mantidas = outras.sort((a, b) => String(b[1].em).localeCompare(String(a[1].em))).slice(0, MAX_ASSINATURAS - 1);
    const novas = uso ? [[chave, { uso, em: new Date().toISOString() }]] : [];
    user.assinaturasUso = Object.fromEntries([...mantidas, ...novas]);
    await user.save({ fields: ["assinaturasUso"] });
    return res.json({ assinaturasUso: user.assinaturasUso });
  } catch (err) {
    next(err);
  }
}

module.exports = { marcarNovidadesVistas, responderAssinatura };
