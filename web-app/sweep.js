const fs = require('fs');
eval(fs.readFileSync('data.js','utf8').replace('const DATA','globalThis.DATA'));
const { solve, DATA } = require('./solver.js');
const A2 = ["蕾欧娜","蒙多医生"], A4 = [...A2, "史密奇","娑娜"];
let fail = 0;
for (const g of DATA.ensemble.lineups) {
  const r = solve(g.units);
  const names = d => new Set(d.units.map(u => u.name));
  const ok = r.lv9Smeech.activeNonunique >= 9 && A2.every(a => names(r.lv9Smeech).has(a))
    && [...A2, "史密奇"].every(a => names(r.lv9Final).has(a))
    && A4.every(a => names(r.lv10RouteA).has(a)) && A4.every(a => names(r.lv10RouteB).has(a))
    && r.lv10RouteA.collab >= 3 && r.lv10RouteB.collab >= 3;
  if (!ok) { fail++; console.log("FAIL group", g.id, "lv9traits", r.lv9Smeech.activeNonunique); }
}
console.log("JS sweep: 40 groups, fail =", fail);
