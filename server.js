const WebSocket = require('ws');
const http = require('http'); // ДОБАВЛЕНО: модуль для создания HTTP сервера
const fs = require('fs');     // ДОБАВЛЕНО: модуль для чтения файлов
const path = require('path'); // ДОБАВЛЕНО: модуль для работы с путями к файлам

// Сервер слушает порт от хостинга или 8080 по умолчанию
const PORT = process.env.PORT || 8080;

// ДОБАВЛЕНО: Создаем обычный HTTP сервер
const server = http.createServer((req, res) => {
    // Эта функция будет обрабатывать запросы от браузера за файлами
    let filePath = path.join(__dirname, req.url === '/' ? 'index.html' : req.url);
    let contentType = 'text/html';

    if (filePath.endsWith('.js')) {
        contentType = 'text/javascript';
    }

    fs.readFile(filePath, (err, content) => {
        if (err) {
            // Если файл не найден, отправляем ошибку 404
            res.writeHead(404);
            res.end('File not found');
        } else {
            // Если файл найден, отправляем его браузеру
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

// ИЗМЕНЕНИЕ: Создаем WebSocket сервер и "прикрепляем" его к нашему HTTP серверу
const wss = new WebSocket.Server({ server });

let gameState = {};
const clients = new Map();

// ... ВСЯ ОСТАЛЬНАЯ ЛОГИКА ИГРЫ ОСТАЕТСЯ БЕЗ ИЗМЕНЕНИЙ ...
// (Код ниже полностью идентичен предыдущей версии)

function resetGame() { /* ... */ }
function createDeck() { /* ... */ }
function shuffleDeck(deck) { /* ... */ }
function startGame() { /* ... */ }
function handleTurn(playerId) { /* ... */ }
function resolveRound() { /* ... */ }
function endGame() { /* ... */ }
function broadcastGameState() { /* ... */ }

resetGame();

// ИЗМЕНЕНИЕ: Запускаем наш главный HTTP сервер, который теперь умеет все
server.listen(PORT, () => {
    console.log(`Сервер запущен на порту ${PORT}...`);
});

// --- Вставьте сюда весь остальной код из вашего server.js ---
// Чтобы не было ошибки, я скопирую его для вас ниже.

function resetGame() {
    gameState = {
        status: 'waiting', players: {}, turn: null, roundState: 'waiting_for_first',
        cardsOnTable: [], warPile: [], message: 'Ожидание второго игрока...',
    };
    console.log("Игра сброшена.");
}

wss.on('connection', ws => {
    ws.on('message', message => {
        const data = JSON.parse(message);
        if (data.type === 'register') {
            if (clients.size >= 2) {
                ws.send(JSON.stringify({ type: 'error', message: 'Игра уже заполнена.' }));
                ws.close(); return;
            }
            for (const clientData of clients.values()) {
                if (clientData.nickname === data.nickname) {
                    ws.send(JSON.stringify({ type: 'error', message: 'Этот никнейм уже занят.' }));
                    ws.close(); return;
                }
            }
            const id = `player${clients.size + 1}`;
            clients.set(ws, { id, nickname: data.nickname });
            console.log(`Игрок ${id} (${data.nickname}) подключился.`);
            if (clients.size === 2) startGame();
            broadcastGameState();
        }
        if (data.type === 'playTurn') {
            const clientData = clients.get(ws);
            if (clientData && gameState.status === 'in_progress' && gameState.turn === clientData.id) {
                handleTurn(clientData.id);
            }
        }
    });
    ws.on('close', () => {
        const clientData = clients.get(ws);
        if (clientData) {
            console.log(`Игрок ${clientData.id} (${clientData.nickname}) отключился.`);
            clients.delete(ws);
            resetGame();
            broadcastGameState();
        }
    });
});

function createDeck() { const suits = ['♥', '♦', '♣', '♠']; const ranks = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']; return ranks.flatMap(rank => suits.map(suit => ({ suit, rank, value: ranks.indexOf(rank) }))); }
function shuffleDeck(deck) { for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } }

function startGame() {
    console.log('Начинаем игру!');
    const deck = createDeck(); shuffleDeck(deck);
    gameState.players = {};
    const playerClients = Array.from(clients.values());
    gameState.players[playerClients[0].id] = { deck: deck.slice(0, deck.length / 2), nickname: playerClients[0].nickname };
    gameState.players[playerClients[1].id] = { deck: deck.slice(deck.length / 2), nickname: playerClients[1].nickname };
    gameState.status = 'in_progress'; gameState.turn = playerClients[0].id; gameState.roundState = 'waiting_for_first';
    gameState.message = `Игра началась! Ходит ${gameState.players[gameState.turn].nickname}.`;
    gameState.cardsOnTable = []; gameState.warPile = [];
}

function handleTurn(playerId) {
    const player = gameState.players[playerId];
    if (player.deck.length === 0) { endGame(); broadcastGameState(); return; }
    const card = player.deck.shift();
    gameState.cardsOnTable.push({ ...card, playedBy: playerId });
    if (gameState.roundState === 'waiting_for_first') {
        const opponentId = Object.keys(gameState.players).find(pId => pId !== playerId);
        gameState.turn = opponentId; gameState.roundState = 'waiting_for_second';
        gameState.message = `Карта сыграна. Ход ${gameState.players[opponentId].nickname}.`;
    } else if (gameState.roundState === 'waiting_for_second') {
        setTimeout(resolveRound, 1000);
    }
    broadcastGameState();
}

function resolveRound() {
    const card1 = gameState.cardsOnTable[0]; const card2 = gameState.cardsOnTable[1];
    let winnerId = null;
    if (card1.value > card2.value) winnerId = card1.playedBy;
    else if (card2.value > card1.value) winnerId = card2.playedBy;
    if (winnerId) {
        const winner = gameState.players[winnerId];
        winner.deck.push(...gameState.cardsOnTable, ...gameState.warPile);
        gameState.message = `${winner.nickname} забирает взятку. Ход ${winner.nickname}.`;
        gameState.warPile = []; gameState.turn = winnerId;
    } else {
        gameState.warPile.push(...gameState.cardsOnTable);
        gameState.turn = card2.playedBy;
        gameState.message = `Спор! Карты откладываются. Ходит ${gameState.players[gameState.turn].nickname}.`;
    }
    gameState.cardsOnTable = []; gameState.roundState = 'waiting_for_first';
    if (gameState.players['player1'].deck.length === 0 || gameState.players['player2'].deck.length === 0) endGame();
    broadcastGameState();
}

function endGame() {
    gameState.status = 'game_over';
    const p1 = gameState.players[Object.keys(gameState.players)[0]]; const p2 = gameState.players[Object.keys(gameState.players)[1]];
    if (p1.deck.length === 0) { gameState.winner = p2.nickname; gameState.message = `Игра окончена! Победил ${p2.nickname}.`; } 
    else { gameState.winner = p1.nickname; gameState.message = `Игра окончена! Победил ${p1.nickname}.`; }
}

function broadcastGameState() {
    if (clients.size === 0) return;
    for (const [ws, clientData] of clients.entries()) {
        const myId = clientData.id;
        const stateForPlayer = { myId: myId, myNickname: clientData.nickname, myCardCount: gameState.players[myId]?.deck.length, opponentNickname: null, opponentCardCount: 0, players: Array.from(clients.values()).map(c => c.nickname), cardsOnTable: gameState.cardsOnTable, warPileCount: gameState.warPile.length, status: gameState.status, turn: gameState.turn, turnNickname: gameState.players[gameState.turn]?.nickname, message: gameState.message, winner: gameState.winner };
        if (gameState.status === 'in_progress' || gameState.status === 'game_over') {
            const opponentId = Object.keys(gameState.players).find(id => id !== myId);
            if (opponentId) { stateForPlayer.opponentNickname = gameState.players[opponentId].nickname; stateForPlayer.opponentCardCount = gameState.players[opponentId].deck.length; }
        }
        ws.send(JSON.stringify({ type: 'update', gameState: stateForPlayer }));
    }
}