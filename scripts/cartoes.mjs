// Gera os cartões de atividade e linguagens do README em imagens/.
// Uso: GITHUB_TOKEN=... node scripts/cartoes.mjs
import { readFileSync, writeFileSync } from "node:fs";

const USUARIO = "matheushdo";
const FONTE = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const TEMAS = {
    escuro: { fundo: "#0d1117", borda: "#30363d", texto: "#e6edf3", apoio: "#9198a1", destaque: "#4493f8" },
    claro: { fundo: "#ffffff", borda: "#d1d9e0", texto: "#1f2328", apoio: "#59636e", destaque: "#0969da" }
};

const CONSULTA = `query ($usuario: String!) {
  user(login: $usuario) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
    repositories(first: 100, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER) {
      totalCount
      nodes { languages(first: 20) { edges { size node { name color } } } }
    }
  }
}`;

async function buscar() {
    const resposta = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query: CONSULTA, variables: { usuario: USUARIO } })
    });
    const corpo = await resposta.json();
    if (!corpo.data?.user) throw new Error(`O GitHub não devolveu os dados: ${JSON.stringify(corpo)}`);
    return corpo.data.user;
}

function resumir(usuario) {
    const calendario = usuario.contributionsCollection.contributionCalendar;
    const dias = calendario.weeks.flatMap((semana) => semana.contributionDays);
    let atual = 0;
    let maior = 0;
    for (const dia of dias) {
        atual = dia.contributionCount > 0 ? atual + 1 : 0;
        maior = Math.max(maior, atual);
    }

    const somas = new Map();
    for (const { node, size } of usuario.repositories.nodes.flatMap((repo) => repo.languages.edges)) {
        const soma = somas.get(node.name) ?? { nome: node.name, cor: node.color ?? "#8b949e", tamanho: 0 };
        soma.tamanho += size;
        somas.set(node.name, soma);
    }
    const total = [...somas.values()].reduce((soma, item) => soma + item.tamanho, 0);
    const linguagens = [...somas.values()]
        .map((item) => ({ ...item, parte: item.tamanho / total }))
        .filter((item) => item.parte >= 0.01)
        .sort((a, b) => b.parte - a.parte)
        .slice(0, 6);

    return {
        numeros: [
            ["Contribuições no último ano", calendario.totalContributions],
            ["Dias com atividade", dias.filter((dia) => dia.contributionCount > 0).length],
            ["Maior sequência de dias", maior],
            ["Repositórios públicos", usuario.repositories.totalCount]
        ],
        linguagens
    };
}

const porcento = (parte) => `${(parte * 100).toFixed(1).replace(".", ",")}%`;

function moldura(cor, titulo, descricao, conteudo) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="190" viewBox="0 0 420 190" role="img" aria-label="${descricao}" font-family="${FONTE}">
<rect x=".5" y=".5" width="419" height="189" rx="6" fill="${cor.fundo}" stroke="${cor.borda}"/>
<text x="24" y="37" font-size="17" font-weight="600" fill="${cor.destaque}">${titulo}</text>
${conteudo}
</svg>
`;
}

function atividade(cor, numeros) {
    const linhas = numeros.map(([nome, valor], i) => {
        const y = 73 + i * 30;
        return `<text x="24" y="${y}" font-size="15" fill="${cor.apoio}">${nome}</text>
<text x="396" y="${y}" font-size="16" font-weight="600" text-anchor="end" fill="${cor.texto}">${valor}</text>`;
    });
    return moldura(cor, "Atividade no GitHub", numeros.map((n) => n.join(": ")).join("; "), linhas.join("\n"));
}

function linguagens(cor, itens) {
    const soma = itens.reduce((total, item) => total + item.parte, 0);
    let x = 24;
    const barra = itens.map((item) => {
        const largura = (item.parte / soma) * 372;
        const trecho = `<rect x="${x.toFixed(2)}" y="56" width="${largura.toFixed(2)}" height="10" fill="${item.cor}"/>`;
        x += largura;
        return trecho;
    });
    const legenda = itens.map((item, i) => {
        const esquerda = 24 + (i % 2) * 196;
        const y = 101 + Math.floor(i / 2) * 30;
        return `<circle cx="${esquerda + 5}" cy="${y - 5}" r="5" fill="${item.cor}"/>
<text x="${esquerda + 18}" y="${y}" font-size="15" fill="${cor.texto}">${item.nome} <tspan fill="${cor.apoio}">${porcento(item.parte)}</tspan></text>`;
    });
    return moldura(cor, "Linguagens nos repositórios públicos", itens.map((i) => `${i.nome} ${porcento(i.parte)}`).join("; "),
        `<clipPath id="barra"><rect x="24" y="56" width="372" height="10" rx="5"/></clipPath>
<g clip-path="url(#barra)">${barra.join("")}</g>
${legenda.join("\n")}`);
}

const dados = resumir(process.env.DADOS ? JSON.parse(readFileSync(process.env.DADOS, "utf8")) : await buscar());
for (const [tema, cor] of Object.entries(TEMAS)) {
    writeFileSync(`imagens/atividade-${tema}.svg`, atividade(cor, dados.numeros));
    writeFileSync(`imagens/linguagens-${tema}.svg`, linguagens(cor, dados.linguagens));
}
