const WebSocket = require('ws');
const URL = process.env.WS_URL || 'ws://127.0.0.1:3000/ws';

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
  console.log('ok - ' + msg);
}

function makeClient() {
  const ws = new WebSocket(URL);
  const queue = [];
  const waiters = [];
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
    if (waiters.length) waiters.shift()(msg);
    else queue.push(msg);
  });
  return {
    ws,
    open() { return new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); }); },
    send(obj) { ws.send(JSON.stringify(obj)); },
    next() {
      if (queue.length) return Promise.resolve(queue.shift());
      return new Promise(res => waiters.push(res));
    },
    close() { try { ws.close(); } catch (e) {} }
  };
}

(async () => {
  const a = makeClient();
  const b = makeClient();
  await Promise.all([a.open(), b.open()]);

  a.send({ type: 'create' });
  const created = await a.next();
  assert(created.type === 'created' && /^\d{4}$/.test(created.code), '创建 4 位房间号：' + created.code);

  b.send({ type: 'join', code: created.code });
  const [startA, startB] = await Promise.all([a.next(), b.next()]);
  assert(startA.type === 'start' && startA.you === 0, '房主收到 start（玩家 1）');
  assert(startB.type === 'start' && startB.you === 1, '加入者收到 start（玩家 2）');

  // 第 1 回合：A 10 分，B 5 分，B 扣 5
  a.send({ type: 'submit', round: 1, score: 10, shields: 0 });
  assert((await a.next()).type === 'waiting', '首位提交后进入等待');
  b.send({ type: 'submit', round: 1, score: 5, shields: 0 });
  const [r1a, r1b] = await Promise.all([a.next(), b.next()]);
  assert(r1a.outcome === 'win' && r1a.oppHp === 95, 'A 第 1 回合获胜，对手剩 95');
  assert(r1b.outcome === 'lose' && r1b.damageTaken === 5 && r1b.yourHp === 95, 'B 第 1 回合扣 5 点');

  // 第 2 回合：B 用免战牌，低分也平局
  a.send({ type: 'submit', round: 2, score: 10, shields: 0 });
  await a.next();
  b.send({ type: 'submit', round: 2, score: 5, safe: true });
  const [r2a, r2b] = await Promise.all([a.next(), b.next()]);
  assert(r2a.outcome === 'tie' && r2b.outcome === 'tie' && r2b.safeUsed, '免战牌把失败改成平局');
  assert(r2b.yourHp === 95, '免战牌不扣血');

  // 第 3 回合：B 有 3 点护盾，只扣 2
  a.send({ type: 'submit', round: 3, score: 10, shields: 0 });
  await a.next();
  b.send({ type: 'submit', round: 3, score: 5, shields: 3 });
  const [, r3b] = await Promise.all([a.next(), b.next()]);
  assert(r3b.outcome === 'lose' && r3b.damageTaken === 2 && r3b.yourHp === 93, '护盾抵消后扣 2 点（HP 93）');

  // 第 4 回合：B 用护身符，本次伤害归零
  a.send({ type: 'submit', round: 4, score: 10, shields: 0 });
  await a.next();
  b.send({ type: 'submit', round: 4, score: 5, negate: true });
  const [r4a, r4b] = await Promise.all([a.next(), b.next()]);
  assert(r4b.outcome === 'lose' && r4b.damageTaken === 0 && r4b.negatedByYou, '护身符抵消伤害');
  assert(r4a.damageDealt === 0 && r4a.oppHp === 93, '对手视角伤害为 0');

  // 第 5 回合：B 同步到 1 血，再输一次，游戏结束
  b.send({ type: 'syncHp', hp: 1 });
  a.send({ type: 'submit', round: 5, score: 10, shields: 0 });
  await a.next();
  b.send({ type: 'submit', round: 5, score: 5 });
  const [r5a, r5b] = await Promise.all([a.next(), b.next()]);
  assert(r5a.gameOver && r5a.winner === 'you', '服务器判定 A 胜利');
  assert(r5b.gameOver && r5b.winner === 'opponent' && r5b.yourHp === 0, 'B 血量归零并收到失败');

  // 对手离开通知
  const c = makeClient();
  const d = makeClient();
  await Promise.all([c.open(), d.open()]);
  c.send({ type: 'create' });
  const created2 = await c.next();
  d.send({ type: 'join', code: created2.code });
  await Promise.all([c.next(), d.next()]);
  c.close();
  const left = await d.next();
  assert(left.type === 'opponentLeft', '对手断线会通知另一方');
  d.close();

  console.log('SERVER TEST DONE');
  process.exit(0);
})().catch(err => {
  console.error(err);
  process.exit(1);
});
