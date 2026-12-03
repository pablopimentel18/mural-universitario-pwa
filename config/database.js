const { MongoClient } = require('mongodb');

let db = null;

async function conectarDB() {
    //para docker:
    const uri = process.env.MONGO_URI || 'mongodb://mongoadmin:senha@127.0.0.1:27017/?authSource=admin';
    //para instalado no pc:
    //const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
    const dbName = process.env.DB_NAME || 'mural_universitario';

    const client = new MongoClient(uri);
    await client.connect();

    db = client.db(dbName);
    console.log(`Conectado ao MongoDB (banco: ${dbName})`);

    // Garante que o identificador do estudante seja único na coleção
    await db.collection('estudantes').createIndex(
        { identificador: 1 },
        { unique: true }
    );

    return db;
}

function getDB() {
    if (!db) {
        throw new Error('Banco de dados não inicializado. Chame conectarDB() primeiro.');
    }
    return db;
}

module.exports = { conectarDB, getDB };