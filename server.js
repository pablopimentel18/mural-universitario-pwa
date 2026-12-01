require('dotenv').config();
const express = require('express');
const path = require('path');
const webpush = require('web-push');
const { conectarDB, getDB } = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares básicos
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configura as chaves VAPID para o envio de Push Notifications
if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    console.error('ERRO: Defina VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY no arquivo .env');
    process.exit(1);
}

webpush.setVapidDetails(
    process.env.VAPID_EMAIL || 'mailto:admin@ufsc.br',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
);

// 7 categorias oficiais do mural
const CATEGORIAS_OFICIAIS = [
    'moradia',
    'itens para doação',
    'notícias',
    'eventos',
    'estágios',
    'oportunidades em projetos',
    'outros'
];

// Normaliza acentos e maiúsculas para evitar falhas de digitação na CLI
function resolverCategoria(entrada) {
    if (typeof entrada !== 'string') return null;
    const limpa = entrada
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

    return CATEGORIAS_OFICIAIS.find(cat => {
        const catLimpa = cat.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return catLimpa === limpa;
    }) || null;
}

// =========================================================================
// ROTAS DO APLICATIVO PWA (ESTUDANTES)
// =========================================================================

// 1. Entrega a chave pública VAPID e a lista oficial de categorias ao PWA
app.get('/api/config', (req, res) => {
    res.json({
        vapidPublicKey: process.env.VAPID_PUBLIC_KEY,
        categorias: CATEGORIAS_OFICIAIS
    });
});

// 2. Identifica o estudante (cria o registro se for o primeiro acesso)
app.post('/api/estudantes/identificar', async (req, res) => {
    try {
        const db = getDB();
        const identificador = (req.body.identificador || '').trim();

        if (!identificador) {
            return res.status(400).json({ erro: 'Informe um identificador válido.' });
        }

        await db.collection('estudantes').updateOne(
            { identificador },
            {
                $setOnInsert: {
                    identificador,
                    categorias: [],
                    subscription: null,
                    criado_em: new Date()
                }
            },
            { upsert: true }
        );

        const estudante = await db.collection('estudantes').findOne({ identificador });
        res.json({
            identificador: estudante.identificador,
            categorias: estudante.categorias || [],
            notificacoesAtivas: Boolean(estudante.subscription)
        });
    } catch (error) {
        console.error('Erro ao identificar estudante:', error);
        res.status(500).json({ erro: 'Erro interno ao identificar estudante.' });
    }
});

// 3. Salva as categorias de interesse selecionadas (sem apagar a subscription)
app.put('/api/estudantes/:identificador/categorias', async (req, res) => {
    try {
        const db = getDB();
        const identificador = req.params.identificador.trim();
        const categoriasRecebidas = Array.isArray(req.body.categorias) ? req.body.categorias : [];

        // Filtra apenas categorias válidas e remove duplicatas
        const categoriasValidas = [
            ...new Set(categoriasRecebidas.map(resolverCategoria).filter(Boolean))
        ];

        const resultado = await db.collection('estudantes').updateOne(
            { identificador },
            { $set: { categorias: categoriasValidas, atualizado_em: new Date() } }
        );

        if (resultado.matchedCount === 0) {
            return res.status(404).json({ erro: 'Estudante não encontrado.' });
        }

        res.json({
            mensagem: 'Preferências salvas com sucesso.',
            categorias: categoriasValidas
        });
    } catch (error) {
        console.error('Erro ao atualizar categorias:', error);
        res.status(500).json({ erro: 'Erro interno ao salvar categorias.' });
    }
});

// 4. Salva os dados de assinatura (subscription) de Push Notification do dispositivo
app.post('/api/estudantes/:identificador/subscription', async (req, res) => {
    try {
        const db = getDB();
        const identificador = req.params.identificador.trim();
        const subscription = req.body.subscription;

        if (!subscription || !subscription.endpoint) {
            return res.status(400).json({ erro: 'Objeto de subscription inválido.' });
        }

        const resultado = await db.collection('estudantes').updateOne(
            { identificador },
            { $set: { subscription, atualizado_em: new Date() } }
        );

        if (resultado.matchedCount === 0) {
            return res.status(404).json({ erro: 'Estudante não encontrado.' });
        }

        res.json({ mensagem: 'Assinatura de notificações registrada com sucesso.' });
    } catch (error) {
        console.error('Erro ao salvar subscription:', error);
        res.status(500).json({ erro: 'Erro interno ao registrar notificações.' });
    }
});

