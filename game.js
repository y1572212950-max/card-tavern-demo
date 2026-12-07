/* ==========================================================
   格斗酒馆 · 组牌对决 DEMO
   单机可玩原型：组牌 / 商店 / 经济 / 任务 / 海克斯 / 自动战斗
   ========================================================== */
(function () {
  'use strict';

  // ------------------------- 常量 -------------------------
  const INV_LIMIT = 10;
  const MAX_HP = 60;
  const ROUND_TIME = 60;
  const REFRESH_BASE = 1;
  const ONLINE_DEFAULT_WS = 'wss://shiny-meme-69j5xvv7p97x39r4-3000.app.github.dev/ws';
  const LEVEL_COSTS = { 1: 5, 2: 7, 3: 8, 4: 10 };
  // 每级商店的各阶卡牌出现概率（百分比，1~5 阶）
  const SHOP_ODDS = {
    1: [100, 0, 0, 0, 0],
    2: [75, 25, 0, 0, 0],
    3: [55, 30, 15, 0, 0],
    4: [40, 32, 22, 6, 0],
    5: [30, 30, 25, 10, 5]
  };
  const AI_TARGET = [6, 10, 17, 27, 42, 60, 82, 108, 138, 172, 210, 252];

  // ------------------------- 卡牌库 -------------------------
  // 尺寸：w = 宽（列），h = 高（行）
  const CARD_DB = {
    short_sword: {
      name: '短剑', tier: 1, w: 1, h: 1, price: 1, icon: '🗡️',
      dmg: 3, hits: 1, melee: true,
      desc: '近战武器。造成 3 点伤害。'
    },
    long_sword: {
      name: '长剑', tier: 1, w: 2, h: 1, price: 2, icon: '⚔️',
      dmg: 6, hits: 1, melee: true,
      desc: '近战武器。造成 6 点伤害。'
    },
    spear: {
      name: '矛', tier: 1, w: 3, h: 1, price: 2, icon: '🔱',
      dmg: 3, hits: 2, melee: true,
      desc: '近战武器。造成 3×2 点伤害（攻击 2 次）。'
    },
    bow: {
      name: '弓', tier: 1, w: 2, h: 2, price: 3, icon: '🏹',
      dmg: 0, special: 'bow',
      desc: '远程武器。本身无伤害；场上有弓时，装备栏里所有箭都能发射。多把弓不叠加，任意一把金色弓即可让箭矢伤害翻倍。'
    },
    arrow: {
      name: '木箭', tier: 1, w: 1, h: 1, price: 1, icon: '➶',
      dmg: 7, special: 'arrow',
      desc: '远程弹药。造成 7 点伤害，需要场上有弓或相邻的连弩才能发射。'
    },
    axe: {
      name: '斧子', tier: 1, w: 3, h: 1, price: 2, icon: '🪓',
      dmg: 7, hits: 1, melee: true,
      desc: '近战武器。造成 7 点伤害。'
    },
    hand_axe: {
      name: '手斧', tier: 1, w: 1, h: 2, price: 1, icon: '🪓', iconArt: true,
      dmg: 4, hits: 1, melee: true,
      stat: '伤害 4',
      desc: '近战武器。造成 4 点伤害，占地小，开局势头好。'
    },
    knuckle: {
      name: '拳套', tier: 1, w: 1, h: 1, price: 1, icon: '🥊', iconArt: true,
      dmg: 2, hits: 2, melee: true, fist: true,
      stat: '伤害 2×2',
      desc: '近战武器 · 拳法。造成 2×2 点伤害；装备区每有 1 件其他拳法武器，每段伤害 +1（最多 +2）。'
    },
    wood_shield: {
      name: '木盾', tier: 1, w: 1, h: 2, price: 1, icon: '🛡️', iconArt: true,
      dmg: 0, special: 'shield', shield: 1,
      stat: '受伤减免 1',
      desc: '防御装备。你受到伤害时，抵消 1 点伤害。'
    },
    charm: {
      name: '平安符', tier: 2, w: 1, h: 1, price: 2, icon: '🧧', iconArt: true, handOnly: true,
      handEffect: { type: 'lossReduction', value: 1 },
      stat: '手牌：败后少扣 1 血（最多 -2）',
      desc: '手牌生效：留在手牌中时，你输掉战斗后少扣 1 点棋手生命，最多 -2。放到场上无效。'
    },
    ledger: {
      name: '账本', tier: 2, w: 1, h: 1, price: 2, icon: '📒', iconArt: true, handOnly: true,
      handEffect: { type: 'gold', value: 1 },
      stat: '手牌：每回合 +1 金（最多 +2）',
      desc: '手牌生效：留在手牌中时，每个回合开始时额外获得 1 金币，最多 +2。放到场上无效。'
    },
    throwing_knife: {
      name: '飞刀', tier: 1, w: 1, h: 1, price: 1, icon: '🔪', iconArt: true,
      dmg: 4, hits: 1, ranged: true,
      stat: '伤害 4',
      desc: '远程投掷武器。造成 4 点伤害。'
    },
    short_bow: {
      name: '短弓', tier: 1, w: 1, h: 2, price: 1, icon: '🏹', iconArt: true,
      dmg: 0, special: 'shortbow',
      stat: '发射相邻的箭',
      desc: '远程武器。本身无伤害，只发射相邻的箭。多把短弓不叠加，任意一把金色短弓即可让相邻箭矢伤害翻倍。'
    },

    dagger: {
      name: '匕首', tier: 2, w: 1, h: 2, price: 2, icon: '🔪',
      dmg: 3, hits: 3, melee: true,
      desc: '近战武器。造成 3×3 点伤害（攻击 3 次）。'
    },
    nunchaku: {
      name: '双节棍', tier: 2, w: 2, h: 1, price: 2, icon: '🥋', iconArt: true,
      dmg: 2, hits: 4, melee: true, fist: true,
      stat: '伤害 2×4',
      desc: '近战武器 · 拳法。造成 2×4 点伤害；装备区每有 1 件其他拳法武器，每段伤害 +1（最多 +2）。'
    },
    iron_fist: {
      name: '铁拳套', tier: 2, w: 1, h: 2, price: 2, icon: '🤜', iconArt: true,
      dmg: 3, hits: 3, melee: true, fist: true,
      stat: '伤害 3×3',
      desc: '近战武器 · 拳法。造成 3×3 点伤害；装备区每有 1 件其他拳法武器，每段伤害 +1（最多 +2）。'
    },
    dice: {
      name: '骰子', tier: 2, w: 1, h: 1, price: 1, icon: '🎲',
      dmg: 0, special: 'dice',
      desc: '投掷物。战斗时造成 1~6 点随机伤害。'
    },
    club: {
      name: '棍棒', tier: 2, w: 3, h: 1, price: 2, icon: '🏏',
      dmg: 8, hits: 1, melee: true,
      desc: '近战武器。造成 8 点伤害。'
    },
    mace: {
      name: '铁锤', tier: 2, w: 1, h: 2, price: 2, icon: '🔨', iconArt: true,
      dmg: 7, hits: 1, melee: true,
      stat: '伤害 7',
      desc: '近战武器。造成 7 点伤害。'
    },
    blade: {
      name: '刀', tier: 2, w: 2, h: 1, price: 2, icon: '🗡️',
      dmg: 0, special: 'blade', bonus: 1, meleeOnly: true,
      stat: '相邻近战武器 +1',
      desc: '辅助武器。相邻的近战武器伤害 +1；不再加成箭矢。'
    },
    shield: {
      name: '圆盾', tier: 2, w: 2, h: 2, price: 2, icon: '🛡️',
      dmg: 0, special: 'shield', shield: 2,
      desc: '防御装备。你受到伤害时，抵消 2 点伤害。'
    },
    guard_mirror: {
      name: '护心镜', tier: 2, w: 1, h: 1, price: 2, icon: '🪞', iconArt: true,
      dmg: 0, special: 'guard_mirror', lossReduction: 1,
      stat: '失败时少受 1 点伤害',
      desc: '防御装备。你输掉战斗时，少受 1 点生命伤害；金色护心镜少受 2 点。'
    },
    oil_flask: {
      name: '火油瓶', tier: 2, w: 1, h: 1, price: 2, icon: '🏺', iconArt: true,
      dmg: 6, hits: 1, ranged: true, element: 'burn',
      stat: '伤害 6 · 燃烧',
      desc: '远程投掷武器。造成 6 点燃烧伤害。'
    },
    short_gun: {
      name: '短铳', tier: 2, w: 1, h: 2, price: 2, icon: '🔫', iconArt: true,
      special: 'firearm', ammo: 2, bulletDmg: 4,
      stat: '2 发 × 4 伤害',
      desc: '火器。初始 2 发备弹，每发 4 点伤害；不受任何增伤效果影响。'
    },
    old_revolver: {
      name: '旧左轮', tier: 1, w: 1, h: 2, price: 2, icon: '🔫', iconArt: true, noShop: true,
      special: 'firearm', ammo: 3, bulletDmg: 5,
      stat: '3 发 × 5 伤害',
      desc: '火器。初始 3 发备弹，每发 5 点伤害；不受任何增伤效果影响。军火商开局专属。'
    },
    powder_flask: {
      name: '火药罐', tier: 2, w: 1, h: 1, price: 2, icon: '🧨', iconArt: true,
      special: 'ammo_box', ammoBonus: 4,
      stat: '相邻火器 +4 备弹',
      desc: '火器配件。为相邻的一个火器增加 4 发备弹（金色 +8）；本身不造成伤害。'
    },
    poison_arrow: {
      name: '毒箭', tier: 2, w: 1, h: 1, price: 2, icon: '☠️', iconArt: true,
      dmg: 12, special: 'arrow', element: 'poison',
      stat: '伤害 12 · 需弓/连弩 · 毒素',
      desc: '远程弹药。造成 12 点毒素伤害，需要场上有弓或相邻的连弩才能发射。'
    },

    // ---- 三级卡牌 ----
    fire_arrow: {
      name: '火矢箭', tier: 3, w: 1, h: 1, price: 3, icon: '🔥',
      dmg: 18, special: 'arrow', element: 'burn',
      stat: '伤害 18 · 需弓/连弩 · 燃烧',
      desc: '远程弹药。造成 18 点燃烧伤害，需要场上有弓或相邻的连弩才能发射。'
    },
    fan: {
      name: '羽扇', tier: 3, w: 2, h: 2, price: 3, icon: '🪶',
      dmg: 0, special: 'blade', bonus: 2,
      stat: '相邻武器 +2',
      desc: '辅助武器。相邻武器伤害 +2（木箭也吃加成，弓本身无伤害不生效）。'
    },
    square_shield: {
      name: '方盾', tier: 3, w: 2, h: 3, price: 3, icon: '🛡️',
      dmg: 0, special: 'shield', shield: 4, iconArt: true,
      stat: '受伤减免 4',
      desc: '防御装备。你受到伤害时，抵消 4 点伤害。'
    },
    teng_jia: {
      name: '藤甲', tier: 3, w: 1, h: 2, price: 3, icon: '🧥', iconArt: true,
      dmg: 0, special: 'teng_jia', lossReduction: 2,
      stat: '失败时少受 2 点伤害',
      desc: '防御装备。你输掉战斗时，少受 2 点生命伤害；金色藤甲少受 4 点。'
    },
    lucky_dice: {
      name: '幸运骰子', tier: 3, w: 1, h: 1, price: 1, icon: '🍀',
      dmg: 0, special: 'luck',
      stat: '骰子点数 +1',
      desc: '辅助投掷物。所有骰子的点数 +1；多个幸运骰子可叠加。'
    },
    crossbow: {
      name: '连弩', tier: 3, w: 1, h: 2, price: 3, icon: '🎯',
      dmg: 0, special: 'crossbow',
      stat: '发射相邻所有箭',
      desc: '远程武器。本身无伤害，发射所有相邻的箭。多把连弩不叠加，任意一把金色连弩即可让相邻箭矢伤害翻倍。'
    },
    guandao: {
      name: '关刀', tier: 3, w: 1, h: 3, price: 3, icon: '⚔️',
      dmg: 20, hits: 1, melee: true,
      adjacentExtraHits: { cardId: 'serpent_spear', hits: 1 },
      stat: '伤害 20 · 邻蛇矛额外一击',
      desc: '近战武器。造成 20 点伤害；若与蛇矛相邻，额外触发一次伤害（最多一次）。'
    },
    shadow_dagger: {
      name: '暗影匕首', tier: 3, w: 1, h: 2, price: 4, icon: '🗡️',
      dmg: 1, hits: 10, melee: true,
      stat: '伤害 1×10',
      desc: '近战武器。造成 1×10 点伤害（攻击 10 次）。'
    },
    catapult: {
      name: '投石车', tier: 3, w: 2, h: 3, price: 4, icon: '🪨',
      dmg: 35, hits: 1, ranged: true,
      stat: '伤害 35',
      desc: '远程武器。造成 35 点伤害。'
    },
    hammer: {
      name: '锤子', tier: 3, w: 1, h: 3, price: 3, icon: '🔨', iconArt: true,
      dmg: 10, hits: 1, melee: true, meleeAura: 1,
      stat: '伤害 10 · 全体近战 +1',
      desc: '近战武器。造成 10 点伤害；装备区所有近战武器伤害 +1（包含自身）。'
    },
    sleeve_dagger: {
      name: '袖剑', tier: 3, w: 1, h: 1, price: 2, icon: '🗡️', iconArt: true,
      dmg: 4, hits: 2, melee: true, daggerEngine: true,
      stat: '伤害 4×2 · 每把其他匕首 +1 次',
      desc: '近战武器。造成 4×2 点伤害；装备区每有 1 把其他匕首，攻击次数 +1（最多 +3）。'
    },
    whetstone: {
      name: '磨刀石', tier: 3, w: 1, h: 1, price: 2, icon: '🔧', iconArt: true,
      special: 'whetstone',
      stat: '相邻匕首攻击 +1 次（每把最多 +1）',
      desc: '辅助装备。相邻的匕首攻击次数 +1；每把匕首最多从磨刀石获得 +1 次攻击，多个磨刀石不叠加。金色磨刀石不额外提升效果。'
    },
    fist_manual: {
      name: '拳谱', tier: 3, w: 1, h: 1, price: 3, icon: '📜', iconArt: true,
      special: 'fist_manual',
      stat: '拳法武器攻击 +1 次（每件最多 +2）',
      desc: '辅助装备。所有拳法武器攻击次数 +1；每件拳法武器最多从拳谱获得 +2 次攻击，多名拳谱不额外叠加。金色拳谱直接提供 +2。'
    },
    blind_box: {
      name: '盲盒', tier: 3, w: 1, h: 1, price: 4, icon: '🎁', iconArt: true,
      special: 'blind_box',
      stat: '随机四级卡',
      desc: '购买后立即随机获得一张四级卡牌，开出后盲盒本身消失。'
    },
    whet_cloth: {
      name: '磨刀布', tier: 3, w: 1, h: 1, price: 3, icon: '🪥', iconArt: true, handOnly: true,
      handEffect: { type: 'melee', value: 1 },
      stat: '手牌：近战每段 +1（最多 +2）',
      desc: '手牌生效：留在手牌中时，所有近战武器每段伤害 +1，最多 +2。放到场上无效。'
    },
    quiver: {
      name: '箭袋', tier: 3, w: 1, h: 1, price: 2, icon: '🎒', iconArt: true,
      special: 'quiver',
      stat: '每 2 支箭，所有箭 +3（合计最多 +12）',
      desc: '辅助装备。装备区每有 2 支箭，所有箭伤害 +3；所有箭袋合计最多 +12，达到上限后多余的箭袋不再提升。金色箭袋的单袋加成 ×2，但仍受 +12 合计上限限制。'
    },
    ammo_box: {
      name: '弹药箱', tier: 3, w: 1, h: 1, price: 2, icon: '🗃️', iconArt: true,
      special: 'ammo_box',
      stat: '相邻火器 +8 备弹',
      desc: '火器配件。为相邻的一个火器增加 8 发备弹（加算，不受弹鼓倍率影响）。'
    },
    element_crucible: {
      name: '元素坩埚', tier: 3, w: 1, h: 1, price: 3, icon: '⚗️', iconArt: true,
      special: 'element_forge',
      stat: '元素武器每段 +2',
      desc: '辅助装备。所有带元素（燃烧 / 毒素 / 寒冰）的武器每段伤害 +2；金色坩埚 +4，可叠加。'
    },
    ranged_pouch: {
      name: '镖囊', tier: 3, w: 1, h: 1, price: 3, icon: '👝', iconArt: true,
      special: 'ranged_bag',
      stat: '相邻远程每段 +2',
      desc: '辅助装备。相邻的远程武器（飞刀、火油瓶、投石车等）每段伤害 +2；金色镖囊 +4。'
    },
    long_halberd: {
      name: '长戟', tier: 3, w: 1, h: 3, price: 3, icon: '🔱', iconArt: true,
      dmg: 10, hits: 2, melee: true, adjHammerHit: 1,
      stat: '伤害 10×2 · 邻锤子 +1 击',
      desc: '近战武器。造成 10×2 点伤害；若与锤子相邻，攻击次数 +1。'
    },
    loaded_dice: {
      name: '灌铅骰子', tier: 3, w: 1, h: 1, price: 2, icon: '🎲', iconArt: true,
      special: 'loaded_dice',
      stat: '所有骰子最小点数 +2',
      desc: '辅助投掷物。所有骰子的最小点数 +2，最多提升到当前骰子的最大点数；多个灌铅骰子可叠加。'
    },
    lucky_coin: {
      name: '幸运币', tier: 2, w: 1, h: 1, price: 2, icon: '🪙', iconArt: true, handOnly: true,
      handEffect: { type: 'diceMin', value: 1 },
      stat: '手牌：骰子最小点 +1（最多 +2）',
      desc: '手牌生效：留在手牌中时，所有骰子最小点数 +1，最多 +2。放到场上无效。'
    },
    bounty_hunter: {
      name: '赏金猎人', tier: 3, w: 1, h: 2, price: 3, icon: '🤠', iconArt: true,
      dmg: 8, hits: 2, melee: true, winGold: 2,
      stat: '伤害 8×2 · 获胜 +2 金币',
      desc: '近战武器。造成 8×2 点伤害；本回合获胜时获得 2 金币。'
    },
    abacus: {
      name: '算盘', tier: 3, w: 1, h: 1, price: 3, icon: '🧮', iconArt: true,
      special: 'abacus',
      stat: '每 5 金币，全体 +1（最多 +8）',
      desc: '辅助装备。战斗时每有 5 金币，所有武器伤害 +1，最多 +8。多张算盘不叠加（取最高）；金色不额外提升效果。'
    },
    hand_cannon: {
      name: '火铳', tier: 3, w: 2, h: 2, price: 3, icon: '💥', iconArt: true,
      special: 'firearm', ammo: 4, bulletDmg: 6,
      stat: '4 发 × 6 伤害',
      desc: '火器。初始 4 发备弹，每发 6 点伤害；不受任何增伤效果影响。'
    },
    empty_fort: {
      name: '空城计', tier: 3, w: 1, h: 1, price: 2, icon: '🏯', iconArt: true,
      special: 'empty_fort',
      stat: '没有其他近战时 +5 护盾',
      desc: '防御装备。若装备区没有其他近战武器，战斗时获得 5 点护盾。'
    },
    shield_bash: {
      name: '盾击', tier: 3, w: 1, h: 2, price: 3, icon: '🔰', iconArt: true,
      dmg: 8, hits: 1, melee: true, special: 'shield_bash', shield: 2,
      stat: '伤害 8 · 护盾 2',
      desc: '近战武器。造成 8 点伤害，同时为棋手提供 2 点护盾；金色卡伤害与护盾翻倍。'
    },
    black_market: {
      name: '黑市藏品', tier: 3, w: 1, h: 1, price: 2, icon: '💼', iconArt: true,
      special: 'black_market', goldPerRound: 1, sellGold: 3,
      stat: '每回合 +1 金币 · 出售 +3',
      desc: '物资。每个回合开始时获得 1 金币；出售时获得 3 金币。'
    },

    // ---- 四级卡牌 ----
    serpent_spear: {
      name: '蛇矛', tier: 4, w: 1, h: 3, price: 4, icon: '🐍',
      dmg: 25, hits: 2, melee: true,
      adjacentFlatBonus: { cardId: 'twin_swords', amount: 15 },
      stat: '伤害 25×2 · 邻双股剑 +15',
      desc: '近战武器。造成 25×2 点伤害；若与双股剑相邻，额外造成 15 点伤害。'
    },
    twin_swords: {
      name: '双股剑', tier: 4, w: 2, h: 2, price: 4, icon: '⚔️',
      dmg: 0, special: 'twin', bonus: 1,
      stat: '相邻武器攻击次数 +1',
      desc: '辅助武器。相邻武器的攻击次数 +1；多个双股剑可叠加。'
    },
    halberd: {
      name: '方天画戟', tier: 4, w: 1, h: 3, price: 4, icon: '🔱',
      dmg: 15, hits: 3, melee: true,
      stat: '伤害 15×3',
      desc: '近战武器。造成 15×3 点伤害。'
    },
    pear_rain: {
      name: '暴雨梨花针', tier: 4, w: 1, h: 2, price: 5, icon: '🌧️', iconArt: true,
      dmg: 3, hits: 5, ranged: true,
      stat: '伤害 3×5',
      desc: '远程投掷武器。造成 3×5 点伤害；多段攻击可以多次吃到远程增伤。'
    },
    flame_spear: {
      name: '烈焰枪', tier: 4, w: 1, h: 3, price: 4, icon: '🔥', iconArt: true,
      dmg: 20, hits: 2, melee: true, element: 'burn',
      stat: '伤害 20×2 · 燃烧',
      desc: '近战武器。造成 20×2 点燃烧伤害，可吃元素宝石与元素亲和加成。'
    },
    ice_arrow: {
      name: '寒冰箭', tier: 4, w: 1, h: 1, price: 3, icon: '❄️',
      dmg: 20, special: 'arrow', iceAura: 10, element: 'ice',
      stat: '伤害 20 · 相邻箭 +10 · 寒冰',
      desc: '远程弹药。造成 20 点寒冰伤害；相邻的箭伤害 +10。需要弓或相邻连弩发射。'
    },
    yangyouji: {
      name: '养由基弓', tier: 4, w: 1, h: 3, price: 5, icon: '🏹',
      dmg: 0, special: 'yangyouji',
      stat: '射出全部箭 · 每 10 支升级',
      desc: '远程武器。射出装备栏中所有的箭。本局游戏中每有 10 支箭被养由基弓射出，它就升级一次：二级将所有箭视为火矢箭，三级将所有箭视为寒冰箭。'
    },
    poison_dagger: {
      name: '淬毒匕首', tier: 4, w: 1, h: 3, price: 4, icon: '🗡️',
      dmg: 20, hits: 1, melee: true, element: 'poison', daggerScaling: true,
      stat: '伤害 20 · 每把匕首 +1 次（最多 +4）',
      desc: '近战武器。造成 20 点毒素伤害；装备栏中每有一张名称带「匕首」的武器，攻击次数 +1（最多 +4 次，包含自身）。'
    },
    explosive_dice: {
      name: '爆裂骰子', tier: 4, w: 1, h: 1, price: 4, icon: '💥',
      dmg: 0, special: 'boomdice',
      stat: '所有骰子额外投掷一次',
      desc: '辅助投掷物。所有骰子额外投掷一次；多个爆裂骰子可叠加。'
    },
    sickle: {
      name: '镰刀', tier: 4, w: 1, h: 3, price: 5, icon: '🌙', iconArt: true,
      dmg: 5, hits: 1, melee: true, adjMeleeHits: 1,
      stat: '伤害 5 · 相邻近战攻击 +1',
      desc: '近战武器。造成 5 点伤害；相邻的近战武器攻击次数 +1。'
    },

    // ---- 四级扩展 ----
    lone_hero: {
      name: '一骑当千', tier: 4, w: 1, h: 1, price: 4, icon: '⚔️', iconArt: true,
      special: 'lone_hero',
      stat: '仅 1 件武器时伤害 ×3',
      desc: '辅助装备。若装备区只有 1 件会造成伤害的武器，它的最终伤害 ×3。多张一骑当千不叠加；金色不额外提升效果。'
    },
    battle_array: {
      name: '战阵', tier: 4, w: 1, h: 1, price: 4, icon: '🎖️', iconArt: true,
      special: 'battle_array',
      stat: '至少 3 件近战时，全体近战 +2',
      desc: '辅助装备。若装备区至少有 3 件近战武器，所有近战武器伤害 +2（每段攻击）。多个战阵可叠加；金色战阵每个提供 +4。'
    },
    dagger_master: {
      name: '刺客大师', tier: 4, w: 1, h: 2, price: 5, icon: '🥷', iconArt: true,
      special: 'dagger_master',
      stat: '所有匕首攻击 +1 次（最多 +2）',
      desc: '辅助装备。所有匕首攻击次数 +1；每把匕首最多从刺客大师获得 +2 次攻击，多个刺客大师不额外叠加。金色刺客大师直接提供 +2。'
    },
    arrow_rain: {
      name: '箭雨', tier: 4, w: 2, h: 2, price: 5, icon: '🌧️', iconArt: true,
      special: 'arrow_rain',
      stat: '无需弓射出所有箭，每支 +5',
      desc: '辅助装备。战斗时不需要弓或连弩也能射出所有箭，每支箭额外造成 5 点伤害。多张箭雨不叠加；金色不额外提升伤害。'
    },
    double_barrel: {
      name: '双管猎枪', tier: 4, w: 2, h: 2, price: 5, icon: '🔫', iconArt: true,
      special: 'firearm', ammo: 8, bulletDmg: 7,
      stat: '8 发 × 7 伤害',
      desc: '火器。初始 8 发备弹，每发 7 点伤害；不受任何增伤效果影响。'
    },
    flail: {
      name: '连枷', tier: 4, w: 1, h: 3, price: 5, icon: '⛓️', iconArt: true,
      dmg: 12, hits: 3, melee: true, adjHammerOrSickleHit: 1,
      stat: '伤害 12×3 · 邻锤/镰 +1 击',
      desc: '近战武器。造成 12×3 点伤害；若与锤子或镰刀相邻，攻击次数 +1。'
    },
    piercing_arrow: {
      name: '穿云箭', tier: 4, w: 1, h: 1, price: 4, icon: '➶', iconArt: true,
      dmg: 25, special: 'arrow', adjBowHit: 1,
      stat: '伤害 25 · 邻弓 +1 击',
      desc: '远程弹药。造成 25 点伤害；若与弓相邻，攻击次数 +1。需要弓或相邻连弩发射。'
    },
    merchant_guild: {
      name: '商会', tier: 4, w: 1, h: 2, price: 5, icon: '🏦', iconArt: true,
      special: 'merchant_guild', goldPerRound: 2,
      stat: '每回合 +2 金币',
      desc: '物资。放在组牌栏时，每个回合开始时获得 2 金币。'
    },
    gem_cutter: {
      name: '宝石切割器', tier: 4, w: 1, h: 1, price: 5, icon: '💎', iconArt: true,
      special: 'gem_cutter',
      stat: '宝石效果 +25%',
      desc: '辅助装备。所有宝石提供的数值效果 +25%（取整）；多个切割器不叠加。'
    },
    dice_box: {
      name: '骰子盒', tier: 3, w: 1, h: 1, price: 3, icon: '🎲', iconArt: true,
      special: 'dice_box',
      stat: '获得时 +1 骰子（需空位）· 每回合再 +1（合计最多 3）',
      desc: '辅助装备。获得时立即获得 1 枚骰子（手牌需有空位）；放入装备区后，每个回合开始时再获得 1 枚骰子（手牌有空位时），最多合计获得 3 枚。多个骰子盒共享上限，金色不额外提升效果。'
    },
    dice_cup: {
      name: '骰盅', tier: 4, w: 1, h: 1, price: 4, icon: '🎰', iconArt: true,
      special: 'dice_cup',
      stat: '所有骰子最大点数 +1',
      desc: '辅助投掷物。所有骰子的最大点数 +1；金色骰盅 +2，多个骰盅可叠加，专门补强四阶以后的骰子伤害。'
    },
    all_out: {
      name: '全军突击', tier: 4, w: 1, h: 1, price: 5, icon: '🚩', iconArt: true,
      special: 'all_out',
      stat: '所有近战攻击次数 +1',
      desc: '辅助装备。装备区所有近战武器的攻击次数 +1。多张全军突击不叠加；金色不额外提升效果。'
    },
    wedge: {
      name: '锋矢阵', tier: 4, w: 2, h: 1, price: 4, icon: '🔺', iconArt: true,
      special: 'wedge',
      stat: '同一横排近战伤害 +3',
      desc: '辅助装备。与锋矢阵处于同一横排的所有近战武器伤害 +3。'
    },
    last_stand: {
      name: '背水一战', tier: 4, w: 1, h: 1, price: 4, icon: '🔥', iconArt: true,
      special: 'last_stand',
      stat: '血量低于对手时全体伤害 +50%',
      desc: '辅助装备。若你的血量低于对手，本回合所有武器总伤害 +50%。多张背水一战不叠加；金色不额外提升效果。'
    },
    shadow_strike: {
      name: '影袭', tier: 4, w: 1, h: 2, price: 5, icon: '🌑', iconArt: true,
      dmg: 20, hits: 1, melee: true, element: 'poison', daggerScaling: true, special: 'shadow_strike',
      stat: '伤害 20 · 每把匕首 +1 次（最多 +4）',
      desc: '近战武器。造成 20 点毒素伤害；装备栏中每有一张匕首类武器，攻击次数 +1（最多 +4 次）。'
    },
    gem_resonance: {
      name: '宝石共鸣', tier: 4, w: 1, h: 1, price: 5, icon: '💠', iconArt: true,
      special: 'gem_resonance',
      stat: '每颗已镶宝石，全体武器 +2',
      desc: '辅助装备。装备区每有一件镶嵌了宝石的武器，所有武器伤害 +2。多张宝石共鸣不叠加；金色不额外提升效果。'
    },

    // ---- 四级火器 ----
    revolver: {
      name: '左轮', tier: 4, w: 2, h: 2, price: 5, icon: '🔫',
      special: 'firearm', ammo: 6, bulletDmg: 6,
      stat: '6 发 × 6 伤害',
      desc: '火器。初始 6 发备弹，每发 6 点伤害；不受任何增伤效果影响。'
    },
    magazine: {
      name: '弹匣', tier: 4, w: 1, h: 2, price: 4, icon: '📦',
      special: 'magazine', ammoBonus: 5,
      stat: '备弹 +5（相邻火器）',
      desc: '火器配件。为相邻的一个火器增加 5 发备弹（每发伤害不变）；若有多个相邻火器，优先补给阅读顺序靠前的火器。本身不造成伤害。'
    },

    // ---- 五级火器 ----
    gatling: {
      name: '加特林', tier: 5, w: 4, h: 5, price: 10, icon: '⚙️',
      special: 'firearm', ammo: 100, bulletDmg: 2,
      stat: '100 发 × 2 伤害',
      desc: '火器。初始 100 发备弹，每发 2 点伤害；所有子弹和火器都不受增伤影响。'
    },
    sniper: {
      name: '狙击枪', tier: 5, w: 3, h: 4, price: 8, icon: '🔭',
      special: 'firearm', ammo: 5, bulletDmg: 20,
      stat: '5 发 × 20 伤害',
      desc: '火器。初始 5 发备弹，每发 20 点伤害；不受任何增伤效果影响。'
    },

    // ---- 五级扩展 ----
    dice_god: {
      name: '赌神', tier: 5, w: 1, h: 2, price: 7, icon: '🎲', iconArt: true,
      special: 'dice_god',
      stat: '骰子最大 +2、最小 +1',
      desc: '辅助投掷物。所有骰子的最大点数 +2、最小点数 +1；多个赌神可叠加。'
    },
    arsenal: {
      name: '军火库', tier: 5, w: 2, h: 2, price: 8, icon: '🏭', iconArt: true,
      special: 'arsenal',
      stat: '火器基础备弹 +50%',
      desc: '火器配件。所有火器的基础备弹 +50%（加算，不与弹鼓乘算）；多个军火库可叠加。'
    },
    overlord_spear: {
      name: '霸王枪', tier: 5, w: 2, h: 3, price: 9, icon: '🔱', iconArt: true,
      dmg: 45, hits: 2, melee: true,
      stat: '伤害 45×2',
      desc: '近战武器。造成 45×2 点伤害，是后期补强的重型武器。'
    },

    // ---- 五级卡牌 ----
    super_dice: {
      name: '超级骰子', tier: 5, w: 1, h: 1, price: 7, icon: '🎲',
      special: 'superdice', noMerge: true, iconArt: true,
      stat: '骰子最大点数 + 骰子卡数量',
      desc: '辅助投掷物。所有骰子的最大点数 + 装备栏中名称带「骰子」的卡牌数量。不可合成；多张超级骰子会按名称计入数量，但金色不额外提升效果。'
    },
    banner: {
      name: '战旗', tier: 5, w: 3, h: 1, price: 10, icon: '🚩',
      special: 'banner', consumable: true, noMerge: true, iconArt: true,
      stat: '本回合总伤害 ×2 · 用后消失',
      desc: '消耗品。战斗结算时本回合造成的总伤害翻倍，结算后战旗消失。不可合成。多张战旗不叠加（仍为 ×2）；金色不额外提升效果。'
    },
    drum: {
      name: '弹鼓', tier: 5, w: 2, h: 3, price: 8, icon: '🥁',
      special: 'drum', iconArt: true,
      stat: '所有火器备弹 ×2',
      desc: '火器配件。装备栏中所有火器的备弹量翻倍；多个弹鼓可叠加。'
    },
    grenade: {
      name: '手雷', tier: 5, w: 1, h: 1, price: 6, icon: '💣',
      dmg: 100, hits: 1, ranged: true, iconArt: true,
      stat: '伤害 100',
      desc: '远程投掷武器。造成 100 点伤害。'
    },
    flashbang: {
      name: '闪光弹', tier: 5, w: 1, h: 1, price: 6, icon: '💫',
      special: 'flashbang', consumable: true, iconArt: true,
      stat: '眩晕对手一件武器',
      desc: '消耗品。本回合随机眩晕对手一件武器，使其本回合失效；结算后闪光弹消失。多张闪光弹可叠加；金色不额外提升效果。'
    },
    frost_staff: {
      name: '冰霜法杖', tier: 5, w: 3, h: 2, price: 10, icon: '🪄',
      special: 'frost', iconArt: true,
      stat: '每回合冰冻对手一件武器',
      desc: '辅助武器。每回合随机冰冻对手一件武器，使其本回合造成的伤害为 0；也可能冰冻到没有伤害的武器。多张冰霜法杖可叠加；金色不额外提升效果。'
    },
    scope: {
      name: '狙击瞄准镜', tier: 5, w: 1, h: 3, price: 5, icon: '🔎',
      special: 'scope', consumable: true, iconArt: true,
      stat: '查看对手上回合布阵',
      desc: '消耗品。战斗结算时揭露对手上一回合结算时的武器区卡牌信息，结算后瞄准镜消失。多张瞄准镜不叠加；金色不额外提升效果。'
    },

    // ---- 经济 / 棋类 ----
    grain: {
      name: '粮草', tier: 2, w: 1, h: 1, price: 1, icon: '🌾',
      special: 'grain', sellPendingGold: 2,
      stat: '出售：下回合 +2 金币',
      desc: '物资。出售后不会立刻获得额外金币，而是在下回合开始时获得 2 金币。'
    },
    moneybag: {
      name: '钱袋', tier: 3, w: 1, h: 2, price: 3, icon: '💰',
      special: 'moneybag',
      stat: '回合开始 +1 金币',
      desc: '物资。放在组牌栏时，每个回合开始时获得 1 金币；金色钱袋获得 2 金币。'
    },
    pawn: {
      name: '兵棋', tier: 1, w: 1, h: 1, price: 1, icon: '♟️',
      special: 'chess', chessNext: 'horse',
      stat: '合成 → 马棋',
      desc: '棋类。两张兵棋合成金色兵棋时，额外获得一个马棋。'
    },
    horse: {
      name: '马棋', tier: 2, w: 1, h: 1, price: 0, icon: '♞',
      special: 'chess', chessNext: 'cannon', noShop: true, sellGold: 3,
      stat: '出售 +3 金币 · 合成 → 炮棋',
      desc: '棋类。无法从商店购买。出售时获得 3 金币；两张马棋合成时额外获得一个炮棋。'
    },
    cannon: {
      name: '炮棋', tier: 3, w: 1, h: 1, price: 0, icon: '🧨',
      special: 'chess', chessNext: 'rook', noShop: true, sellHeal: 10,
      stat: '出售恢复 10 血 · 合成 → 车棋',
      desc: '棋类。无法从商店购买。出售时恢复 10 点生命值；两张炮棋合成时额外获得一个车棋。'
    },
    rook: {
      name: '车棋', tier: 4, w: 1, h: 1, price: 0, icon: '🏰',
      special: 'chess', chessNext: 'king', noShop: true, sellHex: true,
      stat: '出售选一个海克斯 · 合成 → 帅棋',
      desc: '棋类。无法从商店购买。出售时从三个海克斯中任选一个；两张车棋合成时额外获得一个帅棋。'
    },
    king: {
      name: '帅棋', tier: 5, w: 1, h: 1, price: 0, icon: '👑',
      special: 'chess', noShop: true, sellWin: true,
      stat: '出售：本局胜利',
      desc: '棋类。无法从商店购买。出售时直接获得本局游戏胜利。'
    },

    // ---- 宝石（不可出售 / 不可合成 / 不可摘除） ----
    gem_atk1: {
      name: '锐利宝石', tier: 1, w: 1, h: 1, price: 1, icon: '💎', isGem: true,
      gemEffect: { type: 'atk', value: 2 },
      stat: '镶嵌武器攻击 +2',
      desc: '镶嵌后，被镶嵌的武器每次攻击伤害 +2。宝石不可出售、不可摘除、不可合成。'
    },
    gem_loss1: {
      name: '败者宝石', tier: 1, w: 1, h: 1, price: 1, icon: '💎', isGem: true,
      gemEffect: { type: 'loseStack', value: 1 },
      stat: '每次失败后攻击 +1（最多 +5）',
      desc: '镶嵌后，每输掉一场战斗，被镶嵌的武器攻击 +1，最多累计 +5。宝石不可出售、不可摘除、不可合成。'
    },
    gem_win1: {
      name: '胜者宝石', tier: 1, w: 1, h: 1, price: 1, icon: '💎', isGem: true,
      gemEffect: { type: 'winStack', value: 1 },
      stat: '每次胜利后攻击 +1（最多 +5）',
      desc: '镶嵌后，每赢下一场战斗，被镶嵌的武器攻击 +1，最多累计 +5。宝石不可出售、不可摘除、不可合成。'
    },
    gem_copy: {
      name: '繁衍宝石', tier: 2, w: 1, h: 1, price: 2, icon: '💎', isGem: true,
      gemEffect: { type: 'mergeCopy', count: 1 },
      stat: '合成时额外得同名武器',
      desc: '镶嵌后，合成这把武器时额外获得一张同名普通武器。宝石不可出售、不可摘除、不可合成。'
    },
    gem_adjmelee: {
      name: '战阵宝石', tier: 2, w: 1, h: 1, price: 2, icon: '💎', isGem: true,
      gemEffect: { type: 'adjMeleeAtk', value: 2 },
      stat: '相邻近战攻击 +2',
      desc: '镶嵌后，相邻的近战武器攻击 +2。宝石不可出售、不可摘除、不可合成。'
    },
    gem_gemhits: {
      name: '共鸣宝石', tier: 2, w: 1, h: 1, price: 2, icon: '💎', isGem: true,
      gemEffect: { type: 'gemCountHits', value: 1 },
      stat: '每件镶宝武器 +1 次攻击（最多 +4）',
      desc: '镶嵌后，装备栏中每有一件镶嵌了宝石的武器，被镶嵌的武器攻击次数 +1，最多 +4。宝石不可出售、不可摘除、不可合成。'
    },
    gem_ice: {
      name: '霜华宝石', tier: 3, w: 1, h: 1, price: 3, icon: '💎', isGem: true,
      gemEffect: { type: 'elementAura', element: 'ice', value: 8 },
      stat: '相邻寒冰武器 +8 寒冰伤害',
      desc: '镶嵌后，相邻且带寒冰元素的武器获得 8 点寒冰伤害（自身与无元素武器不获得）。宝石不可出售、不可摘除、不可合成。'
    },
    gem_burn: {
      name: '烈焰宝石', tier: 3, w: 1, h: 1, price: 3, icon: '💎', isGem: true,
      gemEffect: { type: 'elementAura', element: 'burn', value: 8 },
      stat: '相邻燃烧武器 +8 燃烧伤害',
      desc: '镶嵌后，相邻且带燃烧元素的武器获得 8 点燃烧伤害（自身与无元素武器不获得）。宝石不可出售、不可摘除、不可合成。'
    },
    gem_poison: {
      name: '剧毒宝石', tier: 3, w: 1, h: 1, price: 3, icon: '💎', isGem: true,
      gemEffect: { type: 'elementAura', element: 'poison', value: 8 },
      stat: '相邻毒素武器 +8 毒素伤害',
      desc: '镶嵌后，相邻且带毒素元素的武器获得 8 点毒素伤害（自身与无元素武器不获得）。宝石不可出售、不可摘除、不可合成。'
    },
    gem_gold: {
      name: '金辉宝石', tier: 4, w: 1, h: 1, price: 4, icon: '💎', isGem: true,
      gemEffect: { type: 'goldPerRound', value: 1 },
      stat: '每回合 +1 金币',
      desc: '镶嵌后，每个回合开始时获得 1 金币。宝石不可出售、不可摘除、不可合成。'
    },
    gem_atk20: {
      name: '巨力宝石', tier: 4, w: 1, h: 1, price: 4, icon: '💎', isGem: true,
      gemEffect: { type: 'atk', value: 10 },
      stat: '镶嵌武器攻击 +10',
      desc: '镶嵌后，被镶嵌的武器每次攻击伤害 +10。宝石不可出售、不可摘除、不可合成。'
    },
    gem_fire: {
      name: '火器宝石', tier: 4, w: 1, h: 1, price: 4, icon: '💎', isGem: true,
      gemEffect: { type: 'gunAura', value: 16 },
      stat: '相邻火器伤害 +16',
      desc: '镶嵌后，相邻火器伤害 +16（自身不获得）。宝石不可出售、不可摘除、不可合成。'
    },
    gem_copy2: {
      name: '万象宝石', tier: 5, w: 1, h: 1, price: 5, icon: '💎', isGem: true,
      gemEffect: { type: 'mergeCopy', count: 2 },
      stat: '合成时额外得 2 张同名武器',
      desc: '镶嵌后，合成这把武器时额外获得 2 张同名普通武器。宝石不可出售、不可摘除、不可合成。'
    },
    gem_double: {
      name: '破军宝石', tier: 5, w: 1, h: 1, price: 5, icon: '💎', isGem: true,
      gemEffect: { type: 'doubleDamage' },
      stat: '镶嵌武器伤害翻倍',
      desc: '镶嵌后，被镶嵌的武器最终伤害翻倍。宝石不可出售、不可摘除、不可合成。'
    },
    gem_doublehits: {
      name: '疾风宝石', tier: 5, w: 1, h: 1, price: 5, icon: '💎', isGem: true,
      gemEffect: { type: 'doubleHits' },
      stat: '镶嵌武器攻击次数翻倍',
      desc: '镶嵌后，被镶嵌的武器攻击次数翻倍。宝石不可出售、不可摘除、不可合成。'
    }
  };

  Object.keys(CARD_DB).forEach(function (id) { CARD_DB[id].id = id; });

  // ------------------------- 饰品 -------------------------
  const TRINKET_DB = {
    ammo_depot: {
      name: '弹药库', icon: '📦', price: 5, stat: '弹匣备弹加成 ×2',
      desc: '所有弹匣提供的备弹翻倍。'
    },
    medkit: {
      name: '医疗箱', icon: '🧰', price: 5, stat: '每回合恢复 3 血',
      desc: '每回合开始时恢复 3 点生命值。'
    },
    iron_scroll: {
      name: '丹书铁卷', icon: '📜', price: 8, once: true, stat: '免疫致命伤害 · +5 金币',
      desc: '受到致命伤害时免疫本次伤害，并获得 5 金币（仅一次，使用后消失）。'
    },
    jade: {
      name: '玉佩', icon: '🔮', price: 3, instant: true, stat: '下回合获得消耗金币双倍',
      desc: '购买后消耗当前所有金币，下回合获得消耗数量的双倍金币（仅一次）。'
    },
    war_drum: {
      name: '战鼓', icon: '🥁', price: 6, stat: '随机一件装备伤害翻倍',
      desc: '每回合使装备区随机一件装备的伤害翻倍。'
    },
    seal: {
      name: '玉玺', icon: '🪙', price: 7, stat: '每回合 +2 金币',
      desc: '每回合开始时获得 2 金币。'
    },
    blade: {
      name: '利刃', icon: '🗡️', price: 6, stat: '胜利时每件 4 阶+装备 +2 伤害',
      desc: '当你胜利时，装备区每有一件四级及以上装备，额外造成对方 2 点生命值伤害。'
    },
    ban_melee: {
      name: '止戈令', icon: '🕊️', price: 5, stat: '近战类商店出现 -50%',
      desc: '商店中「近战」类卡牌出现概率降低 50%。'
    },
    berserk_axe: {
      name: '狂战斧', icon: '🪓', price: 7, stat: '近战每段 +3 伤害',
      desc: '所有近战武器每段伤害 +3。'
    },
    sniper_badge: {
      name: '神射徽章', icon: '🎖️', price: 7, stat: '远程与箭每段 +3 伤害',
      desc: '所有远程投掷武器和箭每段伤害 +3。'
    },
    patchwork: {
      name: '百衲衣', icon: '🧵', price: 6, stat: '每多 1 个流派全体每段 +1（最多 +2）',
      desc: '混搭专用：场上每有 1 个不同流派，所有武器与箭每段伤害 +1，最多 +2。适合把多个流派拼在一起。'
    }
  };
  Object.keys(TRINKET_DB).forEach(function (id) { TRINKET_DB[id].id = id; });

  // ------------------------- 棋手 -------------------------
  const HERO_DB = {
    hunter: {
      name: '猎人', icon: '🏹', tag: 'arrow',
      skill: '开局弓 + 1 木箭 · 主动：获得 2 支木箭',
      desc: '开局获得弓和 1 支木箭；箭类许愿 +20%。主动：获得 2 支木箭。',
      start: function () { addCardToInv('bow'); addCardToInv('arrow'); },
      active: function () { addCardToInv('arrow'); addCardToInv('arrow'); }
    },
    blacksmith: {
      name: '铁匠', icon: '🔨', tag: 'melee',
      skill: '开局短剑 · 合成 +1 金 · 主动：复制一张手牌',
      desc: '开局获得一把短剑；每次合成额外 +1 金币；近战许愿 +20%。主动：复制一张随机手牌。',
      start: function () { addCardToInv('short_sword'); },
      active: function (s) {
        if (!s.inv.length) return false;
        const t = pick(s.inv);
        return addCardToInv(t.cardId, t.golden);
      }
    },
    gunsmith: {
      name: '军火商', icon: '🔫', tag: 'firearm',
      skill: '开局旧左轮 3×5 · 主动：获得一个弹匣',
      desc: '开局获得旧左轮（3 发 × 5）；火器许愿 +20%。主动：获得一个弹匣。',
      start: function () { addCardToInv('old_revolver'); },
      active: function () { addCardToInv('magazine'); }
    },
    gambler: {
      name: '赌徒', icon: '🎲', tag: 'dice',
      skill: '开局 2 骰子 · 最小点 +1 · 主动：本回合骰子伤害翻倍',
      desc: '开局获得 2 个骰子；骰子最小点数 +1。主动：本回合所有骰子造成的伤害翻倍。',
      start: function () { addCardToInv('dice'); addCardToInv('dice'); },
      active: function (s) { s.heroDiceDouble = true; }
    },
    merchant: {
      name: '商人', icon: '💰', tag: 'economy',
      skill: '开局 +3 金 · 每回合 +1 金 · 主动：立即 +4 金',
      desc: '开局 +3 金币；每回合额外 +1 金币。主动：立即获得 4 金币。',
      start: function (s) { s.gold += 3; },
      active: function (s) { s.gold += 4; }
    },
    collector: {
      name: '收藏家', icon: '📚', tag: 'owned',
      skill: '开局随机 1 阶卡 · 主动：获得当前等级随机卡',
      desc: '开局获得一张随机 1 阶卡；商店有 15% 概率出现你已拥有的非棋类卡；主动：获得一张当前等级的随机卡。',
      start: function () {
        // 避免开局随机到没有弓的箭、或没有箭的弓，导致起手完全用不了
        const pool = Object.keys(CARD_DB).filter(function (id) {
          const d = CARD_DB[id];
          return d.tier === 1 && !d.noShop && !d.isGem && !d.placeholder &&
            d.special !== 'arrow' && d.special !== 'bow' && d.special !== 'shortbow';
        });
        addCardToInv(pool.length ? pick(pool) : 'short_sword');
      },
      active: function (s) { addCardToInv(randomCardOfTier(s.shopLevel)); }
    },
    assassin: {
      name: '刺客', icon: '🥷', tag: 'dagger',
      skill: '开局匕首 · 主动：获得一个磨刀石',
      desc: '开局获得一把匕首；匕首许愿 +20%。主动：获得一个磨刀石。',
      start: function () { addCardToInv('dagger'); },
      active: function () { addCardToInv('whetstone'); }
    },
    geomancer: {
      name: '阵法师', icon: '🧙', tag: 'arrow',
      skill: '开局飞刀 · 中排高地 · 主动：短弓 +2 金',
      desc: '开局获得一把飞刀；你的中间一排成为高地：该排武器每段 +2，火器每发 +1。主动：获得一张短弓和 2 金币。',
      start: function () { addCardToInv('throwing_knife'); },
      active: function (s) { addCardToInv('short_bow'); s.gold += 2; }
    },
    guardian: {
      name: '盾卫', icon: '🛡️', tag: 'shield',
      skill: '开局木盾 · 主动：圆盾 + 3 金币',
      desc: '开局获得一面木盾；防御类许愿 +20%。主动：获得一面圆盾和 3 金币，用防守拖到中后期。',
      start: function () { addCardToInv('wood_shield'); },
      active: function (s) { addCardToInv('shield'); s.gold += 3; }
    },
    alchemist: {
      name: '炼金师', icon: '⚗️', tag: 'element',
      skill: '开局火油瓶 · 主动：火油瓶 +2 金',
      desc: '开局获得一个火油瓶；元素类许愿 +20%。主动：获得一个火油瓶和 2 金币。',
      start: function () { addCardToInv('oil_flask'); },
      active: function (s) { addCardToInv('oil_flask'); s.gold += 2; }
    },
    thrower: {
      name: '镖师', icon: '🎯', tag: 'ranged',
      skill: '开局飞刀 · 主动：获得 2 把飞刀',
      desc: '开局获得一把飞刀；远程投掷类许愿 +20%。主动：获得 2 把飞刀。',
      start: function () { addCardToInv('throwing_knife'); },
      active: function () { addCardToInv('throwing_knife'); addCardToInv('throwing_knife'); }
    },
    monk: {
      name: '武僧', icon: '🥋', tag: 'fist',
      skill: '开局拳套 · 主动：获得 2 个拳套',
      desc: '开局获得一个拳套；拳法类许愿 +20%。主动：获得 2 个拳套。',
      start: function () { addCardToInv('knuckle'); },
      active: function () { addCardToInv('knuckle'); addCardToInv('knuckle'); }
    },
    scholar: {
      name: '学者', icon: '📖', tag: 'owned',
      skill: '开局额外海克斯 · 主动：获得 4 金币',
      desc: '开局立即额外开启一次海克斯三选一（可刷新一次）；没有流派许愿。主动：获得 4 金币。',
      start: function (s) { s.extraHexStart = true; },
      active: function (s) { s.gold += 4; }
    },
    veteran: {
      name: '老兵', icon: '🪖', tag: 'owned', maxHp: 75,
      skill: '最大生命 75 · 无开局卡 · 主动：回 8 血 +2 金',
      desc: '万金油白板：没有开局卡牌，也没有流派许愿，但最大生命提升到 75 点，连败时更能扛。主动：恢复 8 点生命，并获得 2 金币。',
      start: function () {},
      active: function (s) {
        s.hp = Math.min(s.maxHp || MAX_HP, s.hp + 8);
        s.gold += 2;
      }
    },
    bard: {
      name: '吟游诗人', icon: '🎻', tag: 'owned',
      skill: '开局 2 张不同流派卡 · 每多 1 个流派全体每段 +1（最多 +3）',
      desc: '万金油混搭：开局获得 2 张不同流派的 1 阶卡；场上每有 1 个不同流派，所有武器与箭每段伤害 +1，最多 +3；没有流派许愿。主动：获得一张与场上流派不同的当前等级随机卡。',
      start: function (s) { grantMixedStarterCards(s, 2); },
      active: function (s) {
        const id = randomCardOfDifferentStyle(s);
        if (!id) return false;
        return addCardToInv(id);
      }
    }
  };
  Object.keys(HERO_DB).forEach(function (id) { HERO_DB[id].id = id; });

  function isDaggerDef(def) {
    return !!def && (def.name.indexOf('匕首') >= 0 || def.daggerEngine === true || def.special === 'shadow_strike');
  }

  function cardTags(def) {
    if (!def) return [];
    const tags = [];
    if (['arrow', 'bow', 'crossbow', 'shortbow', 'yangyouji', 'arrow_rain', 'quiver'].indexOf(def.special) >= 0) tags.push('arrow');
    if (['firearm', 'magazine', 'ammo_box', 'arsenal', 'drum'].indexOf(def.special) >= 0) tags.push('firearm');
    if (def.melee) tags.push('melee');
    if (def.fist) tags.push('fist');
    if (def.ranged) tags.push('ranged');
    if (def.element) tags.push('element');
    if (def.special === 'shield' || def.special === 'shield_bash' || def.special === 'guard_mirror' ||
        def.special === 'teng_jia' || def.special === 'empty_fort') tags.push('shield');
    if (isDaggerDef(def)) tags.push('dagger');
    if (def.name.indexOf('骰子') >= 0 || ['dice', 'luck', 'boomdice', 'superdice', 'loaded_dice', 'dice_box', 'dice_god', 'dice_cup'].indexOf(def.special) >= 0) tags.push('dice');
    if (def.special === 'chess') tags.push('chess');
    if (['grain', 'moneybag', 'merchant_guild', 'black_market'].indexOf(def.special) >= 0) tags.push('economy');
    return tags;
  }

  // 败后减伤：护心镜 / 藤甲等装备，只抵扣棋手生命伤害，不参与战斗伤害
  function lossReductionOf(cards) {
    let total = 0;
    for (const c of cards || []) {
      const d = CARD_DB[c.cardId];
      if (!d || !d.lossReduction) continue;
      total += d.lossReduction * (c.golden ? 2 : 1);
    }
    return Math.min(20, total);
  }

  // 手牌生效类卡牌：只统计还在手牌里的卡，放到场上不生效
  function handEffectTotal(type, cap) {
    let total = 0;
    for (const c of (state && state.inv) || []) {
      const d = CARD_DB[c.cardId];
      if (!d || !d.handOnly || !d.handEffect || d.handEffect.type !== type) continue;
      total += (d.handEffect.value || 0) * (c.golden ? 2 : 1);
    }
    return Math.min(cap, total);
  }
  function handGoldPerRound() { return handEffectTotal('gold', 2); }
  function handDiceMin() { return handEffectTotal('diceMin', 2); }
  function handMeleeBonus() { return handEffectTotal('melee', 2); }
  function handLossReduction() { return handEffectTotal('lossReduction', 2); }

  function hasTrinket(id) {
    return !!(state && state.trinkets && state.trinkets.indexOf(id) >= 0);
  }
  function isDefenseCard(def) {
    return !!def && (def.special === 'shield' || def.special === 'guard_mirror' ||
      def.special === 'teng_jia' || def.special === 'empty_fort');
  }
  function removeTrinket(id) {
    if (!state || !state.trinkets) return;
    const i = state.trinkets.indexOf(id);
    if (i >= 0) state.trinkets.splice(i, 1);
    state.trinketSpent = state.trinketSpent || [];
    if (state.trinketSpent.indexOf(id) < 0) state.trinketSpent.push(id);
  }

  // ------------------------- 宝石 / 元素 -------------------------
  const ELEMENT_LABEL = { ice: '寒冰', burn: '燃烧', poison: '毒素' };
  const ELEMENT_ICON = { ice: '❄', burn: '🔥', poison: '☠', fire: '✹' };

  function isWeaponDef(def) {
    return !!def && !def.isGem && (
      def.melee || def.ranged || def.special === 'arrow' ||
      def.special === 'firearm' || def.special === 'bow' ||
      def.special === 'crossbow' || def.special === 'blade' || def.special === 'twin'
    );
  }
  function gemDefOf(card) {
    return card && card.gemId ? CARD_DB[card.gemId] : null;
  }
  function gemEffectOf(card) {
    const g = gemDefOf(card);
    return g ? g.gemEffect : null;
  }
  function elementTagHTML(def) {
    if (!def || !def.element) return '';
    return '<span class="elem-tag e-' + def.element + '">' + ELEMENT_LABEL[def.element] + '</span>';
  }

  // ------------------------- 任务 -------------------------
  const TIER1_TASKS = [
    { id: 'hp20', text: '当前血量低于 20 点', check: s => s.hp < 20 },
    { id: 'dmg100', text: '单个回合造成 100 点伤害', check: s => s.lastRoundDamage >= 100 },
    { id: 'gold20', text: '金币数量大于 20', check: s => s.gold > 20 },
    { id: 'slots12', text: '拥有 12 个以上组牌栏', check: s => s.unlocked.size >= 12 },
    { id: 'tasks3', text: '本局游戏完成 3 个以上任务', check: s => s.completedTasks >= 3 },
    { id: 'shop3', text: '当前商店等级在 3 级以上', check: s => s.shopLevel >= 3 }
  ];
  const TIER2_TASKS = [
    { id: 'hp10', text: '当前血量低于 10 点', check: s => s.hp < 10 },
    { id: 'dmg150', text: '单个回合造成 150 点伤害', check: s => s.lastRoundDamage >= 150 },
    {
      id: 'spend20', text: '单个回合内花费 20 金币',
      progress: s => Math.min(s.roundSpend, 20) + '/20',
      check: s => s.roundSpend >= 20
    },
    {
      id: 'buy10', text: '本局游戏购买 10 个物品',
      progress: s => Math.min(s.boughtCount, 10) + '/10',
      check: s => s.boughtCount >= 10
    }
  ];

  // ------------------------- 海克斯 -------------------------
  const HEX_DB = [
    {
      id: 'betting', name: '押注许可', icon: '🎯',
      desc: '解锁押注：准备阶段可押 5 / 10 金币，本回合获胜双倍返还，平局退还，失败没收；每回合一次。',
      apply: s => { s.hexBetting = true; }
    },
    {
      id: 'credit', name: '赊账额度', icon: '💳',
      desc: '本局游戏金币可以花费到 -10，不会因金币不足而无法消费。',
      apply: s => { s.hexNegGold = true; }
    },
    {
      id: 'hunter', name: '猎手直觉', icon: '🏹',
      desc: '立即获得一张「弓」；本局商店出现「木箭」的概率提高。',
      apply: s => {
        s.hexArrowBias = true;
        if (!addCardToInv('bow')) { toast('库存已满，弓未能加入'); }
      }
    },
    {
      id: 'whetstone', name: '磨刀石', icon: '⚔️',
      desc: '所有近战类武器伤害 +1。',
      apply: s => { s.hexMelee = true; }
    },
    {
      id: 'amulet', name: '护身符', icon: '✨',
      desc: '抵消下一次受到的伤害（一次性）。',
      apply: s => { s.hexNegate = true; }
    },
    {
      id: 'fortune', name: '财富翻倍', icon: '💰',
      desc: '立即获得等同于当前金币数量的金币。',
      apply: s => { s.gold += s.gold; }
    },
    {
      id: 'bounty', name: '连胜赏金', icon: '🔥',
      desc: '每次获胜获得金币，连胜时翻倍：1 / 2 / 4 / 8。',
      apply: s => { s.hexWinGold = true; }
    },
    {
      id: 'desperate', name: '背水一战', icon: '💀',
      desc: '将血量强制降低到 1 点，立即获得 20 金币。',
      apply: s => { s.hp = 1; s.gold += 20; }
    },
    {
      id: 'losegold', name: '败者补贴', icon: '🪙',
      desc: '战斗失败时，获得 2 点金币。',
      apply: s => { s.hexLoseGold = true; }
    },
    {
      id: 'balance', name: '开源节流', icon: '⚖️',
      desc: '回合开始时，若血量大于 50，获得 1 金币；否则恢复 1 点血量。',
      apply: s => { s.hexRoundGoldOrHeal = true; }
    },
    {
      id: 'upshelf', name: '高阶货架', icon: '🛒',
      desc: '每次刷新商店时，额外刷新出一张当前商店高一级的卡牌。',
      apply: s => { s.hexTierUp = true; }
    },
    {
      id: 'safefight', name: '免战牌', icon: '🛡️',
      desc: '下一回合战斗必定不会失败（分数再低也至少是平局）。',
      apply: s => { s.hexNextSafe = true; }
    },
    {
      id: 'mirror', name: '镜像复制', icon: '🪞',
      desc: '随机复制你组牌栏中的两张牌到库存。',
      apply: s => { copyBoardCardsToInv(s, 2); }
    },
    {
      id: 'scrap', name: '拆解回收', icon: '🔧',
      desc: '立即移除装备区所有装备，每移除一件获得 3 点金币。',
      apply: s => {
        const count = s.board.length;
        s.board.splice(0, s.board.length);
        s.gold += count * 3;
        if (count > 0) toast('拆解回收：移除 ' + count + ' 件装备，+' + (count * 3) + ' 金币');
      }
    },
    {
      id: 'artisan', name: '工匠之心', icon: '🔨',
      desc: '每当你合成一次卡牌，获得 1 点金币。',
      apply: s => { s.hexMergeGold = true; }
    },
    {
      id: 'amplify', name: '伤害增幅', icon: '⚡',
      desc: '你造成的伤害 +50%（50 → 75，500 → 750）。',
      apply: s => { s.hexDoubleDmg = true; }
    },
    {
      id: 'luckyhand', name: '灌铅之手', icon: '🎲',
      desc: '本局所有骰子的最小点数 +1。',
      apply: s => { s.hexDiceMin = true; }
    },
    {
      id: 'sharpshooter', name: '神射手', icon: '🏹',
      desc: '本局所有箭的每段伤害 +4。',
      apply: s => { s.hexArrow = true; }
    },
    {
      id: 'daggerpro', name: '匕首专精', icon: '🔪',
      desc: '本局所有匕首类武器攻击次数 +1。',
      apply: s => { s.hexDaggerHits = true; }
    },
    {
      id: 'latetech', name: '厚积薄发', icon: '⚒️',
      desc: '本局 1~2 阶装备每段伤害 +1。',
      apply: s => { s.hexLowTier = true; }
    },
    {
      id: 'elemental', name: '元素亲和', icon: '🔥',
      desc: '本局所有带元素伤害的武器，每段伤害 +2。',
      apply: s => { s.hexElement = true; }
    },
    {
      id: 'highground', name: '酒馆高地', icon: '⛰️',
      desc: '本局你的中间一排成为高地：该排武器每段伤害 +2，火器每发 +1。',
      apply: s => { s.hexTerrain = true; }
    },
    {
      id: 'headstart', name: '开门红', icon: '🌅',
      desc: '接下来 3 个回合开始时，各获得 2 金币。',
      apply: s => { s.hexEarlyGold = 3; }
    },
    {
      id: 'no_firearm', name: '禁火令', icon: '🚫',
      desc: '本局商店中「火器」类卡牌出现概率降低 70%。',
      apply: s => { s.shopBan = s.shopBan || {}; s.shopBan.firearm = 0.7; }
    },
    {
      id: 'no_arrow', name: '断箭令', icon: '🪶',
      desc: '本局商店中「弓箭」类卡牌出现概率降低 70%。',
      apply: s => { s.shopBan = s.shopBan || {}; s.shopBan.arrow = 0.7; }
    },
    {
      id: 'lucky_start', name: '天胡开局', icon: '🌟',
      desc: '立即获得一张比当前商店等级高一阶的随机卡，并获得 3 金币。',
      apply: s => {
        addCardToInv(randomCardOfTier(Math.min(5, (s.shopLevel || 1) + 1)));
        s.gold += 3;
        toast('天胡开局：获得一张高阶卡与 3 金币');
      }
    },
    {
      id: 'windfall', name: '暴富', icon: '💰',
      desc: '立即获得 8 金币。',
      apply: s => { s.gold += 8; }
    },
    {
      id: 'shield_gold', name: '以守代攻', icon: '🏯',
      desc: '每回合开始时，装备区每件防御装备 +1 金币，最多 +3。',
      apply: s => { s.hexShieldGold = true; }
    },
    {
      id: 'mixed_start', name: '百花齐放', icon: '🌸',
      desc: '立即获得 2 张不同流派的 1 阶卡牌，适合混搭多个流派。',
      apply: s => { grantMixedStarterCards(s, 2); }
    }
  ];

  // ------------------------- 工具 -------------------------
  const $ = sel => document.querySelector(sel);
  let uidSeq = 1;
  let state = null;
  // 开始界面选中的棋手，默认猎人
  let selectedHeroId = 'hunter';

  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(arr) { return arr[rnd(arr.length)]; }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function keyOf(r, c) { return r + ',' + c; }
  function baseCells() {
    const s = new Set();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s.add(keyOf(r, c));
    return s;
  }
  // 扩建只加单个 1×1 格子：先把 3×3 向右补到 5 列，再向下逐行增加
  function extraCellAt(i) {
    if (i < 6) return { r: i % 3, c: 3 + Math.floor(i / 3) };
    const j = i - 6;
    return { r: 3 + Math.floor(j / 5), c: j % 5 };
  }
  function makeUnlocked(extra) {
    const s = baseCells();
    for (let i = 0; i < extra; i++) {
      const p = extraCellAt(i);
      s.add(keyOf(p.r, p.c));
    }
    return s;
  }
  function boardBounds(unlocked) {
    let rows = 1;
    let cols = 1;
    for (const k of unlocked) {
      const parts = k.split(',');
      rows = Math.max(rows, Number(parts[0]) + 1);
      cols = Math.max(cols, Number(parts[1]) + 1);
    }
    return { rows: rows, cols: cols };
  }
  // 卡牌可以旋转：rot=1 时宽高互换
  function cardDims(card, rot) {
    const def = typeof card === 'string' ? CARD_DB[card] : CARD_DB[card.cardId];
    const r = rot != null ? rot : ((card && card.rot) || 0);
    return r ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
  }
  function footprintText(def, rot) {
    return (rot ? def.h : def.w) + '×' + (rot ? def.w : def.h);
  }
  function cardCells(card) {
    const dims = cardDims(card);
    const out = [];
    for (let dy = 0; dy < dims.h; dy++) {
      for (let dx = 0; dx < dims.w; dx++) out.push({ r: card.y + dy, c: card.x + dx });
    }
    return out;
  }
  function cardsAdjacent(a, b) {
    const setB = new Set(cardCells(b).map(cell => keyOf(cell.r, cell.c)));
    for (const cell of cardCells(a)) {
      if (setB.has(keyOf(cell.r + 1, cell.c)) || setB.has(keyOf(cell.r - 1, cell.c)) ||
          setB.has(keyOf(cell.r, cell.c + 1)) || setB.has(keyOf(cell.r, cell.c - 1))) return true;
    }
    return false;
  }
  function damageText(def, golden) {
    if (def.isGem) return '宝石';
    if (def.handOnly) return '手牌生效';
    if (def.special === 'chess') return '无伤害';
    if (def.special === 'grain') return '出售→下回合+2';
    if (def.special === 'moneybag') return '回合+1金币';
    if (def.special === 'dice') return '伤害 1~6';
    if (def.special === 'bow') return '无伤害';
    if (def.special === 'crossbow' || def.special === 'shortbow') return '相邻箭';
    if (def.special === 'yangyouji') return '射出全部箭';
    if (def.special === 'superdice') return '骰子上限×';
    if (def.special === 'banner') return '总伤害×2';
    if (def.special === 'drum') return '备弹×2';
    if (def.special === 'flashbang') return '眩晕';
    if (def.special === 'frost') return '冰冻';
    if (def.special === 'scope') return '侦察';
    if (def.special === 'blade') return '武器+' + ((def.bonus || 1) * (golden ? 2 : 1));
    if (def.special === 'twin') return '攻击+' + ((def.bonus || 1) * (golden ? 2 : 1));
    if (def.special === 'fist_manual') return '拳法攻击+' + (golden ? 2 : 1);
    if (def.special === 'blind_box') return '随机四级卡';
    if (def.special === 'luck') return '骰子+' + (golden ? 2 : 1);
    if (def.special === 'boomdice') return '额外骰';
    if (def.special === 'dice_cup') return '骰子上限+' + (golden ? 2 : 1);
    if (def.special === 'shield') return '护盾';
    if (def.special === 'guard_mirror' || def.special === 'teng_jia') return '败后减伤';
    if (def.special === 'firearm') {
      return '伤害 ' + def.bulletDmg + '×' + ((def.ammo || 0) * (golden ? 2 : 1));
    }
    if (def.special === 'magazine') return '备弹+' + ((def.ammoBonus || 0) * (golden ? 2 : 1));
    if (def.special === 'ammo_box') return '备弹+' + ((def.ammoBonus || 8) * (golden ? 2 : 1));
    if (def.special === 'element_forge') return '元素每段+' + (2 * (golden ? 2 : 1));
    if (def.special === 'ranged_bag') return '相邻远程+' + (2 * (golden ? 2 : 1));
    if (def.special === 'quiver') return '箭+3/2支（上限12）';
    if (def.special === 'arsenal') return '备弹+50%';
    if (def.special === 'merchant_guild') return '回合+2金';
    if (def.special === 'black_market') return '回合+1金';
    if (def.special === 'dice_god') return '骰子+1/+2';
    if (def.special === 'loaded_dice') return '骰子最小+' + (2 * (golden ? 2 : 1));
    if (def.special === 'dice_box') return '每回合+1骰';
    if (def.special === 'empty_fort') return '护盾+5';
    if (def.special === 'abacus') return '金币加伤';
    if (def.special === 'battle_array') return '近战+2';
    if (def.special === 'all_out') return '攻击+1次';
    if (def.special === 'last_stand') return '残血×1.5';
    if (def.special === 'lone_hero') return '单武器×3';
    if (def.special === 'arrow_rain') return '箭+5';
    if (def.special === 'whetstone') return '匕首+1击';
    if (def.special === 'gem_cutter') return '宝石+25%';
    if (def.special === 'gem_resonance') return '镶宝+2';
    if (def.special === 'shield_bash') {
      return '伤害 ' + ((def.dmg || 0) * (golden ? 2 : 1)) + ' · 护盾 ' + ((def.shield || 0) * (golden ? 2 : 1));
    }
    const dmg = (def.dmg || 0) * (golden ? 2 : 1);
    const hits = def.hits || 1;
    return '伤害 ' + (hits > 1 ? dmg + '×' + hits : dmg) +
      (def.element ? ' · ' + ELEMENT_LABEL[def.element] : '');
  }

  // 会直接造成伤害的卡牌：组牌栏上显示加伤后的最终总伤
  function isDamageCardDef(def) {
    return !!def && ((def.dmg || 0) > 0 || def.special === 'dice' ||
      def.special === 'arrow' || def.special === 'firearm');
  }
  function boardDamageText(def, card, part) {
    if (def.special === 'dice' && part && part.min != null && part.max != null) {
      return part.min === part.max ? '预计 ' + part.min : '预计 ' + part.min + '~' + part.max;
    }
    if (!isDamageCardDef(def) || !part) return damageText(def, card.golden);
    const v = Math.round(part.dmg || 0);
    if (v > 0) return '总伤 ' + v;
    if (def.special === 'arrow') return '未发射';
    return damageText(def, card.golden);
  }
  // 金色（合成升级）的具体效果，用于详情页说明，避免玩家靠猜
  function goldenUpgradeText(def) {
    if (!def || def.isGem) return '';
    switch (def.special) {
      case 'dice': return '每次投掷点数 ×2（投掷次数不变）';
      case 'arrow':
        if (def.iceAura) return '单箭每段伤害 ×2，且相邻箭 +10 → +20';
        if (def.adjBowHit) return '单箭每段伤害 ×2（邻弓额外一击不翻倍）';
        return '单箭每段伤害 ×2（仍需弓/连弩才能发射）';
      case 'bow':
      case 'yangyouji': return '所有箭矢最终伤害 ×2';
      case 'crossbow':
      case 'shortbow': return '相邻箭矢最终伤害 ×2';
      case 'firearm': return '备弹 ×2（每发伤害不变）';
      case 'drum': return '火器备弹 ×2 → ×4';
      case 'arsenal': return '备弹加成 50% → 100%';
      case 'magazine':
      case 'ammo_box':
      case 'powder_flask': return '提供的备弹 ×2';
      case 'luck': return '骰子点数加成 +1 → +2';
      case 'boomdice': return '额外投掷次数 +1 → +2';
      case 'dice_cup': return '骰子最大点数 +1 → +2';
      case 'dice_god': return '最小/最大点数加成 +1/+2 → +2/+4';
      case 'loaded_dice': return '骰子最小点数 +2 → +4';
      case 'shield': return '护盾值 ×2';
      case 'empty_fort': return '护盾 5 → 10';
      case 'guard_mirror':
      case 'teng_jia': return '败后减伤 ×2';
      case 'shield_bash': return '伤害与护盾都 ×2';
      case 'blade':
      case 'twin': return '提供的加成 ×2';
      case 'fist_manual': return '拳法攻击次数 +1 → +2（每件最多 +2）';
      case 'battle_array': return '全体近战加成 +2 → +4';
      case 'quiver': return '单袋加伤 ×2（所有箭袋合计仍最多 +12）';
      case 'element_forge':
      case 'ranged_bag': return '提供的每段加伤 ×2';
      case 'wedge': return '同排武器加成 +3 → +6';
      case 'dagger_master': return '匕首攻击次数 +1 → +2（仍最多 +2）';
      case 'moneybag': return '每回合 +1 → +2 金币';
      case 'black_market': return '每回合 +1 → +2 金币';
      case 'merchant_guild': return '每回合 +2 → +4 金币';
      case 'grain': return '出售后下回合 +2 → +4 金币';
      case 'chess': return '棋类不会变成金色：两张同名棋会进阶为下一枚棋子';
      case 'blind_box': return '开出的四级卡变为金色';
      case 'superdice':
      case 'dice_box':
      case 'arrow_rain':
      case 'all_out':
      case 'last_stand':
      case 'lone_hero':
      case 'banner':
      case 'flashbang':
      case 'frost':
      case 'scope':
      case 'abacus':
      case 'gem_cutter':
      case 'gem_resonance':
      case 'whetstone':
        return '金色不额外提升效果';
    }
    if (def.handOnly) return '手牌效果数值 ×2';
    if (def.meleeAura) return '每段伤害 ×2，且全体近战光环 +1 → +2';
    if (def.adjMeleeHits) return '每段伤害 ×2，且相邻近战攻击次数 +1 → +2';
    if (def.winGold) return '每段伤害 ×2，且获胜金币 +2 → +4';
    if (def.iceAura) return '每段伤害 ×2，且相邻箭加成 +10 → +20';
    if (def.adjacentFlatBonus) return '每段伤害 ×2，且相邻额外伤害 ×2';
    if (def.adjHammerHit) return '每段伤害 ×2（邻锤子额外一击不翻倍）';
    if (def.adjHammerOrSickleHit) return '每段伤害 ×2（邻锤/镰额外一击不翻倍）';
    if (def.adjacentExtraHits) return '每段伤害 ×2（邻蛇矛额外一击不翻倍）';
    if (def.adjBowHit) return '每段伤害 ×2（邻弓额外一击不翻倍）';
    if (def.dmg > 0) return '每段伤害 ×2（攻击次数不变）';
    if (def.sellHeal) return '出售恢复 ×2';
    if (def.sellGold) return '出售金币 ×2';
    if (def.sellPendingGold) return '下回合金币 ×2';
    return '金色不额外提升效果';
  }
  function statLine(def) {
    if (def.stat) return def.stat;
    if (def.special === 'bow') return '发射场上所有箭';
    if (def.special === 'blade') return '相邻武器 +' + (def.bonus || 1);
    if (def.special === 'shield') return '受伤 -' + (def.shield || 1);
    if (def.special === 'dice') return '随机伤害 1~6';
    if (def.special === 'arrow') return '伤害 ' + (def.dmg || 0) + ' · 需要弓/连弩';
    if ((def.hits || 1) > 1) return '伤害 ' + def.dmg + '×' + def.hits;
    return '伤害 ' + def.dmg;
  }
  function damageValue(def, golden) {
    if (def.isGem) return def.stat;
    if (def.handOnly) return def.stat || '手牌生效';
    if (def.special === 'chess') {
      if (def.sellWin) return '出售：本局胜利';
      return (def.sellGold ? '出售 +' + def.sellGold + ' 金币' : '') ||
        (def.sellHeal ? '出售恢复 ' + def.sellHeal + ' 点生命' : '') ||
        (def.sellHex ? '出售选择一个海克斯' : '无伤害');
    }
    if (def.special === 'grain') return '出售后，下回合 +2 金币';
    if (def.special === 'moneybag') return '回合开始 +1 金币（金色 +2）';
    if (def.special === 'dice') return '随机 1~6';
    if (def.special === 'bow') return golden ? '发射所有箭（箭矢伤害 ×2）' : '发射场上所有箭';
    if (def.special === 'crossbow') return golden ? '发射相邻所有箭（箭矢伤害 ×2）' : '发射相邻所有箭';
    if (def.special === 'shortbow') return golden ? '发射相邻的箭（箭矢伤害 ×2）' : '发射相邻的箭';
    if (def.special === 'yangyouji') return '射出装备栏所有箭（每 10 支升级）';
    if (def.special === 'superdice') return '骰子最大点数 = 名称带「骰子」的卡牌数';
    if (def.special === 'banner') return '本回合总伤害 ×2（结算后消失）';
    if (def.special === 'drum') return '所有火器备弹 ×2';
    if (def.special === 'flashbang') return '眩晕对手一件武器（本回合，用后消失）';
    if (def.special === 'frost') return '每回合冰冻对手一件武器';
    if (def.special === 'scope') return '揭露对手上一回合布阵（用后消失）';
    if (def.special === 'blade') return '相邻武器伤害 +' + ((def.bonus || 1) * (golden ? 2 : 1));
    if (def.special === 'twin') return '相邻武器攻击次数 +' + ((def.bonus || 1) * (golden ? 2 : 1));
    if (def.special === 'fist_manual') return '所有拳法武器攻击次数 +' + (golden ? 2 : 1);
    if (def.special === 'blind_box') return '获得一张随机四级卡牌' + (golden ? '（金色）' : '');
    if (def.special === 'luck') return '所有骰子点数 +' + (golden ? 2 : 1);
    if (def.special === 'boomdice') return '所有骰子额外投掷 ' + (golden ? 2 : 1) + ' 次';
    if (def.special === 'dice_cup') return '所有骰子最大点数 +' + (golden ? 2 : 1);
    if (def.special === 'firearm') {
      return (def.ammo || 0) * (golden ? 2 : 1) + ' 发 × ' + def.bulletDmg + ' 伤害';
    }
    if (def.special === 'magazine') {
      return '备弹 +' + ((def.ammoBonus || 0) * (golden ? 2 : 1)) + '（相邻火器）';
    }
    if (def.special === 'ammo_box') {
      return '备弹 +' + ((def.ammoBonus || 8) * (golden ? 2 : 1)) + '（相邻火器）';
    }
    if (def.special === 'element_forge') {
      return '元素武器每段 +' + (2 * (golden ? 2 : 1));
    }
    if (def.special === 'ranged_bag') {
      return '相邻远程武器每段 +' + (2 * (golden ? 2 : 1));
    }
    if (def.special === 'loaded_dice') {
      return '所有骰子最小点数 +' + (2 * (golden ? 2 : 1));
    }
    if (def.special === 'empty_fort') {
      return '没有其他近战时 +' + (5 * (golden ? 2 : 1)) + ' 护盾';
    }
    if (def.special === 'battle_array') {
      return '至少 3 件近战时，全体近战 +' + (2 * (golden ? 2 : 1));
    }
    if (def.special === 'shield_bash') {
      return ((def.dmg || 0) * (golden ? 2 : 1)) + ' 伤害 · 护盾 ' + ((def.shield || 0) * (golden ? 2 : 1));
    }
    if (def.special === 'shield') return '受伤 −' + (def.shield || 1) * (golden ? 2 : 1);
    if (def.special === 'arrow') return String((def.dmg || 0) * (golden ? 2 : 1));
    if (!isDamageCardDef(def)) return def.stat || statLine(def);
    const dmg = (def.dmg || 0) * (golden ? 2 : 1);
    const hits = def.hits || 1;
    return hits > 1 ? dmg + '×' + hits : String(dmg);
  }
  function cardTypeText(def) {
    if (def.isGem) return '宝石';
    if (def.special === 'chess') return '棋类';
    if (def.special === 'grain' || def.special === 'moneybag') return '物资';
    if (def.melee) return '近战武器';
    if (def.special === 'firearm') return '火器';
    if (def.special === 'magazine') return '火器配件';
    if (def.special === 'drum') return '火器配件';
    if (def.special === 'banner' || def.special === 'flashbang' || def.special === 'scope') return '消耗品';
    if (def.special === 'superdice') return '投掷物';
    if (def.special === 'frost') return '辅助武器';
    if (def.ranged) return '远程武器';
    if (def.special === 'arrow') return '远程弹药';
    if (def.special === 'bow' || def.special === 'crossbow' || def.special === 'shortbow' || def.special === 'yangyouji') return '远程武器';
    if (def.special === 'shield') return '防御装备';
    if (def.special === 'ammo_box') return '火器配件';
    if (def.special === 'element_forge' || def.special === 'ranged_bag') return '辅助装备';
    if (def.special === 'blade' || def.special === 'twin' || def.special === 'fist_manual') return '辅助武器';
    if (def.special === 'blind_box') return '神秘道具';
    if (def.special === 'dice' || def.special === 'luck' || def.special === 'boomdice' || def.special === 'dice_cup') return '投掷物';
    return '物品';
  }
  function findCard(uid) {
    if (!state || uid == null) return null;
    return state.board.find(c => c.uid === uid) || state.inv.find(c => c.uid === uid) || null;
  }
  function cardTierClass(id) { return 't' + (CARD_DB[id].tier || 1); }
  // 养由基弓：本局每射出 10 支箭升 1 级（最高 3 级）
  function yyjLevelOf(card) {
    return 1 + Math.min(2, Math.floor(((card && card.yyjFired) || 0) / 10));
  }
  function yyjStateOf(cards) {
    let fired = 0;
    let level = 0;
    for (const c of cards) {
      if (CARD_DB[c.cardId].special !== 'yangyouji') continue;
      fired = Math.max(fired, c.yyjFired || 0);
      level = Math.max(level, yyjLevelOf(c));
    }
    return { fired: fired, level: level };
  }

  // ------------------------- 状态 -------------------------
  function newState() {
    return {
      round: 0,
      phase: 'prep',
      devMode: false,
      hp: MAX_HP,
      maxHp: MAX_HP,
      gold: 4,
      bet: 0,
      streak: 0,
      shopLevel: 1,
      refreshCount: 0,
      shop: [],
      trinketShop: false,
      unlocked: baseCells(),
      board: [],
      inv: [],
      selectedUid: null,
      tasks: [],
      completedTasks: 0,
      tier1Used: [],
      tier2Used: [],
      hexes: [],
      hexNegGold: false,
      hexBetting: false,
      hexArrowBias: false,
      diceBoxGiven: 0,
      shopBan: {},
      extraHexStart: false,
      hexShieldGold: false,
      hexMelee: false,
      hexNegate: false,
      hexWinGold: false,
      hexLoseGold: false,
      hexRoundGoldOrHeal: false,
      hexTierUp: false,
      hexMergeGold: false,
      hexDoubleDmg: false,
      hexNextSafe: false,
      hexDiceMin: false,
      hexArrow: false,
      hexDaggerHits: false,
      hexLowTier: false,
      hexElement: false,
      hexTerrain: false,
      hexEarlyGold: 0,
      boughtCount: 0,
      roundSpend: 0,
      pendingGold: 0,
      lastRoundDamage: 0,
      lastRoundRecord: null,
      bestDamage: 0,
      lastOppBoard: [],
      trinkets: [],
      trinketSpent: [],
      jadePending: 0,
      drumUid: null,
      heroId: null,
      wishTag: null,
      heroActiveUsed: false,
      heroDiceDouble: false,
      // 当前商店等级的升级折扣（每回合 -1，升级后归零）
      levelDiscount: 0,
      auction: null,
      pendingAuction: null,
      pendingAuctionResult: null,
      pendingAuctionUpdate: null,
      aiAuctionCards: [],
      mode: 'ai',
      code: null,
      you: null,
      oppHp: MAX_HP,
      ai: { hp: MAX_HP, cards: [], unlocked: baseCells() }
    };
  }

  // ------------------------- 计分 -------------------------
  function computeBoardScore(cards, unlocked, opts) {
    opts = opts || {};
    const hexMelee = !!opts.hexMelee;
    const preview = !!opts.preview;
    const trinkets = opts.trinkets || [];
    const ammoDepot = trinkets.indexOf('ammo_depot') >= 0;
    const doubleUid = opts.doubleUid != null ? opts.doubleUid : null;
    const goldNow = opts.gold != null ? opts.gold : 0;
    const heroId = opts.heroId || null;
    const heroDiceDouble = !!opts.heroDiceDouble;
    const lowHpNow = opts.hp != null && opts.oppHp != null && opts.hp < opts.oppHp;
    const hexDiceMin = !!opts.hexDiceMin;
    const hexArrow = !!opts.hexArrow;
    const hexDaggerHits = !!opts.hexDaggerHits;
    const hexLowTier = !!opts.hexLowTier;
    const hexElement = !!opts.hexElement;
    const highGroundActive = !!opts.terrainHigh || heroId === 'geomancer';
    const handMelee = opts.handMelee || 0;
    // 万金油混搭：吟游诗人 / 百衲衣按场上不同流派数给全体武器与箭加伤
    let mixBonus = 0;
    if (heroId === 'bard' || trinkets.indexOf('patchwork') >= 0) {
      const styles = {};
      for (const c of cards || []) {
        const st = cardStyleTag(CARD_DB[c.cardId]);
        if (st) styles[st] = true;
      }
      const styleCount = Object.keys(styles).length;
      const bardBonus = heroId === 'bard' ? Math.min(3, styleCount) : 0;
      const patchBonus = trinkets.indexOf('patchwork') >= 0 ? Math.min(2, styleCount) : 0;
      mixBonus = Math.min(4, bardBonus + patchBonus);
    }

    function isWeapon(def) {
      return !!def && (def.melee || def.special === 'arrow' || (def.dmg > 0 && !def.special));
    }
    function adjacentSum(card, pred, value) {
      let sum = 0;
      for (const other of cards) {
        if (other.uid === card.uid) continue;
        const od = CARD_DB[other.cardId];
        if (pred(od) && cardsAdjacent(card, other)) sum += value(od, other);
      }
      return sum;
    }
    function adjacentToCard(card, cardId) {
      for (const other of cards) {
        if (other.uid === card.uid) continue;
        if (other.cardId === cardId && cardsAdjacent(card, other)) return true;
      }
      return false;
    }

    const elements = { ice: 0, burn: 0, poison: 0, fire: 0 };
    let gemWeaponCount = 0;
    const adjMeleeBonus = {};
    const gunAura = {};
    const elementAura = {};
    let daggerCount = 0;
    const hasGemCutter = cards.some(c => CARD_DB[c.cardId].special === 'gem_cutter');
    const gemMul = hasGemCutter ? 1.25 : 1;

    for (const card of cards) {
      const def = CARD_DB[card.cardId];
      if (isDaggerDef(def)) daggerCount++;
      if (card.gemId && isWeaponDef(def)) gemWeaponCount++;
      const eff = gemEffectOf(card);
      if (!eff) continue;
      if (eff.type === 'adjMeleeAtk') {
        for (const other of cards) {
          const od = CARD_DB[other.cardId];
          if (other.uid === card.uid || !od.melee || !cardsAdjacent(card, other)) continue;
          adjMeleeBonus[other.uid] = (adjMeleeBonus[other.uid] || 0) + Math.round((eff.value || 1) * gemMul);
        }
      } else if (eff.type === 'gunAura') {
        for (const other of cards) {
          const od = CARD_DB[other.cardId];
          if (other.uid === card.uid || od.special !== 'firearm' || !cardsAdjacent(card, other)) continue;
          gunAura[other.uid] = (gunAura[other.uid] || 0) + Math.round((eff.value || 5) * gemMul);
        }
      } else if (eff.type === 'elementAura') {
        for (const other of cards) {
          const od = CARD_DB[other.cardId];
          if (other.uid === card.uid || !isWeaponDef(od) || !cardsAdjacent(card, other)) continue;
          if (od.special === 'firearm') continue;
          // 元素宝石只强化已经带有同种元素的武器
          if (od.element !== eff.element) continue;
          if (!elementAura[other.uid]) elementAura[other.uid] = { ice: 0, burn: 0, poison: 0, fire: 0 };
          elementAura[other.uid][eff.element] += Math.round((eff.value || 5) * gemMul);
        }
      }
    }

    // 锤子：全体近战伤害光环；镰刀：相邻近战攻击次数
    let meleeAuraBonus = 0;
    let meleeCount = 0;
    let battleArrayBonus = 0;
    let hasLoneHero = false;
    let abacusBonus = 0;
    let hasArrowRain = false;
    let hasQuiver = false;
    let quiverBonus = 0;
    let ammoBoxBonus = 0;
    const ammoBoxFor = {};
    let elementForgeBonus = 0;
    const rangedBagFor = {};
    let arsenalBonus = 0;
    let loadedDiceMin = 0;
    let diceGodMin = 0;
    let diceGodMax = 0;
    let diceCupMax = 0;
    const adjMeleeHits = {};
    const whetstoneHits = {};
    const daggerMasterHits = {};
    let daggerMasterCount = 0;
    let arrowCardsCount = 0;
    let fistCount = 0;
    let fistManualCount = 0;
    let hasAllOut = false;
    let hasLastStand = false;
    let hasGemResonance = false;
    const wedgeRows = {};
    for (const card of cards) if (CARD_DB[card.cardId].special === 'arrow') arrowCardsCount++;
    for (const card of cards) {
      const def = CARD_DB[card.cardId];
      const g = card.golden ? 2 : 1;
      if (def.melee) meleeCount++;
      if (def.fist) fistCount++;
      if (def.special === 'fist_manual') fistManualCount += g;
      if (def.meleeAura) meleeAuraBonus += def.meleeAura * g;
      if (def.special === 'all_out') hasAllOut = true;
      if (def.special === 'last_stand') hasLastStand = true;
      if (def.special === 'gem_resonance') hasGemResonance = true;
      if (def.special === 'wedge') wedgeRows[card.y] = (wedgeRows[card.y] || 0) + 3 * g;
      if (def.adjMeleeHits) {
        const add = def.adjMeleeHits * g;
        for (const other of cards) {
          if (other.uid === card.uid) continue;
          const od = CARD_DB[other.cardId];
          if (!od.melee || !cardsAdjacent(card, other)) continue;
          adjMeleeHits[other.uid] = (adjMeleeHits[other.uid] || 0) + add;
        }
      }
      if (def.special === 'whetstone') {
        for (const other of cards) {
          if (other.uid === card.uid) continue;
          const od = CARD_DB[other.cardId];
          if (!isDaggerDef(od) || !cardsAdjacent(card, other)) continue;
          whetstoneHits[other.uid] = Math.min(1, (whetstoneHits[other.uid] || 0) + 1);
        }
      }
      if (def.special === 'dagger_master') daggerMasterCount += g;
      if (def.special === 'battle_array') battleArrayBonus += 2 * g;
      if (def.special === 'lone_hero') hasLoneHero = true;
      if (def.special === 'abacus') abacusBonus = Math.min(8, Math.floor(goldNow / 5));
      if (def.special === 'arrow_rain') hasArrowRain = true;
      if (def.special === 'quiver') {
        hasQuiver = true;
        // 装备区每 2 支箭，所有箭 +3，单箭袋最多 +12
        quiverBonus = Math.min(12, quiverBonus + Math.min(12, Math.floor(arrowCardsCount / 2) * 3) * g);
      }
      if (def.special === 'ammo_box') {
        for (const other of cards) {
          if (other.uid === card.uid) continue;
          const od = CARD_DB[other.cardId];
          if (od.special !== 'firearm' || !cardsAdjacent(card, other)) continue;
          ammoBoxFor[other.uid] = (ammoBoxFor[other.uid] || 0) + (def.ammoBonus || 8) * g;
        }
      }
      if (def.special === 'arsenal') arsenalBonus += 0.5 * g;
      // 元素坩埚：所有元素武器每段 +2
      if (def.special === 'element_forge') elementForgeBonus += 2 * g;
      // 镖囊：相邻远程武器每段 +2
      if (def.special === 'ranged_bag') {
        for (const other of cards) {
          if (other.uid === card.uid) continue;
          const od = CARD_DB[other.cardId];
          if (!od.ranged || !cardsAdjacent(card, other)) continue;
          rangedBagFor[other.uid] = (rangedBagFor[other.uid] || 0) + 2 * g;
        }
      }
      if (def.special === 'loaded_dice') loadedDiceMin += 2 * g;
      if (def.special === 'dice_cup') diceCupMax += 1 * g;
      if (def.special === 'dice_god') { diceGodMin += 1 * g; diceGodMax += 2 * g; }
    }
    if (daggerMasterCount > 0) {
      for (const card of cards) {
        const def = CARD_DB[card.cardId];
        if (isDaggerDef(def)) {
          daggerMasterHits[card.uid] = Math.min(2, daggerMasterCount);
        }
      }
    }

    // 一骑当千：装备区只有 1 件会造成伤害的武器时，它的最终伤害 ×3
    let loneHeroTargetUid = null;
    if (hasLoneHero) {
      const damageWeapons = cards.filter(c => {
        const d = CARD_DB[c.cardId];
        return d.dmg > 0 || d.special === 'arrow' || d.special === 'firearm';
      });
      if (damageWeapons.length === 1) loneHeroTargetUid = damageWeapons[0].uid;
    }

    function gemAtkFor(card) {
      const eff = gemEffectOf(card);
      if (!eff) return 0;
      if (eff.type === 'atk') return Math.round((eff.value || 0) * gemMul);
      if (eff.type === 'winStack') return Math.min(5, Math.round((card.gemWin || 0) * (eff.value || 1) * gemMul));
      if (eff.type === 'loseStack') return Math.min(5, Math.round((card.gemLoss || 0) * (eff.value || 1) * gemMul));
      return 0;
    }
    function gemHitsFor(card) {
      const eff = gemEffectOf(card);
      if (!eff) return 0;
      if (eff.type === 'gemCountHits') return Math.min(4, Math.round(gemWeaponCount * (eff.value || 1) * gemMul));
      return 0;
    }
    function applyGemFinal(card, dmg, hits) {
      const eff = gemEffectOf(card);
      let out = dmg;
      if (eff && eff.type === 'doubleDamage') out *= 2;
      const aura = elementAura[card.uid];
      if (aura) {
        let extra = 0;
        for (const el in aura) {
          if (aura[el] > 0) {
            extra += aura[el] * hits;
            elements[el] += aura[el] * hits;
          }
        }
        out += extra;
      }
      return out;
    }

    let luckBonus = 0;
    let extraRolls = 0;
    let hasBow = false;
    let goldenBow = false;
    let yyjLevel = 0;
    let diceNameCount = 0;
    let hasSuperDice = false;
    let hasBanner = false;
    let drumFactor = 1;
    const crossbows = [];
    const shortbows = [];
    for (const card of cards) {
      const def = CARD_DB[card.cardId];
      if (def.special === 'luck') luckBonus += (card.golden ? 2 : 1);
      if (def.special === 'boomdice') extraRolls += (card.golden ? 2 : 1);
      if (def.special === 'bow') {
        hasBow = true;
        if (card.golden) goldenBow = true;
      }
      if (def.special === 'yangyouji') {
        hasBow = true;
        if (card.golden) goldenBow = true;
        yyjLevel = Math.max(yyjLevel, yyjLevelOf(card));
      }
      if (def.special === 'crossbow') crossbows.push(card);
      if (def.special === 'shortbow') shortbows.push(card);
      if (def.name && def.name.indexOf('骰子') >= 0) diceNameCount++;
      if (def.special === 'superdice') hasSuperDice = true;
      if (def.special === 'banner') hasBanner = true;
      if (def.special === 'drum') drumFactor *= (card.golden ? 4 : 2);
    }
    const diceMax = (hasSuperDice ? 6 + diceNameCount : 6) + diceGodMax + diceCupMax;
    // 最小点数可以吃到灌铅骰子等加成，但最终不能超过当前骰子最大点数
    const diceMin = Math.min(
      diceMax,
      1 + (heroId === 'gambler' ? 1 : 0) + loadedDiceMin + diceGodMin + (hexDiceMin ? 1 : 0) + (opts.handDiceMin || 0)
    );
    const diceFlat = hexLowTier ? 1 : 0;

    function bladeBonusFor(card) {
      const def = CARD_DB[card.cardId];
      if (!isWeapon(def)) return 0;
      return adjacentSum(card, d => d.special === 'blade' && (!d.meleeOnly || !!def.melee),
        (d, other) => (d.bonus || 1) * (other.golden ? 2 : 1));
    }
    function twinHitsFor(card) {
      const def = CARD_DB[card.cardId];
      if (!isWeapon(def)) return 0;
      return adjacentSum(card, d => d.special === 'twin',
        (d, other) => (d.bonus || 1) * (other.golden ? 2 : 1));
    }
    function iceBonusFor(card) {
      const def = CARD_DB[card.cardId];
      if (def.special !== 'arrow') return 0;
      // 养由基弓三级：所有箭视为寒冰箭，相邻箭额外 +10
      let sum = 0;
      for (const other of cards) {
        if (other.uid === card.uid) continue;
        const od = CARD_DB[other.cardId];
        if (od.special !== 'arrow' || !cardsAdjacent(card, other)) continue;
        const aura = Math.max(od.iceAura || 0, yyjLevel >= 3 ? 10 : 0);
        sum += aura * (other.golden ? 2 : 1);
      }
      return sum;
    }
    // 每个弹匣只服务阅读顺序上的第一个相邻火器
    function magBonusFor(firearm) {
      let bonus = 0;
      for (const other of cards) {
        if (other.uid === firearm.uid) continue;
        const od = CARD_DB[other.cardId];
        if (od.special !== 'magazine' || !cardsAdjacent(firearm, other)) continue;
        const targets = cards
          .filter(c => CARD_DB[c.cardId].special === 'firearm' && cardsAdjacent(other, c))
          .sort((a, b) => a.y - b.y || a.x - b.x || a.uid - b.uid);
        if (targets.length && targets[0].uid === firearm.uid) {
          bonus += (od.ammoBonus || 0) * (other.golden ? 2 : 1) * (ammoDepot ? 2 : 1);
        }
      }
      return bonus;
    }

    let meleeTotal = 0;
    let diceTotal = 0;
    let diceTotalMin = 0;
    let diceTotalMax = 0;
    let shields = 0;
    let arrowTotal = 0;
    let arrowCount = 0;
    let unfired = 0;
    let firearmTotal = 0;
    const dmgByUid = {};
    const dmgMinByUid = {};
    const dmgMaxByUid = {};

    for (const card of cards) {
      const def = CARD_DB[card.cardId];
      const mult = card.golden ? 2 : 1;
      const onHighGround = highGroundActive && cardCells(card).some(cc => cc.r === 1);

      if (def.special === 'blade' || def.special === 'twin' ||
          def.special === 'luck' || def.special === 'boomdice' ||
          def.special === 'magazine' || def.special === 'superdice' ||
          def.special === 'banner' || def.special === 'drum' ||
          def.special === 'flashbang' || def.special === 'frost' ||
          def.special === 'scope' || def.special === 'guard_mirror' || def.special === 'teng_jia') continue;
      if (def.special === 'shield_bash') shields += (def.shield || 0) * mult;
      if (def.special === 'shield') {
        shields += (def.shield || 1) * mult;
        continue;
      }
      if (def.special === 'empty_fort') {
        // 空城计：没有其他近战时获得护盾
        if (meleeCount === 0) shields += 5 * mult;
        continue;
      }
      if (def.special === 'bow' || def.special === 'crossbow' || def.special === 'shortbow') continue;

      if (def.special === 'firearm') {
        // 军火库：备弹按比例增加；弹药箱：额外备弹加算，不受弹鼓倍率影响
        const ammo = ((def.ammo || 0) * mult * (1 + arsenalBonus) + magBonusFor(card)) * drumFactor +
          (ammoBoxFor[card.uid] || 0);
        let fdmg = ammo * (def.bulletDmg || 0) + (gunAura[card.uid] || 0) +
          (onHighGround ? Math.min(20, ammo) : 0);
        if (loneHeroTargetUid === card.uid) fdmg *= 3;
        if (doubleUid === card.uid) fdmg *= 2;
        dmgByUid[card.uid] = fdmg;
        firearmTotal += fdmg;
        continue;
      }

      if (def.special === 'dice') {
        const rolls = 1 + extraRolls;
        let sum = 0;
        for (let i = 0; i < rolls; i++) {
          let roll;
          if (preview) {
            roll = (diceMin + diceMax) / 2;
          } else {
            roll = diceMin + rnd(diceMax - diceMin + 1);
          }
          sum += roll * mult + luckBonus + diceFlat;
        }
        if (doubleUid === card.uid) sum *= 2;
        // 赌徒主动：本回合骰子伤害翻倍
        if (heroDiceDouble) sum *= 2;
        // 骰子得分区间：预览时同时记录最小/最大可能值
        const rollMin = diceMin;
        let minSum = (rollMin * mult + luckBonus + diceFlat) * rolls;
        let maxSum = (diceMax * mult + luckBonus + diceFlat) * rolls;
        if (doubleUid === card.uid) { minSum *= 2; maxSum *= 2; }
        if (heroDiceDouble) { minSum *= 2; maxSum *= 2; }
        diceTotalMin += minSum;
        diceTotalMax += maxSum;
        dmgMinByUid[card.uid] = minSum;
        dmgMaxByUid[card.uid] = maxSum;
        dmgByUid[card.uid] = sum;
        diceTotal += sum;
        continue;
      }

      const blade = bladeBonusFor(card);
      const twinHits = twinHitsFor(card);

      if (def.special === 'arrow') {
        arrowCount++;
        const crossbowNear = crossbows.some(x => cardsAdjacent(card, x));
        const goldenCrossbowNear = crossbows.some(x => x.golden && cardsAdjacent(card, x));
        const shortbowNear = shortbows.some(x => cardsAdjacent(card, x));
        const goldenShortbowNear = shortbows.some(x => x.golden && cardsAdjacent(card, x));
        if (!hasBow && !hasArrowRain && !crossbowNear && !shortbowNear) {
          unfired++;
          continue;
        }
        const atkBonus = gemAtkFor(card) + (adjMeleeBonus[card.uid] || 0);
        let per = def.dmg * mult + blade + iceBonusFor(card) + atkBonus + quiverBonus + abacusBonus +
          (hexArrow ? 4 : 0) + (hexLowTier && def.tier <= 2 ? 1 : 0) + (onHighGround ? 2 : 0) +
          (trinkets.indexOf('sniper_badge') >= 0 ? 3 : 0) + mixBonus;
        // 宝石共鸣：按已镶嵌宝石数加伤
        if (hasGemResonance) per += gemWeaponCount * 2 * mult;
        // 箭雨：每支箭额外 +5
        if (hasArrowRain) per += 5;
        // 养由基弓：二级视为火矢箭，三级视为寒冰箭
        const convDmg = yyjLevel >= 3 ? 20 : (yyjLevel === 2 ? 15 : 0);
        if (convDmg > per) per = convDmg;
        const arrowElement = yyjLevel >= 3 ? 'ice' : (yyjLevel === 2 ? 'burn' : def.element);
        if (arrowElement) per += elementForgeBonus;
        if (hexElement && arrowElement) per += 2;
        let hits = 1 + twinHits + gemHitsFor(card);
        if (def.adjBowHit && (adjacentToCard(card, 'bow') || adjacentToCard(card, 'short_bow'))) hits += def.adjBowHit;
        const arrowGem = gemEffectOf(card);
        if (arrowGem && arrowGem.type === 'doubleHits') hits *= 2;
        let dmg = per * hits;
        if (hasBow && goldenBow) dmg *= 2;
        if (goldenCrossbowNear) dmg *= 2;
        if (goldenShortbowNear) dmg *= 2;
        dmg = applyGemFinal(card, dmg, hits);
        if (loneHeroTargetUid === card.uid) dmg *= 3;
        if (doubleUid === card.uid) dmg *= 2;
        if (arrowElement) elements[arrowElement] += (convDmg ? per : def.dmg * mult) * hits;
        dmgByUid[card.uid] = dmg;
        arrowTotal += dmg;
        continue;
      }

      if (def.dmg > 0) {
        const atkBonus = gemAtkFor(card) + (adjMeleeBonus[card.uid] || 0);
        let per = def.dmg * mult + (def.melee && hexMelee ? 1 : 0) + blade + atkBonus +
          (def.melee ? meleeAuraBonus : 0) + (hexLowTier && def.tier <= 2 ? 1 : 0) +
          (hexElement && def.element ? 2 : 0) + (onHighGround ? 2 : 0) + (def.melee ? handMelee : 0) +
          (def.element ? elementForgeBonus : 0) + (def.ranged ? (rangedBagFor[card.uid] || 0) : 0) +
          (def.fist ? Math.min(2, Math.max(0, fistCount - 1)) : 0) +
          (def.melee && trinkets.indexOf('berserk_axe') >= 0 ? 3 : 0) +
          (def.ranged && trinkets.indexOf('sniper_badge') >= 0 ? 3 : 0) + mixBonus;
        // 战阵：至少 3 件近战时全体近战 +2；算盘：按金币加伤；锋矢阵：同排 +2；宝石共鸣：按宝石数加伤
        if (def.melee && meleeCount >= 3) per += battleArrayBonus;
        per += abacusBonus;
        per += (wedgeRows[card.y] || 0);
        if (hasGemResonance) per += gemWeaponCount * 2 * mult;
        let hits = (def.hits || 1) + twinHits + gemHitsFor(card) + (adjMeleeHits[card.uid] || 0) +
          (whetstoneHits[card.uid] || 0) + (daggerMasterHits[card.uid] || 0) +
          (def.fist ? Math.min(2, fistManualCount) : 0);
        if (hasAllOut) hits += 1;
        // 袖剑：每有 1 把其他匕首攻击次数 +1（最多 +3）
        if (def.daggerEngine) hits += Math.min(3, Math.max(0, daggerCount - 1));
        if (def.daggerScaling) hits += Math.min(4, daggerCount);
        if (hexDaggerHits && isDaggerDef(def)) hits += 1;
        if (def.adjHammerHit && adjacentToCard(card, 'hammer')) hits += def.adjHammerHit;
        if (def.adjHammerOrSickleHit &&
            (adjacentToCard(card, 'hammer') || adjacentToCard(card, 'sickle'))) {
          hits += def.adjHammerOrSickleHit;
        }
        if (def.adjacentExtraHits && adjacentToCard(card, def.adjacentExtraHits.cardId)) {
          hits += def.adjacentExtraHits.hits || 1;
        }
        const meleeGem = gemEffectOf(card);
        if (meleeGem && meleeGem.type === 'doubleHits') hits *= 2;
        let flat = 0;
        if (def.adjacentFlatBonus && adjacentToCard(card, def.adjacentFlatBonus.cardId)) {
          flat += (def.adjacentFlatBonus.amount || 0) * mult;
        }
        let dmg = per * hits + flat;
        dmg = applyGemFinal(card, dmg, hits);
        if (loneHeroTargetUid === card.uid) dmg *= 3;
        if (doubleUid === card.uid) dmg *= 2;
        if (def.element) elements[def.element] += def.dmg * mult * hits;
        dmgByUid[card.uid] = dmg;
        meleeTotal += dmg;
      }
    }

    const bannerMult = hasBanner ? 2 : 1;
    if (bannerMult > 1) {
      meleeTotal *= bannerMult;
      diceTotal *= bannerMult;
      diceTotalMin *= bannerMult;
      diceTotalMax *= bannerMult;
      arrowTotal *= bannerMult;
      firearmTotal *= bannerMult;
    }
    const parts = cards.map(function (c) {
      const d = CARD_DB[c.cardId];
      const hasRange = dmgMinByUid[c.uid] != null && dmgMaxByUid[c.uid] != null;
      return {
        uid: c.uid,
        name: d.name,
        dmg: Math.round((dmgByUid[c.uid] || 0) * bannerMult),
        min: hasRange ? Math.round(dmgMinByUid[c.uid] * bannerMult) : undefined,
        max: hasRange ? Math.round(dmgMaxByUid[c.uid] * bannerMult) : undefined,
        weapon: isWeapon(d) || d.special === 'arrow' || d.special === 'firearm'
      };
    });

    if (opts.doubleDmg) {
      meleeTotal *= 1.5;
      diceTotal *= 1.5;
      diceTotalMin *= 1.5;
      diceTotalMax *= 1.5;
      arrowTotal *= 1.5;
      firearmTotal *= 1.5;
      for (const part of parts) {
        part.dmg = Math.round(part.dmg * 1.5);
        if (part.min != null) {
          part.min = Math.round(part.min * 1.5);
          part.max = Math.round(part.max * 1.5);
        }
      }
    }

    // 背水一战：血量低于对手时全体总伤害 +50%
    if (hasLastStand && lowHpNow) {
      meleeTotal *= 1.5;
      diceTotal *= 1.5;
      diceTotalMin *= 1.5;
      diceTotalMax *= 1.5;
      arrowTotal *= 1.5;
      firearmTotal *= 1.5;
      for (const part of parts) {
        part.dmg = Math.round(part.dmg * 1.5);
        if (part.min != null) {
          part.min = Math.round(part.min * 1.5);
          part.max = Math.round(part.max * 1.5);
        }
      }
    }

    return {
      score: Math.round(meleeTotal + diceTotal + arrowTotal + firearmTotal),
      scoreMin: Math.round(meleeTotal + diceTotalMin + arrowTotal + firearmTotal),
      scoreMax: Math.round(meleeTotal + diceTotalMax + arrowTotal + firearmTotal),
      melee: Math.round(meleeTotal),
      dice: Math.round(diceTotal),
      arrows: Math.round(arrowTotal),
      firearms: Math.round(firearmTotal),
      shields: shields,
      lossReduction: Math.min(20, lossReductionOf(cards) + (opts.handLoss || 0)),
      bowCount: hasBow ? 1 : 0,
      crossbowCount: crossbows.length,
      arrowCount: arrowCount,
      unfired: unfired,
      yyjLevel: yyjLevel,
      yyjFired: yyjStateOf(cards).fired,
      diceMax: diceMax,
      banner: hasBanner,
      parts: parts,
      elements: elements
    };
  }

  // ------------------------- 放置 -------------------------
  function canPlaceAt(cards, unlocked, cardId, x, y, excludeUid, rot) {
    const def = CARD_DB[cardId];
    if (def && def.handOnly) return false;
    const dims = cardDims(cardId, rot);
    const occ = new Set();
    for (const card of cards) {
      if (excludeUid != null && card.uid === excludeUid) continue;
      for (const cell of cardCells(card)) occ.add(keyOf(cell.r, cell.c));
    }
    for (let dy = 0; dy < dims.h; dy++) {
      for (let dx = 0; dx < dims.w; dx++) {
        const r = y + dy;
        const c = x + dx;
        const k = keyOf(r, c);
        if (!unlocked.has(k)) return false;
        if (occ.has(k)) return false;
      }
    }
    return true;
  }

  function validSpots(cards, unlocked, cardId, excludeUid, rot) {
    const spots = [];
    for (const k of unlocked) {
      const parts = k.split(',');
      const r = Number(parts[0]);
      const c = Number(parts[1]);
      if (canPlaceAt(cards, unlocked, cardId, c, r, excludeUid, rot)) spots.push({ r, c });
    }
    return spots;
  }

  function placeRandom(cards, unlocked, cardId, golden, rot) {
    const spots = validSpots(cards, unlocked, cardId, null, rot || 0);
    if (!spots.length) return null;
    const spot = pick(spots);
    const card = { uid: uidSeq++, cardId, golden: !!golden, x: spot.c, y: spot.r, rot: rot ? 1 : 0 };
    cards.push(card);
    return card;
  }

  // 点击某个格子时，找到能覆盖这个格子的合法摆放位置
  function placementForTap(cards, unlocked, card, tapR, tapC) {
    const dims = cardDims(card);
    const anchors = validSpots(cards, unlocked, card.cardId, card.uid, card.rot);
    let best = null;
    let bestDist = Infinity;
    for (const a of anchors) {
      if (tapR < a.r || tapR >= a.r + dims.h || tapC < a.c || tapC >= a.c + dims.w) continue;
      const centerR = a.r + (dims.h - 1) / 2;
      const centerC = a.c + (dims.w - 1) / 2;
      const dist = (centerR - tapR) * (centerR - tapR) + (centerC - tapC) * (centerC - tapC);
      if (dist < bestDist) { bestDist = dist; best = a; }
    }
    return best;
  }

  // ------------------------- AI 对手 -------------------------
  function buildAIBoard(round) {
    const extra = round >= 6 ? 7 : (round >= 3 ? 3 : 0);
    const unlocked = makeUnlocked(extra);
    const cards = [];
    const baseTarget = AI_TARGET[Math.min(round, AI_TARGET.length) - 1] || 300;
    const target = baseTarget * (0.88 + Math.random() * 0.26);
    const maxTier = Math.min(5, Math.max(1, Math.ceil(round / 2)));

    // 先放一部分武器
    for (let i = 0; i < 26 && computeBoardScore(cards, unlocked, { preview: true }).score < target * 0.55; i++) {
      const tier = 1 + rnd(maxTier);
      const pool = Object.keys(CARD_DB).filter(id => {
        const d = CARD_DB[id];
        return d.tier === tier && !d.special && d.dmg > 0;
      });
      if (!pool.length) continue;
      placeRandom(cards, unlocked, pick(pool));
    }

    // 刀的相邻增益
    if (round >= 3 && Math.random() < 0.6) {
      const spots = validSpots(cards, unlocked, 'blade', null);
      const good = spots.filter(p => {
        const test = { uid: -1, cardId: 'blade', golden: false, x: p.c, y: p.r };
        return cards.some(c => CARD_DB[c.cardId].melee && cardsAdjacent(test, c));
      });
      const spot = pick(good.length ? good : spots);
      if (spot) cards.push({ uid: uidSeq++, cardId: 'blade', golden: false, x: spot.c, y: spot.r });
    }

    // 弓 + 箭
    if (round >= 4 && Math.random() < 0.42) {
      if (placeRandom(cards, unlocked, 'bow')) {
        for (let i = 0; i < 3; i++) placeRandom(cards, unlocked, 'arrow');
      }
    }

    // 盾
    if (round >= 4 && Math.random() < 0.4) {
      placeRandom(cards, unlocked, 'shield');
    }

    // 补足输出
    for (let i = 0; i < 90; i++) {
      if (computeBoardScore(cards, unlocked, { preview: true }).score >= target) break;
      const tier = 1 + rnd(maxTier);
      const pool = Object.keys(CARD_DB).filter(id => {
        const d = CARD_DB[id];
        return d.tier === tier && !d.special && d.dmg > 0;
      });
      if (!pool.length) continue;
      placeRandom(cards, unlocked, pick(pool));
    }

    if (!cards.length) {
      cards.push({ uid: uidSeq++, cardId: 'short_sword', golden: false, x: 0, y: 0 });
    }

    return { cards, unlocked };
  }

  // ------------------------- 商店 -------------------------
  function rollShopTier(level) {
    const odds = SHOP_ODDS[level] || SHOP_ODDS[1];
    let roll = Math.random() * 100;
    for (let i = 0; i < odds.length; i++) {
      roll -= odds[i];
      if (roll < 0) return i + 1;
    }
    return 1;
  }

  function cardPoolOfTier(tier) {
    return Object.keys(CARD_DB).filter(id => {
      const d = CARD_DB[id];
      return d.tier === tier && !d.placeholder && !d.isGem && !d.noShop;
    });
  }

  // 品类抑制：海克斯/饰品可以降低某一类卡在商店的出现概率
  function shopBanChance(def) {
    if (!def) return 0;
    let chance = 0;
    const bans = (state && state.shopBan) || {};
    const tags = cardTags(def);
    for (const tag in bans) {
      if (tags.indexOf(tag) >= 0) chance = Math.max(chance, bans[tag]);
    }
    if (hasTrinket('ban_melee') && tags.indexOf('melee') >= 0) chance = Math.max(chance, 0.5);
    return chance;
  }

  function applyShopBan(cardId) {
    const def = CARD_DB[cardId];
    if (!def) return cardId;
    const chance = shopBanChance(def);
    if (chance <= 0 || Math.random() >= chance) return cardId;
    const pool = cardPoolOfTier(def.tier).filter(id => shopBanChance(CARD_DB[id]) <= 0);
    return pool.length ? pick(pool) : cardId;
  }

  function gemPoolOfTier(tier) {
    return Object.keys(CARD_DB).filter(id => CARD_DB[id].tier === tier && CARD_DB[id].isGem);
  }

  function makeGemOffer() {
    let tier = rollShopTier(state.shopLevel);
    let pool = gemPoolOfTier(tier);
    while (!pool.length && tier > 1) {
      tier--;
      pool = gemPoolOfTier(tier);
    }
    if (!pool.length) pool = gemPoolOfTier(1);
    return { kind: 'gem', cardId: pick(pool), locked: false };
  }

  function shopSlots() {
    return state.shopLevel >= 4 ? 6 : (state.shopLevel >= 2 ? 5 : 4);
  }

  function trinketPool() {
    const owned = new Set((state.trinkets || []).concat(state.trinketSpent || []));
    return Object.keys(TRINKET_DB).filter(id => !owned.has(id));
  }

  function makeTrinketOffer(exclude) {
    const pool = trinketPool().filter(id => !exclude || !exclude.has(id));
    if (!pool.length) return null;
    return { kind: 'trinket', trinketId: pick(pool), locked: false };
  }

  function maxTierForLevel(level) {
    const odds = SHOP_ODDS[level] || SHOP_ODDS[1];
    let t = 1;
    for (let i = 0; i < odds.length; i++) if (odds[i] > 0) t = i + 1;
    return t;
  }

  function ownCardIds(s) {
    const owned = new Set();
    for (const c of s.board || []) owned.add(c.cardId);
    for (const c of s.inv || []) owned.add(c.cardId);
    return owned;
  }

  function makeOffer() {
    // 宝石和组牌栏作为普通商品出现，买走后就消失，刷新才会再出现
    if (Math.random() < 0.16) return makeGemOffer();
    if (Math.random() < 0.12) {
      const big = Math.random() < 0.35;
      return { kind: 'slot', slots: big ? 2 : 1, price: big ? 5 : 3, locked: false };
    }
    let cardId = null;
    if (state.hexArrowBias && Math.random() < 0.38) {
      cardId = 'arrow';
    } else {
      const maxTier = maxTierForLevel(state.shopLevel);
      // 收藏家：15% 概率出现已拥有的卡
      if (state.heroId === 'collector' && Math.random() < 0.15) {
        const owned = ownCardIds(state);
        const ownedPool = Object.keys(CARD_DB).filter(id => {
          const d = CARD_DB[id];
          return owned.has(id) && d.tier <= maxTier && !d.isGem && !d.noShop && !d.placeholder &&
            d.special !== 'chess';
        });
        if (ownedPool.length) cardId = pick(ownedPool);
      }
      // 流派许愿：20% 概率出现许愿流派的卡
      if (!cardId && state.wishTag && Math.random() < 0.2) {
        const wishPool = Object.keys(CARD_DB).filter(id => {
          const d = CARD_DB[id];
          return d.tier <= maxTier && !d.isGem && !d.noShop && !d.placeholder &&
            cardTags(d).indexOf(state.wishTag) >= 0;
        });
        if (wishPool.length) cardId = pick(wishPool);
      }
      if (!cardId) {
        let tier = rollShopTier(state.shopLevel);
        let pool = cardPoolOfTier(tier);
        while (!pool.length && tier > 1) {
          tier--;
          pool = cardPoolOfTier(tier);
        }
        if (!pool.length) pool = cardPoolOfTier(1);
        cardId = pick(pool);
      }
    }
    return { kind: 'card', cardId: applyShopBan(cardId), locked: false };
  }

  // 五级特殊刷新：一次性饰品商店，刷新后回到普通商店
  function rollTrinketShop() {
    const slots = shopSlots();
    const offers = [];
    const used = new Set();
    let guard = 0;
    while (offers.length < slots && guard++ < 60) {
      const offer = makeTrinketOffer(used);
      if (!offer) break;
      used.add(offer.trinketId);
      offers.push(offer);
    }
    state.shop = offers;
    state.trinketShop = true;
  }

  function rollShop() {
    const slots = shopSlots();
    // 饰品商店只存在一次，刷新或进入下一回合都回到普通商店
    state.trinketShop = false;

    const locked = (state.shop || []).filter(o => o.locked && o.kind !== 'trinket');
    const offers = locked.slice(0, slots);
    while (offers.length < slots) offers.push(makeOffer());
    if (state.hexTierUp && state.shopLevel < 5) {
      const idx = offers.findIndex(o => !o.locked && o.kind === 'card');
      if (idx >= 0) {
        const pool = cardPoolOfTier(state.shopLevel + 1);
        if (pool.length) {
          offers[idx] = { kind: 'card', cardId: applyShopBan(pick(pool)), locked: false, boosted: true };
        }
      }
    }
    state.shop = offers;
  }

  function canPay(cost) {
    if (state.gold >= cost) return true;
    return state.hexNegGold && state.gold - cost >= -10;
  }

  function pay(cost) {
    state.gold -= cost;
    state.roundSpend += cost;
  }

  function expandBoard(extra) {
    const before = Math.max(0, state.unlocked.size - 9);
    let added = 0;
    for (let i = 0; i < extra; i++) {
      const p = extraCellAt(before + i);
      const k = keyOf(p.r, p.c);
      if (!state.unlocked.has(k)) {
        state.unlocked.add(k);
        added++;
      }
    }
    return added;
  }

  function addCardToInv(cardId, golden) {
    if (state.inv.length >= INV_LIMIT) return false;
    // 盲盒：获得时立即随机变成一张四级卡，金色盲盒保留金色
    let actualId = cardId;
    if (cardId === 'blind_box') actualId = randomCardOfTier(4);
    state.inv.push({ uid: uidSeq++, cardId: actualId, golden: !!golden, x: 0, y: 0, rot: 0 });
    // 骰子盒：获得时立即送 1 枚骰子（合计最多 3 枚）
    if (actualId === 'dice_box' && (state.diceBoxGiven || 0) < 3 && state.inv.length < INV_LIMIT) {
      state.diceBoxGiven = (state.diceBoxGiven || 0) + 1;
      state.inv.push({ uid: uidSeq++, cardId: 'dice', golden: false, x: 0, y: 0, rot: 0 });
    }
    return true;
  }

  function copyBoardCardsToInv(s, n) {
    const pool = s.board.slice();
    shuffle(pool);
    let copied = 0;
    for (const card of pool) {
      if (copied >= n || s.inv.length >= INV_LIMIT) break;
      s.inv.push({
        uid: uidSeq++, cardId: card.cardId, golden: !!card.golden,
        x: 0, y: 0, rot: card.rot || 0
      });
      copied++;
    }
    return copied;
  }

  function randomCardOfTier(tier) {
    const pool = Object.keys(CARD_DB).filter(id => {
      const d = CARD_DB[id];
      return d.tier === tier && !d.isGem && !d.noShop && !d.placeholder;
    });
    return pick(pool.length ? pool : cardPoolOfTier(1));
  }

  // ------------------------- 流派识别（万金油 / 混搭） -------------------------
  // 每张卡只归入一个流派，避免一张多词条卡同时贡献多个流派
  const CARD_STYLE_ORDER = ['fist', 'dagger', 'arrow', 'firearm', 'dice', 'shield', 'element', 'ranged', 'economy', 'chess', 'melee'];
  function cardStyleTag(def) {
    if (!def) return '';
    const tags = cardTags(def);
    for (const st of CARD_STYLE_ORDER) {
      if (tags.indexOf(st) >= 0) return st;
    }
    return '';
  }
  function starterCardPool() {
    return Object.keys(CARD_DB).filter(function (id) {
      const d = CARD_DB[id];
      return d.tier === 1 && !d.noShop && !d.isGem && !d.placeholder &&
        d.special !== 'arrow' && d.special !== 'bow' && d.special !== 'shortbow';
    });
  }
  // 发放 n 张尽量不同流派的 1 阶卡（百花齐放 / 吟游诗人开局）
  function grantMixedStarterCards(s, n) {
    const pool = starterCardPool();
    const usedStyles = {};
    for (let i = 0; i < n; i++) {
      let cands = pool.filter(function (id) {
        const st = cardStyleTag(CARD_DB[id]) || '?';
        return !usedStyles[st];
      });
      if (!cands.length) cands = pool;
      if (!cands.length) break;
      const id = pick(cands);
      usedStyles[cardStyleTag(CARD_DB[id]) || '?'] = true;
      if (!addCardToInv(id)) break;
    }
    return usedStyles;
  }
  // 与当前场上流派不同的当前等级随机卡
  function randomCardOfDifferentStyle(s) {
    const styles = {};
    for (const c of (s && s.board) || []) {
      const st = cardStyleTag(CARD_DB[c.cardId]);
      if (st) styles[st] = true;
    }
    const tier = Math.max(1, Math.min(5, (s && s.shopLevel) || 1));
    const base = Object.keys(CARD_DB).filter(function (id) {
      const d = CARD_DB[id];
      return d.tier === tier && !d.isGem && !d.noShop && !d.placeholder;
    });
    let pool = base.filter(function (id) { return !styles[cardStyleTag(CARD_DB[id]) || '?']; });
    if (!pool.length) pool = base;
    return pool.length ? pick(pool) : null;
  }

  // ------------------------- 任务 -------------------------
  function unlockTier1Task() {
    const avail = TIER1_TASKS.filter(t => !state.tier1Used.includes(t.id));
    if (!avail.length) return;
    const def = pick(avail);
    state.tier1Used.push(def.id);
    state.tasks.push({ id: def.id, tier: 1, text: def.text, check: def.check, progress: def.progress, completed: false });
    toast('接到一阶任务：' + def.text);
  }

  function unlockTier2Task() {
    const avail = TIER2_TASKS.filter(t => !state.tier2Used.includes(t.id));
    if (!avail.length) return;
    const def = pick(avail);
    state.tier2Used.push(def.id);
    state.tasks.push({ id: def.id, tier: 2, text: def.text, check: def.check, progress: def.progress, completed: false });
    toast('解锁二阶任务：' + def.text);
  }

  function grantTier1Reward() {
    const roll = rnd(3);
    if (roll === 0) {
      state.gold += 1;
      toast('一阶奖励：金币 +1');
    } else if (roll === 1) {
      const id = randomCardOfTier(1);
      if (addCardToInv(id)) toast('一阶奖励：获得「' + CARD_DB[id].name + '」');
      else { state.gold += 1; toast('库存已满，奖励转为金币 +1'); }
    } else {
      expandBoard(1);
      toast('一阶奖励：组牌栏 +1 格');
    }
  }

  function grantTier2Reward() {
    const roll = rnd(3);
    if (roll === 0) {
      state.gold += 3;
      toast('二阶奖励：金币 +3');
    } else if (roll === 1) {
      const id = randomCardOfTier(state.shopLevel);
      if (addCardToInv(id)) toast('二阶奖励：获得「' + CARD_DB[id].name + '」');
      else { state.gold += 3; toast('库存已满，奖励转为金币 +3'); }
    } else {
      expandBoard(2);
      toast('二阶奖励：组牌栏 +2 格');
    }
  }

  function checkTasks() {
    if (!state) return;
    let changed = true;
    let guard = 0;
    while (changed && guard < 10) {
      changed = false;
      guard++;
      for (const task of state.tasks) {
        if (task.completed) continue;
        let ok = false;
        try { ok = !!task.check(state); } catch (e) { ok = false; }
        if (!ok) continue;
        task.completed = true;
        state.completedTasks++;
        toast('任务完成：' + task.text);
        if (task.tier === 1) {
          grantTier1Reward();
          unlockTier2Task();
        } else {
          grantTier2Reward();
        }
        changed = true;
      }
    }
    render();
  }

  // 下回合预计金币收入（与 startRound 的实际结算保持一致）
  function nextRoundIncome() {
    const items = [];
    const nextRound = state.round + 1;
    const base = Math.min(3 + nextRound, 10);
    items.push({ label: '基础收入（第 ' + nextRound + ' 回合）', value: base });
    let total = base;
    if (state.heroId === 'merchant') { items.push({ label: '棋手 · 商人被动', value: 1 }); total += 1; }
    if (state.pendingGold > 0) { items.push({ label: '待发金币', value: state.pendingGold }); total += state.pendingGold; }
    const boardGold = {};
    for (const card of state.board) {
      const def = CARD_DB[card.cardId];
      const g = card.golden ? 2 : 1;
      let v = 0;
      if (def.special === 'moneybag') v += g;
      if (def.special === 'merchant_guild') v += (def.goldPerRound || 2) * g;
      if (def.special === 'black_market') v += (def.goldPerRound || 1) * g;
      const eff = gemEffectOf(card);
      if (eff && eff.type === 'goldPerRound') v += (eff.value || 1);
      if (v > 0) {
        boardGold[def.name] = (boardGold[def.name] || 0) + v;
        total += v;
      }
    }
    Object.keys(boardGold).forEach(function (name) {
      items.push({ label: '装备 · ' + name, value: boardGold[name] });
    });
    if (state.hexShieldGold) {
      const shieldGold = Math.min(3, state.board.filter(c => isDefenseCard(CARD_DB[c.cardId])).length);
      if (shieldGold > 0) { items.push({ label: '海克斯 · 以守代攻', value: shieldGold }); total += shieldGold; }
    }
    const handGold = handGoldPerRound();
    if (handGold > 0) { items.push({ label: '手牌 · 账本', value: handGold }); total += handGold; }
    if (hasTrinket('seal')) { items.push({ label: '饰品 · 玉玺', value: 2 }); total += 2; }
    if (state.jadePending > 0) { items.push({ label: '饰品 · 玉佩返还', value: state.jadePending }); total += state.jadePending; }
    let heal = 0;
    if (state.hexRoundGoldOrHeal) {
      if (state.hp > 50) { items.push({ label: '海克斯 · 开源节流', value: 1 }); total += 1; }
      else heal = 1;
    }
    if (state.hexEarlyGold > 0) { items.push({ label: '海克斯 · 开门红', value: 2 }); total += 2; }
    return { total: total, items: items, heal: heal, nextRound: nextRound };
  }

  function showNextIncome() {
    if (!state) return;
    const inc = nextRoundIncome();
    const rows = inc.items.map(function (it) {
      return '<div class="income-row"><span>' + it.label + '</span><b>+' + it.value + '</b></div>';
    }).join('');
    const healRow = inc.heal > 0
      ? '<div class="income-row"><span>海克斯 · 开源节流</span><b>+1 血量</b></div>' : '';
    showModal(
      '<h2>下回合金币</h2>' +
      '<div class="modal-sub">第 ' + inc.nextRound + ' 回合开始时预计获得</div>' +
      '<div class="income-list">' + rows + healRow + '</div>' +
      '<div class="income-total"><span>合计</span><b>+' + inc.total + ' 金币</b></div>' +
      closeButton()
    );
  }

  // 押注：准备阶段押金币，本回合获胜双倍返还，平局退还，失败没收
  function openBetModal() {
    if (!state || state.phase !== 'prep') return;
    if (!state.hexBetting) { toast('需要「押注许可」海克斯才能押注'); return; }
    if (state.bet > 0) { toast('本回合已经押注'); return; }
    const opts = [5, 10].map(function (v) {
      return '<button class="btn btn-small" data-bet="' + v + '"' +
        (state.gold < v ? ' disabled' : '') + '>押 ' + v + ' 金</button>';
    }).join('');
    showModal(
      '<h2>🎯 押注本回合</h2>' +
      '<div class="modal-sub">本回合获胜：返还双倍押注；平局：全额退还；失败：押注没收。每回合一次。</div>' +
      '<div class="bet-row">' + opts + '</div>' +
      '<div class="modal-sub" style="margin-top:8px">当前金币 ' + state.gold + '</div>' +
      closeButton(),
      { dismissible: true }
    );
    els.modalBox.querySelectorAll('[data-bet]').forEach(function (btn) {
      btn.addEventListener('click', function () { placeBet(Number(btn.dataset.bet)); });
    });
  }

  function placeBet(amount) {
    if (!state || state.phase !== 'prep' || state.bet > 0) return;
    if (!(amount in { 5: 1, 10: 1 })) return;
    if (state.gold < amount) { toast('金币不足'); return; }
    state.gold -= amount;
    state.bet = amount;
    closeModal();
    toast('已押注 ' + amount + ' 金币：获胜返还 ' + (amount * 2));
    render();
  }

  function settleBet(outcome) {
    if (!state || !state.bet) return '';
    const stake = state.bet;
    state.bet = 0;
    if (outcome === 'win') {
      state.gold += stake * 2;
      return '押注获胜：返还 ' + (stake * 2) + ' 金币（净赚 ' + stake + '）';
    }
    if (outcome === 'tie') {
      state.gold += stake;
      return '平局：退还押注 ' + stake + ' 金币';
    }
    return '押注失败：损失 ' + stake + ' 金币';
  }

  // ------------------------- 开始回合 -------------------------
  let roundTimeLeft = ROUND_TIME;

  function updateTimerUI() {
    if (!els.roundTimer) return;
    if (state && state.devMode) {
      els.roundTimer.textContent = '⏱ ∞';
      els.roundTimer.classList.remove('urgent');
      return;
    }
    const m = Math.floor(roundTimeLeft / 60);
    const s = roundTimeLeft % 60;
    els.roundTimer.textContent = '⏱ ' + m + ':' + (s < 10 ? '0' + s : s);
    els.roundTimer.classList.toggle('urgent', roundTimeLeft <= 10);
  }

  function tickTimer() {
    if (!state || !els.gameScreen || els.gameScreen.classList.contains('hidden')) return;
    if (state.devMode) return;
    if (state.phase !== 'prep') return;
    if (els.modalLayer && !els.modalLayer.classList.contains('hidden')) return;
    if (roundTimeLeft > 0) roundTimeLeft -= 1;
    updateTimerUI();
    if (roundTimeLeft <= 0) {
      if (state.mode === 'online' && !online.connected) {
        roundTimeLeft = 5;
        updateTimerUI();
        return;
      }
      toast('准备时间到，自动结算');
      endTurn();
    }
  }

  function startRound() {
    state.round += 1;
    state.phase = 'prep';
    state.bet = 0;
    roundTimeLeft = ROUND_TIME;
    updateTimerUI();
    state.refreshCount = 0;
    state.roundSpend = 0;
    state.selectedUid = null;
    // 赌徒主动只在本回合生效，进入新回合后失效
    state.heroDiceDouble = false;

    // 商店升级费用只对当前等级生效：每回合当前档位 -1，升级后按新档位基础价重新计算
    if (state.round > 1 && state.shopLevel < 5) {
      state.levelDiscount = Math.min(99, (state.levelDiscount || 0) + 1);
    }
    let autoLevels = 0;
    while (state.shopLevel < 5 && levelCostNow() <= 0) {
      state.shopLevel += 1;
      state.levelDiscount = 0;
      autoLevels += 1;
    }

    const income = Math.min(3 + state.round, 10);
    state.gold += income;
    let extraCoins = 0;
    // 棋手：商人每回合额外 +1 金币
    if (state.heroId === 'merchant') {
      extraCoins += 1;
      state.gold += 1;
    }
    if (state.pendingGold > 0) {
      extraCoins += state.pendingGold;
      state.pendingGold = 0;
    }
    for (const card of state.board) {
      const def = CARD_DB[card.cardId];
      if (def.special === 'moneybag') extraCoins += card.golden ? 2 : 1;
      // 商会 / 黑市藏品：每回合额外金币
      if (def.special === 'merchant_guild') extraCoins += (def.goldPerRound || 2) * (card.golden ? 2 : 1);
      if (def.special === 'black_market') extraCoins += (def.goldPerRound || 1) * (card.golden ? 2 : 1);
      const eff = gemEffectOf(card);
      if (eff && eff.type === 'goldPerRound') extraCoins += (eff.value || 1);
    }
    if (state.hexShieldGold) {
      const shieldGold = Math.min(3, state.board.filter(c => isDefenseCard(CARD_DB[c.cardId])).length);
      if (shieldGold > 0) {
        extraCoins += shieldGold;
        state.gold += shieldGold;
      }
    }
    if (extraCoins > 0) state.gold += extraCoins;
    // 手牌生效：账本每回合额外金币
    const handGold = handGoldPerRound();
    if (handGold > 0) {
      extraCoins += handGold;
      state.gold += handGold;
    }
    // 饰品：玉玺每回合 +2 金币
    if (hasTrinket('seal')) {
      extraCoins += 2;
      state.gold += 2;
    }
    // 饰品：玉佩下回合返还
    let jadeNote = '';
    if (state.jadePending > 0) {
      state.gold += state.jadePending;
      jadeNote = ' · 玉佩 +' + state.jadePending + ' 金币';
      state.jadePending = 0;
    }
    let coinNote = extraCoins > 0 ? ' · 额外 +' + extraCoins + ' 金币' : '';
    let hexStartNote = '';
    if (state.hexRoundGoldOrHeal) {
      if (state.hp > 50) {
        state.gold += 1;
        hexStartNote = ' · 海克斯 +1 金币';
      } else {
        state.hp = Math.min(state.maxHp || MAX_HP, state.hp + 1);
        hexStartNote = ' · 海克斯 +1 血量';
        if (state.mode === 'online') syncOnlineHp();
      }
    }
    if (state.hexEarlyGold > 0) {
      state.gold += 2;
      state.hexEarlyGold -= 1;
      hexStartNote += ' · 开门红 +2 金币';
    }
    // 饰品：医疗箱每回合恢复 3 血
    if (hasTrinket('medkit')) {
      state.hp = Math.min(state.maxHp || MAX_HP, state.hp + 3);
      hexStartNote += ' · 医疗箱 +3 血量';
      if (state.mode === 'online') syncOnlineHp();
    }

    // 骰子盒：装备区每回合产出 1 枚骰子（合计最多 3 枚）
    if ((state.diceBoxGiven || 0) < 3 && state.inv.length < INV_LIMIT &&
        state.board.some(c => CARD_DB[c.cardId].special === 'dice_box')) {
      state.diceBoxGiven = (state.diceBoxGiven || 0) + 1;
      state.inv.push({ uid: uidSeq++, cardId: 'dice', golden: false, x: 0, y: 0, rot: 0 });
      hexStartNote += ' · 骰子盒 +1 骰子';
    }

    if (state.round >= 2 && state.round <= 4) unlockTier1Task();

    const ai = buildAIBoard(state.round);
    if (state.mode === 'online') {
      // 联机模式由服务器同步对手血量，不生成 AI 卡组
      state.oppHp = state.oppHp || MAX_HP;
      state.ai.cards = [];
      state.ai.unlocked = baseCells();
    } else if (state.devMode) {
      // 开发者模式：对手保持空场，方便单人对数值
      state.ai.cards = [];
      state.ai.unlocked = baseCells();
    } else {
      if (state.aiAuctionCards && state.aiAuctionCards.length) {
        for (const id of state.aiAuctionCards) placeRandom(ai.cards, ai.unlocked, id);
        state.aiAuctionCards = [];
      }
      state.ai.cards = ai.cards;
      state.ai.unlocked = ai.unlocked;
    }

    rollShop();
    if (autoLevels > 0 && state.shopLevel >= 5) rollTrinketShop();
    render();
    const autoNote = autoLevels > 0 ? ' · 升级费用归零，自动升至 Lv.' + state.shopLevel : '';
    toast('第 ' + state.round + ' 回合开始 · 收入 +' + income + ' 金币' + coinNote + jadeNote + hexStartNote + autoNote);

    // 第 5/10 回合开启拍卖会
    if (state.mode === 'online' && state.pendingAuction && state.pendingAuction.round === state.round) {
      const pa = state.pendingAuction;
      state.pendingAuction = null;
      if (state.pendingAuctionResult) {
        const r = state.pendingAuctionResult;
        state.pendingAuctionResult = null;
        state.pendingAuctionUpdate = null;
        state.phase = 'auction';
        state.auction = {
          pool: pa.pool, online: true, stage: 'result',
          selected: null, submitted: true, aiPick: null,
          bidCard: null, currentPrice: 0, highBidder: null, turn: null, deadline: 0
        };
        finishAuction(r);
      } else {
        startAuction(pa.pool, true);
        if (state.pendingAuctionUpdate) {
          const u = state.pendingAuctionUpdate;
          state.pendingAuctionUpdate = null;
          applyAuctionUpdate(u);
        }
      }
    } else if (state.mode !== 'online' && !state.devMode && (state.round === 5 || state.round === 10)) {
      startAuction(auctionPool(), false);
    } else if (state.round === 3 || state.round === 6 ||
               (state.round === 1 && state.extraHexStart)) {
      const isStartHex = state.round === 1;
      if (isStartHex) state.extraHexStart = false;
      state.phase = 'hex';
      showHexChoice(isStartHex ? {
        title: '学者的开局海克斯',
        subtitle: '开局额外三选一，可刷新一次'
      } : undefined);
    } else {
      checkTasks();
    }
  }

  // ------------------------- 渲染 -------------------------
  const els = {};

  function cacheEls() {
    els.startScreen = $('#startScreen');
    els.gameScreen = $('#gameScreen');
    els.roundNum = $('#roundNum');
    els.playerHp = $('#playerHp');
    els.goldNum = $('#goldNum');
    els.nextIncomeBtn = $('#nextIncomeBtn');
    els.nextIncomeNum = $('#nextIncomeNum');
    els.aiHpBar = $('#aiHpBar');
    els.aiHpText = $('#aiHpText');
    els.streakBadge = $('#streakBadge');
    els.oppName = $('#oppName');
    els.oppTag = $('#oppTag');
    els.oppFoot = $('#oppFoot');
    els.boardWrap = $('#boardWrap');
    els.aiBoardWrap = $('#aiBoardWrap');
    els.scorePreview = $('#scorePreview');
    els.slotCount = $('#slotCount');
    els.invCount = $('#invCount');
    els.inventory = $('#inventory');
    els.trinketSlots = $('#trinketSlots');
    els.hintText = $('#hintText');
    els.shopLv = $('#shopLv');
    els.shopTitle = $('#shopTitle');
    els.refreshBtn = $('#refreshBtn');
    els.refreshCost = $('#refreshCost');
    els.betBtn = $('#betBtn');
    els.levelBtn = $('#levelBtn');
    els.levelCost = $('#levelCost');
    els.shopRow = $('#shopRow');
    els.shopFoot = $('#shopFoot');
    els.endTurnBtn = $('#endTurnBtn');
    els.recallAllBtn = $('#recallAllBtn');
    els.roundTimer = $('#roundTimer');
    els.heroActiveBtn = $('#heroActiveBtn');
    els.heroInfoBtn = $('#heroInfoBtn');
    els.heroSkillLine = $('#heroSkillLine');
    els.homeBtn = $('#homeBtn');
    els.devToolsBtn = $('#devToolsBtn');
    els.lastDamageBtn = $('#lastDamageBtn');
    els.selectInfo = $('#selectInfo');
    els.cardActionBar = $('#cardActionBar');
    els.tasksBtn = $('#tasksBtn');
    els.taskDot = $('#taskDot');
    els.hexesBtn = $('#hexesBtn');
    els.rulesBtn = $('#rulesBtn');
    els.modalLayer = $('#modalLayer');
    els.modalBox = $('#modalBox');
    els.toastLayer = $('#toastLayer');
    els.taskDot = $('#taskDot');
  }

  const CARD_ART = {
    // 每张武器独立立绘
    short_sword: 'assets/cards/short_sword.jpg',
    long_sword: 'assets/cards/long_sword.jpg',
    spear: 'assets/cards/spear.jpg',
    bow: 'assets/cards/bow.jpg',
    arrow: 'assets/cards/arrow.jpg',
    axe: 'assets/cards/axe.jpg',
    dagger: 'assets/cards/dagger.jpg',
    club: 'assets/cards/club.jpg',
    blade: 'assets/cards/blade.jpg',
    shield: 'assets/cards/shield.jpg',
    fire_arrow: 'assets/cards/fire_arrow.jpg',
    fan: 'assets/cards/fan.jpg',
    crossbow: 'assets/cards/crossbow.jpg',
    guandao: 'assets/cards/guandao.jpg',
    shadow_dagger: 'assets/cards/shadow_dagger.jpg',
    catapult: 'assets/cards/catapult.jpg',
    serpent_spear: 'assets/cards/serpent_spear.jpg',
    twin_swords: 'assets/cards/twin_swords.jpg',
    halberd: 'assets/cards/halberd.jpg',
    ice_arrow: 'assets/cards/ice_arrow.jpg',
    revolver: 'assets/cards/revolver.jpg',
    magazine: 'assets/cards/magazine.jpg',
    poison_dagger: 'assets/cards/poison_dagger.jpg',
    gatling: 'assets/cards/gatling.jpg',
    sniper: 'assets/cards/sniper.jpg',
    dice: 'assets/cards/dice.jpg',
    lucky_dice: 'assets/cards/lucky_dice.jpg',
    explosive_dice: 'assets/cards/explosive_dice.jpg',
    // 兜底分类图
    sword: 'assets/art_sword.jpg',
    gun: 'assets/art_gun.jpg',
    support: 'assets/art_support.jpg',
    siege: 'assets/art_siege.jpg',
    slot: 'assets/art_slot.jpg'
  };

  function artKeyFor(def) {
    if (def.id && CARD_ART[def.id]) return def.id;
    if (def.special === 'firearm' || def.special === 'magazine') return 'gun';
    if (def.special === 'bow' || def.special === 'crossbow' || def.special === 'shortbow' || def.special === 'arrow') return 'bow';
    if (def.special === 'shield') return 'shield';
    if (def.special === 'guard_mirror' || def.special === 'teng_jia') return 'shield';
    if (def.special === 'dice' || def.special === 'luck' || def.special === 'boomdice') return 'dice';
    if (def.special === 'twin' || def.special === 'blade') return 'support';
    if (def.name && def.name.indexOf('投石') >= 0) return 'siege';
    if (def.melee) return 'sword';
    return 'support';
  }

  function artHTML(def, extraClass) {
    if (def.isGem) {
      return '<div class="art gem-art gt' + def.tier + (extraClass ? ' ' + extraClass : '') + '">' +
        '<span class="gem-core">◆</span></div>';
    }
    if (def.iconArt || def.special === 'chess' || def.special === 'grain' || def.special === 'moneybag') {
      return '<div class="art icon-art it' + def.tier + (extraClass ? ' ' + extraClass : '') + '">' +
        '<span class="icon-core">' + def.icon + '</span></div>';
    }
    if (def.special === 'yangyouji') {
      return '<div class="art icon-art yyj-art it' + def.tier + (extraClass ? ' ' + extraClass : '') + '">' +
        '<span class="icon-core">' + def.icon + '</span></div>';
    }
    const src = CARD_ART[artKeyFor(def)];
    return '<div class="art' + (extraClass ? ' ' + extraClass : '') + '">' +
      '<span class="art-fallback">' + def.icon + '</span>' +
      '<img src="' + src + '" alt="" onload="this.previousElementSibling.style.display=\'none\'" onerror="this.style.display=\'none\'">' +
      '</div>';
  }

  function slotArtHTML(extraClass) {
    return '<div class="art slot-art' + (extraClass ? ' ' + extraClass : '') + '">' +
      '<span class="art-fallback">🧩</span>' +
      '<img src="' + CARD_ART.slot + '" alt="" onload="this.previousElementSibling.style.display=\'none\'" onerror="this.style.display=\'none\'">' +
      '</div>';
  }

  function gemSlotHTML(card) {
    const g = gemDefOf(card);
    return '<span class="gem-slot ' + (g ? 'filled gt' + g.tier : 'empty') + '" title="' +
      (g ? g.name : '空宝石槽') + '">' + (g ? '◆' : '◇') + '</span>';
  }

  function cardTileHTML(card, opts) {
    opts = opts || {};
    const def = CARD_DB[card.cardId];
    const dims = cardDims(card);
    const weapon = isWeaponDef(def);
    const cls = ['bcard', 't' + def.tier, 'sz-' + dims.w + '-' + dims.h];
    if (card.golden) cls.push('golden');
    if (opts.selected) cls.push('selected');
    if (opts.socketing && weapon && !card.gemId) cls.push('socket-ready');
    if (dims.w >= 3 || dims.h >= 3) cls.push('big');
    const dmgCls = (def.special === 'shield') ? 'def' : ((def.special === 'blade' || def.special === 'bow') ? 'sup' : '');
    return '<div class="' + cls.join(' ') + '" data-uid="' + card.uid + '" ' +
      'style="grid-area:' + (card.y + 1) + '/' + (card.x + 1) + '/span ' + dims.h + '/span ' + dims.w + '">' +
      artHTML(def) +
      (def.special === 'yangyouji' ? '<span class="yyj-lv">Lv.' + yyjLevelOf(card) + '</span>' : '') +
      '<div class="name">' + def.name + '</div>' +
      '<span class="fp">占格 ' + dims.w + '×' + dims.h + '</span>' +
      (def.melee ? '<span class="melee">近战</span>' : '') +
      elementTagHTML(def) +
      '<span class="dmg ' + dmgCls + '">' + boardDamageText(def, card, opts.dmg) + '</span>' +
      (weapon ? gemSlotHTML(card) : '') +
      (card.golden ? '<span class="gold-mark">金</span>' : '') +
      '</div>';
  }

  function gridHTML(cards, unlocked, opts) {
    opts = opts || {};
    const selected = opts.selectedUid != null ? cards.find(c => c.uid === opts.selectedUid) : null;
    const srcCells = new Set();
    if (selected) for (const cell of cardCells(selected)) srcCells.add(keyOf(cell.r, cell.c));
    const bounds = boardBounds(unlocked);

    // 高亮所有“点击后可以放下”的格子（多格卡牌会高亮整片可覆盖区域）
    const placeableCells = new Set();
    if (opts.placeableFor) {
      const dims = cardDims(opts.placeableFor);
      const anchors = validSpots(cards, unlocked, opts.placeableFor.cardId, opts.placeableFor.uid, opts.placeableFor.rot);
      for (const a of anchors) {
        for (let dy = 0; dy < dims.h; dy++) {
          for (let dx = 0; dx < dims.w; dx++) placeableCells.add(keyOf(a.r + dy, a.c + dx));
        }
      }
    }

    const highGround = !!(state && (state.hexTerrain || state.heroId === 'geomancer'));
    let html = '<div class="grid" style="--rows:' + bounds.rows + ';--cols:' + bounds.cols + '">';
    for (let r = 0; r < bounds.rows; r++) {
      for (let c = 0; c < bounds.cols; c++) {
        const k = keyOf(r, c);
        if (!unlocked.has(k)) continue;
        let cls = 'cell';
        if (placeableCells.has(k)) cls += ' placeable';
        if (srcCells.has(k)) cls += ' src';
        if (highGround && r === 1) cls += ' high-ground';
        html += '<div class="' + cls + '" style="grid-row:' + (r + 1) + ';grid-column:' + (c + 1) +
          '" data-cell="' + k + '"></div>';
      }
    }
    for (const card of cards) {
      html += cardTileHTML(card, {
        selected: selected && selected.uid === card.uid,
        socketing: !!opts.socketing,
        dmg: opts.dmgMap ? opts.dmgMap[card.uid] : null
      });
    }
    html += '</div>';
    return html;
  }
  function boardPreviewOpts() {
    return {
      hexMelee: state.hexMelee, preview: true, trinkets: state.trinkets,
      doubleDmg: state.hexDoubleDmg,
      hexDiceMin: state.hexDiceMin, hexArrow: state.hexArrow,
      hexDaggerHits: state.hexDaggerHits, hexLowTier: state.hexLowTier,
      hexElement: state.hexElement,
      terrainHigh: state.hexTerrain,
      handDiceMin: handDiceMin(), handMelee: handMeleeBonus(), handLoss: handLossReduction(),
      gold: state.gold, heroId: state.heroId, heroDiceDouble: state.heroDiceDouble,
      hp: state.hp, oppHp: state.mode === 'online' ? (state.oppHp || MAX_HP) : state.ai.hp
    };
  }

  function render() {
    if (!state) return;
    if (els.devToolsBtn) els.devToolsBtn.classList.toggle('hidden', !state.devMode);
    els.gameScreen.classList.add('mode-ai');
    const pScore = computeBoardScore(state.board, state.unlocked, boardPreviewOpts());
    const dmgMap = {};
    for (const part of pScore.parts || []) dmgMap[part.uid] = part;

    els.roundNum.textContent = state.round;
    els.playerHp.textContent = state.hp;
    els.goldNum.textContent = state.gold;
    if (els.nextIncomeNum) els.nextIncomeNum.textContent = nextRoundIncome().total;
    if (els.betBtn) {
      els.betBtn.classList.toggle('hidden', !state.hexBetting);
      els.betBtn.textContent = state.bet > 0 ? '🎯 已押 ' + state.bet : '🎯 押注';
      els.betBtn.disabled = state.bet > 0 || state.phase !== 'prep';
    }
    if (els.heroActiveBtn) {
      const hero = state.heroId ? HERO_DB[state.heroId] : null;
      if (hero) {
        els.heroActiveBtn.classList.remove('hidden');
        els.heroActiveBtn.textContent = hero.icon;
        els.heroActiveBtn.title = '棋手主动 · ' + hero.name + (state.heroActiveUsed ? '（已使用）' : '');
        els.heroActiveBtn.disabled = !!state.heroActiveUsed;
      } else {
        els.heroActiveBtn.classList.add('hidden');
      }
    }
    // 局内展示棋手技能：名字胶囊 + 一行技能说明，点击可查看详情
    if (els.heroInfoBtn) {
      const hero = state.heroId ? HERO_DB[state.heroId] : null;
      if (hero) {
        els.heroInfoBtn.classList.remove('hidden');
        els.heroInfoBtn.textContent = hero.icon + ' ' + hero.name;
        if (els.heroSkillLine) {
          els.heroSkillLine.classList.remove('hidden');
          els.heroSkillLine.textContent = '棋手技能 · ' + hero.skill;
        }
      } else {
        els.heroInfoBtn.classList.add('hidden');
        if (els.heroSkillLine) els.heroSkillLine.classList.add('hidden');
      }
    }
    const oppHp = state.mode === 'online' ? (state.oppHp || 0) : state.ai.hp;
    els.aiHpText.textContent = oppHp + ' / ' + MAX_HP;
    els.aiHpBar.style.width = Math.max(0, (oppHp / MAX_HP) * 100) + '%';
    if (state.mode === 'online') {
      els.oppName.textContent = '联机对手';
      els.oppTag.textContent = state.code ? ('房间 ' + state.code) : '在线';
      els.oppFoot.textContent = '对手布阵已隐藏';
    } else {
      els.oppName.textContent = '暗影酒客';
      els.oppTag.textContent = '训练 AI';
      els.oppFoot.textContent = '对手布阵（训练模式可见）';
    }
    els.streakBadge.textContent = '连胜 ' + state.streak;
    els.streakBadge.classList.toggle('hot', state.streak >= 2);
    const scoreMin = pScore.scoreMin != null ? pScore.scoreMin : pScore.score;
    const scoreMax = pScore.scoreMax != null ? pScore.scoreMax : pScore.score;
    els.scorePreview.textContent = scoreMin !== scoreMax ? scoreMin + '~' + scoreMax : String(pScore.score);
    els.slotCount.textContent = state.unlocked.size + ' 格';

    // 玩家棋盘
    const sel = findCard(state.selectedUid);
    const selDef = sel ? CARD_DB[sel.cardId] : null;
    const socketing = !!(selDef && selDef.isGem);
    const invSel = sel && state.inv.indexOf(sel) >= 0 && !socketing ? sel : null;
    els.boardWrap.innerHTML = gridHTML(state.board, state.unlocked, {
      selectedUid: state.selectedUid,
      placeableFor: invSel,
      socketing: socketing,
      dmgMap: dmgMap
    });
    // 对手棋盘
    if (state.mode === 'online') {
      els.aiBoardWrap.style.display = 'none';
      els.aiBoardWrap.innerHTML = '';
    } else {
      els.aiBoardWrap.style.display = '';
      els.aiBoardWrap.innerHTML = gridHTML(state.ai.cards, state.ai.unlocked, {});
    }
    // 库存
    renderInventory();
    renderTrinkets();
    // 商店
    renderShop();
    // 选中操作条
    renderActions(sel);
    // 提示
    updateHint(sel, pScore);

    const activeTasks = state.tasks.filter(t => !t.completed).length;
    els.taskDot.classList.toggle('hidden', activeTasks === 0);
    els.endTurnBtn.disabled = state.phase !== 'prep';
    // 联机模式下这个按钮就是「准备」，本地人机仍是「结束回合」
    els.endTurnBtn.textContent = state.mode === 'online' ? '准备' : '结束回合';
    if (els.recallAllBtn) els.recallAllBtn.disabled = state.phase !== 'prep' || state.board.length === 0;
  }

  function renderInventory() {
    const sel = findCard(state.selectedUid);
    const socketing = !!(sel && CARD_DB[sel.cardId].isGem);
    const slots = [];
    for (let i = 0; i < INV_LIMIT; i++) {
      const card = state.inv[i];
      if (!card) {
        slots.push('<div class="inv-slot empty"><span>+</span></div>');
        continue;
      }
      const def = CARD_DB[card.cardId];
      const dims = cardDims(card);
      const cls = ['inv-card', 't' + def.tier];
      if (card.golden) cls.push('golden');
      if (def.isGem) cls.push('gem-inv');
      if (state.selectedUid === card.uid) cls.push('selected');
      if (socketing && isWeaponDef(def) && !card.gemId) cls.push('socket-ready');
      let inner;
      if (def.isGem) {
        inner = artHTML(def) +
          '<span class="name">' + def.name + '</span>' +
          '<span class="dmg">' + def.tier + ' 级宝石</span>';
      } else {
        inner = (card.golden ? '<span class="gold-mark">金</span>' : '') +
          artHTML(def) +
          (def.special === 'yangyouji' ? '<span class="yyj-lv">Lv.' + yyjLevelOf(card) + '</span>' : '') +
          '<span class="name">' + def.name + '</span>' +
          '<span class="dmg">' + damageText(def, card.golden) + '</span>' +
          (isWeaponDef(def) ? gemSlotHTML(card) : '');
      }
      slots.push('<div class="inv-slot filled"><div class="' + cls.join(' ') + '" data-uid="' +
        card.uid + '">' + inner + '</div></div>');
    }
    els.inventory.innerHTML = slots.join('');
    els.invCount.textContent = state.inv.length;
    if (els.invCount) els.invCount.classList.toggle('full', state.inv.length >= INV_LIMIT);
  }

  function renderTrinkets() {
    if (!els.trinketSlots) return;
    const slots = [];
    for (let i = 0; i < 3; i++) {
      const id = state.trinkets[i];
      if (!id) {
        slots.push('<div class="trinket-slot empty">+</div>');
        continue;
      }
      const tr = TRINKET_DB[id];
      slots.push('<div class="trinket-slot filled" data-trinket="' + i + '" title="' + tr.name + '">' +
        tr.icon + '</div>');
    }
    els.trinketSlots.innerHTML = slots.join('');
  }

  function renderShop() {
    els.shopLv.textContent = state.shopLevel;
    if (els.shopTitle) els.shopTitle.textContent = state.trinketShop ? '饰品商店' : '商店';
    const refreshCost = state.refreshCount;
    els.refreshCost.textContent = refreshCost;
    els.refreshBtn.disabled = !canPay(refreshCost);

    if (state.shopLevel >= 5) {
      els.levelBtn.textContent = '商店已满级';
      els.levelBtn.disabled = true;
    } else {
      const cost = levelCostNow();
      els.levelBtn.innerHTML = '升级 🪙<span id="levelCost">' + cost + '</span>';
      els.levelCost = $('#levelCost');
      els.levelBtn.disabled = cost > 0 && !canPay(cost);
    }

    els.shopRow.innerHTML = state.shop.map((offer, idx) => {
      const lockHTML = '<button class="lock-btn' + (offer.locked ? ' on' : '') + '" data-lock="' + idx + '" title="锁定后刷新保留">' +
        (offer.locked ? '🔒' : '🔓') + '</button>';
      const lockedCls = offer.locked ? ' locked' : '';
      if (offer.kind === 'trinket') {
        const tr = TRINKET_DB[offer.trinketId];
        if (!tr) return '';
        return '<div class="shop-card trinket-shop" data-info="' + idx + '">' +
          '<div class="art icon-art trinket-art"><span class="icon-core">' + tr.icon + '</span></div>' +
          '<div class="name">' + tr.name + '</div>' +
          '<div class="tags"><span class="tag trinket">饰品</span>' +
          '<span class="tag">' + (tr.once ? '一次性' : '永久') + '</span></div>' +
          '<div class="stat-line">' + tr.stat + '</div>' +
          '<button class="buy-btn" data-buy="' + idx + '" ' + (!canPay(tr.price) ? 'disabled' : '') + '>🪙' + tr.price + '</button>' +
          '</div>';
      }
      if (offer.kind === 'slot') {
        return '<div class="shop-card slot' + lockedCls + '" data-info="' + idx + '">' + lockHTML +
          slotArtHTML() +
          '<div class="name">组牌栏</div>' +
          '<div class="tags"><span class="tag">+ ' + offer.slots + ' 格</span><span class="tag">永久</span></div>' +
          '<div class="stat-line">组牌栏 +' + offer.slots + ' 格</div>' +
          '<div class="desc">可无限扩建，放更多卡牌</div>' +
          '<button class="buy-btn" data-buy="' + idx + '" ' + (!canPay(offer.price) ? 'disabled' : '') + '>🪙' + offer.price + '</button>' +
          '</div>';
      }
      const def = CARD_DB[offer.cardId];
      const disabled = !canPay(def.price);
      if (offer.kind === 'gem') {
        return '<div class="shop-card gem-shop t' + def.tier + lockedCls + '" data-info="' + idx + '">' + lockHTML +
          artHTML(def) +
          '<div class="name">' + def.name + '</div>' +
          '<div class="tags"><span class="tag gem">宝石</span><span class="tag">不可出售</span></div>' +
          '<div class="stat-line">' + def.stat + '</div>' +
          '<div class="desc">' + def.desc + '</div>' +
          '<button class="buy-btn" data-buy="' + idx + '" ' + (disabled ? 'disabled' : '') + '>🪙' + def.price + '</button>' +
          '</div>';
      }
      return '<div class="shop-card t' + def.tier + lockedCls + '" data-info="' + idx + '">' + lockHTML +
        artHTML(def) +
        '<div class="name">' + def.name + '</div>' +
        '<div class="tags"><span class="tag">占格 ' + def.w + '×' + def.h + '</span>' +
        (def.melee ? '<span class="tag melee">近战</span>' : '') +
        (def.special === 'firearm' ? '<span class="tag firearm">火器</span>' : '') +
        (def.consumable ? '<span class="tag">消耗品</span>' : '') +
        (def.noMerge ? '<span class="tag">不可合成</span>' : '') +
        (offer.boosted ? '<span class="tag boost">高阶</span>' : '') +
        (def.placeholder ? '<span class="ph">占位</span>' : '') + '</div>' +
        '<div class="stat-line">' + statLine(def) + '</div>' +
        '<div class="desc">' + def.desc + '</div>' +
        '<button class="buy-btn" data-buy="' + idx + '" ' + (disabled ? 'disabled' : '') + '>🪙' + def.price + '</button>' +
        '</div>';
    }).join('');

    if (state.trinketShop) {
      els.shopFoot.textContent = '特殊刷新 · 饰品不可锁定 · 按「刷新」回到普通商店 · 最多装备 3 个饰品';
      return;
    }
    if (state.shopLevel >= 5) {
      const odds = SHOP_ODDS[state.shopLevel] || SHOP_ODDS[1];
      const oddsText = odds.map((p, i) => p > 0 ? (i + 1) + '阶 ' + p + '%' : '').filter(Boolean).join(' · ');
      els.shopFoot.textContent = '商店已满级 · ' + oddsText + ' · 宝石/组牌栏随机出现 · 刷新 ' +
        (state.refreshCount + 1) + ' 金币起 · 🔒 锁定保留';
      return;
    }
    const nextTier = '下一级解锁 ' + (state.shopLevel + 1) + ' 阶卡池 · 升级花费 ' +
      levelCostNow() + ' 金币（每回合 -1） · 当前 ' + shopSlots() + ' 栏位';
    const odds = SHOP_ODDS[state.shopLevel] || SHOP_ODDS[1];
    const oddsText = odds.map((p, i) => p > 0 ? (i + 1) + '阶 ' + p + '%' : '').filter(Boolean).join(' · ');
    els.shopFoot.textContent = nextTier + ' · ' + oddsText + ' · 宝石/组牌栏随机出现 · 刷新 ' +
      (state.refreshCount + 1) + ' 金币起 · 🔒 锁定保留';
  }

  function sellActionText(def) {
    if (def.sellWin) return '出售：胜利';
    if (def.sellGold) return '出售 +' + def.sellGold;
    if (def.sellHeal) return '出售 +' + def.sellHeal + ' 血';
    if (def.sellHex) return '出售：海克斯';
    if (def.sellPendingGold) return '出售：下回合 +' + def.sellPendingGold;
    return '出售 +1';
  }

  function renderActions(sel) {
    if (!sel) {
      els.cardActionBar.classList.add('hidden');
      els.selectInfo.classList.remove('hidden');
      els.selectInfo.textContent = '未选中卡牌';
      return;
    }
    const def = CARD_DB[sel.cardId];
    const dims = cardDims(sel);
    const onBoard = state.board.indexOf(sel) >= 0;
    els.cardActionBar.classList.remove('hidden');
    els.selectInfo.classList.add('hidden');
    if (def.isGem) {
      els.cardActionBar.innerHTML =
        '<span class="cab-name">宝石：' + def.name + ' · 点击武器镶嵌</span>' +
        '<button class="act-btn" data-act="info">详情</button>' +
        '<button class="act-btn" data-act="cancel">取消</button>';
      return;
    }
    const pair = findMergePair(sel);
    els.cardActionBar.innerHTML =
      '<span class="cab-name">' + (sel.golden ? '金·' : '') + def.name + '</span>' +
      '<button class="act-btn" data-act="info">详情</button>' +
      (def.w !== def.h ? '<button class="act-btn" data-act="rotate">旋转</button>' : '') +
      (pair ? '<button class="act-btn gold" data-act="merge">合成</button>' : '') +
      (onBoard ? '<button class="act-btn" data-act="recall">收回</button>' : '') +
      '<button class="act-btn danger" data-act="sell">' + sellActionText(def) + '</button>' +
      '<button class="act-btn" data-act="cancel">取消</button>';
    els.selectInfo.innerHTML = (sel.golden ? '金·' : '') + '<b>' + def.name + '</b> · 占格 ' +
      dims.w + '×' + dims.h + ' · ' + (onBoard ? '场上' : '库存') +
      (def.element ? ' · ' + ELEMENT_LABEL[def.element] : '') +
      (gemDefOf(sel) ? ' · 已镶 ' + gemDefOf(sel).name : '');
  }

  function updateHint(sel, pScore) {
    let hint = '拖动移动/交换 · 相同卡牌合成 · 拖回手牌收回 · 双击快速放置';
    const hasArrow = state.board.some(c => CARD_DB[c.cardId].special === 'arrow');
    const selDef = sel ? CARD_DB[sel.cardId] : null;
    if (selDef && selDef.isGem) {
      hint = '点击一件武器镶嵌宝石 · 镶嵌后不可摘除、不可出售';
    } else if (sel) {
      const onBoard = state.board.indexOf(sel) >= 0;
      const canRotate = CARD_DB[sel.cardId].w !== CARD_DB[sel.cardId].h;
      hint = (onBoard ? '点击空格子移动' : '点击空格子放置') +
        (canRotate ? ' · 可点「旋转」调整方向' : '') + ' · 点击相同卡牌可合成';
    } else if (hasArrow && pScore && pScore.unfired > 0) {
      hint = '⚠️ 有 ' + pScore.unfired + ' 支箭没有弓或相邻连弩';
    } else {
      const bounds = boardBounds(state.unlocked);
      if (bounds.rows > 3 || bounds.cols > 3) hint = '组牌栏已扩建，可左右/上下滑动查看';
    }
    els.hintText.textContent = hint;
    els.hintText.classList.toggle('warn', !!(hasArrow && pScore && pScore.unfired > 0));
  }

  function findMergePair(card) {
    if (!card || card.golden) return null;
    if (CARD_DB[card.cardId].isGem || CARD_DB[card.cardId].noMerge) return null;
    const all = state.board.concat(state.inv);
    return all.find(c => c.uid !== card.uid && c.cardId === card.cardId && !c.golden) || null;
  }

  // ------------------------- 操作 -------------------------
  function socketGem(gemCard, weaponCard) {
    const gemDef = CARD_DB[gemCard.cardId];
    const weaponDef = CARD_DB[weaponCard.cardId];
    if (!gemDef.isGem) return false;
    if (!isWeaponDef(weaponDef)) { toast('宝石只能镶嵌在武器上'); return false; }
    if (weaponCard.gemId) { toast('这件武器已经有宝石了'); return false; }
    if (state.inv.indexOf(gemCard) < 0) { toast('宝石不在库存中'); return false; }
    state.inv.splice(state.inv.indexOf(gemCard), 1);
    weaponCard.gemId = gemCard.cardId;
    state.selectedUid = weaponCard.uid;
    toast('镶嵌成功：' + gemDef.name + ' → ' + weaponDef.name);
    render();
    return true;
  }

  function selectCard(uid) {
    const card = findCard(uid);
    if (!card) return;
    const def = CARD_DB[card.cardId];
    const current = findCard(state.selectedUid);
    if (current && current.uid !== card.uid) {
      const curDef = CARD_DB[current.cardId];
      if (curDef.isGem && !def.isGem) { socketGem(current, card); return; }
      if (def.isGem && !curDef.isGem) { socketGem(card, current); return; }
    }
    state.selectedUid = (state.selectedUid === uid) ? null : uid;
    render();
  }

  function handleCellClick(cellKey) {
    if (!state || state.phase !== 'prep') return;
    const sel = findCard(state.selectedUid);
    if (!sel) return;
    if (CARD_DB[sel.cardId].isGem) { toast('宝石不能放到组牌栏，请点击武器镶嵌'); return; }
    if (CARD_DB[sel.cardId].handOnly) { toast('这张牌只能留在手牌中生效'); return; }
    const parts = cellKey.split(',');
    const r = Number(parts[0]);
    const c = Number(parts[1]);
    if (!state.unlocked.has(cellKey)) {
      toast('该格子未解锁，可在商店购买组牌栏');
      return;
    }
    const pos = placementForTap(state.board, state.unlocked, sel, r, c);
    if (pos) {
      const wasInv = state.inv.indexOf(sel) >= 0;
      if (wasInv) {
        state.inv.splice(state.inv.indexOf(sel), 1);
        state.board.push(sel);
      }
      sel.x = pos.c;
      sel.y = pos.r;
      state.selectedUid = null;
      toast((wasInv ? '放置：' : '移动：') + CARD_DB[sel.cardId].name);
      checkTasks();
    } else {
      toast('这个位置放不下');
      const cellEl = els.boardWrap.querySelector('[data-cell="' + cellKey + '"]');
      if (cellEl) {
        cellEl.classList.add('invalid');
        setTimeout(() => cellEl.classList.remove('invalid'), 320);
      }
    }
  }

  function tryQuickPlace(uid) {
    if (!state || state.phase !== 'prep') return false;
    const card = findCard(uid);
    if (!card || state.inv.indexOf(card) < 0) return false;
    if (CARD_DB[card.cardId].isGem) return false;
    const spots = validSpots(state.board, state.unlocked, card.cardId, card.uid, card.rot);
    if (!spots.length) { toast('组牌栏没有空位放这张卡'); return true; }
    const spot = spots[0];
    state.inv.splice(state.inv.indexOf(card), 1);
    state.board.push(card);
    card.x = spot.c;
    card.y = spot.r;
    state.selectedUid = null;
    toast('快速放置：' + CARD_DB[card.cardId].name);
    checkTasks();
    return true;
  }

  let lastInvTap = { uid: null, at: 0 };
  let dragState = null;
  let suppressClickUntil = 0;

  function highlightPlaceableInPlace(card) {
    const dims = cardDims(card);
    const anchors = validSpots(state.board, state.unlocked, card.cardId, card.uid, card.rot);
    const cells = new Set();
    for (const a of anchors) {
      for (let dy = 0; dy < dims.h; dy++) {
        for (let dx = 0; dx < dims.w; dx++) cells.add(keyOf(a.r + dy, a.c + dx));
      }
    }
    els.boardWrap.querySelectorAll('.cell').forEach(function (el) {
      el.classList.toggle('placeable', cells.has(el.getAttribute('data-cell')));
    });
  }

  function createDragGhost(card, e) {
    const def = CARD_DB[card.cardId];
    const dims = cardDims(card);
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost t' + def.tier + (card.golden ? ' golden' : '');
    ghost.innerHTML = artHTML(def, 'dg-art') +
      '<span class="dg-name">' + (card.golden ? '金·' : '') + def.name + '</span>' +
      '<span class="dg-meta">占格 ' + dims.w + '×' + dims.h + '</span>';
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    document.body.appendChild(ghost);
    return ghost;
  }

  function updateDropHover(e) {
    els.boardWrap.querySelectorAll('.cell.drop-hover').forEach(function (el) {
      el.classList.remove('drop-hover');
    });
    els.boardWrap.querySelectorAll('.bcard.drop-merge').forEach(function (el) {
      el.classList.remove('drop-merge');
    });
    const benchEl = document.querySelector('.bench-panel');
    if (benchEl) benchEl.classList.remove('drop-hover');

    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (!under || !dragState) return;
    const overBench = under.closest('.bench-panel');
    if (overBench && state.board.indexOf(dragState.card) >= 0) {
      overBench.classList.add('drop-hover');
      return;
    }
    const overCard = under.closest('.bcard');
    if (overCard && els.boardWrap.contains(overCard)) {
      const target = state.board.find(c => c.uid === Number(overCard.getAttribute('data-uid')));
      if (target && canMergeCards(dragState.card, target)) overCard.classList.add('drop-merge');
      return;
    }
    const cell = under.closest('.cell');
    if (cell && els.boardWrap.contains(cell)) cell.classList.add('drop-hover');
  }

  function clearDragVisuals() {
    document.body.classList.remove('dragging');
    if (dragState && dragState.ghost) dragState.ghost.remove();
    if (dragState && dragState.srcEl) dragState.srcEl.classList.remove('selected', 'dragging-source');
    els.boardWrap.querySelectorAll('.cell.drop-hover').forEach(function (el) {
      el.classList.remove('drop-hover');
    });
    els.boardWrap.querySelectorAll('.bcard.drop-merge').forEach(function (el) {
      el.classList.remove('drop-merge');
    });
    const benchEl = document.querySelector('.bench-panel');
    if (benchEl) benchEl.classList.remove('drop-hover');
  }

  function beginCardDrag(uid, e) {
    if (!state || state.phase !== 'prep') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const card = findCard(uid);
    if (!card) return;
    if (CARD_DB[card.cardId].isGem) return;
    dragState = {
      uid: uid,
      card: card,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      ghost: null,
      srcEl: e.target.closest('.bcard, .inv-card')
    };
  }

  function onDragMove(e) {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.sqrt(dx * dx + dy * dy) < 8) return;

    if (!dragState.moved) {
      dragState.moved = true;
      suppressClickUntil = Date.now() + 450;
      state.selectedUid = dragState.uid;
      if (dragState.srcEl) dragState.srcEl.classList.add('selected', 'dragging-source');
      highlightPlaceableInPlace(dragState.card);
      dragState.ghost = createDragGhost(dragState.card, e);
      document.body.classList.add('dragging');
    }

    dragState.ghost.style.left = e.clientX + 'px';
    dragState.ghost.style.top = e.clientY + 'px';
    updateDropHover(e);
    if (e.cancelable) e.preventDefault();
  }

  function onDragEnd(e) {
    if (!dragState) return;
    const wasMoved = dragState.moved;
    const card = dragState.card;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const cell = under && under.closest('.cell');
    const benchEl = under && under.closest('.bench-panel');
    const overCardEl = under && under.closest('.bcard');
    const target = overCardEl && els.boardWrap.contains(overCardEl)
      ? state.board.find(c => c.uid === Number(overCardEl.getAttribute('data-uid')))
      : null;

    clearDragVisuals();
    dragState = null;

    if (!wasMoved) return;
    const onBoard = state.board.indexOf(card) >= 0;

    // 拖回手牌
    if (benchEl) {
      if (!onBoard) { state.selectedUid = card.uid; render(); return; }
      if (state.inv.length >= INV_LIMIT) {
        toast('手牌已满，无法收回');
        state.selectedUid = card.uid;
        render();
        return;
      }
      state.board.splice(state.board.indexOf(card), 1);
      state.inv.push(card);
      state.selectedUid = card.uid;
      toast('已收回手牌');
      checkTasks();
      render();
      return;
    }

    // 拖到相同卡牌上：确认合成；拖到其他场上卡牌：交换位置
    if (target) {
      const targetOnBoard = state.board.indexOf(target) >= 0;
      if (target.uid !== card.uid && canMergeCards(card, target)) {
        confirmMerge(card, target);
      } else if (target.uid !== card.uid && onBoard && targetOnBoard) {
        if (trySwapBoardCards(card, target)) {
          state.selectedUid = null;
          toast('已交换位置');
          checkTasks();
        } else {
          state.selectedUid = null;
          toast('这个位置放不下，请拖到空格子');
          render();
        }
      } else if (target.uid !== card.uid) {
        toast('拖到相同卡牌上即可合成');
        state.selectedUid = null;
        render();
      } else {
        state.selectedUid = null;
        render();
      }
      return;
    }

    if (cell && els.boardWrap.contains(cell)) {
      handleCellClick(cell.getAttribute('data-cell'));
      return;
    }

    state.selectedUid = null;
    render();
  }

  function sellSelected() {
    const sel = findCard(state.selectedUid);
    if (!sel) return;
    const def = CARD_DB[sel.cardId];
    if (def.isGem) { toast('宝石不能出售，只能镶嵌在武器上'); return; }
    const mult = sel.golden ? 2 : 1;
    const bi = state.board.indexOf(sel);
    if (bi >= 0) state.board.splice(bi, 1);
    const ii = state.inv.indexOf(sel);
    if (ii >= 0) state.inv.splice(ii, 1);

    // 前 3 回合出售普通卡全额返还，之后按 1 金币回收
    let gold;
    if (def.sellGold != null) gold = def.sellGold * mult;
    else if (state.round <= 3 && def.price != null) gold = Math.max(1, def.price) * mult;
    else gold = 1;
    state.gold += gold;
    let note = '';
    if (def.sellPendingGold) {
      state.pendingGold += def.sellPendingGold * mult;
      note = ' · 下回合 +' + (def.sellPendingGold * mult) + ' 金币';
    }
    if (def.sellHeal) {
      const heal = def.sellHeal * mult;
      state.hp = Math.min(state.maxHp || MAX_HP, state.hp + heal);
      if (state.mode === 'online') syncOnlineHp();
      note = ' · 恢复 ' + heal + ' 点血量';
    }
    state.selectedUid = null;
    toast('已出售「' + (sel.golden ? '金·' : '') + def.name + '」· 金币 +' + gold + note);
    checkTasks();

    if (def.sellHex) {
      openRookHex();
    } else if (def.sellWin) {
      handleKingSale();
    }
  }

  function openRookHex() {
    showHexChoice({
      title: '车棋 · 选择海克斯',
      subtitle: '出售车棋，从三个海克斯中任选一个',
      allowReroll: false,
      keepShop: true
    });
  }

  function handleKingSale() {
    if (state.mode === 'online') {
      if (sendOnline({ type: 'kingWin' })) {
        state.phase = 'waiting';
        showModal(
          '<h2>帅棋</h2><div class="modal-sub">帅棋已出售，正在等待服务器判定本局胜利...</div>',
          { dismissible: false }
        );
      } else {
        toast('联机已断开，无法结算帅棋');
      }
    } else {
      showGameOver(true);
    }
  }

  function recallSelected() {
    const sel = findCard(state.selectedUid);
    if (!sel) return;
    if (state.board.indexOf(sel) < 0) return;
    if (state.inv.length >= INV_LIMIT) {
      toast('库存已满（10 张），无法收回');
      return;
    }
    state.board.splice(state.board.indexOf(sel), 1);
    state.inv.push(sel);
    state.selectedUid = sel.uid;
    toast('已收回库存');
    checkTasks();
  }

  function rotateSelected() {
    const sel = findCard(state.selectedUid);
    if (!sel) return;
    const def = CARD_DB[sel.cardId];
    if (def.w === def.h) { toast('该卡牌无需旋转'); return; }
    const newRot = sel.rot ? 0 : 1;
    if (state.board.indexOf(sel) >= 0) {
      if (!canPlaceAt(state.board, state.unlocked, sel.cardId, sel.x, sel.y, sel.uid, newRot)) {
        toast('旋转后放不下，请先移到空位');
        return;
      }
    }
    sel.rot = newRot;
    toast(sel.rot ? '已旋转 90°' : '已恢复方向');
    render();
  }

  // 一键把装备区所有卡牌收回手牌
  function recallAllToHand() {
    if (!state || state.phase !== 'prep') return;
    const movable = state.board.slice();
    if (!movable.length) { toast('装备区没有卡牌'); return; }
    const space = INV_LIMIT - state.inv.length;
    if (movable.length > space) {
      toast('手牌空间不足：装备区 ' + movable.length + ' 张，只能再放 ' + space + ' 张');
      return;
    }
    state.board.length = 0;
    state.inv.push.apply(state.inv, movable);
    state.selectedUid = null;
    toast('已收回 ' + movable.length + ' 张卡牌到手牌');
    checkTasks();
  }

  function goMainMenu() {
    closeOnline();
    closeModal();
    state = null;
    roundTimeLeft = ROUND_TIME;
    updateTimerUI();
    els.gameScreen.classList.add('hidden');
    els.startScreen.classList.remove('hidden');
    setDevUi(false);
    if (els.content) els.content.scrollTop = 0;
  }

  function confirmMainMenu() {
    if (!state) return;
    showModal(
      '<h2>返回主菜单</h2>' +
      '<div class="modal-sub">当前对局进度将丢失，确定返回吗？</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-ghost" data-home-no>取消</button>' +
      '<button class="btn btn-primary" data-home-yes>返回主菜单</button>' +
      '</div>',
      { dismissible: true }
    );
    els.modalBox.querySelector('[data-home-no]').addEventListener('click', closeModal);
    els.modalBox.querySelector('[data-home-yes]').addEventListener('click', goMainMenu);
  }

  function removeCardEverywhere(card) {    let i = state.board.indexOf(card);
    if (i >= 0) state.board.splice(i, 1);
    i = state.inv.indexOf(card);
    if (i >= 0) state.inv.splice(i, 1);
  }

  function canMergeCards(a, b) {
    if (!a || !b || a.uid === b.uid || a.golden || b.golden) return false;
    if (a.cardId !== b.cardId) return false;
    const def = CARD_DB[a.cardId];
    return !!def && !def.isGem && !def.noMerge;
  }

  // 装备区内两张卡牌交换位置（两者都能放进对方的位置时）
  function trySwapBoardCards(a, b) {
    if (!a || !b || a.uid === b.uid) return false;
    if (state.board.indexOf(a) < 0 || state.board.indexOf(b) < 0) return false;
    const others = state.board.filter(c => c.uid !== a.uid && c.uid !== b.uid);
    if (!canPlaceAt(others, state.unlocked, a.cardId, b.x, b.y, null, a.rot)) return false;
    if (!canPlaceAt(others, state.unlocked, b.cardId, a.x, a.y, null, b.rot)) return false;
    const ax = a.x, ay = a.y;
    a.x = b.x; a.y = b.y;
    b.x = ax; b.y = ay;
    return true;
  }

  function confirmMerge(a, b) {
    if (!canMergeCards(a, b)) return;
    const def = CARD_DB[a.cardId];
    showModal(
      '<h2>合成卡牌</h2>' +
      '<div class="modal-sub">将两张「' + def.name + '」合成为金色卡？</div>' +
      '<div class="merge-preview">' + artHTML(def, 'mp-art') +
      '<span class="mp-plus">+</span>' + artHTML(def, 'mp-art') + '</div>' +
      '<div class="merge-note">合成后占格不变，卡牌效果翻倍</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-ghost" data-merge-no>取消</button>' +
      '<button class="btn btn-primary" data-merge-yes>合成</button>' +
      '</div>',
      { dismissible: true }
    );
    els.modalBox.querySelector('[data-merge-yes]').addEventListener('click', function () {
      closeModal();
      mergeCards(a, b);
      render();
    });
    els.modalBox.querySelector('[data-merge-no]').addEventListener('click', closeModal);
  }

  function mergeCards(a, b) {
    if (!a || !b || a.uid === b.uid) return;
    if (a.golden || b.golden || a.cardId !== b.cardId) return;
    const aOnBoard = state.board.indexOf(a) >= 0;
    const bOnBoard = state.board.indexOf(b) >= 0;
    const host = aOnBoard ? a : (bOnBoard ? b : a);
    const guest = host === a ? b : a;
    const pos = { x: host.x, y: host.y };
    const hostOnBoard = state.board.indexOf(host) >= 0;
    const gemSource = host.gemId ? host : (guest.gemId ? guest : null);
    removeCardEverywhere(host);
    removeCardEverywhere(guest);
    const golden = { uid: uidSeq++, cardId: host.cardId, golden: true, x: pos.x, y: pos.y, rot: host.rot || 0 };
    if (host.yyjFired) golden.yyjFired = host.yyjFired;
    if (gemSource) {
      golden.gemId = gemSource.gemId;
      golden.gemWin = gemSource.gemWin || 0;
      golden.gemLoss = gemSource.gemLoss || 0;
    }
    if (hostOnBoard) state.board.push(golden);
    else state.inv.push(golden);
    state.selectedUid = golden.uid;

    const def = CARD_DB[golden.cardId];
    if (state.hexMergeGold) state.gold += 1;
    if (state.heroId === 'blacksmith') state.gold += 1;
    toast('合成成功：' + def.name + '（效果翻倍）' +
      (state.hexMergeGold || state.heroId === 'blacksmith' ? ' · 合成 +1 金币' : ''));
    if (def.chessNext) {
      const nextDef = CARD_DB[def.chessNext];
      if (addCardToInv(def.chessNext)) toast('棋类合成：获得「' + nextDef.name + '」');
      else toast('库存已满，「' + nextDef.name + '」未能获得');
    }
    if (golden.gemId) {
      const eff = CARD_DB[golden.gemId].gemEffect;
      if (eff && eff.type === 'mergeCopy') {
        let got = 0;
        for (let i = 0; i < (eff.count || 1); i++) {
          if (addCardToInv(golden.cardId)) got++;
        }
        if (got) toast('宝石效果：额外获得 ' + got + ' 张「' + def.name + '」');
        else toast('库存已满，宝石的复制效果未能生效');
      }
    }
    checkTasks();
  }

  function buyOffer(idx) {
    if (!state || state.phase !== 'prep') return;
    const offer = state.shop[idx];
    if (!offer) return;

    if (offer.kind === 'slot') {
      if (!canPay(offer.price)) { toast('金币不足'); return; }
      pay(offer.price);
      const added = expandBoard(offer.slots);
      state.boughtCount++;
      state.shop.splice(idx, 1);
      toast('购买组牌栏 · 增加 ' + added + ' 格');
      state.selectedUid = null;
      checkTasks();
      return;
    }

    if (offer.kind === 'trinket') {
      const tr = TRINKET_DB[offer.trinketId];
      if (!tr) return;
      if (!canPay(tr.price)) { toast('金币不足'); return; }
      if (!tr.instant && state.trinkets.length >= 3) { toast('饰品栏已满（3 个）'); return; }
      pay(tr.price);
      state.shop.splice(idx, 1);
      state.boughtCount++;
      if (tr.id === 'jade') {
        const spent = state.gold;
        state.gold = 0;
        state.jadePending = spent * 2;
        state.trinketSpent = state.trinketSpent || [];
        if (state.trinketSpent.indexOf('jade') < 0) state.trinketSpent.push('jade');
        toast('玉佩生效：消耗 ' + spent + ' 金币，下回合获得 ' + (spent * 2) + ' 金币');
      } else {
        state.trinkets.push(tr.id);
        toast('获得饰品「' + tr.name + '」');
      }
      state.selectedUid = null;
      checkTasks();
      return;
    }

    const def = CARD_DB[offer.cardId];
    if (state.inv.length >= INV_LIMIT) { toast('手牌已满（10 张），先上场或出售卡牌'); return; }
    if (!canPay(def.price)) { toast('金币不足'); return; }
    pay(def.price);
    addCardToInv(offer.cardId);
    state.boughtCount++;
    state.shop.splice(idx, 1);
    if (offer.cardId === 'blind_box') {
      const opened = state.inv[state.inv.length - 1];
      toast('盲盒开出了「' + CARD_DB[opened.cardId].name + '」');
    } else {
      toast('购买「' + def.name + '」已放入库存');
    }
    state.selectedUid = null;
    checkTasks();
  }

  function toggleShopLock(idx) {
    const offer = state.shop[idx];
    if (!offer) return;
    if (offer.kind === 'trinket') { toast('饰品不可锁定'); return; }
    offer.locked = !offer.locked;
    toast(offer.locked ? '已锁定：刷新和下回合都会保留' : '已解锁');
    render();
  }

  function refreshShop() {
    if (!state || state.phase !== 'prep') return;
    // 每回合第一次刷新免费
    const cost = state.refreshCount;
    if (!canPay(cost)) { toast('金币不足，无法刷新'); return; }
    if (cost > 0) pay(cost);
    state.refreshCount++;
    rollShop();
    toast(cost > 0 ? '刷新商店 · 花费 ' + cost + ' 金币' : '刷新商店 · 首次免费');
    checkTasks();
  }

  // 升级费用：当前等级的基础费用每回合 -1，最低 0；升级后从新等级基础价重新计算
  function levelCostNow() {
    if (!state || state.shopLevel >= 5) return Infinity;
    const base = LEVEL_COSTS[state.shopLevel];
    if (base == null) return Infinity;
    return Math.max(0, base - Math.max(0, state.levelDiscount || 0));
  }

  function levelUpShop() {
    if (!state || state.phase !== 'prep') return;
    if (state.shopLevel >= 5) return;
    const cost = levelCostNow();
    if (cost > 0 && !canPay(cost)) { toast('金币不足，无法升级'); return; }
    if (cost > 0) pay(cost);
    state.shopLevel++;
    // 升级后，新等级按自己的基础费用重新每回合 -1
    state.levelDiscount = 0;
    if (state.shopLevel >= 5) {
      rollTrinketShop();
      toast('商店升级至 Lv.5 · 特殊刷新：饰品商店（刷新后回到普通商店）');
    } else {
      const target = shopSlots();
      while (state.shop.length < target) state.shop.push(makeOffer());
      toast('商店升级至 Lv.' + state.shopLevel + ' · 商店 ' + target + ' 栏位');
    }
    checkTasks();
  }

  // ------------------------- 拍卖会 -------------------------
  let auctionTimer = null;
  let auctionCountdown = null;

  function auctionPrice(cardId) {
    const d = CARD_DB[cardId];
    return d ? (d.price || 0) : 0;
  }

  function auctionPool() {
    const pool = Object.keys(CARD_DB).filter(id => {
      const d = CARD_DB[id];
      return d.tier >= 3 && !d.isGem && !d.noShop;
    });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 6);
  }

  function stopAuctionTimers() {
    if (auctionTimer) { clearTimeout(auctionTimer); auctionTimer = null; }
    if (auctionCountdown) { clearInterval(auctionCountdown); auctionCountdown = null; }
  }

  function auctionCardHTML(cardId, idx, selected, opts) {
    const d = CARD_DB[cardId];
    const price = d.price || 0;
    const off = !!(opts && opts.unaffordable);
    return '<button class="auction-card' + (selected ? ' selected' : '') + (off ? ' unaffordable' : '') +
      '" data-auction-card="' + idx + '"' + (off ? ' disabled' : '') + '>' +
      '<div class="auction-art">' + artHTML(d, 'auction-art-inner') + '</div>' +
      '<div class="auction-name">' + d.name + '</div>' +
      '<div class="auction-tier">' + d.tier + ' 阶 · <b class="auction-price">🪙' + price + '</b></div>' +
      '<div class="auction-stat">' + (d.stat || d.desc || '') + '</div>' +
      '</button>';
  }

  function auctionGoldHTML() {
    return '<div class="auction-gold">🪙 <b>' + state.gold + '</b></div>';
  }

  function renderAuctionSelect() {
    const au = state.auction;
    if (!au) return;
    const cards = au.pool;
    const sel = au.selected;
    const selPrice = sel != null && sel >= 0 ? auctionPrice(cards[sel]) : 0;
    showModal(
      '<div class="auction-head"><div><h2>拍卖会</h2>' +
      '<div class="modal-sub">第 ' + state.round + ' 回合 · 双方各选 1 张，可放弃；同选一张进入实时竞价</div></div>' +
      auctionGoldHTML() + '</div>' +
      '<div class="auction-grid">' + cards.map((id, i) =>
        auctionCardHTML(id, i, i === sel, { unaffordable: state.gold < auctionPrice(id) })
      ).join('') + '</div>' +
      '<div class="auction-select-bar">' +
      '<button class="btn btn-ghost" id="auctionPassBtn">放弃</button>' +
      '<button class="btn btn-primary" id="auctionConfirmBtn"' +
      (sel == null || sel < 0 ? ' disabled' : '') + '>' +
      (sel == null || sel < 0 ? '选择一张牌' : '以 ' + selPrice + ' 金起拍') + '</button>' +
      '</div>' +
      '<div class="auction-wait" id="auctionWait">起拍价等于商店原价 · 金币不足的牌会变暗</div>',
      { dismissible: false }
    );
    const cardBtns = els.modalBox.querySelectorAll('[data-auction-card]');
    cardBtns.forEach(btn => btn.addEventListener('click', function () {
      if (!state.auction || state.auction.stage !== 'select') return;
      const idx = Number(btn.getAttribute('data-auction-card'));
      if (state.gold < auctionPrice(cards[idx])) { toast('金币不足，无法起拍这张牌'); return; }
      state.auction.selected = idx;
      renderAuctionSelect();
    }));
    const passBtn = $('#auctionPassBtn');
    if (passBtn) passBtn.addEventListener('click', function () { submitAuctionSelect(-1); });
    const confirmBtn = $('#auctionConfirmBtn');
    if (confirmBtn) confirmBtn.addEventListener('click', function () {
      if (!state.auction || state.auction.selected == null) return;
      submitAuctionSelect(state.auction.selected);
    });
  }

  function renderAuctionWaiting() {
    showModal(
      '<div class="auction-head"><div><h2>拍卖会</h2>' +
      '<div class="modal-sub">第 ' + state.round + ' 回合 · 已提交选择</div></div>' +
      auctionGoldHTML() + '</div>' +
      '<div class="online-wait-icon">⏳</div>' +
      '<div class="auction-wait">等待对手选牌...</div>',
      { dismissible: false }
    );
  }

  function startAuction(pool, onlineMode) {
    const cards = (pool && pool.length ? pool : auctionPool()).slice(0, 6);
    stopAuctionTimers();
    state.phase = 'auction';
    state.auction = {
      pool: cards, online: !!onlineMode, stage: 'select',
      selected: null, submitted: false, aiPick: null,
      bidCard: null, currentPrice: 0, highBidder: null, turn: null, deadline: 0
    };
    renderAuctionSelect();
  }

  function submitAuctionSelect(cardIndex) {
    const au = state.auction;
    if (!au || au.stage !== 'select' || au.submitted) return;
    if (cardIndex >= 0 && state.gold < auctionPrice(au.pool[cardIndex])) {
      toast('金币不足');
      return;
    }
    au.submitted = true;
    au.selected = cardIndex;
    if (au.online) {
      if (!sendOnline({ type: 'auctionSelect', round: state.round, cardIndex: cardIndex })) {
        au.submitted = false;
        toast('联机已断开，无法参与拍卖');
        return;
      }
      renderAuctionWaiting();
      return;
    }
    // AI 对手选牌
    const aiPick = aiAuctionPick(au.pool);
    au.aiPick = aiPick;
    if (cardIndex < 0 && aiPick < 0) {
      finishAuction({ pool: au.pool });
      return;
    }
    if (cardIndex < 0 || aiPick < 0) {
      finishAuction({
        pool: au.pool,
        yourCard: cardIndex >= 0 ? au.pool[cardIndex] : null,
        yourPrice: cardIndex >= 0 ? auctionPrice(au.pool[cardIndex]) : 0,
        oppCard: aiPick >= 0 ? au.pool[aiPick] : null,
        oppPrice: aiPick >= 0 ? auctionPrice(au.pool[aiPick]) : 0
      });
      return;
    }
    if (cardIndex !== aiPick) {
      finishAuction({
        pool: au.pool,
        yourCard: au.pool[cardIndex], yourPrice: auctionPrice(au.pool[cardIndex]),
        oppCard: au.pool[aiPick], oppPrice: auctionPrice(au.pool[aiPick])
      });
      return;
    }
    // 同一张牌：进入实时竞价
    enterAuctionBid(au.pool[cardIndex], Math.random() < 0.5 ? 'you' : 'opponent');
  }

  function aiAuctionPick(pool) {
    // 30% 放弃；其余在可负担的牌中偏向高阶
    if (Math.random() < 0.3) return -1;
    const budget = 6 + Math.min(10, Math.round(state.round * 1.2));
    const options = [];
    pool.forEach(function (id, i) {
      const p = auctionPrice(id);
      if (p <= budget) options.push({ i: i, score: CARD_DB[id].tier * 10 + Math.random() * 8 - p });
    });
    if (!options.length) return -1;
    options.sort(function (a, b) { return b.score - a.score; });
    return options[0].i;
  }

  function enterAuctionBid(cardId, firstTurn) {
    const au = state.auction;
    if (!au) return;
    stopAuctionTimers();
    au.stage = 'bid';
    au.bidCard = cardId;
    au.currentPrice = auctionPrice(cardId);
    au.highBidder = null;
    au.turn = firstTurn;
    au.deadline = Date.now() + 20000;
    renderAuctionBid();
    if (!au.online && au.turn === 'opponent') {
      auctionTimer = setTimeout(aiAuctionBidStep, 900);
    }
  }

  function auctionSecondsLeft() {
    const au = state.auction;
    if (!au || !au.deadline) return 0;
    return Math.max(0, Math.ceil((au.deadline - Date.now()) / 1000));
  }

  function startAuctionCountdown() {
    if (auctionCountdown) { clearInterval(auctionCountdown); auctionCountdown = null; }
    auctionCountdown = setInterval(function () {
      const au = state.auction;
      if (!au || au.stage !== 'bid' || !au.deadline) {
        if (auctionCountdown) { clearInterval(auctionCountdown); auctionCountdown = null; }
        return;
      }
      const el = document.querySelector('#auctionCountdown');
      if (el) el.textContent = auctionSecondsLeft() + 's';
      if (auctionSecondsLeft() <= 0) {
        if (auctionCountdown) { clearInterval(auctionCountdown); auctionCountdown = null; }
        if (!au.online && au.turn === 'you') playerAuctionPass(true);
      }
    }, 500);
  }

  function renderAuctionBid() {
    const au = state.auction;
    if (!au) return;
    const card = CARD_DB[au.bidCard];
    const price = au.currentPrice;
    const myTurn = au.turn === 'you';
    const who = au.highBidder === 'you' ? '你' : (au.highBidder === 'opponent' ? '对手' : '暂无');
    const can1 = state.gold >= price + 1;
    const can5 = state.gold >= price + 5;
    showModal(
      '<div class="auction-head"><div><h2>实时竞价</h2>' +
      '<div class="modal-sub">双方选中同一张牌，价高者得</div></div>' +
      auctionGoldHTML() + '</div>' +
      '<div class="auction-bid-card">' +
      '<div class="auction-bid-art">' + artHTML(card, 'auction-art-inner') + '</div>' +
      '<div><div class="auction-bid-name">' + card.name + '</div>' +
      '<div class="auction-tier">' + card.tier + ' 阶 · 起拍价 🪙' + auctionPrice(au.bidCard) + '</div>' +
      '<div class="auction-bid-price">🪙 <b>' + price + '</b> <span>当前最高</span></div>' +
      '<div class="auction-bidder">最高出价：<b>' + who + '</b></div></div>' +
      '</div>' +
      '<div class="auction-turn' + (myTurn ? ' mine' : '') + '">' +
      (myTurn ? '轮到你出价 ' : '等待对手出价 ') +
      '<span id="auctionCountdown">' + auctionSecondsLeft() + 's</span></div>' +
      '<div class="auction-actions">' +
      '<button class="btn btn-ghost" id="auctionRaise1"' + (myTurn && can1 ? '' : ' disabled') + '>加 1 金</button>' +
      '<button class="btn btn-gold" id="auctionRaise5"' + (myTurn && can5 ? '' : ' disabled') + '>加 5 金</button>' +
      '<button class="btn btn-primary" id="auctionBidPass"' + (myTurn ? '' : ' disabled') + '>放弃</button>' +
      '</div>' +
      '<div class="auction-wait">出价会立即显示给对手；放弃后对方以当前价成交</div>',
      { dismissible: false }
    );
    const r1 = $('#auctionRaise1');
    const r5 = $('#auctionRaise5');
    const pass = $('#auctionBidPass');
    if (r1) r1.addEventListener('click', function () { playerAuctionRaise(1); });
    if (r5) r5.addEventListener('click', function () { playerAuctionRaise(5); });
    if (pass) pass.addEventListener('click', function () { playerAuctionPass(false); });
    if (au.deadline) startAuctionCountdown();
  }

  function playerAuctionRaise(delta) {
    const au = state.auction;
    if (!au || au.stage !== 'bid' || au.turn !== 'you') return;
    const newPrice = au.currentPrice + delta;
    if (newPrice > state.gold) { toast('金币不足，最多只能出到 ' + state.gold + ' 金'); return; }
    if (au.online) {
      if (!sendOnline({ type: 'auctionRaise', round: state.round, price: newPrice })) {
        toast('联机已断开');
        return;
      }
      au.turn = 'opponent';
      renderAuctionBid();
      return;
    }
    au.currentPrice = newPrice;
    au.highBidder = 'you';
    au.turn = 'opponent';
    au.deadline = Date.now() + 20000;
    renderAuctionBid();
    stopAuctionTimers();
    auctionTimer = setTimeout(aiAuctionBidStep, 750 + rnd(500));
  }

  function playerAuctionPass(auto) {
    const au = state.auction;
    if (!au || au.stage !== 'bid' || au.turn !== 'you') return;
    if (au.online) {
      if (!sendOnline({ type: 'auctionPass', round: state.round })) { toast('联机已断开'); return; }
      au.turn = null;
      renderAuctionBid();
      return;
    }
    stopAuctionTimers();
    finishAuction({
      pool: au.pool,
      yourCard: null, yourPrice: 0,
      oppCard: au.bidCard,
      oppPrice: au.currentPrice,
      bidCard: au.bidCard,
      bidWinner: 'opponent',
      bidPrice: au.currentPrice
    });
    if (auto) toast('出价超时，已自动放弃');
  }

  function aiAuctionBidStep() {
    const au = state.auction;
    if (!au || au.stage !== 'bid' || au.turn !== 'opponent') return;
    const base = auctionPrice(au.bidCard);
    const cap = Math.max(base + 1, Math.min(base * 2, base + 2 + Math.floor(state.round / 2)));
    const wantRaise = au.currentPrice < cap && Math.random() < 0.72;
    if (!wantRaise || au.currentPrice >= cap) {
      // AI 放弃：你以当前价成交（若无人出价，则以起拍价成交）
      stopAuctionTimers();
      finishAuction({
        pool: au.pool,
        yourCard: au.bidCard,
        yourPrice: au.currentPrice,
        oppCard: null, oppPrice: 0,
        bidCard: au.bidCard,
        bidWinner: 'you',
        bidPrice: au.currentPrice
      });
      return;
    }
    const step = (au.currentPrice + 5 <= cap && Math.random() < 0.3) ? 5 : 1;
    const newPrice = Math.min(cap, au.currentPrice + step);
    if (newPrice <= au.currentPrice) {
      stopAuctionTimers();
      finishAuction({
        pool: au.pool, yourCard: au.bidCard, yourPrice: au.currentPrice,
        oppCard: null, oppPrice: 0,
        bidCard: au.bidCard, bidWinner: 'you', bidPrice: au.currentPrice
      });
      return;
    }
    au.currentPrice = newPrice;
    au.highBidder = 'opponent';
    au.turn = 'you';
    au.deadline = Date.now() + 20000;
    renderAuctionBid();
  }

  function applyAuctionUpdate(msg) {
    const au = state.auction;
    if (!au || !au.online) return;
    if (msg.round != null && msg.round !== state.round) return;
    if (msg.phase === 'bid') {
      au.stage = 'bid';
      au.submitted = true;
      au.bidCard = msg.cardId;
      au.currentPrice = Number(msg.currentPrice) || auctionPrice(msg.cardId);
      au.highBidder = msg.highBidder == null ? null : (msg.highBidder === state.you ? 'you' : 'opponent');
      au.turn = msg.turn == null ? null : (msg.turn === state.you ? 'you' : 'opponent');
      au.deadline = Date.now() + Math.max(1, Number(msg.secondsLeft) || 20) * 1000;
      renderAuctionBid();
      return;
    }
    if (msg.phase === 'select') {
      au.stage = 'select';
      if (au.submitted) renderAuctionWaiting();
      else renderAuctionSelect();
    }
  }

  function finishAuction(res) {
    if (!state || !state.auction) return;
    stopAuctionTimers();
    res = res || {};
    const yourCard = res.yourCard || null;
    const oppCard = res.oppCard || null;
    const yourDef = yourCard ? CARD_DB[yourCard] : null;
    const oppDef = oppCard ? CARD_DB[oppCard] : null;
    const lines = [];
    if (yourCard) {
      if (state.inv.length >= INV_LIMIT) {
        lines.push('手牌已满，未能带走「' + yourDef.name + '」（金币不扣除）');
      } else {
        const cost = Math.max(0, Number(res.yourPrice) || 0);
        state.gold = Math.max(0, state.gold - cost);
        addCardToInv(yourCard);
        if (yourCard === 'blind_box') {
          const opened = state.inv[state.inv.length - 1];
          lines.push('你以 ' + cost + ' 金币拍下盲盒，开出了「' + CARD_DB[opened.cardId].name + '」，已放入手牌。');
        } else {
          lines.push('你以 ' + cost + ' 金币获得「' + yourDef.name + '」，已放入手牌。');
        }
      }
    }
    if (oppCard) {
      if (state.mode !== 'online') state.aiAuctionCards.push(oppCard);
      lines.push('对手以 ' + (Number(res.oppPrice) || 0) + ' 金币获得「' + oppDef.name + '」。');
    }
    if (!yourCard && !oppCard) lines.push('双方都放弃了本次拍卖，无人成交。');
    if (res.bidCard && res.bidWinner) {
      const bd = CARD_DB[res.bidCard];
      if (res.bidWinner === 'you' && yourCard) {
        lines.push('实时竞价：你以 ' + (res.bidPrice || 0) + ' 金币压过对手，成功拍得「' + bd.name + '」。');
      } else if (res.bidWinner === 'opponent' && oppCard) {
        lines.push('实时竞价：对手以 ' + (res.bidPrice || 0) + ' 金币拍得「' + bd.name + '」。');
      }
    }
    const arts = [];
    if (yourDef) {
      arts.push('<div class="auction-result-cell"><div class="auction-result-tag">你</div>' +
        '<div class="auction-result-art">' + artHTML(yourDef, 'auction-art-inner') + '</div>' +
        '<div class="auction-result-name">' + yourDef.name + '</div></div>');
    }
    if (oppDef) {
      arts.push('<div class="auction-result-cell opp"><div class="auction-result-tag">对手</div>' +
        '<div class="auction-result-art">' + artHTML(oppDef, 'auction-art-inner') + '</div>' +
        '<div class="auction-result-name">' + oppDef.name + '</div></div>');
    }
    showModal(
      '<div class="auction-result-head">' +
      (yourDef ? '<div class="auction-win">竞拍结束</div>' : '') +
      '<h2>拍卖结果</h2></div>' +
      '<div class="auction-result-lines">' + lines.map(function (t) { return '<div>' + t + '</div>'; }).join('') + '</div>' +
      (arts.length ? '<div class="auction-result-row">' + arts.join('') + '</div>' : '') +
      (res.bidCard && res.bidWinner ? '<div class="auction-reveal">最终成交价 ' + (res.bidPrice || 0) + ' 金币</div>' : '') +
      '<button class="btn btn-primary big-btn" data-auction-continue>继续整备</button>',
      { dismissible: false }
    );
    const btn = els.modalBox.querySelector('[data-auction-continue]');
    if (btn) btn.addEventListener('click', function () {
      closeModal();
      state.auction = null;
      state.phase = 'prep';
      render();
      checkTasks();
    });
  }

  // ------------------------- 战斗 -------------------------
  function applyGemOutcome(won) {
    if (!state) return;
    for (const card of state.board) {
      const eff = gemEffectOf(card);
      if (!eff) continue;
      if (won && eff.type === 'winStack') card.gemWin = (card.gemWin || 0) + 1;
      if (!won && eff.type === 'loseStack') card.gemLoss = (card.gemLoss || 0) + 1;
    }
  }

  // 养由基弓：战斗后累计射出箭数，每 10 支升级
  function advanceYangyouji(arrowCount) {
    if (!state || !arrowCount) return;
    let leveled = 0;
    for (const card of state.board) {
      if (CARD_DB[card.cardId].special !== 'yangyouji') continue;
      const before = yyjLevelOf(card);
      card.yyjFired = (card.yyjFired || 0) + arrowCount;
      const after = yyjLevelOf(card);
      if (after > before) leveled = Math.max(leveled, after);
    }
    if (leveled) toast('养由基弓升级至 Lv.' + leveled + '！');
  }

  function randomPick(list, n) {
    const pool = list.slice();
    const out = [];
    while (out.length < n && pool.length) out.push(pool.splice(rnd(pool.length), 1)[0]);
    return out;
  }

  // 闪光弹 / 冰霜法杖：在 AI 布阵中随机选目标使其本回合失效
  function applyOpponentEffectsAI() {
    const flashCount = state.board.filter(c => CARD_DB[c.cardId].special === 'flashbang').length;
    const frostCount = state.board.filter(c => CARD_DB[c.cardId].special === 'frost').length;
    const aiCards = state.ai.cards;
    const stunTargets = randomPick(aiCards.filter(function (c) {
      const d = CARD_DB[c.cardId];
      return d.dmg > 0 || d.special === 'arrow' || d.special === 'firearm';
    }), flashCount);
    const used = new Set(stunTargets.map(c => c.uid));
    const freezeTargets = randomPick(aiCards.filter(c => !used.has(c.uid)), frostCount);
    const disabled = new Set(stunTargets.concat(freezeTargets).map(c => c.uid));
    const notes = [];
    stunTargets.forEach(c => notes.push({ kind: 'flash', name: CARD_DB[c.cardId].name }));
    freezeTargets.forEach(c => notes.push({ kind: 'frost', name: CARD_DB[c.cardId].name }));
    return { cards: aiCards.filter(c => !disabled.has(c.uid)), notes: notes };
  }

  function boardSummary(cards) {
    return (cards || []).map(c => ({
      name: CARD_DB[c.cardId].name,
      golden: !!c.golden
    }));
  }

  // 每回合结束后消耗战旗 / 闪光弹 / 瞄准镜
  function consumeRoundCards() {
    function take(kind, max) {
      let n = 0;
      for (let i = state.board.length - 1; i >= 0 && n < max; i--) {
        if (CARD_DB[state.board[i].cardId].special !== kind) continue;
        state.board.splice(i, 1);
        n++;
      }
    }
    take('banner', 1);
    take('flashbang', 99);
    take('scope', 1);
  }

  // 战鼓：从装备区选出本回合伤害翻倍的目标
  function pickDrumTarget(cards) {
    const pool = cards.filter(function (c) {
      const d = CARD_DB[c.cardId];
      return d && (d.dmg > 0 || d.special === 'firearm' || d.special === 'dice' || d.special === 'arrow');
    });
    return pool.length ? pool[rnd(pool.length)] : null;
  }

  function endTurn() {
    if (!state || state.phase !== 'prep') return;
    if (state.mode === 'online') {
      submitOnlineTurn();
      return;
    }
    state.selectedUid = null;
    state.phase = 'combat';

    const protectedThisFight = !!state.hexNextSafe;
    if (protectedThisFight) state.hexNextSafe = false;

    // 饰品：战鼓随机让一件造成伤害的装备本回合伤害翻倍
    const drumUid = hasTrinket('war_drum') ? (pickDrumTarget(state.board) || {}).uid : null;
    state.drumUid = drumUid != null ? drumUid : null;

    const p = computeBoardScore(state.board, state.unlocked, {
      hexMelee: state.hexMelee,
      trinkets: state.trinkets,
      doubleUid: state.drumUid,
      doubleDmg: state.hexDoubleDmg,
      hexDiceMin: state.hexDiceMin, hexArrow: state.hexArrow,
      hexDaggerHits: state.hexDaggerHits, hexLowTier: state.hexLowTier,
      hexElement: state.hexElement,
      terrainHigh: state.hexTerrain,
      handDiceMin: handDiceMin(), handMelee: handMeleeBonus(), handLoss: handLossReduction(),
      gold: state.gold, heroId: state.heroId, heroDiceDouble: state.heroDiceDouble,
      hp: state.hp, oppHp: state.ai.hp
    });
    const aiFx = applyOpponentEffectsAI();
    const a = computeBoardScore(aiFx.cards, state.ai.unlocked, {});
    // 伤害节奏：1~3 回合 5；4~5 回合 10；6~9 回合 15；10 回合起 20
    const baseDmg = state.round <= 3 ? 5 : (state.round <= 5 ? 10 : (state.round <= 9 ? 15 : 20));

    state.lastRoundDamage = p.score;
    state.bestDamage = Math.max(state.bestDamage, p.score);

    let result = { type: 'tie', dmg: 0, base: baseDmg, blocked: 0, bonusGold: 0, negated: false };

    if (p.score > a.score) {
      const blocked = Math.min(baseDmg, a.shields);
      let dmg = Math.max(0, baseDmg - blocked);
      state.ai.hp = Math.max(0, state.ai.hp - dmg);
      // 饰品：利刃，装备区每有一件 4 阶及以上装备额外造成 2 点伤害
      let bladeExtra = 0;
      if (hasTrinket('blade')) {
        bladeExtra = state.board.filter(c => CARD_DB[c.cardId].tier >= 4).length * 2;
        if (bladeExtra > 0) {
          state.ai.hp = Math.max(0, state.ai.hp - bladeExtra);
          dmg += bladeExtra;
        }
      }
      state.streak += 1;
      let bonusGold = 0;
      if (state.hexWinGold) {
        bonusGold = Math.min(8, Math.pow(2, state.streak - 1));
        state.gold += bonusGold;
      }
      // 赏金猎人：胜利时按卡牌获得金币
      for (const bc of state.board) {
        const bd = CARD_DB[bc.cardId];
        if (bd && bd.winGold) {
          const g2 = bd.winGold * (bc.golden ? 2 : 1);
          state.gold += g2;
          bonusGold += g2;
        }
      }
      result = { type: 'win', dmg: dmg, base: baseDmg, blocked: blocked, bonusGold: bonusGold, negated: false, bladeExtra: bladeExtra };
    } else if (p.score < a.score && !protectedThisFight) {
      let dmg = baseDmg;
      const blocked = Math.min(baseDmg, p.shields + lossReductionOf(state.board) + handLossReduction());
      dmg = Math.max(0, baseDmg - blocked);
      let negated = false;
      if (state.hexNegate && dmg > 0) {
        dmg = 0;
        negated = true;
        state.hexNegate = false;
      }
      // 饰品：丹书铁卷，致命伤害免疫一次并获得 5 金币
      let certSaved = false;
      if (!negated && dmg > 0 && dmg >= state.hp && hasTrinket('iron_scroll')) {
        dmg = 0;
        certSaved = true;
        state.gold += 5;
        removeTrinket('iron_scroll');
      }
      state.hp = Math.max(0, state.hp - dmg);
      state.streak = 0;
      let loseGold = 0;
      if (state.hexLoseGold) {
        loseGold = 2;
        state.gold += loseGold;
      }
      result = { type: 'lose', dmg: dmg, base: baseDmg, blocked: blocked, bonusGold: 0, negated: negated, loseGold: loseGold, certSaved: certSaved };
    } else {
      state.streak = 0;
      result.safe = protectedThisFight;
    }

    if (result.type === 'win') applyGemOutcome(true);
    else if (result.type === 'lose') applyGemOutcome(false);
    const betNote = settleBet(result.type);
    if (betNote) toast(betNote);

    result.oppEffects = aiFx.notes;
    if (state.board.some(c => CARD_DB[c.cardId].special === 'scope')) {
      result.scope = boardSummary(state.ai.cards);
    }
    state.lastRoundRecord = snapshotRoundRecord(p, a, result);
    consumeRoundCards();

    advanceYangyouji(p.arrowCount);
    checkTasks();
    showCombatModal(p, a, result, function () {
      if (state.devMode) {
        // 开发者模式不结束对局：双方血量见底后自动恢复，继续调试
        if (state.ai.hp <= 0) state.ai.hp = MAX_HP;
        if (state.hp <= 0) state.hp = state.maxHp || MAX_HP;
        startRound();
      } else if (state.hp <= 0) {
        showGameOver(false);
      } else if (state.ai.hp <= 0) {
        showGameOver(true);
      } else {
        startRound();
      }
    });
  }

  // ------------------------- 弹窗 -------------------------
  function showModal(html, opts) {
    opts = opts || {};
    els.modalLayer.classList.remove('hidden');
    els.modalLayer.dataset.dismissible = opts.dismissible ? 'yes' : 'no';
    els.modalBox.innerHTML =
      (opts.dismissible ? '<button class="modal-x" data-close aria-label="关闭">×</button>' : '') + html;
  }

  function closeModal() {
    els.modalLayer.classList.add('hidden');
    els.modalBox.innerHTML = '';
    els.modalLayer.dataset.dismissible = 'no';
  }

  function closeButton() {
    return '<button class="btn btn-ghost modal-close" data-close>关闭</button>';
  }

  function showHexChoice(opts) {
    opts = opts || {};
    let picks = [];
    let rerolled = false;
    const allowReroll = opts.allowReroll !== false;
    const keepShop = !!opts.keepShop;

    function draw(excludeIds) {
      const avail = HEX_DB.filter(h => !state.hexes.includes(h.id) && !excludeIds.includes(h.id));
      shuffle(avail);
      return avail.slice(0, 3);
    }

    picks = draw([]);
    if (!picks.length) {
      state.phase = 'prep';
      checkTasks();
      return;
    }

    function renderChoices() {
      showModal(
        '<h2>' + (opts.title || '海克斯科技') + '</h2>' +
        '<div class="modal-sub">' + (opts.subtitle || ('第 ' + state.round + ' 回合 · 三选一，可刷新一次')) + '</div>' +
        '<div class="hex-grid">' +
        picks.map(h =>
          '<button class="hex-card" data-hex="' + h.id + '">' +
          '<span class="hex-icon">' + h.icon + '</span>' +
          '<span class="hex-body"><span class="hex-name">' + h.name + '</span>' +
          '<span class="hex-desc">' + h.desc + '</span></span>' +
          '</button>'
        ).join('') +
        '</div>' +
        (!allowReroll || rerolled ? '' : '<button class="btn btn-ghost hex-reroll" data-hex-reroll>刷新海克斯（仅一次）</button>'),
        { dismissible: false }
      );
      els.modalBox.querySelectorAll('[data-hex]').forEach(btn => {
        btn.addEventListener('click', function () {
          const hex = HEX_DB.find(h => h.id === btn.getAttribute('data-hex'));
          if (!hex) return;
          state.hexes.push(hex.id);
          hex.apply(state);
          if (state.mode === 'online') syncOnlineHp();
          closeModal();
          state.phase = 'prep';
          if (!keepShop) rollShop();
          render();
          toast('海克斯：' + hex.name);
          if (opts.onChosen) opts.onChosen(hex);
          checkTasks();
        });
      });
      const rerollBtn = els.modalBox.querySelector('[data-hex-reroll]');
      if (rerollBtn) {
        rerollBtn.addEventListener('click', function () {
          if (rerolled) return;
          rerolled = true;
          picks = draw(picks.map(h => h.id));
          if (!picks.length) picks = draw([]);
          renderChoices();
        });
      }
    }

    renderChoices();
  }

  function showHexes() {
    const owned = state.hexes.map(id => HEX_DB.find(h => h.id === id)).filter(Boolean);
    let body = '';
    if (!owned.length) {
      body = '<div class="empty-note">本局尚未获得海克斯<br>第 3、第 6 回合开启三选一（可刷新一次）</div>';
    } else {
      body = '<div class="hex-grid">' + owned.map(h =>
        '<div class="hex-card" style="cursor:default">' +
        '<span class="hex-icon">' + h.icon + '</span>' +
        '<span class="hex-body"><span class="hex-name">' + h.name + '</span>' +
        '<span class="hex-desc">' + h.desc + '</span></span></div>'
      ).join('') + '</div>';
    }
    showModal('<h2>本局海克斯</h2><div class="modal-sub">已获得 ' + owned.length + ' 个</div>' + body + closeButton(), { dismissible: true });
  }

  function showTasks() {
    const active = state.tasks.filter(t => !t.completed);
    const done = state.tasks.filter(t => t.completed);
    function itemHTML(t) {
      const prog = t.progress ? t.progress(state) : '';
      return '<div class="task-item ' + (t.completed ? 'done' : '') + '">' +
        '<span class="tick">' + (t.completed ? '✓' : '·') + '</span>' +
        '<span class="t-body"><span class="t-text">' + t.text +
        '<span class="t-tier">' + (t.tier === 1 ? '一阶' : '二阶') + '</span></span>' +
        (prog ? '<span class="t-prog">进度 ' + prog + '</span>' : '') +
        '</span></div>';
    }
    showModal(
      '<h2>任务</h2>' +
      '<div class="modal-sub">第 2、3、4 回合各解锁一个一阶任务；完成一阶任务会同步解锁二阶任务。奖励自动发放。</div>' +
      '<div class="task-section"><h3>进行中 · ' + active.length + '</h3>' +
      (active.length ? active.map(itemHTML).join('') : '<div class="empty-note">暂无可完成任务</div>') +
      '</div>' +
      '<div class="task-section"><h3>已完成 · ' + done.length + '</h3>' +
      (done.length ? done.map(itemHTML).join('') : '<div class="empty-note">还没有完成任务</div>') +
      '</div>' +
      '<div class="modal-sub" style="margin-top:12px">一阶随机奖励：1 金币 / 1 级卡牌 / 1×1 组牌栏<br>二阶高级奖励：3 金币 / 当前商店等级卡牌 / 2×1 组牌栏</div>' +
      closeButton(),
      { dismissible: true }
    );
  }

  function showRules() {
    showModal(
      '<div class="rules">' +
      '<h2>规则说明 · DEMO</h2>' +
      '<div class="modal-sub">1V1 回合制组牌对决 · 当前为本地 AI 训练模式</div>' +
      '<h3>基础目标</h3>' +
      '<p>双方各 60 点血量。每回合准备阶段有 60 秒倒计时，时间结束后自动结算战斗，得分高的一方获胜，败方按回合扣血：</p>' +
      '<p class="rule-line">第 1~3 回合：<b>5 点</b>　第 4~5 回合：<b>10 点</b>　第 6~9 回合：<b>15 点</b>　第 10 回合起：<b>20 点</b></p>' +
      '<p>血量归零即失败；任意一方血量归零时对局结束。</p>' +
      '<h3>战斗得分</h3>' +
      '<p>每张武器牌按「伤害 × 攻击次数」计入总分；骰子在准备阶段只显示预估伤害区间，进入战斗结算时才逐颗单独投掷 1~6；弓发射场上所有箭，连弩只发射相邻的箭；「刀」使相邻近战武器伤害 +1，「羽扇」使相邻武器伤害 +2（箭也吃加成）；「锤子」使全体近战武器伤害 +1，「镰刀」使相邻近战武器攻击次数 +1；「双股剑」使相邻武器攻击次数 +1；幸运骰子让所有骰子点数 +1，爆裂骰子让所有骰子多投一次；火器按「备弹 × 每发伤害」计分，弹匣为相邻火器补充备弹，但火器和子弹都不吃任何增伤；圆盾在受到伤害时抵消 1 点，方盾抵消 2 点。金色卡牌的具体升级效果以详情页「金色升级」为准：武器通常是每段伤害 ×2（攻击次数不变），骰子是每次投掷点数 ×2（投掷次数不变），火器是备弹 ×2。</p>' +
      '<p>流派组件：匕首流可用袖剑、磨刀石、刺客大师、淬毒匕首叠加攻击次数；箭流可用箭袋（每 2 支箭全体箭 +3，所有箭袋合计最多 +12）、箭雨（无需弓即可发射，每支 +5）、穿云箭（邻弓 +1 次）；火器流可用弹药箱（相邻火器 +8 备弹）、军火库（基础备弹 +50%）；骰子流可用灌铅骰子（最小点 +2，最多提升到当前骰子上限）、赌神（最大 +2 / 最小 +1）、骰子盒（获得时 +1 骰子，放在装备区后每回合再 +1，合计最多 3 枚）；近战流可用长戟、连枷（邻锤 / 镰 +1 击）、战阵（3 件近战全体 +2）、一骑当千（仅 1 件伤害武器时 ×3）；算盘按金币提供全体加伤，商会每回合提供金币；元素流可用元素坩埚（所有元素武器每段 +2），远程投掷流可用镖囊（相邻远程每段 +2），火器前期可用火药罐（相邻火器 +4 备弹），防御过渡可用盾击（近战伤害同时提供护盾）。匕首占格为 1×2，仍然造成 3×3 伤害。拳法流依靠拳套、双节棍、铁拳套的多段近战，装备区每有 1 件其他拳法武器每段 +1（最多 +2），拳谱再提升拳法攻击次数，前期用 1~2 费拳套即可平滑过渡。</p>' +
      '<h3>组牌与库存</h3>' +
      '<p>初始 3×3 组牌栏，可在商店购买组牌栏无限扩建；每次扩建增加的是单个 1×1 格子（+2 格则增加两个小格），棋盘变长后可上下滑动查看，格子尺寸不会缩小。购买的卡牌先进入库存（上限 10 张），可直接拖到组牌栏，也可以点选卡牌后再点格子；点击卡牌覆盖范围内的任意格子即可放下。非正方形卡牌支持旋转 90° 摆放。前 3 回合出售普通卡全额返还售价，第 4 回合起每张回收 1 金币；带有特殊出售效果的棋子仍按自身效果结算。两张相同卡牌可合成金色卡，占格不变、效果翻倍。</p>' +
      '<p class="rule-line">卡牌上的「占格」表示占用空间，「伤害」表示战斗得分。组牌栏上显示的是包含场上光环、宝石、海克斯与棋手加成后的最终总伤；原始基础伤害和金色升级效果可以在卡牌详情里查看。</p>' +
      '<h3>操作</h3>' +
      '<p>拖动手牌或场上的卡牌到空格放置；在装备区内拖动可移动位置，拖到其他装备上会交换位置；拖到同名卡牌上会弹出合成确认；把场上卡牌拖回手牌即可收回。双击手牌卡牌可快速放到第一个空位。选中卡牌后，底部操作条会显示详情 / 旋转 / 合成 / 收回 / 出售；「收回全部」会把装备区所有卡牌收回手牌（需手牌有足够空位）。右上角 📊 可随时查看上回合伤害记录，🏠 可返回主菜单。</p>' +
      '<h3>宝石 · 元素 · 棋类</h3>' +
      '<p>所有武器都有 1 格宝石槽。宝石会随机出现在商店里，和武器一样买走后就消失，必须刷新商店才会再次出现；宝石不能出售、不能合成、镶嵌后不能摘除，武器出售时宝石随之消失且不计价值。宝石按等级提供效果，元素宝石只会给相邻且带有同种元素的武器附加 8 点对应元素伤害（自身与无元素武器不获得）。</p>' +
      '<p>元素词条：寒冰（寒冰箭）、燃烧（火矢箭）、毒素（淬毒匕首）。元素伤害独立计入总分，目前不做额外控制效果；海克斯「元素亲和」会让带元素的武器每段 +2 伤害。</p>' +
      '<p>特殊地形：棋手「阵法师」或海克斯「酒馆高地」会让你的中间一排成为高地，站在该排的武器每段伤害 +2、火器每发 +1（单件火器最多 +20）。这是棋手 / 海克斯专属规则，不是通用地形。</p>' +
      '<p>手牌生效：账本、平安符、幸运币、磨刀布只有留在手牌中才生效，放到组牌栏无效，也不能放到场上。</p>' +
      '<p>养由基弓（1×3）射出装备栏中所有的箭；本局每有 10 支箭被它射出就升级一次：二级所有箭视为火矢箭（燃烧，每箭至少 15 伤害），三级所有箭视为寒冰箭（寒冰，每箭至少 20 伤害，相邻箭 +10）。</p>' +
      '<p>五级卡：超级骰子让骰子的最大点数 + 名称带「骰子」的卡牌数量；战旗让本回合总伤害翻倍后消失；弹鼓让所有火器备弹翻倍；手雷造成 100 点伤害；闪光弹眩晕对手一件武器；冰霜法杖每回合冰冻对手一件武器；狙击瞄准镜查看对手上一回合布阵。战旗 / 闪光弹 / 瞄准镜为消耗品，结算后消失。</p>' +
      '<p>棋类：兵棋 → 马棋 → 炮棋 → 车棋 → 帅棋。两张同名棋合成时获得下一枚棋子；马棋出售 +3 金币，炮棋出售恢复 10 血，车棋出售三选一海克斯，帅棋出售直接获胜。</p>' +
      '<h3>经济</h3>' +
      '<p>每个回合开始自动获得金币：第 1 回合 4 金币，之后每回合 +1，最多 10 金币。金币只能用于商店。</p>' +
      '<p>押注：需要先获得「押注许可」海克斯。之后每回合准备阶段可押 5 / 10 金币，本回合获胜双倍返还，平局全额退还，失败没收；每回合一次。</p>' +
      '<h3>棋手与许愿</h3>' +
      '<p>开局可选择一位棋手：猎人（开局弓 + 1 木箭）、铁匠（开局短剑，合成额外 +1 金币）、军火商（开局旧左轮 3×5）、赌徒（开局 2 骰子，骰子最小点数 +1）、商人（开局 +3 金币，每回合额外 +1 金币）、收藏家（开局随机 1 阶卡，商店 15% 概率出现已拥有的非棋类卡）、刺客（开局匕首，主动磨刀石）、阵法师（开局飞刀，中间一排为高地）、盾卫（开局木盾，主动圆盾）、炼金师（开局火油瓶，主动火油瓶 +2 金币）、镖师（开局飞刀，主动 2 把飞刀）、武僧（开局拳套，主动 2 个拳套）、学者（开局额外选 1 个海克斯，主动 4 金币）、老兵（无开局卡与许愿，最大生命 75，主动回 8 血 +2 金币）、吟游诗人（开局 2 张不同流派 1 阶卡，场上每多 1 个不同流派全体每段 +1 最多 +3）。老兵与吟游诗人是万金油棋手，没有流派许愿；选择界面的 🎲 可随机选择棋手。其余每位棋手对应一个流派，商店有 20% 概率出现该流派的卡牌。棋手主动技能每局一次，点击顶部计时器旁的棋手图标发动。</p>' +
      '<h3>商店</h3>' +
      '<p>商店等级 1~5，升级花费：1→2 为 5，2→3 为 7，3→4 为 8，4→5 为 10。每次刷新按商店等级的概率抽取各阶卡牌，高阶牌概率更低：</p>' +
      '<p class="rule-line">1级 1阶100%；2级 1阶75% / 2阶25%；3级 55% / 30% / 15%；4级 40% / 32% / 22% / 6%；5级 30% / 30% / 25% / 10% / 5%。</p>' +
      '<p>每回合首次刷新免费，之后第 2 次刷新 1 金币、第 3 次 2 金币，依此类推。点击商品左上角的 🔒 可以锁定，锁定后本回合刷新与下回合都不会被刷掉。商店初始 4 个栏位，2 级增加到 5 个，4 级增加到 6 个；升级商店不会自动刷新商品。商店升到 5 级时会触发一次特殊刷新，变成饰品商店；饰品不能被锁定，在饰品商店按「刷新」会消耗金币并直接回到普通商店，进入下一回合也会恢复普通商店。商店中会出现盲盒（3 阶，4 金）：购买后立即随机开出一张四级卡牌，盲盒本身消失。</p>' +
      '<p>商店升级费用只对当前待升级的档位每回合 -1，降到 0 时会自动升级；升级后新档位按自己的基础费用重新计算，不会继承上一档的折扣。第 5、10 回合开始时会举办拍卖会：展示 6 张 3 阶以上的随机卡牌，双方各自选择一张并暗中出价，出价更高者支付金币并获得所选卡牌；同价流拍。</p>' +
      '<h3>饰品</h3>' +
      '<p>饰品栏最多装备 3 个饰品，可在升到 5 级时出现的一次性饰品商店购买。饰品不能锁定，按刷新或进入下一回合后该商店恢复为普通商店。一次性饰品使用后消失，同一饰品本期只能获得一次。当前饰品：弹药库（弹匣备弹加成翻倍）、医疗箱（每回合恢复 3 血）、丹书铁卷（免疫一次致命伤害并获得 5 金币）、玉佩（购买时消耗当前全部金币，下回合获得双倍返还）、战鼓（每回合随机一件装备伤害翻倍）、玉玺（每回合 +2 金币）、利刃（胜利时装备区每有一件 4 阶及以上装备，额外造成 2 点伤害）。</p>' +
      '<h3>任务</h3>' +
      '<p>第 2、3、4 回合各解锁一个一阶任务，完成一阶任务后解锁一个二阶任务，奖励自动发放。</p>' +
      '<h3>海克斯</h3>' +
      '<p>第 3、第 6 回合各开启一次三选一，可刷新一次，效果本局永久生效。</p>' +
      '<div class="note">DEMO 说明：人机模式可直接离线游玩；联机模式需要先启动或部署 server.js。组牌栏商品价格（3 / 5 金币）为演示暂定值。伤害相同时视为平局，双方都不掉血。</div>' +
      '</div>' +
      closeButton(),
      { dismissible: true }
    );
  }

  function showCardInfo(source) {
    let cardId, golden, rot, gemId = null;
    if (typeof source === 'string') { cardId = source; golden = false; rot = 0; }
    else {
      cardId = source.cardId;
      golden = !!source.golden;
      rot = source.rot || 0;
      gemId = source.gemId || null;
    }
    const def = CARD_DB[cardId];
    if (!def) return;
    const w = rot ? def.h : def.w;
    const h = rot ? def.w : def.h;
    const rows = [];
    let boardPart = null;
    if (!def.isGem && typeof source === 'object' && source && state && state.board) {
      const onBoard = state.board.find(c => c.uid === source.uid);
      if (onBoard) {
        const pv = computeBoardScore(state.board, state.unlocked, boardPreviewOpts());
        const part = (pv.parts || []).find(p => p.uid === source.uid);
        if (part && isDamageCardDef(def)) boardPart = part;
      }
    }
    if (def.isGem) {
      rows.push(['等级', def.tier + ' 级']);
      rows.push(['售价', def.price + ' 金币']);
      rows.push(['镶嵌', '只能镶嵌在武器上']);
      rows.push(['出售', '不可出售']);
      rows.push(['合成', '不可合成']);
    } else {
      rows.push(['占格', w + ' × ' + h]);
      rows.push(['类型', cardTypeText(def)]);
      if (def.special === 'yangyouji' && typeof source === 'object' && source) {
        rows.push(['当前等级', 'Lv.' + yyjLevelOf(source) + '（本局已射 ' + (source.yyjFired || 0) + ' 支）']);
        rows.push(['升级进度', yyjLevelOf(source) >= 3
          ? '已满级（所有箭视为寒冰箭）'
          : '再射 ' + (10 - ((source.yyjFired || 0) % 10)) + ' 支']); 
      }
      const valueLabel = (!isDamageCardDef(def) || def.special === 'magazine' || def.special === 'shield')
        ? '效果' : '基础伤害';
      rows.push([valueLabel, damageValue(def, golden)]);
      if (boardPart) {
        let finalText;
        if (def.special === 'dice') {
          finalText = boardPart.min === boardPart.max
            ? String(boardPart.min) : boardPart.min + '~' + boardPart.max;
        } else if (def.special === 'arrow' && boardPart.dmg <= 0) {
          finalText = '0（未发射，需要弓/连弩）';
        } else {
          finalText = String(boardPart.dmg);
        }
        rows.push([def.special === 'dice' ? '场上预计伤害' : '场上最终总伤', finalText]);
      }
      rows.push(['金色升级', goldenUpgradeText(def)]);
      if (def.element) rows.push(['元素', ELEMENT_LABEL[def.element]]);
      if (isWeaponDef(def)) {
        const g = gemId ? CARD_DB[gemId] : null;
        rows.push(['宝石槽', g ? g.name : '空（可镶嵌 1 颗）']);
        if (g) rows.push(['宝石效果', g.stat || g.desc]);
      }
      rows.push(['可旋转', def.w !== def.h ? '是（点「旋转」）' : '否']);
      rows.push(['商店售价', def.noShop ? '不可购买' : def.price + ' 金币']);
      rows.push(['出售价格', (def.sellGold != null ? def.sellGold * (golden ? 2 : 1) : 1) + ' 金币']);
    }
    showModal(
      '<div class="card-detail">' +
      artHTML(def, 'cd-art') +
      '<div class="cd-main">' +
      '<h2>' + (golden ? '金·' : '') + def.name + '</h2>' +
      '<div class="cd-tags">' +
      (def.isGem ? '<span class="cd-tag">宝石</span>' :
        '<span class="cd-tag">占格 ' + w + '×' + h + '</span>') +
      '<span class="cd-tag">' + def.tier + ' 级</span>' +
      (def.melee ? '<span class="cd-tag melee">近战</span>' : '') +
      (def.element ? '<span class="cd-tag elem">' + ELEMENT_LABEL[def.element] + '</span>' : '') +
      (def.special === 'chess' ? '<span class="cd-tag">棋类</span>' : '') +
      (def.noShop ? '<span class="cd-tag">不可购买</span>' : '') +
      (def.w !== def.h && !def.isGem ? '<span class="cd-tag">可旋转</span>' : '') +
      (golden ? '<span class="cd-tag gold">金色</span>' : '') +
      (def.placeholder ? '<span class="cd-tag">占位卡</span>' : '') +
      '</div>' +
      '<div class="cd-desc">' + def.desc + (def.w !== def.h && !def.isGem ? ' 可旋转 90° 摆放。' : '') + '</div>' +
      '</div></div>' +
      '<div style="margin-top:12px">' +
      rows.map(r => '<div class="cd-row"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') +
      '</div>' +
      closeButton(),
      { dismissible: true }
    );
  }

  function showTrinketInfo(id) {
    const tr = TRINKET_DB[id];
    if (!tr) return;
    const rows = [
      ['类型', '饰品'],
      ['持续', (tr.once || tr.instant) ? '一次性' : '永久'],
      ['商店售价', tr.price + ' 金币']
    ];
    showModal(
      '<div class="card-detail trinket-detail">' +
      '<div class="art icon-art trinket-big"><span class="icon-core">' + tr.icon + '</span></div>' +
      '<div class="cd-main">' +
      '<h2>' + tr.name + '</h2>' +
      '<div class="cd-tags"><span class="cd-tag">饰品</span>' +
      '<span class="cd-tag">' + ((tr.once || tr.instant) ? '一次性' : '永久') + '</span>' +
      '<span class="cd-tag">🪙' + tr.price + '</span></div>' +
      '<div class="cd-desc">' + tr.desc + '</div>' +
      '</div></div>' +
      '<div style="margin-top:12px">' +
      rows.map(r => '<div class="cd-row"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') +
      '</div>' +
      closeButton(),
      { dismissible: true }
    );
  }

  function galleryCardHTML(id, dataAttr) {
    const def = CARD_DB[id];
    const dims = { w: def.w, h: def.h };
    const attr = dataAttr || ('data-gal-card="' + id + '"');
    const tags = (def.isGem ? '<i>宝石</i>' : '') +
      (def.melee ? '<i>近战</i>' : '') +
      (def.special === 'firearm' ? '<i>火器</i>' : '') +
      (def.special === 'magazine' ? '<i>配件</i>' : '') +
      (def.special === 'chess' ? '<i>棋类</i>' : '') +
      (def.element ? '<i>' + ELEMENT_LABEL[def.element] + '</i>' : '') +
      (def.noShop ? '<i>不可购买</i>' : '');
    return '<button class="gal-card t' + def.tier + '" ' + attr + '>' +
      artHTML(def, 'gal-art') +
      '<span class="gal-name">' + def.name + '</span>' +
      '<span class="gal-meta">' + (def.isGem ? '宝石 · ' : '占格 ' + dims.w + '×' + dims.h + ' · ') +
      def.tier + ' 阶</span>' +
      '<span class="gal-stat">' + statLine(def) + '</span>' +
      (tags ? '<span class="gal-tags">' + tags + '</span>' : '') +
      '</button>';
  }

  // ------------------------- 开发者模式 -------------------------
  let devAddGolden = false;
  let devDirectPlace = false;

  function devCells() {
    const s = new Set();
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) s.add(keyOf(r, c));
    return s;
  }

  function setDevUi(on) {
    if (els.devToolsBtn) els.devToolsBtn.classList.toggle('hidden', !on);
  }

  function startDevGame() {
    state = newState();
    state.mode = 'dev';
    state.devMode = true;
    applyHero(state);
    state.hexBetting = true;
    state.gold = 999;
    state.shopLevel = 5;
    state.levelDiscount = 0;
    state.unlocked = devCells();
    state.ai.hp = MAX_HP;
    state.ai.cards = [];
    state.ai.unlocked = baseCells();
    els.startScreen.classList.add('hidden');
    els.gameScreen.classList.remove('hidden');
    if (els.content) els.content.scrollTop = 0;
    setDevUi(true);
    startRound();
    toast('开发者模式：全卡牌开放 · 金币 999 · 商店 Lv.5 · 倒计时关闭');
  }

  function showDevPanel() {
    if (!state || !state.devMode) return;
    showModal(
      '<h2>🛠 开发者模式</h2>' +
      '<div class="modal-sub">单人沙盒：金币 999 · 商店 Lv.5 · 25 格全开 · 倒计时关闭 · 对手空场</div>' +
      '<div class="dev-grid">' +
      '<button class="btn btn-gold" data-dev-act="pool">🃏 全卡库</button>' +
      '<button class="btn btn-ghost" data-dev-act="gold">🪙 +50 金币</button>' +
      '<button class="btn btn-ghost" data-dev-act="shop">🏪 商店升满</button>' +
      '<button class="btn btn-ghost" data-dev-act="unlock">⬛ 解锁全格</button>' +
      '<button class="btn btn-ghost" data-dev-act="clearBoard">🧹 清空棋盘</button>' +
      '<button class="btn btn-ghost" data-dev-act="clearInv">🗑 清空手牌</button>' +
      '<button class="btn btn-ghost" data-dev-act="heal">❤️ 回满血</button>' +
      '<button class="btn btn-ghost" data-dev-act="dummy">👾 重置对手</button>' +
      '<button class="btn btn-ghost" data-dev-act="end">⏭ 立即结算</button>' +
      '<button class="btn btn-ghost" data-dev-act="exit">🚪 退出开发者</button>' +
      '</div>' +
      '<div class="dev-hint">提示：全卡库可以选择普通 / 金色，并把卡牌直接放上棋盘；宝石需要加入手牌后再镶嵌。</div>' +
      closeButton(),
      { dismissible: true }
    );
    els.modalBox.querySelectorAll('[data-dev-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-dev-act');
        if (act === 'pool') { closeModal(); showDevCardPool('all'); return; }
        if (act === 'gold') { state.gold += 50; }
        if (act === 'shop') { state.shopLevel = 5; state.levelDiscount = 0; rollShop(); }
        if (act === 'unlock') { state.unlocked = devCells(); }
        if (act === 'clearBoard') { state.board = []; state.selectedUid = null; }
        if (act === 'clearInv') { state.inv = []; state.selectedUid = null; }
        if (act === 'heal') { state.hp = state.maxHp || MAX_HP; state.ai.hp = MAX_HP; }
        if (act === 'dummy') { state.ai.cards = []; state.ai.hp = MAX_HP; }
        if (act === 'end') { closeModal(); endTurn(); return; }
        if (act === 'exit') { closeModal(); goMainMenu(); return; }
        closeModal();
        render();
        toast('已执行：' + btn.textContent.trim());
      });
    });
  }

  function devPoolCardHTML(id) {
    return galleryCardHTML(id, 'data-dev-add="' + id + '"');
  }

  function showDevCardPool(tierFilter) {
    if (!state || !state.devMode) return;
    const filter = tierFilter || 'all';
    const allIds = Object.keys(CARD_DB).sort(function (a, b) {
      return CARD_DB[a].tier - CARD_DB[b].tier || CARD_DB[a].name.localeCompare(CARD_DB[b].name, 'zh');
    });
    const tabs = ['all', 1, 2, 3, 4, 5].map(function (t) {
      const on = String(filter) === String(t) ? ' on' : '';
      return '<button class="gallery-tab' + on + '" data-dev-tier="' + t + '">' +
        (t === 'all' ? '全部' : t + ' 阶') + '</button>';
    }).join('');
    let body = '';
    if (filter === 'all') {
      for (let tier = 1; tier <= 5; tier++) {
        const group = allIds.filter(function (id) { return CARD_DB[id].tier === tier; });
        if (!group.length) continue;
        body += '<div class="gal-group"><div class="gal-group-title">' + tier + ' 阶卡牌</div>' +
          '<div class="gallery-grid">' + group.map(devPoolCardHTML).join('') + '</div></div>';
      }
    } else {
      const group = allIds.filter(function (id) { return CARD_DB[id].tier === Number(filter); });
      body = '<div class="gallery-grid">' + group.map(devPoolCardHTML).join('') + '</div>';
    }
    showModal(
      '<div class="gallery-title-row"><div><h2>🃏 全卡库</h2>' +
      '<div class="modal-sub">当前：' + (devAddGolden ? '金色' : '普通') + ' · ' +
      (devDirectPlace ? '直接上阵' : '加入手牌') + ' · 手牌 ' + state.inv.length + '/10</div></div>' +
      '<span class="gallery-count">共 ' + allIds.length + ' 张</span></div>' +
      '<div class="dev-mode-row">' +
      '<button class="btn btn-small ' + (devAddGolden ? 'btn-ghost' : 'btn-gold dev-active') + '" data-dev-mode="normal">普通</button>' +
      '<button class="btn btn-small ' + (devAddGolden ? 'btn-gold dev-active' : 'btn-ghost') + '" data-dev-mode="golden">金色</button>' +
      '<button class="btn btn-small ' + (!devDirectPlace ? 'btn-gold dev-active' : 'btn-ghost') + '" data-dev-place="0">加入手牌</button>' +
      '<button class="btn btn-small ' + (devDirectPlace ? 'btn-gold dev-active' : 'btn-ghost') + '" data-dev-place="1">直接上阵</button>' +
      '<button class="btn btn-small btn-ghost" data-dev-clearinv>清空手牌</button>' +
      '</div>' +
      '<div class="gallery-tabs">' + tabs + '</div>' +
      body + closeButton(),
      { dismissible: true }
    );
    els.modalBox.querySelectorAll('[data-dev-tier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showDevCardPool(btn.getAttribute('data-dev-tier'));
      });
    });
    els.modalBox.querySelectorAll('[data-dev-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        devAddGolden = btn.getAttribute('data-dev-mode') === 'golden';
        showDevCardPool(filter);
      });
    });
    els.modalBox.querySelectorAll('[data-dev-place]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        devDirectPlace = btn.getAttribute('data-dev-place') === '1';
        showDevCardPool(filter);
      });
    });
    els.modalBox.querySelector('[data-dev-clearinv]').addEventListener('click', function () {
      state.inv = [];
      state.selectedUid = null;
      render();
      showDevCardPool(filter);
      toast('已清空手牌');
    });
    els.modalBox.querySelectorAll('[data-dev-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        devAddCard(btn.getAttribute('data-dev-add'));
      });
    });
  }

  function devAddCard(id) {
    if (!state || !state.devMode || !CARD_DB[id]) return;
    const def = CARD_DB[id];
    const golden = devAddGolden && !def.isGem;
    if (devDirectPlace) {
      if (def.isGem) {
        toast('宝石不能直接上阵，请切换「加入手牌」后再镶嵌');
        return;
      }
      const card = placeRandom(state.board, state.unlocked, id, golden);
      if (!card) {
        toast('棋盘放不下这张卡，先清空棋盘或解锁更多格子');
        return;
      }
      render();
      toast('已上阵：' + (golden ? '金色' : '') + def.name);
      return;
    }
    if (state.inv.length >= INV_LIMIT) {
      toast('手牌已满（10 张），先清空手牌');
      return;
    }
    if (!addCardToInv(id, golden)) {
      toast('手牌已满');
      return;
    }
    render();
    toast('已加入手牌：' + (golden ? '金色' : '') + def.name);
  }

  function showGallery(tierFilter) {
    const filter = tierFilter || 'all';
    const allIds = Object.keys(CARD_DB).sort(function (a, b) {
      return CARD_DB[a].tier - CARD_DB[b].tier || CARD_DB[a].name.localeCompare(CARD_DB[b].name, 'zh');
    });
    const tabs = ['all', 1, 2, 3, 4, 5].map(function (t) {
      const on = String(filter) === String(t) ? ' on' : '';
      return '<button class="gallery-tab' + on + '" data-gal-tier="' + t + '">' +
        (t === 'all' ? '全部' : t + ' 阶') + '</button>';
    }).join('');

    let body = '';
    if (filter === 'all') {
      for (let tier = 1; tier <= 5; tier++) {
        const group = allIds.filter(function (id) { return CARD_DB[id].tier === tier; });
        if (!group.length) continue;
        body += '<div class="gal-group"><div class="gal-group-title">' + tier + ' 阶卡牌</div>' +
          '<div class="gallery-grid">' + group.map(galleryCardHTML).join('') + '</div></div>';
      }
    } else {
      const group = allIds.filter(function (id) { return CARD_DB[id].tier === Number(filter); });
      body = '<div class="gallery-grid">' + group.map(galleryCardHTML).join('') + '</div>';
    }

    showModal(
      '<div class="gallery-title-row"><div><h2>卡牌图鉴</h2>' +
      '<div class="modal-sub">共 ' + allIds.length + ' 张 · 点击卡牌查看详细效果</div></div>' +
      '<span class="gallery-count">1~5 阶</span></div>' +
      '<div class="gallery-tabs">' + tabs + '</div>' +
      body +
      closeButton(),
      { dismissible: true }
    );

    els.modalBox.querySelectorAll('[data-gal-tier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showGallery(btn.getAttribute('data-gal-tier'));
      });
    });
    els.modalBox.querySelectorAll('[data-gal-card]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showCardInfo(btn.getAttribute('data-gal-card'));
      });
    });
  }

  function elementChipsHTML(score) {
    if (!score || !score.elements) return '';
    let html = '';
    for (const el in score.elements) {
      if (score.elements[el] > 0) {
        html += '<span class="cs-elem e-' + el + '">' + ELEMENT_LABEL[el] + ' ' +
          Math.round(score.elements[el]) + '</span>';
      }
    }
    return html ? '<div class="cs-elems">' + html + '</div>' : '';
  }

  function combatBreakHTML(score) {
    const parts = ['近战 ' + score.melee, '箭矢 ' + score.arrows];
    if (score.firearms) parts.push('火器 ' + score.firearms);
    if (score.dice) parts.push('骰子 ' + score.dice);
    return '<div class="cs-break">' +
      '<div class="cs-line">' + parts.join(' · ') + '</div>' +
      elementChipsHTML(score) +
      '<div class="cs-line dim">护盾 ' + score.shields +
        (score.lossReduction ? ' · 败后减伤 ' + score.lossReduction : '') + '</div>' +
      '</div>';
  }

  function combatEffectsHTML(list, label) {
    if (!list || !list.length) return '';
    return '<div class="combat-fx"><span class="fx-label">' + (label || '对手失效') + '</span>' +
      list.map(function (x) {
        return '<span class="fx-chip ' + x.kind + '">' +
          (x.kind === 'flash' ? '💫 ' : '❄️ ') + x.name + '</span>';
      }).join('') + '</div>';
  }

  function scopeReportHTML(list, title) {
    const items = list || [];
    const chips = items.length
      ? items.map(function (x) {
        const name = typeof x === 'string'
          ? x
          : (x.name || (x.cardId && CARD_DB[x.cardId] ? CARD_DB[x.cardId].name : '未知卡牌'));
        const golden = x && x.golden;
        return '<span class="scope-chip' + (golden ? ' golden' : '') + '">' +
          (golden ? '金·' : '') + name + '</span>';
      }).join('')
      : '<span class="scope-empty">没有拿到对手布阵情报</span>';
    return '<div class="combat-scope"><div class="cscope-title">🔎 狙击瞄准镜 · ' +
      (title || '对手上一回合布阵') + '</div><div class="cscope-list">' + chips + '</div></div>';
  }

  // 记录本回合伤害，供「上回合伤害」按钮随时查看
  function snapshotRoundRecord(p, a, result) {
    return {
      round: state.round,
      myScore: p.score,
      myScoreMin: p.scoreMin != null ? p.scoreMin : p.score,
      myScoreMax: p.scoreMax != null ? p.scoreMax : p.score,
      oppScore: a && a.score != null ? a.score : 0,
      melee: p.melee || 0,
      arrows: p.arrows || 0,
      firearms: p.firearms || 0,
      dice: p.dice || 0,
      shields: p.shields || 0,
      result: result.type,
      damageDealt: result.type === 'win' ? result.dmg : 0,
      damageTaken: result.type === 'lose' ? result.dmg : 0,
      base: result.base || 0,
      parts: (p.parts || [])
        .filter(x => x.dmg > 0 || x.min != null)
        .map(x => ({ name: x.name, dmg: x.dmg, min: x.min, max: x.max }))
    };
  }

  function showLastDamageRecord() {
    if (!state || !state.lastRoundRecord) {
      toast('还没有上回合伤害记录');
      return;
    }
    const r = state.lastRoundRecord;
    const scoreText = r.myScoreMin !== r.myScoreMax
      ? r.myScoreMin + '~' + r.myScoreMax : String(r.myScore);
    const resultText = r.result === 'win' ? '✅ 胜利' : (r.result === 'lose' ? '❌ 失败' : '⚔️ 平局');
    const typeRows = [
      ['近战', r.melee],
      ['箭矢', r.arrows],
      ['火器', r.firearms],
      ['骰子', r.dice + '（预计）'],
      ['护盾', r.shields]
    ];
    const partRows = r.parts.map(function (x) {
      const dmgText = x.min != null && x.max != null
        ? (x.min === x.max ? String(x.min) : x.min + '~' + x.max)
        : String(x.dmg);
      return '<div class="cd-row"><span>' + x.name + '</span><b>' + dmgText + '</b></div>';
    }).join('');
    showModal(
      '<h2>第 ' + r.round + ' 回合 · 伤害记录</h2>' +
      '<div class="modal-sub">' + resultText + ' · 你的得分 ' + scoreText + ' / 对手 ' + r.oppScore + '</div>' +
      '<div style="margin-top:10px">' +
      typeRows.map(function (x) {
        return '<div class="cd-row"><span>' + x[0] + '</span><b>' + x[1] + '</b></div>';
      }).join('') +
      '</div>' +
      '<div class="modal-sub" style="margin-top:10px">卡牌伤害明细</div>' +
      (partRows || '<div class="cd-row"><span>没有造成伤害的卡牌</span><b>0</b></div>') +
      '<div class="modal-sub" style="margin-top:10px">造成血量伤害 ' + r.damageDealt +
      ' · 损失血量 ' + r.damageTaken + '</div>' +
      closeButton(),
      { dismissible: true }
    );
  }

  function showCombatModal(p, a, result, after) {
    let resultHTML = '';
    if (result.type === 'win') {
      resultHTML = '<div class="combat-result win"><span class="cr-icon">🏆</span>你获胜！对手损失 <b>' + result.dmg + '</b> 点血量' +
        (result.blocked ? '<br>对手护盾抵消 ' + result.blocked + ' 点' : '') +
        (result.bladeExtra ? '<br>利刃追加 ' + result.bladeExtra + ' 点伤害' : '') +
        (result.bonusGold ? '<br>连胜赏金：+' + result.bonusGold + ' 金币' : '') +
        '</div>';
    } else if (result.type === 'lose') {
      resultHTML = '<div class="combat-result lose"><span class="cr-icon">💥</span>你落败，损失 <b>' + result.dmg + '</b> 点血量' +
        (result.blocked ? '<br>减伤抵消 ' + result.blocked + ' 点' : '') +
        (result.negated ? '<br>护身符抵消了本次伤害' : '') +
        (result.certSaved ? '<br>丹书铁卷：免疫致命伤害，+5 金币' : '') +
        (result.loseGold ? '<br>败者补贴：+' + result.loseGold + ' 金币' : '') +
        '</div>';
    } else {
      resultHTML = '<div class="combat-result tie"><span class="cr-icon">⚔️</span>' +
        (result.safe ? '免战牌生效：本次至少平局，不掉血' : '双方得分相同 · 平局，不掉血') +
        '</div>';
    }

    const maxScore = Math.max(1, p.score, a.score);
    const pw = Math.max(4, Math.round((p.score / maxScore) * 100));
    const aw = Math.max(4, Math.round((a.score / maxScore) * 100));
    const youCls = result.type === 'win' ? 'win' : (result.type === 'lose' ? 'lose' : 'tie');
    const foeCls = result.type === 'lose' ? 'win' : (result.type === 'win' ? 'lose' : 'tie');
    const yyj = yyjStateOf(state.board);
    const yyjHTML = yyj.level
      ? '<div class="cs-yyj">养由基弓 Lv.' + yyj.level + ' · 本局已射 ' + yyj.fired + ' 支</div>'
      : '';

    showModal(
      '<div class="combat-stage">' +
      '<div class="combat-head"><span class="combat-round">第 <b>' + state.round + '</b> 回合</span>' +
      '<span class="combat-mode">战斗结算</span></div>' +
      '<div class="combat-arena">' +
      '<div class="combat-side you ' + youCls + '">' +
      '<div class="cs-avatar"><img src="assets/anime_hero.jpg" alt="" ' +
      'onerror="this.style.display=\'none\'"></div>' +
      '<div class="cs-name">你</div>' +
      '<div class="cs-score">' + p.score + '</div>' +
      '<div class="cs-bar"><i style="width:' + pw + '%"></i></div>' +
      combatBreakHTML(p) + yyjHTML +
      '</div>' +
      '<div class="vs">VS</div>' +
      '<div class="combat-side foe ' + foeCls + '">' +
      '<div class="cs-avatar"><img src="assets/anime_rival.jpg" alt="" ' +
      'onerror="this.style.display=\'none\'"></div>' +
      '<div class="cs-name">' + (state.mode === 'online' ? '对手' : '暗影酒客') + '</div>' +
      '<div class="cs-score">' + a.score + '</div>' +
      '<div class="cs-bar"><i style="width:' + aw + '%"></i></div>' +
      combatBreakHTML(a) +
      '</div>' +
      '</div>' +
      combatEffectsHTML(result.oppEffects) +
      (p.banner ? '<div class="combat-fx"><span class="fx-chip banner">🚩 战旗 · 本回合总伤害 ×2</span></div>' : '') +
      (result.scope ? scopeReportHTML(result.scope, '对手本回合布阵') : '') +
      resultHTML +
      '<button class="btn btn-primary big-btn" data-continue style="margin-top:12px">继续</button>' +
      '</div>',
      { dismissible: false }
    );
    els.modalBox.querySelector('[data-continue]').addEventListener('click', function () {
      closeModal();
      after();
    });
  }

  function showGameOver(win) {
    const activeTasks = state.tasks.filter(t => t.completed).length;
    showModal(
      '<div class="gameover-title ' + (win ? 'win' : 'lose') + '">' + (win ? '胜利' : '败北') + '</div>' +
      '<div class="gameover-sub">' + (win ? '你击倒了暗影酒客' : '你的血量归零了') + '</div>' +
      '<div class="stats-list">' +
      '<div class="stat-cell"><b>' + state.round + '</b><span>存活回合</span></div>' +
      '<div class="stat-cell"><b>' + state.hp + '</b><span>剩余血量</span></div>' +
      '<div class="stat-cell"><b>' + activeTasks + '</b><span>完成任务</span></div>' +
      '<div class="stat-cell"><b>' + state.bestDamage + '</b><span>单回合最高伤害</span></div>' +
      '</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-primary" data-restart>再来一局</button>' +
      '<button class="btn btn-ghost" data-home>返回标题</button>' +
      '</div>',
      { dismissible: false }
    );
    els.modalBox.querySelector('[data-restart]').addEventListener('click', function () {
      closeModal();
      state = newState();
      applyHero(state);
      startRound();
    });
    els.modalBox.querySelector('[data-home]').addEventListener('click', function () {
      closeModal();
      state = null;
      els.gameScreen.classList.add('hidden');
      els.startScreen.classList.remove('hidden');
    });
  }

  // ------------------------- Toast -------------------------
  function toast(msg) {
    if (!els.toastLayer) return;
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    els.toastLayer.appendChild(div);
    while (els.toastLayer.children.length > 2) {
      els.toastLayer.removeChild(els.toastLayer.firstChild);
    }
    setTimeout(function () {
      div.classList.add('out');
      setTimeout(function () { if (div.parentNode) div.parentNode.removeChild(div); }, 320);
    }, 2000);
  }

  // ------------------------- 启动与事件 -------------------------
  function renderHeroPick() {
    const wrap = $('#heroPick');
    if (!wrap) return;
    const chips = Object.keys(HERO_DB).map(function (id) {
      const h = HERO_DB[id];
      return '<button class="hero-chip' + (id === selectedHeroId ? ' sel' : '') +
        '" data-hero="' + id + '" title="' + escapeAttr(h.name + '：' + h.desc) + '">' +
        h.icon + '<b>' + h.name + '</b></button>';
    });
    chips.push('<button class="hero-chip hero-random" data-random="1" title="随机选择一位棋手">🎲<b>随机</b></button>');
    wrap.innerHTML = chips.join('');
  }

  // 棋手主动技能：每局一次，准备阶段可用
  function useHeroActive() {
    if (!state || state.phase !== 'prep') return;
    if (!state.heroId || state.heroActiveUsed) return;
    const hero = HERO_DB[state.heroId];
    if (!hero || typeof hero.active !== 'function') return;
    const ok = hero.active(state);
    if (ok === false) { toast('主动技能无法发动'); return; }
    state.heroActiveUsed = true;
    toast('棋手主动 · ' + hero.name + '：已发动');
    render();
  }

  // 局内查看棋手技能详情
  function showHeroInfo() {
    if (!state || !state.heroId) return;
    const hero = HERO_DB[state.heroId];
    if (!hero) return;
    const activeText = state.heroActiveUsed
      ? '本局已使用'
      : (state.phase === 'prep' ? '可在准备阶段点击顶部 ✨ 发动' : '仅准备阶段可发动');
    const tagLabel = hero.tag === 'owned' ? '无流派许愿' : hero.tag;
    showModal(
      '<h2>' + hero.icon + ' ' + hero.name + '</h2>' +
      '<div class="modal-sub">棋手流派 · ' + tagLabel + '</div>' +
      '<div class="hero-info-skill">' + hero.skill + '</div>' +
      '<div class="hero-info-desc">' + hero.desc + '</div>' +
      '<div class="hero-info-active">主动技能：' + activeText + '</div>' +
      closeButton(),
      { dismissible: true }
    );
  }

  // 把当前选择的棋手应用到一局新游戏
  function applyHero(s) {
    const hero = HERO_DB[selectedHeroId];
    if (!hero) return;
    s.heroId = selectedHeroId;
    s.wishTag = hero.tag === 'owned' ? null : hero.tag;
    if (hero.maxHp) {
      s.maxHp = hero.maxHp;
      s.hp = hero.maxHp;
    }
    if (typeof hero.start === 'function') hero.start(s);
  }

  function startGame(mode) {
    state = newState();
    state.mode = mode || 'ai';
    // 应用开局棋手：设置流派许愿与开局卡牌
    applyHero(state);
    els.startScreen.classList.add('hidden');
    els.gameScreen.classList.remove('hidden');
    els.content && (els.content.scrollTop = 0);
    setDevUi(false);
    startRound();
  }

  // ------------------------- 联机 -------------------------
  let onlineWs = null;
  let onlineScopePending = false;
  const online = { connected: false, code: null, url: '' };

  function defaultOnlineUrl() {
    let saved = '';
    try { saved = localStorage.getItem('tavern_ws_url') || ''; } catch (e) {}
    if (saved) return saved;
    if (/CardTavernApp/.test(navigator.userAgent)) return ONLINE_DEFAULT_WS;
    if (location.hostname === 'appassets.androidplatform.net') return ONLINE_DEFAULT_WS;
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
      const host = location.hostname;
      const isLocal = host === 'localhost' || host === '127.0.0.1' ||
        /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
      if (isLocal && location.port !== '3000') return proto + host + ':3000/ws';
      return proto + location.host + '/ws';
    }
    if (location.protocol === 'file:') return ONLINE_DEFAULT_WS;
    return 'ws://127.0.0.1:3000/ws';
  }

  function escapeAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function onlineStatus(text, isErr) {
    const el = document.querySelector('#onlineStatus');
    if (el) {
      el.textContent = text;
      el.classList.toggle('err', !!isErr);
    }
  }

  function showOnlineLobby() {
    showModal(
      '<h2>联机对战</h2>' +
      '<div class="modal-sub">房间号 1V1 · 服务端回合结算</div>' +
      '<div class="online-form">' +
      '<label class="online-label">服务器地址</label>' +
      '<input class="online-input" id="onlineUrl" value="' + escapeAttr(defaultOnlineUrl()) +
      '" placeholder="ws://127.0.0.1:3000/ws 或 wss://你的域名/ws">' +
      '<button class="btn btn-primary" id="createRoomBtn">创建房间</button>' +
      '<label class="online-label">或者输入 4 位房间号</label>' +
      '<div class="online-actions">' +
      '<input class="online-input" id="joinCode" maxlength="4" inputmode="numeric" placeholder="房间号">' +
      '<button class="btn btn-online" id="joinRoomBtn">加入房间</button>' +
      '</div>' +
      '<div class="online-status" id="onlineStatus">未连接</div>' +
      '<div class="online-note">先创建房间，把房间号发给对手；对手加入后双方同时开始第 1 回合。</div>' +
      '<button class="btn btn-ghost" id="onlineCancelBtn">取消</button>' +
      '</div>',
      { dismissible: false }
    );
    const urlInput = $('#onlineUrl');
    const joinCode = $('#joinCode');
    $('#createRoomBtn').addEventListener('click', function () {
      startOnlineConnect(urlInput.value.trim(), 'create');
    });
    $('#joinRoomBtn').addEventListener('click', function () {
      const code = joinCode.value.trim();
      if (!/^\d{4}$/.test(code)) { onlineStatus('请输入 4 位房间号', true); return; }
      startOnlineConnect(urlInput.value.trim(), 'join', code);
    });
    joinCode.addEventListener('input', function () {
      joinCode.value = joinCode.value.replace(/\D/g, '').slice(0, 4);
    });
    $('#onlineCancelBtn').addEventListener('click', function () { closeOnline(); closeModal(); });
  }

  function startOnlineConnect(url, action, code) {
    if (!url) { onlineStatus('请填写服务器地址', true); return; }
    try { localStorage.setItem('tavern_ws_url', url); } catch (e) {}
    closeOnline();
    let socket;
    try { socket = new WebSocket(url); } catch (e) {
      onlineStatus('服务器地址无效', true);
      return;
    }
    onlineWs = socket;
    online.url = url;
    onlineStatus('连接中...');
    socket.onopen = function () {
      online.connected = true;
      onlineStatus('已连接，正在进入房间...');
      const myMaxHp = (HERO_DB[selectedHeroId] && HERO_DB[selectedHeroId].maxHp) || MAX_HP;
      if (action === 'create') socket.send(JSON.stringify({ type: 'create', maxHp: myMaxHp }));
      else socket.send(JSON.stringify({ type: 'join', code: code, maxHp: myMaxHp }));
    };
    socket.onmessage = function (ev) {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      handleOnlineMessage(msg);
    };
    socket.onerror = function () {
      onlineStatus('连接失败，请检查地址和服务器状态', true);
    };
    socket.onclose = function () {
      online.connected = false;
      if (socket.__intentional) return;
      if (state && state.mode === 'online' && state.round > 0) {
        showOnlineDisconnect();
      } else {
        onlineStatus('连接已断开', true);
      }
    };
  }

  function closeOnline() {
    if (onlineWs) {
      onlineWs.__intentional = true;
      try { onlineWs.close(); } catch (e) {}
      onlineWs = null;
    }
    online.connected = false;
    online.code = null;
  }

  function sendOnline(obj) {
    if (!onlineWs || onlineWs.readyState !== 1) return false;
    onlineWs.send(JSON.stringify(obj));
    return true;
  }

  function handleOnlineMessage(msg) {
    if (msg.type === 'created') {
      online.code = msg.code;
      showOnlineWaiting(msg.code);
    } else if (msg.type === 'start') {
      startOnlineGame(msg);
    } else if (msg.type === 'waiting') {
      onlineStatus('已提交，等待对手...');
    } else if (msg.type === 'unsubmitted') {
      // 取消准备成功：回到准备阶段，可继续调整组牌栏
      closeModal();
      if (state) {
        state.phase = 'prep';
        state.selectedUid = null;
      }
      onlineScopePending = false;
      render();
      toast('已取消准备');
    } else if (msg.type === 'opponentUnready') {
      toast('对手取消了准备');
    } else if (msg.type === 'roundResult') {
      applyOnlineResult(msg);
    } else if (msg.type === 'auctionUpdate') {
      if (state && state.auction && state.auction.online) applyAuctionUpdate(msg);
      else if (state) state.pendingAuctionUpdate = msg;
    } else if (msg.type === 'auctionResult') {
      if (state && state.auction && (msg.round == null || msg.round === state.round)) finishAuction(msg);
      else if (state) state.pendingAuctionResult = msg;
    } else if (msg.type === 'kingWin') {
      showKingWinResult(msg);
    } else if (msg.type === 'opponentLeft') {
      showOnlineOpponentLeft();
    } else if (msg.type === 'error') {
      const text = msg.message || '联机错误';
      if (document.querySelector('#onlineStatus')) onlineStatus(text, true);
      else toast(text);
    }
  }

  function showOnlineWaiting(code) {
    online.code = code;
    showModal(
      '<h2>房间已创建</h2>' +
      '<div class="modal-sub">把房间号发给对手，等待加入</div>' +
      '<div class="room-code">' + code + '</div>' +
      '<div class="online-status">等待对手加入...</div>' +
      '<button class="btn btn-ghost" id="onlineCancelBtn2">取消房间</button>',
      { dismissible: false }
    );
    const cancel = $('#onlineCancelBtn2');
    if (cancel) cancel.addEventListener('click', function () { closeOnline(); closeModal(); });
  }

  function startOnlineGame(msg) {
    closeModal();
    state = newState();
    state.mode = 'online';
    state.code = msg.code;
    state.you = msg.you;
    // 联机同样应用开局棋手
    applyHero(state);
    state.hp = msg.hp || state.maxHp || MAX_HP;
    state.oppHp = msg.oppHp || state.hp;
    state.round = 0;
    onlineScopePending = false;
    els.startScreen.classList.add('hidden');
    els.gameScreen.classList.remove('hidden');
    els.content && (els.content.scrollTop = 0);
    startRound();
    toast('房间 ' + msg.code + ' · 对局开始');
  }

  function syncOnlineHp() {
    if (state && state.mode === 'online') sendOnline({ type: 'syncHp', hp: state.hp });
  }

  function submitOnlineTurn() {
    if (!online.connected) { toast('联机已断开，无法提交'); return; }
    const drumUid = hasTrinket('war_drum') ? (pickDrumTarget(state.board) || {}).uid : null;
    state.drumUid = drumUid != null ? drumUid : null;
    const p = computeBoardScore(state.board, state.unlocked, {
      hexMelee: state.hexMelee,
      trinkets: state.trinkets,
      doubleUid: state.drumUid,
      doubleDmg: state.hexDoubleDmg,
      hexDiceMin: state.hexDiceMin, hexArrow: state.hexArrow,
      hexDaggerHits: state.hexDaggerHits, hexLowTier: state.hexLowTier,
      hexElement: state.hexElement,
      terrainHigh: state.hexTerrain,
      handDiceMin: handDiceMin(), handMelee: handMeleeBonus(), handLoss: handLossReduction(),
      gold: state.gold, heroId: state.heroId, heroDiceDouble: state.heroDiceDouble,
      hp: state.hp, oppHp: state.oppHp || MAX_HP
    });
    const hasScope = state.board.some(c => CARD_DB[c.cardId].special === 'scope');
    const stun = state.board.filter(c => CARD_DB[c.cardId].special === 'flashbang').length;
    const freeze = state.board.filter(c => CARD_DB[c.cardId].special === 'frost').length;
    // 饰品：利刃获胜额外伤害
    const bonus = hasTrinket('blade')
      ? state.board.filter(c => CARD_DB[c.cardId].tier >= 4).length * 2
      : 0;
    const board = state.board.map(c => ({
      cardId: c.cardId, golden: !!c.golden, x: c.x, y: c.y, rot: c.rot || 0
    }));
    if (!sendOnline({
      type: 'submit',
      round: state.round,
      score: p.score,
      shields: p.shields,
      lossReduction: p.lossReduction,
      safe: !!state.hexNextSafe,
      negate: !!state.hexNegate,
      stun: stun,
      freeze: freeze,
      parts: p.parts,
      board: board,
      trinkets: state.trinkets.slice(),
      bonus: bonus,
      lethalShield: hasTrinket('iron_scroll')
    })) {
      toast('提交失败，连接已断开');
      return;
    }
    if (hasScope) onlineScopePending = true;
    state.pendingRoundParts = p;
    state.phase = 'waiting';
    state.selectedUid = null;
    showModal(
      '<div class="online-wait-icon">⏳</div>' +
      '<h2>等待对手</h2>' +
      '<div class="modal-sub">第 ' + state.round + ' 回合 · 你已准备</div>' +
      '<div class="online-status">对手完成准备后自动结算</div>' +
      '<button class="btn btn-ghost" id="cancelReadyBtn">取消准备</button>',
      { dismissible: false }
    );
    const cancelReady = $('#cancelReadyBtn');
    if (cancelReady) cancelReady.addEventListener('click', function () {
      if (!online.connected) { toast('联机已断开'); return; }
      sendOnline({ type: 'unsubmit', round: state.round });
      cancelReady.disabled = true;
      cancelReady.textContent = '正在取消...';
    });
  }

  function applyOnlineResult(msg) {
    closeModal();
    // 战旗 / 闪光弹 / 瞄准镜在回合结算后才消耗，取消准备不会误消耗
    consumeRoundCards();
    state.round = msg.round;
    const preRound = state.pendingRoundParts;
    if (preRound) {
      state.lastRoundRecord = snapshotRoundRecord(preRound, { score: msg.oppScore }, {
        type: msg.outcome,
        dmg: msg.outcome === 'win' ? msg.damageDealt : (msg.outcome === 'lose' ? msg.damageTaken : 0),
        base: 0
      });
      state.pendingRoundParts = null;
    }
    state.hp = msg.yourHp;
    state.oppHp = msg.oppHp;
    state.phase = 'prep';
    state.lastOppBoard = Array.isArray(msg.oppBoard) ? msg.oppBoard : [];
    if (msg.auction) state.pendingAuction = msg.auction;
    if (state.hexNextSafe) state.hexNextSafe = false;
    if (msg.negatedByYou) state.hexNegate = false;
    let extraText = '';
    if (msg.outcome === 'win') {
      state.streak += 1;
      if (state.hexWinGold) {
        const bonus = Math.min(8, Math.pow(2, state.streak - 1));
        state.gold += bonus;
        extraText = '<br>连胜赏金：+' + bonus + ' 金币';
      }
    } else {
      state.streak = 0;
      if (msg.outcome === 'lose' && state.hexLoseGold) {
        state.gold += 2;
        extraText = '<br>败者补贴：+2 金币';
      }
    }
    if (msg.outcome === 'win') applyGemOutcome(true);
    else if (msg.outcome === 'lose') applyGemOutcome(false);
    const betNote = settleBet(msg.outcome);
    if (betNote) extraText += '<br>' + betNote;
    if (msg.certSaved) {
      state.gold += 5;
      removeTrinket('iron_scroll');
    }
    const pv = computeBoardScore(state.board, state.unlocked, {
      hexMelee: state.hexMelee, preview: true, doubleDmg: state.hexDoubleDmg,
      trinkets: state.trinkets,
      hexDiceMin: state.hexDiceMin, hexArrow: state.hexArrow,
      hexDaggerHits: state.hexDaggerHits, hexLowTier: state.hexLowTier,
      hexElement: state.hexElement,
      terrainHigh: state.hexTerrain,
      handDiceMin: handDiceMin(), handMelee: handMeleeBonus(), handLoss: handLossReduction(),
      gold: state.gold, heroId: state.heroId, heroDiceDouble: state.heroDiceDouble,
      hp: state.hp, oppHp: state.oppHp || MAX_HP
    });
    advanceYangyouji(pv.arrowCount);
    render();
    const won = msg.outcome === 'win';
    const lost = msg.outcome === 'lose';
    let resultText;
    if (won) {
      resultText = '你获胜！对手损失 <b>' + msg.damageDealt + '</b> 点血量';
    } else if (lost) {
      resultText = '你落败，损失 <b>' + msg.damageTaken + '</b> 点血量' +
        (msg.negatedByYou ? '<br>护身符抵消了本次伤害' : '') +
        (msg.certSaved ? '<br>丹书铁卷：免疫致命伤害，+5 金币' : '');
    } else {
      resultText = msg.safeUsed ? '免战牌生效：本次至少平局，不掉血' : '双方得分相同 · 平局，不掉血';
    }
    const maxScore = Math.max(1, msg.yourScore, msg.oppScore);
    const pw = Math.max(4, Math.round((msg.yourScore / maxScore) * 100));
    const aw = Math.max(4, Math.round((msg.oppScore / maxScore) * 100));
    let scopeHTML = '';
    if (onlineScopePending) {
      scopeHTML = scopeReportHTML(state.lastOppBoard, '对手上一回合布阵');
      onlineScopePending = false;
    }
    const fxHTML = combatEffectsHTML(msg.disabled, '你的失效武器');
    showModal(
      '<div class="combat-stage">' +
      '<div class="combat-head"><span class="combat-round">第 <b>' + msg.round + '</b> 回合</span>' +
      '<span class="combat-mode">联机结算</span></div>' +
      '<div class="combat-arena">' +
      '<div class="combat-side you ' + (won ? 'win' : (lost ? 'lose' : 'tie')) + '">' +
      '<div class="cs-avatar"><img src="assets/anime_hero.jpg" alt="" ' +
      'onerror="this.style.display=\'none\'"></div>' +
      '<div class="cs-name">你</div><div class="cs-score">' + msg.yourScore + '</div>' +
      '<div class="cs-bar"><i style="width:' + pw + '%"></i></div>' +
      '<div class="cs-break"><div class="cs-line dim">剩余血量 ' + msg.yourHp + '</div></div></div>' +
      '<div class="vs">VS</div>' +
      '<div class="combat-side foe ' + (lost ? 'win' : (won ? 'lose' : 'tie')) + '">' +
      '<div class="cs-avatar"><img src="assets/anime_rival.jpg" alt="" ' +
      'onerror="this.style.display=\'none\'"></div>' +
      '<div class="cs-name">对手</div><div class="cs-score">' + msg.oppScore + '</div>' +
      '<div class="cs-bar"><i style="width:' + aw + '%"></i></div>' +
      '<div class="cs-break"><div class="cs-line dim">剩余血量 ' + msg.oppHp + '</div></div></div>' +
      '</div>' +
      fxHTML + scopeHTML +
      '<div class="combat-result ' + (won ? 'win' : (lost ? 'lose' : 'tie')) + '">' +
      resultText + extraText + '</div>' +
      '<button class="btn btn-primary big-btn" data-online-continue style="margin-top:12px">' +
      (msg.gameOver ? '查看结果' : '继续') + '</button>' +
      '</div>',
      { dismissible: false }
    );
    els.modalBox.querySelector('[data-online-continue]').addEventListener('click', function () {
      closeModal();
      if (msg.gameOver) showOnlineGameOver(msg);
      else startRound();
    });
  }

  function showOnlineGameOver(msg) {
    const win = msg.winner === 'you';
    const draw = msg.winner === 'draw';
    showModal(
      '<div class="gameover-title ' + (win ? 'win' : (draw ? 'tie' : 'lose')) + '">' +
      (win ? '胜利' : (draw ? '平局' : '败北')) + '</div>' +
      '<div class="gameover-sub">' +
      (win ? '你击败了联机对手' : (draw ? '双方血量同时归零' : '你的血量归零了')) + '</div>' +
      '<div class="stats-list">' +
      '<div class="stat-cell"><b>' + msg.round + '</b><span>存活回合</span></div>' +
      '<div class="stat-cell"><b>' + msg.yourHp + '</b><span>你的血量</span></div>' +
      '<div class="stat-cell"><b>' + msg.oppScore + '</b><span>对手得分</span></div>' +
      '</div>' +
      '<button class="btn btn-primary big-btn" data-online-exit>返回首页</button>',
      { dismissible: false }
    );
    els.modalBox.querySelector('[data-online-exit]').addEventListener('click', function () {
      closeOnline();
      closeModal();
      location.reload();
    });
  }

  function showKingWinResult(msg) {
    const win = msg.winner === 'you';
    closeModal();
    showModal(
      '<div class="gameover-title ' + (win ? 'win' : 'lose') + '">' + (win ? '帅棋胜利' : '败北') + '</div>' +
      '<div class="gameover-sub">' + (win ? '帅棋生效，你直接获得本局胜利' : '对手出售帅棋，直接终结了本局') + '</div>' +
      '<div class="stats-list"><div class="stat-cell"><b>' + (msg.round || state.round) + '</b><span>存活回合</span></div></div>' +
      '<button class="btn btn-primary big-btn" data-online-exit>返回首页</button>',
      { dismissible: false }
    );
    const btn = els.modalBox.querySelector('[data-online-exit]');
    if (btn) btn.addEventListener('click', function () {
      closeOnline();
      closeModal();
      location.reload();
    });
  }

  function showOnlineDisconnect() {
    showModal(
      '<h2>连接已断开</h2>' +
      '<div class="modal-sub">与服务器的连接中断，本局联机结束</div>' +
      '<button class="btn btn-primary big-btn" data-online-exit>返回首页</button>',
      { dismissible: false }
    );
    const btn = els.modalBox.querySelector('[data-online-exit]');
    if (btn) btn.addEventListener('click', function () { closeOnline(); closeModal(); location.reload(); });
  }

  function showOnlineOpponentLeft() {
    closeOnline();
    showModal(
      '<h2>对手已离开</h2>' +
      '<div class="modal-sub">房间已结束</div>' +
      '<button class="btn btn-primary big-btn" data-online-exit>返回首页</button>',
      { dismissible: false }
    );
    els.modalBox.querySelector('[data-online-exit]').addEventListener('click', function () {
      closeModal();
      location.reload();
    });
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      if (Date.now() < suppressClickUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
    document.addEventListener('pointermove', onDragMove, { passive: false });
    document.addEventListener('pointerup', onDragEnd);
    document.addEventListener('pointercancel', onDragEnd);

    $('#startBtn').addEventListener('click', function () { startGame('ai'); });
    $('#onlineBtn').addEventListener('click', showOnlineLobby);
    const heroPickEl = $('#heroPick');
    if (heroPickEl) {
      heroPickEl.addEventListener('click', function (e) {
        if (e.target.closest('[data-random]')) {
          const ids = Object.keys(HERO_DB);
          const pool = ids.filter(function (id) { return id !== selectedHeroId; });
          selectedHeroId = pick(pool.length ? pool : ids);
          renderHeroPick();
          toast('随机棋手：' + HERO_DB[selectedHeroId].name);
          return;
        }
        const btn = e.target.closest('[data-hero]');
        if (!btn) return;
        selectedHeroId = btn.getAttribute('data-hero');
        renderHeroPick();
      });
    }
    if (els.heroActiveBtn) els.heroActiveBtn.addEventListener('click', useHeroActive);
    if (els.nextIncomeBtn) els.nextIncomeBtn.addEventListener('click', showNextIncome);
    if (els.heroInfoBtn) els.heroInfoBtn.addEventListener('click', showHeroInfo);
    if (els.heroSkillLine) els.heroSkillLine.addEventListener('click', showHeroInfo);
    $('#startRulesBtn').addEventListener('click', showRules);
    $('#rulesBtn').addEventListener('click', showRules);
    $('#startGalleryBtn').addEventListener('click', function () { showGallery('all'); });
    $('#galleryBtn').addEventListener('click', function () { showGallery('all'); });
    $('#startDevBtn').addEventListener('click', startDevGame);
    if (els.devToolsBtn) els.devToolsBtn.addEventListener('click', showDevPanel);
    if (els.lastDamageBtn) els.lastDamageBtn.addEventListener('click', showLastDamageRecord);
    els.tasksBtn.addEventListener('click', function () { if (state) showTasks(); });
    els.hexesBtn.addEventListener('click', function () { if (state) showHexes(); });

    els.endTurnBtn.addEventListener('click', endTurn);
    if (els.recallAllBtn) els.recallAllBtn.addEventListener('click', recallAllToHand);
    if (els.homeBtn) els.homeBtn.addEventListener('click', confirmMainMenu);
    els.refreshBtn.addEventListener('click', refreshShop);
    els.levelBtn.addEventListener('click', levelUpShop);
    if (els.betBtn) els.betBtn.addEventListener('click', openBetModal);

    // 玩家棋盘
    els.boardWrap.addEventListener('pointerdown', function (e) {
      const cardEl = e.target.closest('.bcard');
      if (cardEl) beginCardDrag(Number(cardEl.getAttribute('data-uid')), e);
    });
    els.boardWrap.addEventListener('click', function (e) {
      if (!state || state.phase !== 'prep') return;
      const cardEl = e.target.closest('.bcard');
      if (cardEl) {
        selectCard(Number(cardEl.getAttribute('data-uid')));
        return;
      }
      const cellEl = e.target.closest('.cell');
      if (cellEl) {
        if (cellEl.classList.contains('locked')) {
          toast('该格子未解锁，可在商店购买组牌栏');
          return;
        }
        handleCellClick(cellEl.getAttribute('data-cell'));
      }
    });

    // 对手棋盘（查看卡牌）
    els.aiBoardWrap.addEventListener('click', function (e) {
      const cardEl = e.target.closest('.bcard');
      if (!cardEl || !state) return;
      const uid = Number(cardEl.getAttribute('data-uid'));
      const card = state.ai.cards.find(c => c.uid === uid);
      if (card) showCardInfo(card);
    });

    // 库存
    els.inventory.addEventListener('pointerdown', function (e) {
      const cardEl = e.target.closest('.inv-card');
      if (cardEl) beginCardDrag(Number(cardEl.getAttribute('data-uid')), e);
    });
    els.inventory.addEventListener('click', function (e) {
      if (!state || state.phase !== 'prep') return;
      const cardEl = e.target.closest('.inv-card');
      if (!cardEl) return;
      const uid = Number(cardEl.getAttribute('data-uid'));
      const now = Date.now();
      if (lastInvTap.uid === uid && now - lastInvTap.at < 360) {
        lastInvTap = { uid: null, at: 0 };
        if (tryQuickPlace(uid)) return;
      }
      lastInvTap = { uid: uid, at: now };
      selectCard(uid);
    });

    // 商店
    els.shopRow.addEventListener('click', function (e) {
      const lockBtn = e.target.closest('[data-lock]');
      if (lockBtn) {
        toggleShopLock(Number(lockBtn.getAttribute('data-lock')));
        return;
      }
      const buyBtn = e.target.closest('[data-buy]');
      if (buyBtn) {
        buyOffer(Number(buyBtn.getAttribute('data-buy')));
        return;
      }
      const info = e.target.closest('[data-info]');
      if (info) {
        const offer = state.shop[Number(info.getAttribute('data-info'))];
        if (offer && offer.kind === 'trinket') showTrinketInfo(offer.trinketId);
        else if (offer && (offer.kind === 'card' || offer.kind === 'gem')) showCardInfo(offer.cardId);
      }
    });

    // 饰品栏
    if (els.trinketSlots) {
      els.trinketSlots.addEventListener('click', function (e) {
        const el = e.target.closest('[data-trinket]');
        if (!el) return;
        const id = state.trinkets[Number(el.getAttribute('data-trinket'))];
        if (id) showTrinketInfo(id);
      });
    }

    // 卡牌操作条
    els.cardActionBar.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      const sel = findCard(state.selectedUid);
      if (act === 'info' && sel) showCardInfo(sel);
      else if (act === 'rotate') rotateSelected();
      else if (act === 'merge' && sel) {
        const pair = findMergePair(sel);
        if (pair) confirmMerge(sel, pair);
      }
      else if (act === 'sell') sellSelected();
      else if (act === 'recall') recallSelected();
      else if (act === 'cancel') { state.selectedUid = null; render(); }
    });

    // 弹窗
    els.modalLayer.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) {
        closeModal();
        return;
      }
      if (e.target === els.modalLayer && els.modalLayer.dataset.dismissible === 'yes') {
        closeModal();
      }
    });
  }

  // ------------------------- 初始化 -------------------------
  // 固定 844×390 逻辑舞台，按屏幕等比缩放（手机 / 电脑比例一致）
  function fitStage() {
    const s = Math.min(window.innerWidth / 844, window.innerHeight / 390);
    document.documentElement.style.setProperty('--ui-scale', String(s));
  }

  document.addEventListener('DOMContentLoaded', function () {
    cacheEls();
    els.content = $('#content');
    bindEvents();
    renderHeroPick();
    fitStage();
    window.addEventListener('resize', fitStage);
    window.addEventListener('orientationchange', fitStage);
    setInterval(tickTimer, 1000);
    updateTimerUI();
    // 开始界面默认展示
    els.gameScreen.classList.add('hidden');
  });

  // 暴露给调试（不影响游戏）
  window.__CARD_GAME__ = {
    get state() { return state; },
    startGame: startGame,
    startRound: startRound,
    render: render,
    checkTasks: checkTasks,
    computeBoardScore: computeBoardScore,
    handEffectTotal: handEffectTotal,
    handGoldPerRound: handGoldPerRound,
    handDiceMin: handDiceMin,
    handMeleeBonus: handMeleeBonus,
    handLossReduction: handLossReduction,
    lossReductionOf: lossReductionOf,
    expandBoard: expandBoard,
    cardCells: cardCells,
    canPlaceAt: canPlaceAt,
    boardBounds: boardBounds,
    showGameOver: showGameOver,
    CARD_DB: CARD_DB,
    HEX_DB: HEX_DB,
    setRoundTime: function (s) { roundTimeLeft = Math.max(0, Number(s) || 0); updateTimerUI(); }
  };
})();
