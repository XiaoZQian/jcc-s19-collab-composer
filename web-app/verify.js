const fs = require('fs');
eval(fs.readFileSync('data.js','utf8').replace('const DATA','globalThis.DATA'));
const { solve } = require('./solver.js');
for (const ens of [["卡特琳娜","拉克丝","雷克顿","奎桑提","伊芙琳","芮尔"],["凯南","佐伊","拉克丝","加里奥","伊芙琳","蒙多医生"]]) {
  const r = solve(ens);
  console.log('组:', r.group.matchedGroups, '核心3:', r.core3.join('+'));
  console.log(' 6级:', r.lv6.units.map(u=>u.name).join(','), '| 羁绊', r.lv6.activeNonunique);
  console.log(' 7补:', r.lv7Add, '| 8级羁绊', r.lv8.activeNonunique, '| 9级:', r.lv9Smeech.units.map(u=>u.name).join(','), '| 羁绊', r.lv9Smeech.activeNonunique);
  console.log(' A:', r.lv10RouteA.units.map(u=>u.name).join(','), '| 合奏', r.lv10RouteA.collab, '羁绊', r.lv10RouteA.activeNonunique, '客串', r.lv10RouteA.sonaGuest);
  console.log(' B:', r.lv10RouteB.units.map(u=>u.name).join(','), '| 合奏', r.lv10RouteB.collab, '羁绊', r.lv10RouteB.activeNonunique, '客串', r.lv10RouteB.sonaGuest);
}