// 5. Lista as publicações filtradas pelas categorias de interesse do estudante
app.get('/api/estudantes/:identificador/publicacoes', async (req, res) => {
    try {
        const db = getDB();
        const identificador = req.params.identificador.trim();

        const estudante = await db.collection('estudantes').findOne({ identificador });
        if (!estudante) {
            return res.status(404).json({ erro: 'Estudante não encontrado.' });
        }

        const categorias = estudante.categorias || [];
        if (categorias.length === 0) {
            return res.json([]);
        }

        const publicacoes = await db.collection('publicacoes')
            .find({ categoria: { $in: categorias } })
            .sort({ data_criacao: -1 })
            .toArray();

        res.json(publicacoes);
    } catch (error) {
        console.error('Erro ao buscar publicações:', error);
        res.status(500).json({ erro: 'Erro interno ao buscar publicações.' });
    }
});

// =========================================================================
// ROTA ADMINISTRATIVA DEDICADA (CONSUMIDA PELA CLI)
// =========================================================================

// 6. Cadastra nova publicação e dispara push notifications para os interessados
app.post('/api/admin/publicacoes', async (req, res) => {
    try {
        const db = getDB();
        const { categoria, texto } = req.body;

        // Passo 1: Validar os dados recebidos
        const categoriaOficial = resolverCategoria(categoria);
        if (!categoriaOficial) {
            return res.status(400).json({
                erro: `Categoria inválida. Use uma das seguintes: ${CATEGORIAS_OFICIAIS.join(', ')}`
            });
        }

        const textoLimpo = typeof texto === 'string' ? texto.trim() : '';
        if (!textoLimpo) {
            return res.status(400).json({ erro: 'O texto da publicação não pode estar vazio.' });
        }

        // Passo 2: Armazenar a publicação no MongoDB
        const novaPublicacao = {
            categoria: categoriaOficial,
            texto: textoLimpo,
            data_criacao: new Date()
        };

        const insertResult = await db.collection('publicacoes').insertOne(novaPublicacao);

        // Passo 3: Identificar os estudantes interessados na categoria com push ativo
        const interessados = await db.collection('estudantes').find({
            categorias: categoriaOficial,
            subscription: { $ne: null }
        }).toArray();

        // Passo 4: Enviar push notification apenas para esses estudantes
        const resumoTexto = textoLimpo.length > 100
            ? `${textoLimpo.slice(0, 97)}...`
            : textoLimpo;

        const payload = JSON.stringify({
            title: `Novo anúncio de ${categoriaOficial}!`,
            body: resumoTexto,
            categoria: categoriaOficial,
            publicacaoId: insertResult.insertedId
        });

        let enviadas = 0;
        let falhas = 0;

        const resultados = await Promise.allSettled(
            interessados.map(async (estudante) => {
                try {
                    await webpush.sendNotification(estudante.subscription, payload);
                    enviadas++;
                } catch (err) {
                    falhas++;
                    // Remove assinaturas expiradas/revogadas (HTTP 404 ou 410)
                    if (err.statusCode === 404 || err.statusCode === 410) {
                        await db.collection('estudantes').updateOne(
                            { _id: estudante._id },
                            { $set: { subscription: null } }
                        );
                    }
                    throw err;
                }
            })
        );

        res.status(201).json({
            mensagem: 'Publicação cadastrada com sucesso.',
            publicacao: { _id: insertResult.insertedId, ...novaPublicacao },
            notificacoes: {
                interessadosComPush: interessados.length,
                enviadas,
                falhas,
                totalProcessado: resultados.length
            }
        });
    } catch (error) {
        console.error('Erro ao cadastrar publicação:', error);
        res.status(500).json({ erro: 'Erro interno ao processar publicação.' });
    }
});

// Inicializa o banco de dados antes de abrir o servidor HTTP
conectarDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Servidor Mural UFSC rodando em http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Falha ao conectar no MongoDB:', err);
        process.exit(1);
    });