// --- Элементы DOM ---
const loginContainer = document.getElementById('login-container');
const nicknameInput = document.getElementById('nickname-input');
const saveNicknameBtn = document.getElementById('save-nickname-btn');
const gameContainer = document.getElementById('game-container');
const profileDisplay = document.getElementById('profile-display');
const messageBox = document.getElementById('message-box');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const playButton = document.getElementById('playButton');
const opponentInfoDiv = document.getElementById('opponent-info');
const myInfoDiv = document.getElementById('my-info');

// --- Глобальные переменные ---
let ws;
let gameState = {};
let playerProfile = {};

// --- Логика входа ---
saveNicknameBtn.addEventListener('click', () => {
    const nickname = nicknameInput.value.trim();
    if (nickname) {
        loadOrCreateProfile(nickname);
        loginContainer.style.display = 'none';
        gameContainer.style.display = 'block';
        updateProfileDisplay();
        connectToServer();
    }
});

function loadOrCreateProfile(nickname) { const allProfilesJSON = localStorage.getItem('allPlayerProfiles'); let allProfiles = allProfilesJSON ? JSON.parse(allProfilesJSON) : {}; if (allProfiles[nickname]) { playerProfile = allProfiles[nickname]; } else { playerProfile = { nickname: nickname, wins: 0, losses: 0 }; } }
function saveProfile() { const allProfilesJSON = localStorage.getItem('allPlayerProfiles'); let allProfiles = allProfilesJSON ? JSON.parse(allProfilesJSON) : {}; allProfiles[playerProfile.nickname] = playerProfile; localStorage.setItem('allPlayerProfiles', JSON.stringify(allProfiles)); }
function updateProfileDisplay() { const totalGames = playerProfile.wins + playerProfile.losses; const winRate = totalGames === 0 ? 0 : ((playerProfile.wins / totalGames) * 100).toFixed(1); profileDisplay.innerHTML = `<strong>${playerProfile.nickname}</strong> | Побед: ${playerProfile.wins} | Поражений: ${playerProfile.losses} | Винрейт: ${winRate}%`; }

// --- Логика WebSocket ---
function connectToServer() {
    // ИЗМЕНЕНИЕ: Автоматически определяем адрес сервера
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => ws.send(JSON.stringify({ type: 'register', nickname: playerProfile.nickname }));
    ws.onmessage = event => {
        const data = JSON.parse(event.data);
        if (data.type === 'update') { gameState = data.gameState; updateUI(); } 
        else if (data.type === 'error') { alert(data.message); window.location.reload(); }
    };
    ws.onclose = () => { messageBox.textContent = 'Соединение потеряно. Перезагрузите страницу.'; playButton.disabled = true; };
}

playButton.addEventListener('click', () => { if (gameState.status === 'in_progress' && gameState.turn === gameState.myId) { ws.send(JSON.stringify({ type: 'playTurn' })); } });

function updateUI() {
    messageBox.textContent = gameState.message;
    myInfoDiv.textContent = playerProfile.nickname || 'Вы';
    if (gameState.status === 'waiting') { opponentInfoDiv.textContent = 'Ожидание...'; } 
    else { opponentInfoDiv.textContent = gameState.opponentNickname || 'Противник'; }
    switch (gameState.status) {
        case 'game_over':
            playButton.disabled = true; playButton.textContent = 'Игра окончена';
            if (!gameState.statsUpdated) {
                if (gameState.winner === playerProfile.nickname) playerProfile.wins++;
                else if (gameState.winner) playerProfile.losses++;
                saveProfile(); updateProfileDisplay(); gameState.statsUpdated = true;
            }
            break;
        case 'in_progress':
            playButton.disabled = gameState.turn !== gameState.myId;
            playButton.textContent = (gameState.turn === gameState.myId) ? 'Сделать ход' : `Ход ${gameState.turnNickname}...`;
            break;
        default:
            playButton.disabled = true; playButton.textContent = 'Ожидание...';
    }
    draw();
}

function drawCard(x, y, card) { const width = 70; const height = 100; const color = (card.suit === '♥' || card.suit === '♦') ? 'red' : 'black'; ctx.fillStyle = 'white'; ctx.strokeStyle = 'black'; ctx.lineWidth = 1; ctx.fillRect(x, y, width, height); ctx.strokeRect(x, y, width, height); ctx.fillStyle = color; ctx.font = '20px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`${card.rank}${card.suit}`, x + width / 2, y + height / 2); }
function drawDeck(x, y, cardCount, isTurn) { if (cardCount === undefined) return; const width = 70; const height = 100; if (isTurn && gameState.status === 'in_progress') { ctx.fillStyle = 'gold'; ctx.fillRect(x - 5, y - 5, width + 10, height + 10); } ctx.fillStyle = '#555'; ctx.fillRect(x, y, width, height); ctx.strokeStyle = 'white'; ctx.lineWidth = 2; ctx.strokeRect(x, y, width, height); ctx.fillStyle = 'blue'; ctx.fillRect(x + 5, y + 5, width - 10, height - 10); ctx.fillStyle = 'white'; ctx.font = '24px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(cardCount, x + width / 2, y + height / 2); }

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!gameState.myId) return;
    const isMyTurn = gameState.turn === gameState.myId;
    const opponentY = 50; const myY = 250;
    drawDeck(30, opponentY, gameState.opponentCardCount, !isMyTurn);
    drawDeck(canvas.width - 100, myY, gameState.myCardCount, isMyTurn);
    if (gameState.cardsOnTable && gameState.cardsOnTable.length > 0) {
        gameState.cardsOnTable.forEach(card => {
            let cardX, cardY = 150;
            if (card.playedBy === gameState.myId) cardX = canvas.width - 200;
            else cardX = 130;
            drawCard(cardX, cardY, card);
        });
    }
    if (gameState.warPileCount > 0) { ctx.fillStyle = 'white'; ctx.font = '16px Arial'; ctx.textAlign = 'center'; ctx.fillText(`В банке спора: ${gameState.warPileCount} карт`, canvas.width / 2, 20); }
}