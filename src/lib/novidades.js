// @ts-nocheck
// Versões do sistema e o que mudou em cada uma (a mais nova primeiro).
//
// Para lançar uma versão:
//  1. suba "version" no package.json e no server/package.json;
//  2. acrescente a versão no topo de VERSOES, com texto curto para o usuário;
//  3. (opcional) ponha em public/novidades/<versão>/ o <gif>.gif e o <gif>.png
//     (imagem parada, para quem desativou animações no aparelho);
//  4. apague a pasta public/novidades/ da versão anterior e tire o "gif" dos itens
//     dela: só a versão atual tem GIF, as antigas ficam só com o texto.
// Quem já usava o app vê o aviso uma vez ao abrir; ele continua em Menu > Novidades.
export const VERSOES = [
  {
    versao: "1.1.0",
    data: "2026-12-30",
    itens: [
      { titulo: "Quanto posso gastar hoje?", texto: "O topo da Visão Geral mostra quanto você pode gastar por dia até o fim do mês, já sem fatura, parcelas, empréstimos e metas. Toque em “Ver a conta” para conferir.", gif: "gasto-diario" },
      { titulo: "Posso comprar?", texto: "Digite algo como “celular, R$ 2.400 em 10x” e veja se cabe nos próximos meses. Se não couber, o app procura outro mês ou outro número de parcelas.", gif: "posso-comprar" },
      { titulo: "Caça-desperdício", texto: "Cada assinatura agora mostra quanto custa por ano. Diga quais você ainda usa e veja quanto economiza cancelando as outras.", gif: "assinaturas" },
      { titulo: "Parcelas que acabam", texto: "Quando uma parcela termina, sobra dinheiro todo mês. Veja quando isso acontece e mande a folga para uma meta.", gif: "folga-na-meta" },
    ],
  },
];

export function compararVersoes(a, b) {
  const [x, y] = [a, b].map((v) => String(v || "0").split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

// Versões que a pessoa ainda não viu. Quem criou a conta depois do lançamento já
// conheceu o app assim: não recebe aviso.
export function versoesNaoVistas({ vistas, criadoEm }, versoes = VERSOES) {
  const cadastro = String(criadoEm || "").slice(0, 10);
  return versoes.filter((v) => compararVersoes(v.versao, vistas) > 0 && v.data >= cadastro);
}
