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
  return {
    ws, score: 0, shields: 0, safe: false, negate: false, submitted: false, hp: 60,
    stun: 0, freeze: 0, parts: [], board: [], prevBoard: [],
    bonus: 0, lethalShield: false, certUsed: false
  };
}

function cleanParts(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, 40).map(x => ({
    uid: Math.max(0, Math.min(999999, Number(x && x.uid) || 0)),
    dmg: Math.max(0, Math.min(100000, Math.round(Number(x && x.dmg) || 0))),
    name: String((x && x.name) || '').slice(0, 24)
  }));
}

function cleanBoard(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, 60).map(x => ({
    cardId: String((x && x.cardId) || '').slice(0, 40),
    golden: !!(x && x.golden),
    x: Number(x && x.x) || 0,
    y: Number(x && x.y) || 0,
    rot: Number(x && x.rot) || 0
  })).filter(x => x.cardId);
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
  if (room.auction && room.auction.timer) { clearTimeout(room.auction.timer); room.auction = null; }
  if (!room.players.length) rooms.delete(room.code);
  else setTimeout(() => {
    if (room.ended && room.players.every(p => !p.ws || p.ws.readyState !== 1)) rooms.delete(room.code);
  }, 10 * 60 * 1000).unref();
}

function pickDisabled(attacker, target) {
  const parts = target.parts || [];
  const used = new Set();
  const picked = [];
  const stunCount = Math.max(0, Math.min(20, attacker.stun || 0));
  const freezeCount = Math.max(0, Math.min(20, attacker.freeze || 0));
  // 闪光弹只会命中会造成伤害的武器
  const dmgPool = parts.filter(x => x.dmg > 0);
  for (let i = 0; i < stunCount && dmgPool.length; i++) {
    const idx = Math.floor(Math.random() * dmgPool.length);
    const pick = dmgPool.splice(idx, 1)[0];
    used.add(pick.uid);
    picked.push({ uid: pick.uid, name: pick.name, dmg: pick.dmg, kind: 'flash' });
  }
  // 冰霜法杖可能冰冻到没有伤害的武器
  const allPool = parts.filter(x => !used.has(x.uid));
  for (let i = 0; i < freezeCount && allPool.length; i++) {
    const idx = Math.floor(Math.random() * allPool.length);
    const pick = allPool.splice(idx, 1)[0];
    used.add(pick.uid);
    picked.push({ uid: pick.uid, name: pick.name, dmg: pick.dmg, kind: 'frost' });
  }
  return picked;
}

// 3 阶以上可拍卖卡牌
const AUCTION_CARD_IDS = [
  'fire_arrow', 'fan', 'square_shield', 'lucky_dice', 'crossbow', 'guandao',
  'shadow_dagger', 'catapult', 'hammer', 'serpent_spear', 'twin_swords', 'halberd',
  'ice_arrow', 'yangyouji', 'poison_dagger', 'explosive_dice', 'revolver', 'magazine',
  'gatling', 'sniper', 'super_dice', 'banner', 'drum', 'grenade', 'flashbang',
  'frost_staff', 'scope', 'moneybag', 'sickle',
  'sleeve_dagger', 'whetstone', 'quiver', 'ammo_box', 'long_halberd', 'loaded_dice',
  'bounty_hunter', 'abacus', 'hand_cannon', 'empty_fort', 'black_market',
  'lone_hero', 'battle_array', 'dagger_master', 'arrow_rain', 'double_barrel',
  'flail', 'piercing_arrow', 'merchant_guild', 'gem_cutter', 'dice_fate',
  'all_out', 'wedge', 'last_stand', 'shadow_strike', 'gem_resonance',
  'dice_god', 'arsenal'
];

function auctionPool() {
  const pool = AUCTION_CARD_IDS.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  return pool.slice(0, 6);
}

function resolveAuction(room) {
  if (!room || !room.auction) return;
  const au = room.auction;
  room.auction = null;
  if (au.timer) clearTimeout(au.timer);
  const b0 = au.bids[0];
  const b1 = au.bids[1];
  const bid0 = b0 ? b0.bid : 0;
  const bid1 = b1 ? b1.bid : 0;
  let winner = null;
  if (bid0 > bid1) winner = 0;
  else if (bid1 > bid0) winner = 1;
  const pick = winner === 0 ? b0 : (winner === 1 ? b1 : null);
  const cardId = pick ? (au.pool[pick.cardIndex] || null) : null;
  room.players.forEach((p, i) => {
    const won = winner === i;
    send(p.ws, {
      type: 'auctionResult',
      round: au.round,
      winner: winner == null ? 'tie' : (won ? 'you' : 'opponent'),
      cardId: cardId,
      bid: winner == null ? 0 : (winner === 0 ? bid0 : bid1),
      yourBid: i === 0 ? bid0 : bid1,
      oppBid: i === 0 ? bid1 : bid0
    });
  });
}

