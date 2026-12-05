#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
金铲铲 / 云顶 S19「棱彩音乐盛典」合奏 → 史密奇 → 娑娜 秘配阵器 (v2)

仿抖音 @Kili 图文工具的三段式输出:
  选牌结论: 从本局合奏池优选「最易过渡 + 9级羁绊最密」的核心 3 合奏
  板块1: 6~7级保血过渡阵 (一张6级阵 + 7级补位) + 装备分配/叠灵光一闪技巧
  板块2: 9级核心解锁阵 (在过渡阵基础上保留+新上, >=9 非单人羁绊必出史密奇)
  板块3: 10级双路线对比 (A 保留3合奏满配九五 / B 卸低费打工卡换高费上限), 均带娑娜客串推荐与换牌说明
全程链式生成: 后一阶段在前一阶段阵容上增补/少量换牌, 不再每级推倒重来。

用法:
  python3 composer.py --ensemble "卡特琳娜,拉克丝,雷克顿,奎桑提,伊芙琳,芮尔"
  python3 composer.py --ensemble "卡特,拉克丝" --hand "加里奥" --emblems "爵士乐"
  python3 composer.py --ensemble "..." --json

规则口径 (19.1, 保守验算):
  - 【合奏】每局从 40 组预设池随机一组 (5~6 张); 场上合奏弈子 + 娑娜计合奏数, 3/5 激活。
  - 【史密奇】解锁: 9 级 + 激活 >=9 个非单人(非唯一)羁绊 (解锁前棋盘不能靠史密奇/娑娜凑数)。
  - 【娑娜】解锁: 10 级 + 合奏弈子在玩家对战中【灵光一闪】累计 20 次。
  - 【K/DA】按总星级计数; 本求解器按每张 1 星保守计, 实战只会更容易达标。
  - 纳什男爵占 2 格且解锁链极长, 默认不纳入候选。
