// S19 合奏配阵求解器 (JS 移植版, 与 Python 版 composer.py v2 同算法/同口径)
// 规则: 合奏=池内弈子+娑娜, 3/5 激活; 史密奇解锁=9级+>=9非单人羁绊; 娑娜解锁=10级+20次灵光一闪; K/DA按1星保守计; 纳什男爵默认排除。
const TANK_TRAITS = new Set(["护卫", "主宰", "主唱"]);
const AP_TRAITS = new Set(["法师"]);
const AD_TRAITS = new Set(["花式射手", "迅击鼓手", "音乐制作人"]);
const ROLE_OVERRIDE = { "卡特琳娜": "法系输出", "娑娜": "法系输出" };
const SEVEN_LOCKED = new Set(["史密奇", "娑娜"]);
const LATE_ANCHORS = ["蕾欧娜", "蒙多医生"]; // 9/10级固定保留 (White 2026-12-05 定)

const UNITS = {}, TRAITS = {}, ALIAS = {};
for (const u of DATA.units) UNITS[u.name] = u;
for (const t of DATA.traits) TRAITS[t.name] = t;
const POOL = DATA.ensemble.pool, LINEUPS = DATA.ensemble.lineups;
for (const u of DATA.units) {
  ALIAS[u.name.toLowerCase()] = u.name;
  for (const a of (u.aliases || [])) ALIAS[String(a).toLowerCase()] = u.name;
}

