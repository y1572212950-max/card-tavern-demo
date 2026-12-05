const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.apk': 'application/vnd.android.package-archive',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }
  let relative = urlPath === '/' ? '/index.html' : urlPath;
  relative = path.normalize(relative).replace(/^([/\\])+/, '');
  const full = path.join(ROOT, relative);
  if (!full.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(full);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (ext === '.html' || ext === '.css' || ext === '.js') headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map();

function send(ws, payload) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(payload)); } catch (e) {}
  }
}

function roomCode() {
  let code;
  do {
    code = String(1000 + Math.floor(Math.random() * 9000));
  } while (rooms.has(code));
  return code;
}

function newPlayer(ws) {
  return { ws, score: 0, shields: 0, safe: false, negate: false, submitted: false, hp: 100 };
}

function roomOf(ws) {
  return ws.roomCode ? rooms.get(ws.roomCode) : null;
}

function indexOfPlayer(room, ws) {
  return room ? room.players.findIndex(p => p.ws === ws) : -1;
}

function leaveRoom(ws, notify) {
  const room = roomOf(ws);
  if (!room) return;
  const idx = indexOfPlayer(room, ws);
  ws.roomCode = null;
  if (idx >= 0) room.players.splice(idx, 1);
  if (notify && room.players.length) {
    const other = room.players[0];
    send(other.ws, { type: 'opponentLeft' });
    other.ws.roomCode = null;
  }
  room.ended = true;
  if (!room.players.length) rooms.delete(room.code);
  else setTimeout(() => {
    if (room.ended && room.players.every(p => !p.ws || p.ws.readyState !== 1)) rooms.delete(room.code);
  }, 10 * 60 * 1000).unref();
}

function resolveRoom(room) {
  const p1 = room.players[0];
  const p2 = room.players[1];
  const base = room.round <= 3 ? 5 : (room.round <= 6 ? 10 : 15);
  let outcome = p1.score > p2.score ? 'p1' : (p2.score > p1.score ? 'p2' : 'tie');
  let damage1 = 0;
  let damage2 = 0;
  let safe1 = false;
  let safe2 = false;
  let negated1 = false;
  let negated2 = false;

  if (outcome === 'p1') {
    if (p2.safe) {
      outcome = 'tie';
      safe2 = true;
    } else {
      damage2 = Math.max(0, base - p2.shields);
      if (damage2 > 0 && p2.negate) { damage2 = 0; negated2 = true; }
      p2.hp = Math.max(0, p2.hp - damage2);
    }
  } else if (outcome === 'p2') {
    if (p1.safe) {
      outcome = 'tie';
      safe1 = true;
    } else {
      damage1 = Math.max(0, base - p1.shields);
      if (damage1 > 0 && p1.negate) { damage1 = 0; negated1 = true; }
      p1.hp = Math.max(0, p1.hp - damage1);
    }
  }

  const gameOver = p1.hp <= 0 || p2.hp <= 0;
  let winner = null;
  if (gameOver) {
    if (p1.hp <= 0 && p2.hp <= 0) winner = 'draw';
    else winner = p1.hp > 0 ? 'p1' : 'p2';
  }

  const makeResult = (i) => {
    const me = i === 0 ? p1 : p2;
    const opp = i === 0 ? p2 : p1;
    let myOutcome;
    if (outcome === 'tie') myOutcome = 'tie';
    else myOutcome = (outcome === 'p1') === (i === 0) ? 'win' : 'lose';
    return {
      type: 'roundResult',
      round: room.round,
      yourScore: me.score,
      oppScore: opp.score,
      outcome: myOutcome,
      damageTaken: i === 0 ? damage1 : damage2,
      damageDealt: i === 0 ? damage2 : damage1,
      yourHp: me.hp,
      oppHp: opp.hp,
      safeUsed: i === 0 ? safe1 : safe2,
      negatedByYou: i === 0 ? negated1 : negated2,
      gameOver,
      winner: gameOver ? (winner === 'draw' ? 'draw' : (winner === 'p1') === (i === 0) ? 'you' : 'opponent') : null
    };
  };

  send(p1.ws, makeResult(0));
  send(p2.ws, makeResult(1));

  room.players.forEach(p => {
    p.score = 0;
    p.shields = 0;
    p.safe = false;
    p.negate = false;
    p.submitted = false;
  });

  if (gameOver) room.ended = true;
  else room.round += 1;
}

function handleMessage(ws, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'create') {
    leaveRoom(ws, true);
    const code = roomCode();
    const room = { code, players: [newPlayer(ws)], round: 1, started: false, ended: false };
    rooms.set(code, room);
    ws.roomCode = code;
    send(ws, { type: 'created', code });
    return;
  }

  if (msg.type === 'join') {
    const code = String(msg.code || '').replace(/\D/g, '').slice(0, 4);
    const room = rooms.get(code);
    if (!room || room.started || room.ended || room.players.length >= 2) {
      send(ws, { type: 'error', message: '房间不存在或已满' });
      return;
    }
    leaveRoom(ws, true);
    room.players.push(newPlayer(ws));
    ws.roomCode = code;
    room.started = true;
    room.players.forEach((p, i) => {
      send(p.ws, {
        type: 'start',
        code,
        you: i,
        round: 1,
        hp: 100,
        opponentName: '玩家' + (i === 0 ? 2 : 1)
      });
    });
    return;
  }

  const room = roomOf(ws);
  if (!room || !room.started || room.ended) return;
  const idx = indexOfPlayer(room, ws);
  if (idx < 0) return;
  const player = room.players[idx];

  if (msg.type === 'syncHp') {
    const hp = Number(msg.hp);
    if (Number.isFinite(hp)) player.hp = Math.max(1, Math.min(100, Math.round(hp)));
    return;
  }

  // 帅棋：出售后由客户端申报，服务器直接判定该玩家本局胜利
  if (msg.type === 'kingWin') {
    if (room.ended) return;
    room.ended = true;
    room.players.forEach((p, i) => {
      send(p.ws, {
        type: 'kingWin',
        winner: i === idx ? 'you' : 'opponent',
        round: room.round
      });
    });
    return;
  }

  if (msg.type === 'submit') {
    if (player.submitted) return;
    if (Number(msg.round) !== room.round) {
      send(ws, { type: 'error', message: '回合不同步，请重新进入房间' });
      return;
    }
    player.score = Math.max(0, Math.min(1000000, Number(msg.score) || 0));
    player.shields = Math.max(0, Math.min(999, Number(msg.shields) || 0));
    player.safe = !!msg.safe;
    player.negate = !!msg.negate;
    player.submitted = true;
    if (!room.players.every(p => p.submitted)) {
      send(ws, { type: 'waiting' });
      return;
    }
    resolveRoom(room);
  }
}

wss.on('connection', (ws) => {
  ws.roomCode = null;
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
    try { handleMessage(ws, msg); } catch (e) {
      send(ws, { type: 'error', message: '服务器处理失败' });
    }
  });
  ws.on('close', () => leaveRoom(ws, true));
  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log('Card Tavern server listening on port ' + PORT);
});
