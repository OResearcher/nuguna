# 부품과 연결점만 적으면 전압과 전류를 계산하고 배선도를 그린다（직류, 교류 정상상태）.
# 한 줄에 부품 하나: 이름 연결점1 연결점2 값. 줄은 ; 나 줄바꿈으로 나눈다. 0 이 기준점이다.
#   V1 a 0 12 [위상°]  I1 0 a 2m  R1 a b 2k  L1 a b 20m  C1 b 0 100n  S1 a b on|off  K1 L1 L2 0.9
# 결합한 코일（K）은 각 코일의 첫 연결점이 점（●） 쪽이다. 전원은 첫 연결점이 + 쪽이다.
import cmath
import json
import math
import re
from itertools import permutations

SCALE = {"p": 1e-12, "n": 1e-9, "u": 1e-6, "µ": 1e-6, "μ": 1e-6, "m": 1e-3, "k": 1e3, "K": 1e3, "M": 1e6, "meg": 1e6, "G": 1e9}
UNIT = {"V": "V", "I": "A", "R": "Ω", "L": "H", "C": "F"}
TRACK, HALF = 88, 38


class Problem(Exception):
    pass


def number(text, name):
    m = re.fullmatch(r"([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(meg|[pnuµμmkKMG])?(?:ohm|[ΩΩVAHF])?", text)
    if not m:
        raise Problem(f"{name}의 값 '{text}'을(를) 읽을 수 없습니다. 예: 4.7k, 100n, 20m")
    return float(m[1]) * SCALE.get(m[2], 1)


def parse(text):
    parts, links = [], []
    for line in re.split(r"[;\n]+", text):
        t = line.split()
        if not t:
            continue
        name, kind = t[0], t[0][0].upper()
        if kind not in "VIRLCSK" or not re.fullmatch(r"\w{1,12}", name) or len(t) < 4 or len(t) > (5 if kind in "VI" else 4):
            raise Problem(f"'{line.strip()}' 줄을 읽을 수 없습니다. '이름 연결점 연결점 값' 순서로 적어 주세요.")
        if any(name == p["name"] for p in parts + links):
            raise Problem(f"부품 이름 {name}이(가) 두 번 나옵니다.")
        if kind == "K":
            k = number(t[3], name)
            if abs(k) > 1:
                raise Problem(f"{name}: 결합계수는 -1에서 1 사이여야 합니다.")
            links.append({"name": name, "coils": t[1:3], "k": k})
            continue
        ends = ["0" if n.lower() == "gnd" else n for n in t[1:3]]
        if not all(re.fullmatch(r"\w{1,8}", n) for n in ends) or ends[0] == ends[1]:
            raise Problem(f"{name}: 서로 다른 연결점 두 개를 적어 주세요.")
        part = {"name": name, "kind": kind, "ends": ends}
        if kind == "S":
            if t[3].lower() not in ("on", "off"):
                raise Problem(f"{name}: 스위치 값은 on 또는 off입니다.")
            part["on"] = t[3].lower() == "on"
        else:
            part["value"] = number(t[3], name)
            if kind in "RLC" and (part["value"] < 0 or kind != "R" and part["value"] == 0):
                raise Problem(f"{name}의 값은 0보다 커야 합니다.")
            part["phase"] = number(t[4], name) if len(t) == 5 else 0
        parts.append(part)
    coils = {p["name"]: p for p in parts if p["kind"] == "L"}
    for link in links:
        a, b = link["coils"]
        if a == b or a not in coils or b not in coils:
            raise Problem(f"{link['name']}: 결합할 코일 두 개의 이름을 적어 주세요.")
    if not any(p["kind"] in "VI" for p in parts):
        raise Problem("전원(V 또는 I)이 없습니다.")
    if len(parts) > 24:
        raise Problem("부품은 24개까지 넣을 수 있습니다.")
    return parts, links


def groups(parts):
    """선으로 이어진 연결점 묶음."""
    found = []
    for p in parts:
        near = [g for g in found if g & set(p["ends"])]
        found = [g for g in found if g not in near] + [set(p["ends"]).union(*near)]
    return found