function resolveRoom(room) {
  const p1 = room.players[0];
  const p2 = room.players[1];
  const disabled1 = pickDisabled(p2, p1);
  const disabled2 = pickDisabled(p1, p2);
  const score1 = Math.max(0, p1.score - disabled1.reduce((s, x) => s + x.dmg, 0));
  const score2 = Math.max(0, p2.score - disabled2.reduce((s, x) => s + x.dmg, 0));
  // 伤害节奏：1~3 回合 5；4~5 回合 10；6~9 回合 15；10 回合起 20
  const base = room.round <= 3 ? 5 : (room.round <= 5 ? 10 : (room.round <= 9 ? 15 : 20));
  let outcome = score1 > score2 ? 'p1' : (score2 > score1 ? 'p2' : 'tie');
  let damage1 = 0;
  let damage2 = 0;
  let safe1 = false;
  let safe2 = false;
  let negated1 = false;
  let negated2 = false;
  let cert1 = false;
  let cert2 = false;

  // 结算失败方受到的伤害（含利刃追加、护盾抵消、护身符、丹书铁卷）
  function takeDamage(target, bonus, negate, lethalShield) {
    let dmg = Math.max(0, base - target.shields) + Math.max(0, bonus || 0);
    let negated = false;
    if (dmg > 0 && negate) { dmg = 0; negated = true; }
    let cert = false;
    if (dmg > 0 && dmg >= target.hp && lethalShield && target.lethalShield && !target.certUsed) {
      dmg = 0;
      cert = true;
      target.certUsed = true;
    }
    target.hp = Math.max(0, target.hp - dmg);
    return { dmg: dmg, negated: negated, cert: cert };
  }

  if (outcome === 'p1') {
    if (p2.safe) {
      outcome = 'tie';
      safe2 = true;
    } else {
      const r = takeDamage(p2, p1.bonus, p2.negate, p2.lethalShield);
      damage2 = r.dmg; negated2 = r.negated; cert2 = r.cert;
    }
  } else if (outcome === 'p2') {
    if (p1.safe) {
      outcome = 'tie';
      safe1 = true;
    } else {
      const r = takeDamage(p1, p2.bonus, p1.negate, p1.lethalShield);
      damage1 = r.dmg; negated1 = r.negated; cert1 = r.cert;
    }
  }

  const gameOver = p1.hp <= 0 || p2.hp <= 0;
  let winner = null;
  if (gameOver) {
    if (p1.hp <= 0 && p2.hp <= 0) winner = 'draw';
    else winner = p1.hp > 0 ? 'p1' : 'p2';
  }

  // 下一回合是第 5/10 回合时，开启拍卖会
  let nextAuction = null;
  if (!gameOver && (room.round + 1 === 5 || room.round + 1 === 10)) {
    if (room.auction && room.auction.timer) clearTimeout(room.auction.timer);
    const au = { round: room.round + 1, pool: auctionPool(), bids: [null, null], timer: null };
    au.timer = setTimeout(function () { resolveAuction(room); }, 45000);
    room.auction = au;
    nextAuction = { round: au.round, pool: au.pool };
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
      yourScore: i === 0 ? score1 : score2,
      oppScore: i === 0 ? score2 : score1,
      disabled: (i === 0 ? disabled1 : disabled2).map(x => ({ name: x.name, kind: x.kind })),
      oppBoard: (i === 0 ? p2.prevBoard : p1.prevBoard) || [],
      outcome: myOutcome,
      damageTaken: i === 0 ? damage1 : damage2,
      damageDealt: i === 0 ? damage2 : damage1,
      yourHp: me.hp,
      oppHp: opp.hp,
      safeUsed: i === 0 ? safe1 : safe2,
      negatedByYou: i === 0 ? negated1 : negated2,
      certSaved: i === 0 ? cert1 : cert2,
      auction: nextAuction,
      gameOver,
      winner: gameOver ? (winner === 'draw' ? 'draw' : (winner === 'p1') === (i === 0) ? 'you' : 'opponent') : null
    };
  };

  send(p1.ws, makeResult(0));
  send(p2.ws, makeResult(1));

  room.players.forEach(p => {
    p.prevBoard = p.board || [];
    p.score = 0;
    p.shields = 0;
    p.safe = false;
    p.negate = false;
    p.submitted = false;
    p.bonus = 0;
    p.lethalShield = false;
    p.stun = 0;
    p.freeze = 0;
    p.parts = [];
    p.board = [];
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
        hp: 60,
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
    if (Number.isFinite(hp)) player.hp = Math.max(1, Math.min(60, Math.round(hp)));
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

  // 拍卖出价
  if (msg.type === 'auctionBid') {
    if (!room.auction) return;
    if (Number(msg.round) !== room.auction.round) return;
    if (room.auction.bids[idx]) return;
    const cardIndex = Math.max(0, Math.min(5, Math.floor(Number(msg.cardIndex) || 0)));
    const bid = Math.max(0, Math.min(999, Math.floor(Number(msg.bid) || 0)));
    room.auction.bids[idx] = { cardIndex: cardIndex, bid: bid };
    if (room.auction.bids[0] && room.auction.bids[1]) resolveAuction(room);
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
    player.bonus = Math.max(0, Math.min(999, Math.round(Number(msg.bonus) || 0)));
    player.lethalShield = !!msg.lethalShield;
    player.stun = Math.max(0, Math.min(20, Math.round(Number(msg.stun) || 0)));
    player.freeze = Math.max(0, Math.min(20, Math.round(Number(msg.freeze) || 0)));
    player.parts = cleanParts(msg.parts);
    player.board = cleanBoard(msg.board);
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
