// UI 逻辑: 点选合奏池 -> solve() -> 三段式渲染 + 复制文本
const selected = new Set();
let lastResult = null;
const $ = id => document.getElementById(id);

function buildPicker() {
  const byCost = {};
  for (const n of POOL) { const c = UNITS[n].cost; (byCost[c] = byCost[c] || []).push(n); }
  let html = "";
  for (const c of Object.keys(byCost).sort()) {
    html += `<div class="cost-label">${c} 费合奏卡</div><div class="chips">`;
    for (const n of byCost[c].sort((a, b) => a < b ? -1 : 1))
      html += `<span class="chip" data-name="${n}"><span class="c c${c}">${c}费</span>${n}</span>`;
    html += "</div>";
  }
  $("groups").innerHTML = html;
  document.querySelectorAll(".chip").forEach(ch => ch.addEventListener("click", () => {
    const n = ch.dataset.name;
    if (selected.has(n)) selected.delete(n);
    else { if (selected.size >= 6) { flash("最多选 6 张合奏卡"); return; } selected.add(n); }
    syncSel();
  }));
}
function syncSel() {
  document.querySelectorAll(".chip").forEach(ch => ch.classList.toggle("sel", selected.has(ch.dataset.name)));
  $("selCount").textContent = selected.size;
  $("selNames").textContent = [...selected].join("、");
}
function flash(msg) { $("warn").textContent = msg; }
function addNames(text) {
  const [names, bad] = parseNames(text);
  const msgs = [];
  for (const n of names) {
    if (!POOL.includes(n)) { msgs.push(`「${n}」不在合奏候选池，已忽略`); continue; }
    if (selected.size >= 6 && !selected.has(n)) { msgs.push("已满 6 张"); break; }
    selected.add(n);
  }
  if (bad.length) msgs.push("未识别：" + bad.join("、"));
  flash(msgs.join("；"));
  syncSel();
}
$("quickAdd").addEventListener("click", () => { addNames($("quick").value); $("quick").value = ""; });
$("quick").addEventListener("keydown", e => { if (e.key === "Enter") $("quickAdd").click(); });
$("clearBtn").addEventListener("click", () => { selected.clear(); flash(""); syncSel(); });
$("sampleBtn").addEventListener("click", () => {
  const g = LINEUPS[Math.floor(Math.random() * LINEUPS.length)];
  selected.clear(); g.units.forEach(n => selected.add(n));
  flash(`样例：第 ${g.id} 组合奏池`);
  syncSel();
});

function unitCard(u, tag) {
  const ens = u.isEnsemble || u.name === "娑娜";
  return `<div class="unit ${ens ? "ens" : ""}">
    <div class="nm">${u.name}</div><div class="cost c${u.cost}">${u.cost}费</div>
    <div class="tr">${u.traits.join(" · ")}</div>
    <span class="role">${u.role}</span>${ens ? '<span class="tag">合奏</span>' : ""}${tag || ""}</div>`;
}
function boardHtml(d, prevNames) {
  const tags = {};
  if (d.added) for (const n of d.added) tags[n] = '<span class="tag">新上</span>';
  let h = `<div class="grid">${d.units.map(u => unitCard(u, tags[u.name] || "")).join("")}</div>`;
  h += `<div class="traits">激活非单人羁绊 <b>${d.activeNonunique}</b> 个：` +
    Object.entries(d.traits).map(([k, v]) => `${k} <b>${v.count}</b>`).join("、") + "</div>";
  if (d.added)
    h += `<div class="diff">换牌：新上 <b>${d.added.join("、") || "—"}</b>；下掉 <s>${d.dropped.join("、") || "—"}</s>；保留 ${d.kept.length} 张</div>`;
  if (d.sonaGuest) h += `<div class="diff">娑娜【音乐总监】客串乐队推荐：<b>${d.sonaGuest}</b></div>`;
  if (d.unlockNotes && d.unlockNotes.length)
    h += `<div class="diff">解锁提醒：${d.unlockNotes.join("；")}</div>`;
  return h;
}

function codeRow(label, board) {
  const c = teamCode(board);
  if (!c) return "";
  return `<div class="codebox" data-code="${c}"><span class="codelabel">阵容码 · ${label}（点按复制）</span><span class="codeval">${c}</span></div>`;
}
document.addEventListener("click", async (e) => {
  const box = e.target.closest(".codebox");
  if (!box) return;
  try { await navigator.clipboard.writeText(box.dataset.code); flash("阵容码已复制，去游戏里粘贴导入"); }
  catch (err) { flash("复制失败，长按码手动复制"); }
});

function plainBoard(title, d, extra) {
  let t = `【${title}】${extra || ""}\n阵容：` + d.units.map(u => `${u.name}(${u.cost}费${u.isEnsemble || u.name === "娑娜" ? "·合奏" : ""},${u.role})`).join("、");
  t += `\n激活非单人羁绊 ${d.activeNonunique} 个：` + Object.entries(d.traits).map(([k, v]) => `${k}${v.count}`).join("、");
  if (d.added) t += `\n换牌：新上 ${d.added.join("、") || "—"}；下掉 ${d.dropped.join("、") || "—"}；保留 ${d.kept.length} 张`;
  if (d.sonaGuest) t += `\n娑娜客串乐队推荐：${d.sonaGuest}`;
  return t;
}