function resolveName(token) {
  const t = String(token || "").trim();
  if (!t) return null;
  if (UNITS[t]) return t;
  const hit = ALIAS[t.toLowerCase()];
  if (hit) return hit;
  const cand = new Set();
  for (const k in ALIAS) if (k.includes(t.toLowerCase()) || t.toLowerCase().includes(k)) cand.add(ALIAS[k]);
  return cand.size === 1 ? [...cand][0] : null;
}
function parseNames(text) {
  const out = [], bad = [];
  if (!text) return [out, bad];
  for (const tok of String(text).replace(/，|、/g, ",").replace(/\s+/g, ",").split(",")) {
    if (!tok.trim()) continue;
    const n = resolveName(tok);
    (n ? out : bad).push(n || tok.trim());
  }
  return [out, bad];
}
function roleOf(name) {
  if (ROLE_OVERRIDE[name]) return ROLE_OVERRIDE[name];
  const tr = new Set(UNITS[name].traits);
  if ([...TANK_TRAITS].some(x => tr.has(x))) return "前排主坦";
  if ([...AP_TRAITS].some(x => tr.has(x))) return "法系输出";
  if ([...AD_TRAITS].some(x => tr.has(x))) return "物理输出";
  if (UNITS[name].cost >= 4) return "前中战士";
  return "功能打工";
}
function traitCounts(board, ensSet, sonaGuest = null, emblems = []) {
  const c = {};
  for (const name of board) for (const tr of UNITS[name].traits) {
    if (tr === "合奏") continue;
    c[tr] = (c[tr] || 0) + 1;
  }
  const collab = board.filter(n => ensSet.has(n) || n === "娑娜").length;
  if (collab) c["合奏"] = collab;
  if (sonaGuest && board.includes("娑娜")) c[sonaGuest] = (c[sonaGuest] || 0) + 1;
  for (const e of emblems) c[e] = (c[e] || 0) + 1;
  return c;
}
function activeTraits(counts) {
  const act = {}, uniq = {};
  let nAct = 0;
  for (const tr in counts) {
    const t = TRAITS[tr];
    if (!t || !t.breakpoints || !t.breakpoints.length) continue;
    const tier = t.breakpoints.filter(bp => counts[tr] >= bp).length;
    if (tier) {
      if (t.isUnique || t.isExcludedFromSmeech) uniq[tr] = [counts[tr], tier];
      else { act[tr] = [counts[tr], tier]; nAct++; }
    }
  }
  return [nAct, act, uniq];
}
function boardScore(board, ensSet, stage, handSet = new Set(), emblems = []) {
  const counts = traitCounts(board, ensSet, null, emblems);
  const [nAct, act] = activeTraits(counts);
  let s = nAct * 1000;
  for (const tr in act) s += act[tr][1] * 130;
  for (const tr in counts) {
    const t = TRAITS[tr];
    if (!t || t.isUnique || !t.breakpoints || !t.breakpoints.length) continue;
    const nxt = t.breakpoints.filter(bp => bp > counts[tr]);
    if (nxt.length && nxt[0] - counts[tr] === 1) s += 45;
  }
  const collab = counts["合奏"] || 0;
  if (stage === "transition" || stage === "final") {
    s += collab >= 3 ? 900 : collab * 180;
    if (collab >= 5) s += 700;
  }
  const front = board.filter(n => UNITS[n].traits.some(x => TANK_TRAITS.has(x))).length;
  const wantFront = stage === "transition" ? 2 : 3;
  s += Math.min(front, wantFront) * 90 - Math.max(0, wantFront - front) * 160;
  const totalCost = board.reduce((a, n) => a + UNITS[n].cost, 0);
  if (stage === "transition") s -= totalCost * 12;
  else if (stage === "smeech") s += totalCost * 2;
  else if (stage === "final") s += totalCost * 4;
  for (const n of board) if (handSet.has(n)) s += 120;
  return s;
}
function candidatesFor(stage) {
  let names = DATA.units.map(u => u.name).filter(n => n !== "纳什男爵");
  if (stage === "transition" || stage === "smeech") names = names.filter(n => !SEVEN_LOCKED.has(n));
  return names;
}
function greedyExtend(board, size, ensSet, stage, candidates, handSet, emblems) {
  board = [...new Set(board)];
  let cand = candidates.filter(c => !board.includes(c));
  while (board.length < size && cand.length) {
    let best = null, bestS = null;
    for (const c of cand) {
      const sc = boardScore([...board, c], ensSet, stage, handSet, emblems);
      if (bestS === null || sc > bestS + 1e-9) { best = c; bestS = sc; }
    }
    board.push(best);
    cand = cand.filter(c => c !== best);
  }
  return board;
}
function localSwaps(board, ensSet, stage, candidates, handSet, emblems, fixed, passes = 6) {
  const fixedSet = new Set(fixed || []);
  board = [...board];
  for (let p = 0; p < passes; p++) {
    const cur = boardScore(board, ensSet, stage, handSet, emblems);
    let improved = false;
    const outside = candidates.filter(c => !board.includes(c));
    for (let i = 0; i < board.length && !improved; i++) {
      if (fixedSet.has(board[i])) continue;
      for (const nw of outside) {
        const trial = [...board.slice(0, i), ...board.slice(i + 1), nw];
        if (boardScore(trial, ensSet, stage, handSet, emblems) > cur + 1e-9) { board = trial; improved = true; break; }
      }
    }
    if (!improved) break;
  }
  return board;
}
function bestSonaGuest(board, ensSet, emblems = []) {
  const [baseN, baseAct] = activeTraits(traitCounts(board, ensSet, null, emblems));
  let best = null, bestGain = -1;
  for (const tr in TRAITS) {
    const t = TRAITS[tr];
    if (t.isUnique || !t.breakpoints || !t.breakpoints.length || tr === "合奏") continue;
    const [n2, act2] = activeTraits(traitCounts(board, ensSet, tr, emblems));
    const gain = (n2 - baseN) * 10 + ((act2[tr] ? act2[tr][1] : 0) - (baseAct[tr] ? baseAct[tr][1] : 0)) * 5;
    if (gain > bestGain) { best = tr; bestGain = gain; }
  }
  return best;
}
function describe(board, ensSet, emblems = [], sonaGuest = null, prevBoard = null) {
  const counts = traitCounts(board, ensSet, sonaGuest, emblems);
  const [nAct, act, uniq] = activeTraits(counts);
  const sorted = [...board].sort((a, b) => UNITS[a].cost - UNITS[b].cost || (a < b ? -1 : 1));
  const traits = {};
  for (const k of Object.keys(act).sort((x, y) => act[y][0] - act[x][0])) traits[k] = { count: act[k][0], tier: act[k][1] };
  const uniqObj = {}; for (const k in uniq) uniqObj[k] = uniq[k][0];
  const d = {
    units: sorted.map(n => ({ name: n, cost: UNITS[n].cost, traits: UNITS[n].traits, role: roleOf(n), isEnsemble: ensSet.has(n) })),
    totalCost: board.reduce((a, n) => a + UNITS[n].cost, 0),
    activeNonunique: nAct, traits, uniqueTraits: uniqObj, collab: counts["合奏"] || 0,
    unlockNotes: sorted.filter(n => UNITS[n].needUnlock && UNITS[n].unlockDesc).map(n => `${n}: ${UNITS[n].unlockDesc}`)
  };
  if (prevBoard) {
    const cur = new Set(board), prev = new Set(prevBoard);
    const byCost = arr => arr.sort((a, b) => UNITS[a].cost - UNITS[b].cost);
    d.added = byCost([...cur].filter(x => !prev.has(x)));
    d.dropped = byCost([...prev].filter(x => !cur.has(x)));
    d.kept = byCost([...cur].filter(x => prev.has(x)));
  }
  return d;
}
function solve(ensembleIn, hand = [], emblems = []) {
  const given = [...new Set(ensembleIn)];
  const matched = LINEUPS.filter(g => given.every(x => g.units.includes(x)));
  const closest = [...LINEUPS].sort((a, b) => given.filter(x => b.units.includes(x)).length - given.filter(x => a.units.includes(x)).length).slice(0, 3);
  let poolUnits, groupInfo;
  if (matched.length) {
    poolUnits = matched.length === 1 ? matched[0].units : given;
    groupInfo = { matchedGroups: matched.map(g => g.id), pool: matched.length === 1 ? matched[0].units : null };
  } else {
    poolUnits = given;
    groupInfo = { matchedGroups: [], pool: null, closestGroups: closest.map(g => ({ id: g.id, units: g.units, overlap: given.filter(x => g.units.includes(x)).length })) };
  }
  const ensSet = new Set(poolUnits), handSet = new Set(hand);
  const result = { inputEnsemble: given, group: groupInfo, hand, emblems };
  const candT = candidatesFor("transition"), candS = candidatesFor("smeech"), candF = candidatesFor("final");
  const poolSorted = [...new Set(poolUnits)].sort();
  const combos = [];
  if (poolSorted.length > 3) {
    for (let i = 0; i < poolSorted.length; i++) for (let j = i + 1; j < poolSorted.length; j++) for (let k = j + 1; k < poolSorted.length; k++) combos.push([poolSorted[i], poolSorted[j], poolSorted[k]]);
  } else combos.push(poolSorted);
  let best = null;
  for (const core3 of combos) {
    let lv6 = greedyExtend([...core3], 6, ensSet, "transition", candT, handSet, emblems);
    lv6 = localSwaps(lv6, ensSet, "transition", candT, handSet, emblems, core3, 3);
    const lv9try = greedyExtend(lv6, 9, ensSet, "smeech", candS, handSet, emblems);
    const [n9] = activeTraits(traitCounts(lv9try, ensSet, null, emblems));
    const comboScore = n9 * 100000 + boardScore(lv9try, ensSet, "smeech", handSet, emblems) + boardScore(lv6, ensSet, "transition", handSet, emblems) * 0.5;
    if (best === null || comboScore > best[0]) best = [comboScore, core3, lv6];
  }
  const core3 = best[1];
  let lv6 = best[2];
  const lv7 = greedyExtend(lv6, 7, ensSet, "transition", candT, handSet, emblems);
  const lv8 = greedyExtend(lv7, 8, ensSet, "smeech", candS, handSet, emblems);
  const fixed9 = [...core3, ...LATE_ANCHORS];
  let lv9 = [...new Set([...lv8, ...LATE_ANCHORS.filter(a => !lv8.includes(a))])];
  while (lv9.length > 9) {
    const drops = lv9.filter(n => !fixed9.includes(n));
    let drop = null, dropS = null;
    for (const n of drops) {
      const sc = boardScore(lv9.filter(x => x !== n), ensSet, "smeech", handSet, emblems);
      if (dropS === null || sc > dropS) { drop = n; dropS = sc; }
    }
    lv9 = lv9.filter(x => x !== drop);
  }
  if (lv9.length < 9) lv9 = greedyExtend(lv9, 9, ensSet, "smeech", candS, handSet, emblems);
  if (describe(lv9, ensSet, emblems).activeNonunique < 9)
    lv9 = localSwaps(lv9, ensSet, "smeech", candS, handSet, emblems, fixed9, 10);
  if (describe(lv9, ensSet, emblems).activeNonunique < 9) {
    let alt = greedyExtend([...fixed9], 9, ensSet, "smeech", candS, handSet, emblems);
    alt = localSwaps(alt, ensSet, "smeech", candS, handSet, emblems, fixed9, 10);
    const dA = describe(alt, ensSet, emblems), dL = describe(lv9, ensSet, emblems);
    if (dA.activeNonunique > dL.activeNonunique ||
        (dA.activeNonunique === dL.activeNonunique && boardScore(alt, ensSet, "smeech", handSet, emblems) > boardScore(lv9, ensSet, "smeech", handSet, emblems))) lv9 = alt;
  }
  let best9f = null, best9fS = null;
  for (const drop of lv9.filter(n => !core3.includes(n) && !LATE_ANCHORS.includes(n))) {
    const trial = [...lv9.filter(n => n !== drop), "史密奇"];
    const sc = boardScore(trial, ensSet, "final", handSet, emblems);
    if (best9fS === null || sc > best9fS) { best9f = trial; best9fS = sc; }
  }
  const lv9Final = best9f || lv9;
  result.lv9Final = describe(lv9Final, ensSet, emblems, null, lv9);
  result.core3 = [...core3];
  result.lv6 = describe(lv6, ensSet, emblems);
  result.lv7Add = lv7.filter(n => !lv6.includes(n));
  result.lv7 = describe(lv7, ensSet, emblems, lv6);
  result.lv8 = describe(lv8, ensSet, emblems, lv7);
  result.lv9Smeech = describe(lv9, ensSet, emblems, lv8);
  const tankEns = lv6.filter(n => ensSet.has(n) && roleOf(n) === "前排主坦");
  const anyTank = lv6.filter(n => roleOf(n) === "前排主坦");
  const apU = lv6.filter(n => roleOf(n) === "法系输出");
  const adU = lv6.filter(n => roleOf(n) === "物理输出");
  result.itemTips = {
    tank: (tankEns[0] || anyTank[0] || null), ap: apU[0] || null, ad: adU[0] || null,
    lv7Add: result.lv7Add[0] || null
  };
  let bestA = null, bestAScore = null;
  for (const drop of lv9.filter(n => !core3.includes(n) && !LATE_ANCHORS.includes(n))) {
    const trial = [...lv9.filter(n => n !== drop), "史密奇", "娑娜"];
    const sc = boardScore(trial, ensSet, "final", handSet, emblems);
    if (bestAScore === null || sc > bestAScore) { bestA = trial; bestAScore = sc; }
  }
  const routeA = bestA;
  const guestA = bestSonaGuest(routeA, ensSet, emblems);
  const da = describe(routeA, ensSet, emblems, guestA, lv9);
  da.sonaGuest = guestA;
  result.lv10RouteA = da;
  let routeB = [...routeA];
  const poolInB = routeB.filter(n => ensSet.has(n));
  const keepPool = new Set(poolInB.slice(0, 2));
  const droppable = routeB.filter(n => UNITS[n].cost <= 3 && !SEVEN_LOCKED.has(n) && !keepPool.has(n) && !LATE_ANCHORS.includes(n));
  const luxuryObj = b => boardScore(b, ensSet, "final", handSet, emblems) * 0.35 + describe(b, ensSet, emblems).totalCost * 22;
  for (const old of droppable) {
    let bestSwap = null, bestSwapObj = luxuryObj(routeB);
    for (const nw of candF) {
      if (routeB.includes(nw) || UNITS[nw].cost < 4 || SEVEN_LOCKED.has(nw)) continue;
      const trial = routeB.map(n => n === old ? nw : n);
      const dT = describe(trial, ensSet, emblems);
      const objT = luxuryObj(trial);
      if (dT.activeNonunique >= 8 && dT.collab >= 3 && objT > bestSwapObj + 1e-9) { bestSwap = nw; bestSwapObj = objT; }
    }
    if (bestSwap) routeB = routeB.map(n => n === old ? bestSwap : n);
  }
  const guestB = bestSonaGuest(routeB, ensSet, emblems);
  const db = describe(routeB, ensSet, emblems, guestB, lv9);
  db.sonaGuest = guestB;
  result.lv10RouteB = db;
  return result;
}
if (typeof module !== "undefined" && module.exports) module.exports = { solve, parseNames, POOL, UNITS, DATA };

// TFTSet19 阵容码: "02" + 每张卡3位十六进制 tftCode 拼接 + "TFTSet19" (已用林小北编舞阿狸/爵士九五码反解验证)
function teamCode(board) {
  if (!board || !board.units) return null;
  let out = "02";
  for (const u of board.units) {
    const tc = UNITS[u.name] && UNITS[u.name].tftCode;
    if (!tc) return null;
    out += tc;
  }
  return out + "TFTSet19";
}