def references(parts, links):
    """따로 떨어진 회로마다 0 V 로 볼 연결점 하나."""
    order = {}
    for i, p in enumerate(parts):
        for n in p["ends"]:
            order.setdefault(n, i)
    refs = []
    for g in sorted(groups(parts), key=lambda g: min(order[n] for n in g)):
        own = [p for p in parts if p["ends"][0] in g]
        source = next((p for p in own if p["kind"] == "V"), own[0])
        refs.append((g, "0" if "0" in g else source["ends"][1]))
    return refs


def solve(parts, links, refs, w):
    fixed = {ref for _, ref in refs}
    wired = [p for p in parts if p["kind"] in "VRL" or p["kind"] == "S" and p["on"] or p["kind"] == "C" and w]
    held = [g for g in groups(wired) if g & fixed]
    loose = sorted({n for p in parts for n in p["ends"]} - fixed - set().union(*held))
    if loose:
        raise Problem(f"연결점 {', '.join(loose)}의 전압이 정해지지 않습니다. 끊긴 곳이나 축전기로만 이어진 곳을 확인해 주세요.")
    nodes = sorted({n for p in parts for n in p["ends"]} - fixed)
    at = {n: i for i, n in enumerate(nodes)}
    branch = [p for p in wired if p["kind"] in "VLS" or p["kind"] == "R" and p["value"] == 0]
    row = {p["name"]: len(nodes) + i for i, p in enumerate(branch)}
    size = len(nodes) + len(branch)
    m = [[0j] * (size + 1) for _ in range(size)]

    def add(r, c, v):
        if r is not None and c is not None:
            m[r][c] += v

    for p in parts:
        a, b = (at.get(n) for n in p["ends"])
        r = row.get(p["name"])
        if r is not None:
            add(a, r, 1), add(b, r, -1), add(r, a, 1), add(r, b, -1)
            if p["kind"] == "V":
                m[r][size] = p["value"] * cmath.exp(1j * math.radians(p["phase"]))
            if p["kind"] == "L":
                m[r][r] -= 1j * w * p["value"]
        elif p["kind"] == "I":
            i = p["value"] * cmath.exp(1j * math.radians(p["phase"]))
            add(a, size, -i), add(b, size, i)
        elif p in wired:
            y = 1 / p["value"] if p["kind"] == "R" else 1j * w * p["value"]
            add(a, a, y), add(b, b, y), add(a, b, -y), add(b, a, -y)
    value = {p["name"]: p.get("value") for p in parts}
    for link in links:
        a, b = link["coils"]
        z = 1j * w * link["k"] * math.sqrt(value[a] * value[b])
        m[row[a]][row[b]] -= z
        m[row[b]][row[a]] -= z

    for c in range(size):
        top = max(range(c, size), key=lambda r: abs(m[r][c]))
        if abs(m[top][c]) < 1e-13:
            raise Problem("답이 하나로 정해지지 않습니다. 전원, 코일, 닫힌 스위치만으로 이어진 고리가 있는지 확인해 주세요.")
        m[c], m[top] = m[top], m[c]
        for r in range(size):
            if r != c and m[r][c]:
                k = m[r][c] / m[c][c]
                m[r] = [x - k * y for x, y in zip(m[r], m[c])]
    x = [m[i][size] / m[i][i] for i in range(size)]
    volt = {n: x[at[n]] if n in at else 0j for p in parts for n in p["ends"]}
    amp = {}
    for p in parts:
        a, b = p["ends"]
        if p["name"] in row:
            amp[p["name"]] = x[row[p["name"]]]
        elif p["kind"] == "I":
            amp[p["name"]] = p["value"] * cmath.exp(1j * math.radians(p["phase"]))
        else:
            y = 0 if p not in wired else 1 / p["value"] if p["kind"] == "R" else 1j * w * p["value"]
            amp[p["name"]] = (volt[a] - volt[b]) * y
    # 끝수 오차만 남은 값은 0 으로 본다
    high, big = max(map(abs, volt.values())), max(map(abs, amp.values()))
    faint = 1e-12 * high * max([1 / p["value"] if p["kind"] == "R" else w * p["value"] for p in wired if p["kind"] in "RC" and p["value"]], default=0)
    # 모든 연결점에서 들어온 전류와 나간 전류가 같은지 다시 확인한다
    for n in nodes:
        flow = [amp[p["name"]] * (1 if p["ends"][0] == n else -1) for p in parts if n in p["ends"]]
        if abs(sum(flow)) > 1e-9 * big + faint:
            raise Problem("계산 결과가 전류 법칙에 맞지 않습니다. 값의 크기 차이가 너무 큽니다.")
    return ({n: 0j if abs(v) < 1e-11 * high else v for n, v in volt.items()},
            {n: 0j if abs(v) < max(1e-11 * big, faint) else v for n, v in amp.items()})


