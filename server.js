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

function newPlayer(ws, maxHp) {
  const cap = Math.max(1, Math.min(200, Math.round(Number(maxHp) || 60)));
  return {
    ws, score: 0, shields: 0, lossReduction: 0, safe: false, negate: false, submitted: false,
    hp: cap, maxHp: cap,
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

// 可拍卖卡牌：起拍价 = 商店原价
const AUCTION_CARDS = [
  { id: 'fire_arrow', price: 3 }, { id: 'fan', price: 3 }, { id: 'square_shield', price: 3 },
  { id: 'lucky_dice', price: 1 }, { id: 'crossbow', price: 3 }, { id: 'guandao', price: 3 },
  { id: 'shadow_dagger', price: 4 }, { id: 'catapult', price: 4 }, { id: 'hammer', price: 3 },
  { id: 'serpent_spear', price: 4 }, { id: 'twin_swords', price: 4 }, { id: 'halberd', price: 4 },
  { id: 'flame_spear', price: 4 },
  { id: 'ice_arrow', price: 3 }, { id: 'yangyouji', price: 5 }, { id: 'poison_dagger', price: 4 },
  { id: 'explosive_dice', price: 4 }, { id: 'revolver', price: 5 }, { id: 'magazine', price: 4 },
  { id: 'gatling', price: 10 }, { id: 'sniper', price: 8 }, { id: 'super_dice', price: 7 },
  { id: 'banner', price: 10 }, { id: 'drum', price: 8 }, { id: 'grenade', price: 6 },
  { id: 'flashbang', price: 6 }, { id: 'frost_staff', price: 10 }, { id: 'scope', price: 5 },
  { id: 'moneybag', price: 3 }, { id: 'sickle', price: 5 }, { id: 'sleeve_dagger', price: 2 },
  { id: 'whetstone', price: 2 }, { id: 'quiver', price: 2 }, { id: 'ammo_box', price: 2 },
  { id: 'powder_flask', price: 2 }, { id: 'nunchaku', price: 2 }, { id: 'iron_fist', price: 2 },
  { id: 'fist_manual', price: 3 }, { id: 'blind_box', price: 4 }, { id: 'pear_rain', price: 5 },
  { id: 'element_crucible', price: 3 },
  { id: 'ranged_pouch', price: 3 }, { id: 'shield_bash', price: 3 }, { id: 'dice_cup', price: 4 },
  { id: 'long_halberd', price: 3 }, { id: 'loaded_dice', price: 2 }, { id: 'bounty_hunter', price: 3 },
  { id: 'abacus', price: 3 }, { id: 'hand_cannon', price: 3 }, { id: 'empty_fort', price: 2 },
  { id: 'black_market', price: 2 }, { id: 'lone_hero', price: 4 }, { id: 'battle_array', price: 4 },
  { id: 'dagger_master', price: 5 }, { id: 'arrow_rain', price: 5 }, { id: 'double_barrel', price: 5 },
  { id: 'flail', price: 5 }, { id: 'piercing_arrow', price: 4 }, { id: 'merchant_guild', price: 5 },
  { id: 'gem_cutter', price: 5 }, { id: 'dice_fate', price: 4 }, { id: 'all_out', price: 5 },
  { id: 'wedge', price: 4 }, { id: 'last_stand', price: 4 }, { id: 'shadow_strike', price: 5 },
  { id: 'gem_resonance', price: 5 }, { id: 'dice_god', price: 7 }, { id: 'arsenal', price: 8 },
  { id: 'overlord_spear', price: 9 }, { id: 'teng_jia', price: 3 }
];

function auctionPool() {
  const pool = AUCTION_CARDS.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  return pool.slice(0, 6).map(function (c) { return c.id; });
}

function auctionCardPrice(cardId) {
  for (const c of AUCTION_CARDS) if (c.id === cardId) return c.price;
  return 1;
}

function clearAuctionTimer(room) {
  if (room && room.auction && room.auction.timer) {
    clearTimeout(room.auction.timer);
    room.auction.timer = null;
  }
}

function auctionSetTimer(room, ms, fn) {
  const au = room.auction;
  if (!au) return;
  clearAuctionTimer(room);
  au.timer = setTimeout(fn, ms);
}

function auctionBroadcastSelect(room) {
  const au = room.auction;
  if (!au) return;
  room.players.forEach((p, i) => {
    send(p.ws, {
      type: 'auctionUpdate', phase: 'select', round: au.round, pool: au.pool,
      youSelected: au.selections[i] != null,
      oppSelected: au.selections[1 - i] != null,
      secondsLeft: 30
    });
  });
}

function auctionBroadcastBid(room) {
  const au = room.auction;
  if (!au) return;
  room.players.forEach((p, i) => {
    send(p.ws, {
      type: 'auctionUpdate', phase: 'bid', round: au.round, pool: au.pool,
      cardId: au.cardId, currentPrice: au.currentPrice,
      highBidder: au.highBidder, turn: au.turn, secondsLeft: 20
    });
  });
}

function auctionFinishDeals(room, deals) {
  const au = room.auction;
  if (!au) return;
  clearAuctionTimer(room);
  const pool = au.pool;
  const round = au.round;
  room.auction = null;
  room.players.forEach((p, i) => {
    const mine = deals.find(d => d.who === i);
    const other = deals.find(d => d.who !== i);
    send(p.ws, {
      type: 'auctionResult', round: round, pool: pool,
      yourCard: mine ? pool[mine.cardIndex] : null,
      yourPrice: mine ? mine.price : 0,
      oppCard: other ? pool[other.cardIndex] : null,
      oppPrice: other ? other.price : 0,
      bidCard: null, bidWinner: null, bidPrice: 0
    });
  });
}

function auctionFinishBid(room, winner, price) {
  const au = room.auction;
  if (!au) return;
  clearAuctionTimer(room);
  const pool = au.pool;
  const round = au.round;
  const cardId = au.cardId;
  room.auction = null;
  room.players.forEach((p, i) => {
    const won = i === winner;
    send(p.ws, {
      type: 'auctionResult', round: round, pool: pool,
      yourCard: won ? cardId : null,
      yourPrice: won ? price : 0,
      oppCard: won ? null : cardId,
      oppPrice: won ? 0 : price,
      bidCard: cardId,
      bidWinner: won ? 'you' : 'opponent',
      bidPrice: price
    });
  });
}

function auctionStartBidding(room, cardIndex) {
  const au = room.auction;
  if (!au) return;
  au.phase = 'bid';
  au.cardId = au.pool[cardIndex];
  au.currentPrice = auctionCardPrice(au.cardId);
  au.highBidder = null;
  au.turn = Math.random() < 0.5 ? 0 : 1;
  auctionBroadcastBid(room);
  auctionSetTimer(room, 20000, function () { auctionAutoPass(room); });
}

function auctionResolveSelect(room) {
  const au = room.auction;
  if (!au) return;
  const a = au.selections[0];
  const b = au.selections[1];
  if (a == null || b == null) return;
  if (a < 0 && b < 0) {
    auctionFinishDeals(room, []);
    return;
  }
  if (a < 0 || b < 0) {
    const who = a < 0 ? 1 : 0;
    const idx = who === 0 ? a : b;
    auctionFinishDeals(room, [{ who: who, cardIndex: idx, price: auctionCardPrice(au.pool[idx]) }]);
    return;
  }
  if (a !== b) {
    auctionFinishDeals(room, [
      { who: 0, cardIndex: a, price: auctionCardPrice(au.pool[a]) },
      { who: 1, cardIndex: b, price: auctionCardPrice(au.pool[b]) }
    ]);
    return;
  }
  auctionStartBidding(room, a);
}

function auctionAutoPass(room) {
  const au = room.auction;
  if (!au) return;
  if (au.phase === 'select') {
    // 选牌超时按放弃处理
    for (let i = 0; i < 2; i++) if (au.selections[i] == null) au.selections[i] = -1;
    auctionResolveSelect(room);
    return;
  }
  if (au.phase === 'bid') {
    const loser = au.turn;
    const winner = au.highBidder != null ? au.highBidder : 1 - loser;
    auctionFinishBid(room, winner, au.currentPrice);
  }
}

function auctionStart(room) {
  clearAuctionTimer(room);
  const au = {
    round: room.round + 1,
    pool: auctionPool(),
    phase: 'select',
    selections: [null, null],
    currentPrice: 0,
    highBidder: null,
    turn: null,
    cardId: null,
    timer: null
  };
  room.auction = au;
  auctionSetTimer(room, 30000, function () { auctionAutoPass(room); });
  return { round: au.round, pool: au.pool };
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
    let dmg = Math.max(0, base - target.shields - (target.lossReduction || 0)) + Math.max(0, bonus || 0);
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
    nextAuction = auctionStart(room);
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
    p.lossReduction = 0;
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
    const room = { code, players: [newPlayer(ws, msg.maxHp)], round: 1, started: false, ended: false };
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
    room.players.push(newPlayer(ws, msg.maxHp));
    ws.roomCode = code;
    room.started = true;
    room.players.forEach((p, i) => {
      const other = room.players[1 - i];
      send(p.ws, {
        type: 'start',
        code,
        you: i,
        round: 1,
        hp: p.hp,
        oppHp: other ? other.hp : p.hp,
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
    if (Number.isFinite(hp)) player.hp = Math.max(1, Math.min(player.maxHp || 60, Math.round(hp)));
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

  // 拍卖：选牌
  if (msg.type === 'auctionSelect') {
    const au = room.auction;
    if (!au || au.phase !== 'select') return;
    if (Number(msg.round) !== au.round) return;
    if (au.selections[idx] != null) return;
    let cardIndex = Math.floor(Number(msg.cardIndex));
    if (!Number.isFinite(cardIndex)) return;
    cardIndex = Math.max(-1, Math.min(5, cardIndex));
    au.selections[idx] = cardIndex;
    auctionBroadcastSelect(room);
    if (au.selections[0] != null && au.selections[1] != null) auctionResolveSelect(room);
    return;
  }

  // 拍卖：实时加价
  if (msg.type === 'auctionRaise') {
    const au = room.auction;
    if (!au || au.phase !== 'bid') return;
    if (Number(msg.round) !== au.round) return;
    if (au.turn !== idx) return;
    const price = Math.floor(Number(msg.price) || 0);
    if (price <= au.currentPrice || price > 999) return;
    au.currentPrice = price;
    au.highBidder = idx;
    au.turn = 1 - idx;
    auctionBroadcastBid(room);
    auctionSetTimer(room, 20000, function () { auctionAutoPass(room); });
    return;
  }

  // 拍卖：放弃
  if (msg.type === 'auctionPass') {
    const au = room.auction;
    if (!au || au.phase !== 'bid') return;
    if (Number(msg.round) !== au.round) return;
    if (au.turn !== idx) return;
    const winner = au.highBidder != null ? au.highBidder : 1 - idx;
    auctionFinishBid(room, winner, au.currentPrice);
    return;
  }

  // 取消准备：在对手提交前允许撤回本回合的提交
  if (msg.type === 'unsubmit') {
    if (!player.submitted || room.ended) return;
    // 双方都已提交时回合马上结算，不能再撤回
    if (room.players.every(p => p.submitted)) return;
    player.submitted = false;
    send(ws, { type: 'unsubmitted', round: room.round });
    const other = room.players[1 - idx];
    if (other) send(other.ws, { type: 'opponentUnready' });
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
    player.lossReduction = Math.max(0, Math.min(20, Math.round(Number(msg.lossReduction) || 0)));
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