$("goBtn").addEventListener("click", () => {
  if (selected.size < 1) { flash("先选至少 1 张本局合奏卡（选 3~6 张最准）"); return; }
  flash("计算中…");
  setTimeout(() => {
    const t0 = Date.now();
    const r = solve([...selected]);
    lastResult = r;
    const ms = Date.now() - t0;
    const g = r.group;
    $("core3").innerHTML = g.matchedGroups.length
      ? `本局合奏池锁定第 <b>${g.matchedGroups.join("/")}</b> 组<br>优选核心 3 合奏：<b>${r.core3.join(" + ")}</b>（最易过渡 + 9 级羁绊最密）<br><span style="font-size:12px;color:#8fa3c8">本地算牌用时 ${ms} ms</span>`
      : `未匹配到整组池，按所选卡优选核心：<b>${r.core3.join(" + ")}</b><br><span style="font-size:12px;color:#8fa3c8">最接近的组：${(g.closestGroups || []).map(c => `第${c.id}组(重合${c.overlap}张)`).join("；")}</span>`;
    $("groupInfo").textContent = g.pool ? "本组池：" + g.pool.join("、") : "";
    const tips = r.itemTips;
    const tipParts = [];
    if (tips.tank) tipParts.push(`前排肉装给${tips.tank}（挨打叠灵光一闪最快）`);
    if (tips.ap) tipParts.push(`法装给${tips.ap}打工`);
    if (tips.ad) tipParts.push(`物理/攻速装给${tips.ad}打工`);
    const ok9 = r.lv9Smeech.activeNonunique >= 9 ? '<span class="ok">✅ ≥9 达标，下回合必出史密奇</span>' : "⚠ 未达 9，需临场补纹章/转职";
    $("sections").innerHTML = `
      <div class="sec-title">板块 1 · 6~7 级保血过渡阵 · 速刷 20 次【灵光一闪】</div>
      <div class="card">${boardHtml(r.lv6)}
        ${tips.lv7Add ? `<div class="tips">7 级补位：直接补 <b style="color:#ffd968">${tips.lv7Add}</b>，其余不动（7 级共 ${r.lv7.activeNonunique} 个羁绊）</div>` : ""}
        ${tipParts.length ? `<div class="tips">装备＆叠层技巧：${tipParts.join("，")}，确保上 10 级前叠满 PVP 20 次灵光一闪。</div>` : ""}
      </div>
      <div class="sec-title">板块 2 · 9 级核心解锁阵 · 保留 3 合奏 + 必出【史密奇】</div>
      <div class="sec-sub">8 级前置（链式过渡，只补 1 张）：${r.lv8.units.map(u => u.name).join("、")}（${r.lv8.activeNonunique} 个羁绊）<br>固定锚点：蕾欧娜 + 蒙多医生，其余拼高费卡凑满 9 羁绊</div>
      <div class="card">${boardHtml(r.lv9Smeech)}<div class="tips">${ok9}</div>${codeRow("9级解锁阵", r.lv9Smeech)}</div>
      <div class="sec-title">板块 2+ · 9 级成型阵 · 史密奇登场</div>
      <div class="sec-sub">固定：蕾欧娜 + 蒙多医生 + 史密奇（解锁后下 1 张换他上场）</div>
      <div class="card">${boardHtml(r.lv9Final)}${codeRow("9级成型阵", r.lv9Final)}</div>
      <div class="sec-title">板块 3 · 10 级解锁【娑娜】· 终极成型双路线（固定 4 锚点：蕾欧娜/蒙多/史密奇/娑娜）</div>
      <div class="sec-sub">方案 A · 保留 3 合奏满配九五（只下 1 张，换史密奇+娑娜压轴）</div>
      <div class="card">${boardHtml(r.lv10RouteA)}${codeRow("10级路线A", r.lv10RouteA)}</div>
      <div class="sec-sub">方案 B · 卸低费打工卡换高费上限（经济充裕时走，保底合奏 3）</div>
      <div class="card">${boardHtml(r.lv10RouteB)}${codeRow("10级路线B", r.lv10RouteB)}</div>`;
    $("result").classList.remove("hidden");
    $("copyBox").classList.add("hidden");
    flash("");
    $("result").scrollIntoView({ behavior: "smooth" });
  }, 30);
});

$("copyBtn").addEventListener("click", async () => {
  if (!lastResult) return;
  const r = lastResult;
  const tips = r.itemTips;
  let text = `金铲铲 S19 合奏秘配阵器\n核心3合奏：${r.core3.join(" + ")}\n`;
  text += "\n" + plainBoard("板块1 · 6级保血过渡阵", r.lv6);
  if (tips.lv7Add) text += `\n7级补位：${tips.lv7Add}`;
  text += "\n" + plainBoard("板块2前置 · 8级阵", r.lv8);
  text += "\n" + plainBoard("板块2 · 9级核心解锁阵", r.lv9Smeech, r.lv9Smeech.activeNonunique >= 9 ? "（✅必出史密奇）" : "");
  text += "\n" + plainBoard("板块2+ · 9级成型阵(史密奇登场)", r.lv9Final);
  text += "\n" + plainBoard("板块3 · 10级路线A 满配九五", r.lv10RouteA);
  text += "\n" + plainBoard("板块3 · 10级路线B 高费上限", r.lv10RouteB);
  for (const [label, b] of [["9级解锁阵", r.lv9Smeech], ["9级成型阵", r.lv9Final], ["10级路线A", r.lv10RouteA], ["10级路线B", r.lv10RouteB]]) {
    const c = teamCode(b); if (c) text += `\n阵容码 · ${label}：${c}`;
  }
  try { await navigator.clipboard.writeText(text); $("copyBtn").textContent = "已复制 ✓"; setTimeout(() => $("copyBtn").textContent = "复制整阵容文本", 1600); }
  catch (e) { const box = $("copyBox"); box.value = text; box.classList.remove("hidden"); box.select(); }
});

buildPicker();
syncSel();