def tidy(x, digits=6):
    x = float(f"{x:.{digits}g}")
    return int(x) if x == int(x) and abs(x) < 1e15 else x


def turn(v):
    d = round(math.degrees(cmath.phase(v)), 2) if v else 0
    return tidy(180 if d == -180 else d)


def si(x, unit):
    if not x:
        return "0 " + unit
    e = max(-12, min(9, 3 * math.floor(math.log10(abs(float(f"{x:.4g}"))) / 3)))
    return f"{tidy(x / 10 ** e, 4)} {({-12: 'p', -9: 'n', -6: 'μ', -3: 'm', 0: '', 3: 'k', 6: 'M', 9: 'G'})[e]}{unit}"


def shown(v, unit, w):
    if not w:
        return si(v.real, unit)
    d = turn(v)
    return si(abs(v), unit) + (f"∠{tidy(d, 3)}°" if d else "")


def wide(words):
    """글자 폭의 어림값（17 크기）."""
    return sum(17 if c > "\u2e80" else 13 if c > "\u2000" or c in "mMW" else 9.5 for c in words)


def arrange(names, pairs):
    """이어진 연결점끼리 가깝게 놓는 순서. 처음 적은 순서를 되도록 지킨다."""
    def cost(order):
        at = {n: i for i, n in enumerate(order)}
        return sum(3 * (abs(at[a] - at[b]) - 1) for a, b in pairs) + sum(abs(at[n] - i) for i, n in enumerate(names)) * 0.01
    if len(names) <= 7:
        return list(min(permutations(names), key=cost))
    order, moved = list(names), True
    while moved:
        moved = False
        for i in range(len(order) - 1):
            swap = order[:i] + [order[i + 1], order[i]] + order[i + 2:]
            if cost(swap) < cost(order) - 1e-9:
                order, moved = swap, True
    return order


