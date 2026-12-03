# 📢 Mural Universitário UFSC (PWA)

Versão digital do mural universitário desenvolvida como **Progressive Web App (PWA)** com suporte a **Push Notifications** segmentadas por categoria de interesse.

Projeto desenvolvido para o 3º Trabalho da disciplina de **Programação Web** do curso de Engenharia de Computação da **Universidade Federal de Santa Catarina (UFSC — Campus Araranguá)**.

---

## 🎯 Objetivo e Funcionamento

A aplicação permite que estudantes instalem o mural em seus smartphones, informem um identificador simples (sem necessidade de autenticação completa), selecionem as categorias de interesse desejadas e recebam notificações push sempre que um administrador publicar um novo aviso relacionado a essas categorias.

### Categorias Disponíveis
* `moradia`
* `itens para doação`
* `notícias`
* `eventos`
* `estágios`
* `oportunidades em projetos`
* `outros`

---

## 🏗️ Arquitetura do Sistema

O projeto é dividido em quatro componentes integrados:

1. **Aplicação PWA (`public/`):** Interface mobile-first construída em HTML5, CSS3 e JavaScript puro, contendo `manifest.json` para instalação na tela inicial e um Service Worker (`sw.js`) responsável por receber e exibir as Push Notifications em segundo plano.
2. **Servidor Back-end (`server.js`):** API REST em Node.js + Express responsável por servir o PWA, gerenciar preferências/assinaturas dos estudantes e expor uma rota administrativa dedicada para cadastro de publicações e disparo seletivo de notificações via `web-push`.
3. **Banco de Dados (`config/database.js`):** MongoDB armazenando duas coleções principais:
   * `estudantes`: identificador único, array de categorias de interesse e objeto `subscription` (endpoint e chaves de push).
   * `publicacoes`: categoria, texto completo do anúncio e data de criação.
4. **Ferramenta CLI Administrativa (`mural.js`):** Script Node.js que utiliza `process.argv` para capturar a categoria e o texto informados pelo administrador no terminal e `fetch` para enviá-los à rota administrativa da API REST.

---

## 📂 Estrutura de Pastas

```text
mural-universitario-pwa/
├── config/
│   └── database.js        # Conexão e inicialização de índices no MongoDB
├── public/
│   ├── index.html         # Interface mobile do estudante
│   ├── style.css          # Estilização responsiva (mobile-first)
│   ├── app.js             # Lógica do front-end, fetch na API e assinatura Push
│   ├── manifest.json      # Configurações de instalação do PWA
│   ├── sw.js              # Service Worker (eventos push e notificationclick)
│   └── icon.svg           # Ícone do aplicativo
├── mural.js               # CLI administrativa (process.argv + fetch)
├── server.js              # Servidor Express, API REST e disparo de Push
├── .env                   # Variáveis de ambiente (não versionado)
├── .gitignore             # Arquivos ignorados pelo Git
└── package.json           # Dependências do projeto
```

---

## 🛠️ Tecnologias Utilizadas

* **Back-end:** Node.js, Express, `web-push`, `dotenv`
* **Banco de Dados:** MongoDB (driver oficial `mongodb`)
* **Front-end / Mobile:** HTML5, CSS3, JavaScript (ES6+), Web App Manifest, Service Workers, Push API, Notifications API
* **CLI:** Node.js (`process.argv` + `fetch` nativo)
* **Túnel HTTPS para testes mobile:** `ngrok`

---

## ⚙️ Configuração e Execução Local

### 1. Pré-requisitos
* [Node.js](https://nodejs.org/) (v18 ou superior)
* [MongoDB](https://www.mongodb.com/) rodando localmente (ou via Docker na porta `27017`)
* [ngrok](https://ngrok.com/) (para expor o servidor em HTTPS e testar no smartphone)

### 2. Instalação das Dependências
```bash
git clone https://github.com/SEU_USUARIO/mural-universitario-pwa.git
cd mural-universitario-pwa
npm install
```

### 3. Geração das Chaves VAPID e Arquivo `.env`
Gere o par de chaves VAPID exigido pelo protocolo Web Push:
```bash
npx web-push generate-vapid-keys
```

Crie um arquivo `.env` na raiz do projeto com o seguinte conteúdo:
```env
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017
DB_NAME=mural_ufsc
VAPID_PUBLIC_KEY=SUA_CHAVE_PUBLICA_VAPID
VAPID_PRIVATE_KEY=SUA_CHAVE_PRIVADA_VAPID
VAPID_EMAIL=mailto:admin@ufsc.br
```

### 4. Iniciar o Servidor
```bash
node server.js
```
O servidor iniciará em `http://localhost:3000`.

### 5. Expor via HTTPS para Smartphone (`ngrok`)
Em um segundo terminal, abra o túnel HTTPS apontando para o servidor local:
```bash
ngrok http http://127.0.0.1:3000
```
Acesse o endereço `https://...ngrok-free.app` gerado pelo `ngrok` no navegador do smartphone e instale o aplicativo na tela inicial.

---

## 💻 Uso da Ferramenta de Linha de Comando (CLI)

Com o servidor rodando, o administrador pode cadastrar novas publicações diretamente pelo terminal:

```bash
node mural.js moradia "Aluga-se apartamento próximo à UFSC, direto com o proprietário. Telefone: 23443334"
```

Para categorias compostas por mais de uma palavra, utilize aspas duplas:

```bash
node mural.js "itens para doação" "Doa-se mesa de estudos em ótimo estado. Retirar no centro."
```

Ao executar o comando:
1. A CLI envia um `POST` para `/api/admin/publicacoes`.
2. O servidor valida os dados e salva a publicação no MongoDB.
3. O servidor localiza apenas os estudantes inscritos naquela categoria que possuem `subscription` ativa e dispara a Push Notification.
4. O terminal exibe o resumo do cadastro e o total de notificações enviadas.

---

## 🔌 Endpoints da API REST

| Método | Rota | Acesso | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/config` | PWA | Retorna a chave pública VAPID e as 7 categorias oficiais |
| `POST` | `/api/estudantes/identificar` | PWA | Identifica ou cria o registro do estudante |
| `PUT` | `/api/estudantes/:id/categorias` | PWA | Salva as categorias de interesse selecionadas |
| `POST` | `/api/estudantes/:id/subscription` | PWA | Registra os dados de assinatura Push do dispositivo |
| `GET` | `/api/estudantes/:id/publicacoes` | PWA | Lista as publicações filtradas pelas categorias do estudante |
| `POST` | `/api/admin/publicacoes` | CLI Admin | Rota administrativa para criar anúncios e disparar Push Notifications |