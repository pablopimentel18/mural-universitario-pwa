#!/usr/bin/env node
require('dotenv').config();

const PORT = process.env.PORT || 3000;
const API_URL = process.env.MURAL_API_URL || `http://localhost:${PORT}/api/admin/publicacoes`;

const categoria = process.argv[2];
const texto = process.argv.slice(3).join(' ').trim();

if (!categoria || !texto) {
    console.error('Uso incorreto. Informe a categoria e o texto da publicação.');
    console.error('Exemplo: node mural.js moradia "Aluga-se apartamento próximo à UFSC."');
    console.error('Para categorias com espaços, use aspas: node mural.js "itens para doação" "Doa-se mesa de estudos."');
    process.exit(1);
}

async function publicar() {
    try {
        const resposta = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ categoria, texto })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            console.error(`Erro (${resposta.status}): ${dados.erro || 'Falha ao cadastrar publicação.'}`);
            process.exit(1);
        }

        console.log('---------------------------------------------');
        console.log('Publicação cadastrada com sucesso!');
        console.log(`ID: ${dados.publicacao._id}`);
        console.log(`Categoria: ${dados.publicacao.categoria}`);
        console.log(`Texto: ${dados.publicacao.texto}`);
        console.log(
            `Push Notifications -> Interessados: ${dados.notificacoes.interessadosComPush} | ` +
            `Enviadas: ${dados.notificacoes.enviadas} | Falhas: ${dados.notificacoes.falhas}`
        );
        console.log('---------------------------------------------');
    } catch (error) {
        console.error('Não foi possível conectar ao servidor:', error.message);
        console.error(`Verifique se "node server.js" está rodando em ${API_URL}`);
        process.exit(1);
    }
}

publicar();