def draw(parts, links, refs, volt, amp, w, title):
    # 1. 가로 자리: 기준점에 닿는 부품은 아래로, 나머지는 연결점 사이에 놓는다. 간격은 글자 길이에 맞춘다
    label = {}
    for p in parts:
        now = amp[p["name"]] * (-1 if p["kind"] == "V" else 1)  # 전원은 + 쪽에서 나가는 방향
        size = ("닫힘" if p["on"] else "열림") if p["kind"] == "S" else si(p["value"], UNIT[p["kind"]])
        label[p["name"]] = f"{p['name']} {size}", shown(now if w else complex(abs(now)), "A", w), now
    name = {n: f"{n}: {shown(v, 'V', w)}" for n, v in volt.items()}
    room = {k: max(wide(v[0]), wide(v[1])) for k, v in label.items()}
    left, right, down, across, spans, x, end = {}, {}, [], [], [], 50, 0
    for group, ref in refs:
        own = [p for p in parts if p["ends"][0] in group]
        beside = [p for p in own if ref not in p["ends"]]
        order = arrange(list(dict.fromkeys(n for p in own for n in p["ends"] if n != ref)), [p["ends"] for p in beside])
        at = {n: i for i, n in enumerate(order)}
        taken, gaps = [], {}
        for p in sorted(beside, key=lambda p: abs(at[p["ends"][0]] - at[p["ends"][1]])):
            i, k = sorted(at[n] for n in p["ends"])
            t = 0 if k == i + 1 else 1  # 같은 자리를 지나는 부품은 한 층 위로 올린다
            while any(t == u and i < d and c < k for u, c, d in taken):
                t += 1
            taken.append((t, i, k))
            g = min(range(i, k), key=lambda g: abs(2 * g + 1 - i - k))
            across.append((p, order[i], order[k], t, order[g], order[g + 1]))
            gaps[g] = max(gaps.get(g, 150), room[p["name"]] + 30)
        start = x
        for i, n in enumerate(order):
            left[n] = right[n] = x
            for p in (p for p in own if n in p["ends"] and ref in p["ends"]):
                down.append((p, n, ref, x))
                right[n] = x
                x = max(x + room[p["name"]] + 65, left[n] + wide(name[n]) + 30)
            end = max(end, x, left[n] + wide(name[n]) + 30)
            x = max(x, left[n] + wide(name[n]) + 30, right[n] + gaps.get(i, 0))
        legs = [d[3] for d in down if d[2] == ref]
        spans.append((ref, min(legs, default=start), max(legs, default=start)))
    top = 66 + TRACK * max((a[3] for a in across), default=0)
    bottom = top + 190
    middle = top + 104
    wires, out = [], []

    def text(x, y, words, colour="ink", anchor="start"):
        out.append(f'<text x="{x:g}" y="{y:g}" fill="{colour}" text-anchor="{anchor}">{words}</text>')

    # 2. 부품 하나. (ux, uy) 는 첫 연결점에서 둘째 연결점으로 가는 방향
    def symbol(p, cx, cy, ux, uy):
        def at(s, h=0):
            return f"{cx + ux * s - uy * h:g}", f"{cy + uy * s + ux * h:g}"

        def part(tag, a, b, more=""):
            (x1, y1), (x2, y2) = a, b
            out.append(f'<{tag} x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"{more}/>')
        kind, a, b = p["kind"], at(-HALF), at(HALF)
        if kind == "V" and not w:
            part("battery", b, a)
        elif kind in "VI":
            part("line", a, at(-18)), part("line", at(18), b)
            out.append(f'<circle cx="{cx:g}" cy="{cy:g}" r="18" stroke="ink"/>')
            if kind == "I":
                part("arrow", at(-11), at(11), ' size="9"')
            else:
                out.append(f'<path d="M{cx - 10:g} {cy:g}q5 -11 10 0q5 11 10 0"/>')
        elif kind == "S":
            part("line", a, at(-18)), part("line", at(18), b)
            part("line", at(-18), at(18) if p["on"] else at(13, -17))
            for s in (-18, 18):
                out.append('<circle cx="{}" cy="{}" r="3.5" fill="paper" stroke="ink"/>'.format(*at(s)))
        else:
            part({"R": "resistor", "L": "coil", "C": "capacitor"}[kind], a, b)
        if kind == "V":
            px, py = (cx - ux * 30, cy - 5) if ux else (cx - 26, cy - uy * 14 + 6)
            text(px, py, "+", "red", "middle")
        if any(p["name"] in link["coils"] for link in links):
            px, py = at(-HALF - 2, 13 * (uy - ux))  # 세로 부품은 왼쪽, 가로 부품은 위쪽
            out.append(f'<circle cx="{px}" cy="{py}" r="3.5" fill="purple"/>')
        head, flow, now = label[p["name"]]
        if now:  # 부품은 첫 연결점에서 들어가는 방향. 직류의 음수는 뒤집어 실제 방향으로 그린다
            f = (-1 if kind == "V" else 1) * (-1 if not w and now.real < 0 else 1)
            tip = [at(-HALF - 14 + f * 7), at(-HALF - 14 - f * 6, -6), at(-HALF - 14 - f * 6, 6)]
            out.append('<polygon points="{}" fill="blue"/>'.format(" ".join(",".join(t) for t in tip)))
        return head, flow

    for p, a, b, t, near, far in across:
        cx = (right[near] + left[far]) / 2
        y = top - TRACK * t
        xa, xb = right[a], left[b]
        wires += [(a, xa, top, xa, y), (a, xa, y, cx - HALF, y), (b, cx + HALF, y, xb, y), (b, xb, y, xb, top)]
        head, flow = symbol(p, cx, y, 1 if p["ends"][0] == a else -1, 0)
        text(cx, y - 42, head, "ink", "middle"), text(cx, y - 23, flow, "blue", "middle")
    for p, n, ref, cx in down:
        wires += [(n, cx, top, cx, middle - HALF), (ref, cx, middle + HALF, cx, bottom)]
        head, flow = symbol(p, cx, middle, 0, 1 if p["ends"][0] == n else -1)
        text(cx + 25, middle - 3, head), text(cx + 25, middle + 17, flow, "blue")
    for n in left:
        wires.append((n, left[n], top, right[n], top))
        leg = any(d[1] == n for d in down)
        text(left[n] + (12 if leg else -8), top + 34, name[n], "teal")
    for ref, a, b in spans:
        wires.append((ref, a, bottom, b, bottom))
        out.append(f'<path d="M{a:g} {bottom}v10M{a - 13:g} {bottom + 10}h26M{a - 8:g} {bottom + 16}h16M{a - 3:g} {bottom + 22}h6"/>')

    # 3. 같은 연결점의 선을 합치고, 세 갈래 이상 만나는 곳에 점을 찍는다
    lines = []
    for n in dict.fromkeys(wire[0] for wire in wires):
        own = []
        for flat in (True, False):
            rows = {}
            for _, x1, y1, x2, y2 in (wire for wire in wires if wire[0] == n):
                if flat and y1 == y2 and x1 != x2:
                    rows.setdefault(y1, []).append(sorted((x1, x2)))
                if not flat and x1 == x2 and y1 != y2:
                    rows.setdefault(x1, []).append(sorted((y1, y2)))
            for where, bits in rows.items():
                bits.sort()
                merged = [bits[0]]
                for a, b in bits[1:]:
                    if a <= merged[-1][1]:
                        merged[-1] = [merged[-1][0], max(b, merged[-1][1])]
                    else:
                        merged.append([a, b])
                own += [(flat, where, a, b) for a, b in merged]
        for flat, where, a, b in own:
            lines.append(f"M{a:g} {where:g}H{b:g}" if flat else f"M{where:g} {a:g}V{b:g}")
        spots = {spot for wire in wires if wire[0] == n for spot in (wire[1:3], wire[3:])}
        for px, py in sorted(spots):
            ways = 0
            for flat, where, a, b in own:
                along, off = (px, py) if flat else (py, px)
                if off == where and a <= along <= b:
                    ways += 1 if along in (a, b) else 2
            if ways > 2:
                out.append(f'<circle cx="{px:g}" cy="{py:g}" r="4" fill="ink"/>')
    out.insert(0, f'<path d="{"".join(lines)}"/>')
    height = bottom + 40
    if links:
        height += 26
        note = "● 감기 시작, " + ", ".join(f"{'–'.join(k['coils'])} 결합계수 {tidy(k['k'])}" for k in links)
        text(24, height - 16, note, "soft")
        end = max(end, 40 + wide(note))
    width = math.ceil(end)
    if width > 1600 or height > 1400:
        return None
    return {"title": title, "width": width, "height": int(height), "svg": "\n".join(out)}


