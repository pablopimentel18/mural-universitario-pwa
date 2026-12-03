let vapidPublicKey = '';
let categoriasOficiais = [];
let identificadorAtual = localStorage.getItem('mural_identificador') || '';
let swRegistration = null;

// Referências do DOM
const secaoIdentificacao = document.getElementById('secao-identificacao');
const areaEstudante = document.getElementById('area-estudante');
const formIdentificacao = document.getElementById('form-identificacao');
const inputIdentificador = document.getElementById('input-identificador');
const nomeEstudante = document.getElementById('nome-estudante');
const btnSair = document.getElementById('btn-sair');
const btnAtivarPush = document.getElementById('btn-ativar-push');
const statusPush = document.getElementById('status-push');
const listaCategorias = document.getElementById('lista-categorias');
const formCategorias = document.getElementById('form-categorias');
const feedbackCategorias = document.getElementById('feedback-categorias');
const listaPublicacoes = document.getElementById('lista-publicacoes');
const btnAtualizar = document.getElementById('btn-atualizar');

// Converte a chave VAPID (Base64 URL) para Uint8Array exigido pela Push API
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; i++) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

async function inicializar() {
    // 1. Registra o Service Worker do PWA
    if ('serviceWorker' in navigator) {
        try {
            swRegistration = await navigator.serviceWorker.register('/sw.js');
        } catch (err) {
            console.error('Erro ao registrar Service Worker:', err);
        }
    }

    // 2. Carrega a chave pública VAPID e as 7 categorias do servidor
    const resp = await fetch('/api/config');
    const config = await resp.json();
    vapidPublicKey = config.vapidPublicKey;
    categoriasOficiais = config.categorias;

    // 3. Se o estudante já se identificou antes neste dispositivo, restaura a sessão
    if (identificadorAtual) {
        await entrarComoEstudante(identificadorAtual);
    }
}

async function entrarComoEstudante(identificador) {
    const resp = await fetch('/api/estudantes/identificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identificador })
    });

    if (!resp.ok) {
        const erro = await resp.json();
        alert(erro.erro || 'Erro ao identificar estudante.');
        return;
    }

    const dados = await resp.json();
    identificadorAtual = dados.identificador;
    localStorage.setItem('mural_identificador', identificadorAtual);

    nomeEstudante.textContent = identificadorAtual;
    secaoIdentificacao.classList.add('oculto');
    areaEstudante.classList.remove('oculto');

    renderizarCategorias(dados.categorias);
    atualizarStatusPushUI(dados.notificacoesAtivas);
    await carregarPublicacoes();
}

function renderizarCategorias(selecionadas = []) {
    listaCategorias.innerHTML = '';

    categoriasOficiais.forEach((categoria) => {
        const label = document.createElement('label');
        label.className = 'item-categoria';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = categoria;
        checkbox.checked = selecionadas.includes(categoria);

        const span = document.createElement('span');
        span.textContent = categoria;

        label.appendChild(checkbox);
        label.appendChild(span);
        listaCategorias.appendChild(label);
    });
}

async function salvarCategorias(event) {
    event.preventDefault();
    const marcadas = Array.from(
        listaCategorias.querySelectorAll('input[type="checkbox"]:checked')
    ).map((el) => el.value);

    const resp = await fetch(
        `/api/estudantes/${encodeURIComponent(identificadorAtual)}/categorias`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ categorias: marcadas })
        }
    );

    feedbackCategorias.classList.remove('oculto', 'erro');
    if (resp.ok) {
        feedbackCategorias.textContent = 'Preferências salvas no servidor!';
        await carregarPublicacoes();
    } else {
        feedbackCategorias.classList.add('erro');
        feedbackCategorias.textContent = 'Não foi possível salvar suas preferências.';
    }
}