数据: data/s19-data.json (94 弈子 / 48 羁绊 / 40 组合奏池)
"""
import argparse, itertools, json, os, random, sys
from collections import Counter

DATA_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "s19-data.json")
TANK_TRAITS = {"护卫", "主宰", "主唱"}
AP_TRAITS = {"法师"}
AD_TRAITS = {"花式射手", "迅击鼓手", "音乐制作人"}
ROLE_OVERRIDE = {"卡特琳娜": "法系输出", "娑娜": "法系输出"}
SEVEN_COST_LOCKED = {"史密奇", "娑娜"}
LATE_ANCHORS = ("蕾欧娜", "蒙多医生")  # White 2026-12-05 定: 9/10级固定保留, 其余拼高费卡

with open(DATA_PATH, encoding="utf-8") as f:
    DATA = json.load(f)
UNITS = {u["name"]: u for u in DATA["units"]}
TRAITS = {t["name"]: t for t in DATA["traits"]}
POOL = DATA["ensemble"]["pool"]
LINEUPS = DATA["ensemble"]["lineups"]

ALIAS = {}
for u in DATA["units"]:
    ALIAS[u["name"].lower()] = u["name"]
    for a in u.get("aliases", []):
        ALIAS[str(a).lower()] = u["name"]

def resolve(token):
    t = token.strip()
    if not t:
        return None
    if t in UNITS:
        return t
    hit = ALIAS.get(t.lower())
    if hit:
        return hit
    cand = {v for k, v in ALIAS.items() if t.lower() in k or k in t.lower()}
    return cand.pop() if len(cand) == 1 else None

def parse_names(text):
    if not text:
        return [], []
    out, bad = [], []
    for tok in text.replace("，", ",").replace("、", ",").replace(" ", ",").split(","):
        if not tok.strip():
            continue
        name = resolve(tok)
        (out.append(name) if name else bad.append(tok.strip()))
    return out, bad

def role_of(name, ensemble_set):
    if name in ROLE_OVERRIDE:
        return ROLE_OVERRIDE[name]
    tr = set(UNITS[name]["traits"])
    if TANK_TRAITS & tr:
        return "前排主坦"
    if AP_TRAITS & tr:
        return "法系输出"
    if AD_TRAITS & tr:
        return "物理输出"
    if UNITS[name]["cost"] >= 4:
        return "前中战士"
    return "功能打工"

def trait_counts(board, ensemble_set, sona_guest=None, emblems=()):
    c = Counter()
    for name in board:
        for tr in UNITS[name]["traits"]:
            if tr == "合奏":
                continue
            c[tr] += 1
    collab = sum(1 for n in board if n in ensemble_set or n == "娑娜")
    if collab:
        c["合奏"] = collab
    if sona_guest and "娑娜" in board:
        c[sona_guest] += 1
    for e in emblems:
        c[e] += 1
    return c

def active_traits(counts):
    act, uniq = {}, {}
    for tr, n in counts.items():
        t = TRAITS.get(tr)
        if not t or not t["breakpoints"]:
            continue
        tier = sum(1 for bp in t["breakpoints"] if n >= bp)
        if tier:
            (uniq if (t["isUnique"] or t["isExcludedFromSmeech"]) else act)[tr] = (n, tier)
    return len(act), act, uniq

def board_score(board, ensemble_set, stage, hand_set=(), emblems=()):
    counts = trait_counts(board, ensemble_set, emblems=emblems)
    n_act, act, _ = active_traits(counts)
    s = n_act * 1000.0 + sum(tier for _, tier in act.values()) * 130.0
    for tr, n in counts.items():
        t = TRAITS.get(tr)
        if not t or t["isUnique"] or not t["breakpoints"]:
            continue
        nxt = [bp for bp in t["breakpoints"] if bp > n]
        if nxt and nxt[0] - n == 1:
            s += 45.0
    collab = counts.get("合奏", 0)
    if stage in ("transition", "final"):
        s += (900 if collab >= 3 else collab * 180) + (700 if collab >= 5 else 0)
    front = sum(1 for n in board if TANK_TRAITS & set(UNITS[n]["traits"]))
    want_front = 2 if stage == "transition" else 3
    s += min(front, want_front) * 90 - max(0, want_front - front) * 160
    total_cost = sum(UNITS[n]["cost"] for n in board)
    if stage == "transition":
        s -= total_cost * 12.0
    elif stage == "smeech":
        s += total_cost * 2.0
    elif stage == "final":
        s += total_cost * 4.0
    s += sum(120 for n in board if n in hand_set)
    return s

def candidates_for(stage):
    names = [u["name"] for u in DATA["units"] if u["name"] != "纳什男爵"]
    if stage in ("transition", "smeech"):
        names = [n for n in names if n not in SEVEN_COST_LOCKED]
    return names

def greedy_extend(board, size, ensemble_set, stage, candidates, hand_set=(), emblems=(), fixed=()):
    """在已有 board 基础上贪心补到 size 人, fixed 中的牌不换"""
    board = list(dict.fromkeys(board))
    cand = [c for c in candidates if c not in board]
    while len(board) < size and cand:
        best, best_s = None, None
        for c in cand:
            sc = board_score(board + [c], ensemble_set, stage, hand_set, emblems)
            if best_s is None or sc > best_s + 1e-9:
                best, best_s = c, sc
        board.append(best)
        cand.remove(best)
    return board

def local_swaps(board, ensemble_set, stage, candidates, hand_set=(), emblems=(), fixed=(), passes=6):
    fixed = set(fixed)
    board = list(board)
    for _ in range(passes):
        cur = board_score(board, ensemble_set, stage, hand_set, emblems)
        improved = False
        outside = [c for c in candidates if c not in board]
        for i, old in enumerate(board):
            if old in fixed:
                continue
            for new in outside:
                trial = board[:i] + board[i + 1:] + [new]
                if board_score(trial, ensemble_set, stage, hand_set, emblems) > cur + 1e-9:
                    board, improved = trial, True
                    break
            if improved:
                break
        if not improved:
            break
    return board

def best_sona_guest(board, ensemble_set, emblems=()):
    base_counts = trait_counts(board, ensemble_set, emblems=emblems)
    base_n, base_act, _ = active_traits(base_counts)
    best, best_gain = None, -1
    for tr, t in TRAITS.items():
        if t["isUnique"] or not t["breakpoints"] or tr == "合奏":
            continue
        c2 = trait_counts(board, ensemble_set, sona_guest=tr, emblems=emblems)
        n2, act2, _ = active_traits(c2)
        gain = (n2 - base_n) * 10 + (act2.get(tr, (0, 0))[1] - base_act.get(tr, (0, 0))[1]) * 5
        if gain > best_gain:
            best, best_gain = tr, gain
    return best

def describe(board, ensemble_set, emblems=(), sona_guest=None, prev_board=None):
    counts = trait_counts(board, ensemble_set, sona_guest=sona_guest, emblems=emblems)
    n_act, act, uniq = active_traits(counts)
    board_sorted = sorted(board, key=lambda n: (UNITS[n]["cost"], n))
    d = {
        "units": [{"name": n, "cost": UNITS[n]["cost"], "traits": UNITS[n]["traits"],
                   "role": role_of(n, ensemble_set), "is_ensemble": n in ensemble_set}
                  for n in board_sorted],
        "total_cost": sum(UNITS[n]["cost"] for n in board),
        "active_nonunique": n_act,
        "traits": {k: {"count": v[0], "tier": v[1]} for k, v in sorted(act.items(), key=lambda kv: -kv[1][0])},
        "unique_traits": {k: v[0] for k, v in uniq.items()},
        "collab": counts.get("合奏", 0),
        "unlock_notes": [f"{n}: {UNITS[n]['unlockDesc']}" for n in board_sorted if UNITS[n].get("needUnlock") and UNITS[n].get("unlockDesc")],
    }
    if prev_board is not None:
        cur, prev = set(board), set(prev_board)
        d["added"] = sorted(cur - prev, key=lambda n: UNITS[n]["cost"])
        d["dropped"] = sorted(prev - cur, key=lambda n: UNITS[n]["cost"])
        d["kept"] = sorted(cur & prev, key=lambda n: UNITS[n]["cost"])
    return d

def solve(ensemble_in, hand=(), emblems=()):
    given = list(dict.fromkeys(ensemble_in))
    matched = [g for g in LINEUPS if set(given) <= set(g["units"])]
    closest = sorted(LINEUPS, key=lambda g: -len(set(given) & set(g["units"])))[:3]
    if matched:
        pool_units = matched[0]["units"] if len(matched) == 1 else given
        group_info = {"matched_groups": [g["id"] for g in matched],
                      "pool": matched[0]["units"] if len(matched) == 1 else None}
    else:
        pool_units = given
        group_info = {"matched_groups": [], "pool": None,
                      "closest_groups": [{"id": g["id"], "units": g["units"], "overlap": len(set(given) & set(g["units"]))} for g in closest]}
    ens_set = set(pool_units)
    hand_set = set(hand)
    result = {"input_ensemble": given, "group": group_info, "hand": list(hand), "emblems": list(emblems)}

    cand_t, cand_s, cand_f = candidates_for("transition"), candidates_for("smeech"), candidates_for("final")
    pool_sorted = sorted(set(pool_units))
    combos = list(itertools.combinations(pool_sorted, 3)) if len(pool_sorted) > 3 else [tuple(pool_sorted)]

    # 选牌: 每组核心3合奏都试走 6级过渡 -> 延伸9级, 按「9级羁绊密度优先 + 过渡质量」选最优
    best = None
    for core3 in combos:
        lv6 = greedy_extend(list(core3), 6, ens_set, "transition", cand_t, hand_set, emblems)
        lv6 = local_swaps(lv6, ens_set, "transition", cand_t, hand_set, emblems, fixed=core3, passes=3)
        lv9try = greedy_extend(lv6, 9, ens_set, "smeech", cand_s, hand_set, emblems)
        n9, _, _ = active_traits(trait_counts(lv9try, ens_set, emblems=emblems))
        combo_score = n9 * 100000 + board_score(lv9try, ens_set, "smeech", hand_set, emblems) \
            + board_score(lv6, ens_set, "transition", hand_set, emblems) * 0.5
        if best is None or combo_score > best[0]:
            best = (combo_score, core3, lv6, lv9try)
    _, core3, lv6, _ = best
    result["core3"] = list(core3)

    # 链式过渡: 6 -> 7 (只补1) -> 8 (只补1) -> 9 (补1 + 必要时换牌冲9羁绊)
    lv7 = greedy_extend(lv6, 7, ens_set, "transition", cand_t, hand_set, emblems)
    lv8 = greedy_extend(lv7, 8, ens_set, "smeech", cand_s, hand_set, emblems)
    fixed9 = list(core3) + [a for a in LATE_ANCHORS]
    lv9 = list(dict.fromkeys(list(lv8) + [a for a in LATE_ANCHORS if a not in lv8]))
    while len(lv9) > 9:  # 8级阵+双锚点=10人时, 掉一张最不关键的非核心非锚点
        drops = [n for n in lv9 if n not in fixed9]
        drop = max(drops, key=lambda n: board_score([x for x in lv9 if x != n], ens_set, "smeech", hand_set, emblems))
        lv9 = [x for x in lv9 if x != drop]
    if len(lv9) < 9:
        lv9 = greedy_extend(lv9, 9, ens_set, "smeech", cand_s, hand_set, emblems)
    if describe(lv9, ens_set, emblems)["active_nonunique"] < 9:
        lv9 = local_swaps(lv9, ens_set, "smeech", cand_s, hand_set, emblems, fixed=fixed9, passes=10)
    if describe(lv9, ens_set, emblems)["active_nonunique"] < 9:
        # 兜底: 以核心3+双锚点为底独立求解9人阵 (保达标优先)
        alt = greedy_extend(fixed9, 9, ens_set, "smeech", cand_s, hand_set, emblems)
        alt = local_swaps(alt, ens_set, "smeech", cand_s, hand_set, emblems, fixed=fixed9, passes=10)
        d_alt, d_lv9 = describe(alt, ens_set, emblems), describe(lv9, ens_set, emblems)
        if (d_alt["active_nonunique"], board_score(alt, ens_set, "smeech", hand_set, emblems)) > \
           (d_lv9["active_nonunique"], board_score(lv9, ens_set, "smeech", hand_set, emblems)):
            lv9 = alt

    drop9f = [n for n in lv9 if n not in core3 and n not in LATE_ANCHORS]
    best9f, best9f_s = None, None
    for drop in drop9f:
        trial = [n for n in lv9 if n != drop] + ["史密奇"]
        sc = board_score(trial, ens_set, "final", hand_set, emblems)
        if best9f_s is None or sc > best9f_s:
            best9f, best9f_s = trial, sc
    lv9_final = best9f if best9f else lv9
    result["lv9_final"] = describe(lv9_final, ens_set, emblems, prev_board=lv9)

    result["lv6"] = describe(lv6, ens_set, emblems)
    result["lv7_add"] = [n for n in lv7 if n not in lv6]
    result["lv7"] = describe(lv7, ens_set, emblems, prev_board=lv6)
    result["lv8"] = describe(lv8, ens_set, emblems, prev_board=lv7)
    result["lv9_smeech"] = describe(lv9, ens_set, emblems, prev_board=lv8)

    # 装备分配技巧 (板块1): 肉装给前排合奏主坦(挨打叠灵光最快), 法装给法系, 物理装给物理
    tank_ens = [n for n in lv6 if n in ens_set and role_of(n, ens_set) == "前排主坦"]
    ap_u = [n for n in lv6 if role_of(n, ens_set) == "法系输出"]
    ad_u = [n for n in lv6 if role_of(n, ens_set) == "物理输出"]
    result["item_tips"] = {
        "tank": (tank_ens or [n for n in lv6 if role_of(n, ens_set) == "前排主坦"] or [None])[0],
        "ap": (ap_u or [None])[0],
        "ad": (ad_u or [None])[0],
        "lv7_add": result["lv7_add"][0] if result["lv7_add"] else None,
    }

    # 板块3 路线A: 9级阵下掉最不关键的1张非核心, 换史密奇+娑娜 (9-1+2=10)
    fixed_a = set(core3) | {"史密奇", "娑娜"}
    drop_candidates = [n for n in lv9 if n not in core3 and n not in LATE_ANCHORS]
    best_a, best_a_score = None, None
    for drop in drop_candidates:
        trial = [n for n in lv9 if n != drop] + ["史密奇", "娑娜"]
        sc = board_score(trial, ens_set, "final", hand_set, emblems)
        if best_a_score is None or sc > best_a_score:
            best_a, best_a_score = trial, sc
    route_a = best_a
    guest_a = best_sona_guest(route_a, ens_set, emblems)
    da = describe(route_a, ens_set, emblems, sona_guest=guest_a, prev_board=lv9)
    da["sona_guest"] = guest_a
    result["lv10_route_a"] = da

    # 板块3 路线B: 在A基础上卸掉低费打工卡(<=3费, 非核心合奏/非双7费), 换高费(4/5费)拉上限; 保合奏>=3(含娑娜即保池内>=2张)
    route_b = list(route_a)
    fixed_b = {"史密奇", "娑娜"}
    pool_in_b = [n for n in route_b if n in ens_set]
    keep_pool = set(pool_in_b[:2])  # 至少留2张池内合奏 + 娑娜 = 3合奏
    droppable = [n for n in route_b if UNITS[n]["cost"] <= 3 and n not in fixed_b and n not in keep_pool and n not in LATE_ANCHORS]
    def luxury_obj(board):
        d = describe(board, ens_set, emblems)
        return board_score(board, ens_set, "final", hand_set, emblems) * 0.35 + d["total_cost"] * 22, d
    for old in droppable:
        cur_obj, _ = luxury_obj(route_b)
        best_swap, best_swap_obj = None, cur_obj
        for new in cand_f:
            if new in route_b or UNITS[new]["cost"] < 4 or new in SEVEN_COST_LOCKED:
                continue
            trial = [n if n != old else new for n in route_b]
            obj_t, d_t = luxury_obj(trial)
            if d_t["active_nonunique"] >= 8 and d_t["collab"] >= 3 and obj_t > best_swap_obj + 1e-9:
                best_swap, best_swap_obj = new, obj_t
        if best_swap:
            route_b = [n if n != old else best_swap for n in route_b]
    guest_b = best_sona_guest(route_b, ens_set, emblems)
    db = describe(route_b, ens_set, emblems, sona_guest=guest_b, prev_board=lv9)
    db["sona_guest"] = guest_b
    result["lv10_route_b"] = db
    return result

def fmt_units(d, ens_set):
    parts = []
    for u in d["units"]:
        tag = "·合奏" if u["is_ensemble"] or u["name"] == "娑娜" else ""
        parts.append(f"{u['name']}({u['cost']}费{tag},{u['role']})")
    return "、".join(parts)

def team_code(board):
    """生成 TFTSet19 阵容码: '02' + 每张卡的3位十六进制 tftCode 拼接 + 'TFTSet19' (林小北等攻略作者发布的同款格式, 已用其编舞阿狸/爵士九五码反解验证)。"""
    if not board: return None
    codes = []
    for item in board["units"]:
        name = item["name"] if isinstance(item, dict) else item
        tc = UNITS[name].get("tftCode")
        if not tc: return None
        codes.append(tc)
    return "02" + "".join(codes) + "TFTSet19"

def fmt_board(title, d, extra=""):
    if not d:
        return f"\n【{title}】未能生成"
    traits = "、".join(f"{k}{v['count']}" for k, v in d["traits"].items())
    lines = [f"\n【{title}】{extra}", f"阵容: {fmt_units(d, None)}", f"激活非单人羁绊 {d['active_nonunique']} 个: {traits}"]
    if d.get("added") is not None:
        lines.append(f"换牌: 新上 {'、'.join(d['added']) or '—'}; 下掉 {'、'.join(d['dropped']) or '—'}; 保留 {len(d['kept'])} 张")
    if d.get("sona_guest"):
        lines.append(f"娑娜客串乐队推荐: {d['sona_guest']}")
    if d["unlock_notes"]:
        lines.append("解锁提醒: " + "; ".join(d["unlock_notes"]))
    return "\n".join(lines)

def main():
    ap = argparse.ArgumentParser(description="S19 合奏秘配阵器 v2")
    ap.add_argument("--ensemble", required=True, help="本局合奏弈子 1~6 张, 逗号分隔, 支持外号/简称")
    ap.add_argument("--hand", default="", help="手牌/已留弈子 (优先纳入, 逗号分隔)")
    ap.add_argument("--emblems", default="", help="已有纹章羁绊名 (逗号分隔)")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    ens, bad = parse_names(args.ensemble)
    hand, bad2 = parse_names(args.hand)
    emblem_traits = [t.strip() for t in args.emblems.replace("，", ",").split(",") if t.strip() in TRAITS]
    warnings = []
    if bad:
        warnings.append(f"未识别的合奏输入: {bad} (不在94弈子名单内, 已忽略)")
    if bad2:
        warnings.append(f"未识别的手牌输入: {bad2} (已忽略)")
    not_in_pool = [n for n in ens if n not in POOL]
    if not_in_pool:
        warnings.append(f"{not_in_pool} 不在合奏候选池(55张)内, 可能不是本局合奏弈子, 已按手牌处理")
        hand = list(dict.fromkeys(hand + not_in_pool))
        ens = [n for n in ens if n in POOL]
    if not ens:
        print("错误: 没有有效的合奏弈子输入。先确认本局合奏池里的任意 1~6 张再来。")
        sys.exit(2)
    r = solve(ens, hand, emblem_traits)
    if args.json:
        r["warnings"] = warnings
        print(json.dumps(r, ensure_ascii=False, indent=1))
        return
    for w in warnings:
        print("⚠ " + w)
    g = r["group"]
    if g["matched_groups"]:
        print(f"本局合奏池锁定: 第 {g['matched_groups']} 组" + (f" = {'、'.join(g['pool'])}" if g.get("pool") else " (多组仍匹配, 给更多合奏卡可唯一锁定)"))
    else:
        print("未匹配到任何一组合奏池, 按你给的卡当本局池处理; 最接近的组: " +
              "; ".join(f"第{c['id']}组(重合{c['overlap']}张)" for c in g.get("closest_groups", [])))
    print(f"智能选牌结论: 从本局合奏池中优选「最易过渡 + 9级羁绊最密」的核心3合奏: {' + '.join(r['core3'])}")
    tips = r["item_tips"]
    print(fmt_board("板块1 · 6级保血过渡阵 · 速刷20次灵光一闪", r["lv6"]))
    if tips["lv7_add"]:
        print(f"7级补位: 直接补【{tips['lv7_add']}】, 其余不动 (7级共激活 {r['lv7']['active_nonunique']} 个非单人羁绊)")
    tip_parts = []
    if tips["tank"]:
        tip_parts.append(f"前排肉装给{tips['tank']}(挨打叠灵光一闪最快)")
    if tips["ap"]:
        tip_parts.append(f"法装给{tips['ap']}打工")
    if tips["ad"]:
        tip_parts.append(f"物理/攻速装给{tips['ad']}打工")
    if tip_parts:
        print("装备&叠层技巧: " + ", ".join(tip_parts) + ", 确保上10级前叠满PVP 20次灵光一闪。")
    print(fmt_board("板块2 前置 · 8级阵 (链式过渡, 只补1张)", r["lv8"]))
    d9 = r["lv9_smeech"]
    ok = "✅ >=9 达标, 下回合必出史密奇" if d9 and d9["active_nonunique"] >= 9 else "⚠ 未达9羁绊, 需临场补纹章/转职"
    print(fmt_board("板块2 · 9级核心解锁阵 · 保留3合奏 + 必出史密奇 (固定锚点: 蕾欧娜+蒙多医生, 其余拼高费)", d9, extra=" " + ok))
    print(fmt_board("板块2+ · 9级成型阵 · 史密奇登场 (固定: 蕾欧娜+蒙多医生+史密奇)", r["lv9_final"]))
    for label, key in (("9级解锁阵", "lv9_smeech"), ("9级成型阵", "lv9_final"), ("10级路线A", "lv10_route_a"), ("10级路线B", "lv10_route_b")):
        c = team_code(r[key])
        if c: print(f"阵容码 · {label}: {c}")
    print(fmt_board("板块3 · 10级路线A · 保留3合奏满配九五 (固定4锚点: 蕾欧娜+蒙多医生+史密奇+娑娜)", r["lv10_route_a"]))
    print(fmt_board("板块3 · 10级路线B · 卸低费打工卡换高费上限 (固定4锚点不动)", r["lv10_route_b"]))
    print("\n提醒: K/DA 按1星保守计, 实战只会更容易达标; 路线B卸卡后合奏仍保底3个(含娑娜)。")

if __name__ == "__main__":
    main()