def main(data):
    parts, links = parse(str(data["circuit"]))
    f = float(data.get("frequency") or 0)
    if f < 0:
        raise Problem("주파수는 0 이상이어야 합니다.")
    w = 2 * math.pi * f
    refs = references(parts, links)
    volt, amp = solve(parts, links, refs, w)
    result = {}

    def put(key, v):
        result[key] = tidy(abs(v) if w else v.real)
        if w:
            result[key + " deg"] = turn(v)
    for n in volt:
        if n not in {ref for _, ref in refs}:
            put(f"V({n})", volt[n])
    for p in parts:  # 전원의 전류는 + 쪽에서 나가는 방향
        put(f"I({p['name']})", -amp[p["name"]] if p["kind"] == "V" else amp[p["name"]])
    for p in parts:
        if p["kind"] == "V" and w and amp[p["name"]] and p["value"]:
            z = (volt[p["ends"][0]] - volt[p["ends"][1]]) / -amp[p["name"]]
            put(f"Z({p['name']})", z)
            if z.imag > 0 and abs(z.real) < 1e-9 * abs(z):
                result[f"L({p['name']})"] = tidy(z.imag / w)
    picture = draw(parts, links, refs, volt, amp, w, "회로도: " + (f"교류 {si(f, 'Hz')}" if w else "직류"))
    if picture:
        result["picture"] = picture
    return result


try:
    answer = main(inputData)  # noqa: F821
except Problem as error:
    answer = {"error": str(error)}
print(json.dumps(answer, ensure_ascii=False))