async function carregarPublicacoes() {
    listaPublicacoes.innerHTML = '<p class="vazio">Carregando publicações...</p>';

    const resp = await fetch(
        `/api/estudantes/${encodeURIComponent(identificadorAtual)}/publicacoes`
    );

    if (!resp.ok) {
        listaPublicacoes.innerHTML = '<p class="vazio">Erro ao carregar publicações.</p>';
        return;
    }

    const publicacoes = await resp.json();
    listaPublicacoes.innerHTML = '';

    if (publicacoes.length === 0) {
        listaPublicacoes.innerHTML =
            '<p class="vazio">Nenhuma publicação disponível para as categorias selecionadas.</p>';
        return;
    }

    publicacoes.forEach((pub) => {
        const card = document.createElement('article');
        card.className = 'item-publicacao';
        card.dataset.categoria = pub.categoria;

        const dataFormatada = new Date(pub.data_criacao).toLocaleString('pt-BR', {
            dateStyle: 'short',
            timeStyle: 'short'
        });

        card.innerHTML = `
            <div class="meta-publicacao">
                <span class="badge-categoria"></span>
                <span class="data-publicacao"></span>
            </div>
            <p class="texto-publicacao"></p>
        `;

        card.querySelector('.badge-categoria').textContent = pub.categoria;
        card.querySelector('.data-publicacao').textContent = dataFormatada;
        card.querySelector('.texto-publicacao').textContent = pub.texto;

        listaPublicacoes.appendChild(card);
    });
}

function atualizarStatusPushUI(ativoNoServidor) {
    if (!('Notification' in window) || !('PushManager' in window)) {
        statusPush.textContent =
            'Este navegador não suporta Push (no iPhone, instale o app na Tela de Início primeiro).';
        btnAtivarPush.disabled = true;
        return;
    }

    if (Notification.permission === 'denied') {
        statusPush.textContent = 'Notificações bloqueadas nas configurações do navegador.';
        btnAtivarPush.disabled = true;
        return;
    }

    if (ativoNoServidor && Notification.permission === 'granted') {
        statusPush.textContent = 'Notificações ativadas para este dispositivo.';
        btnAtivarPush.textContent = 'Revalidar Notificações';
    } else {
        statusPush.textContent =
            'Ative para receber alertas quando surgir um novo anúncio nas suas categorias.';
        btnAtivarPush.textContent = 'Ativar Notificações';
    }
}

async function ativarNotificacoesPush() {
    try{
        swRegistration = await navigator.serviceWorker.ready;

        const permissao = await Notification.requestPermission();
        if (permissao !== 'granted') {
            atualizarStatusPushUI(false);
            return;
        }

        // Reaproveita inscrição existente ou cria uma nova com a chave pública VAPID
        let subscription = await swRegistration.pushManager.getSubscription();
        if (!subscription) {
            subscription = await swRegistration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
            });
        }

        const resp = await fetch(
            `/api/estudantes/${encodeURIComponent(identificadorAtual)}/subscription`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subscription })
            }
        );

        if (resp.ok) {
            atualizarStatusPushUI(true);
            alert('Notificações Push ativadas com sucesso!');
        } else {
            alert('Erro ao registrar assinatura de notificação no servidor.');
        }
    } catch (err) {
        console.error('Erro ao ativar Push:', err);
        alert('Não foi possível ativar as notificações: ' + err.message);
    }
}

// Eventos
formIdentificacao.addEventListener('submit', async (e) => {
    e.preventDefault();
    const valor = inputIdentificador.value.trim();
    if (valor) {
        await entrarComoEstudante(valor);
    }
});

formCategorias.addEventListener('submit', salvarCategorias);
btnAtualizar.addEventListener('click', carregarPublicacoes);
btnAtivarPush.addEventListener('click', ativarNotificacoesPush);

btnSair.addEventListener('click', () => {
    localStorage.removeItem('mural_identificador');
    identificadorAtual = '';
    inputIdentificador.value = '';
    feedbackCategorias.classList.add('oculto');
    areaEstudante.classList.add('oculto');
    secaoIdentificacao.classList.remove('oculto');
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && identificadorAtual) {
        carregarPublicacoes();
    }
});

inicializar();