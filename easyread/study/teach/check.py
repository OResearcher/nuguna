"""글 검사: 찾은 것을 한 번에 모아 그 장면만 고친다.

코드가 보는 것: 계산이 맞나（sums）, 식이 $ 밖에 있나（naked）, 낱말을 뜻보다 먼저 썼나（early）.
AI 가 보는 것: 틀린 말（facts）. 인용한 문장이 글에 없으면 버린다.
"""
from __future__ import annotations

import ast
import json
import operator
import re

from . import rules, write
from .floor import FLOOR

# ---------- 틀린 말 ----------

def facts_prompt(problem: dict, text: str) -> str:
    return f"""\
당신은 이 문제가 나온 과목을 가르치는 교수입니다. 처음 배우는 사람을 위해 쉽게 쓴 글에서 **틀린 말**만 찾습니다. 쉽게 쓰려고 뺀 것은 괜찮고, 읽은 사람이 나중에 잘못 알게 될 말만 적습니다. 없으면 빈 목록입니다.

# 문제
{write._problem(problem)}

# 글 ([번호]가 장면 번호)
{text}

# 출력 (JSON만)
{{"errors":[{{"n":3,"quote":"글에서 그대로 옮긴 부분","wrong":"무엇이 왜 틀렸는지","fix":"쉬운 말로 바르게 고친 문장","level":"major|minor"}}]}}"""


def _flat(s: str) -> str:
    return re.sub(r"[\s$\"'“”‘’]+", "", s)


def facts(raw, items: list[dict]) -> list[dict]:
    """모델이 짚은 틀린 말 → [{n, what}]. 인용이 그 장면에 없으면 있는 장면을 찾고, 어디에도 없으면 버린다."""
    texts = [_flat(write.numbered([s])) for s in items]
    out = []
    for e in raw.get("errors") if isinstance(raw, dict) and isinstance(raw.get("errors"), list) else []:
        if not isinstance(e, dict) or not isinstance(e.get("quote"), str):
            continue
        q = _flat(write.plain(e["quote"]))[:80]
        n = write._n(e.get("n"), len(items))
        if not q or not (n and q in texts[n - 1]):
            n = next((i for i, t in enumerate(texts, 1) if q and q in t), 0)
        if n:
            out.append({"n": n, "what": f"「{e['quote'].strip()}」 {write._str(e.get('wrong'))} → {write._str(e.get('fix'))}", "major": e.get("level") != "minor"})
    return out


# ---------- 계산 ----------

_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv, ast.Pow: operator.pow, ast.USub: operator.neg, ast.UAdd: operator.pos}
_FRAC = re.compile(r"\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}")
_SQRT = re.compile(r"\\sqrt\{([^{}]*)\}")
_ROLE = re.compile(r"\\c[abct]\{([^{}]*)\}")


def _value(src: str) -> float | None:
    """숫자와 사칙연산뿐인 식의 값. 글자가 섞였으면 None."""
    s = _ROLE.sub(r"\1", re.sub(r"\\(?:text|mathrm)\{[^{}]*\}", "", src))
    s = re.sub(r"\\[,;:! ]|\\quad|~|\\left|\\right", "", s)
    for _ in range(4):
        s = _SQRT.sub(r"((\1)**0.5)", _FRAC.sub(r"((\1)/(\2))", s))
    s = re.sub(r"\^\{([^{}]*)\}|\^(\d)", lambda m: "**(" + (m[1] or m[2]) + ")", s)
    s = s.replace("\\times", "*").replace("\\cdot", "*").replace("\\div", "/").replace("×", "*").replace("÷", "/").replace("−", "-").replace("{", "(").replace("}", ")")
    s = re.sub(r"(?<=\d),(?=\d{3})", "", s).strip()
    if not s or not re.fullmatch(r"[\d.+\-*/() ]+", s):
        return None

    def walk(node):
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return float(node.value)
        if isinstance(node, ast.BinOp) and type(node.op) in _OPS:
            a, b = walk(node.left), walk(node.right)
            if isinstance(node.op, ast.Pow) and abs(b) > 50:
                raise ValueError("too big")
            return _OPS[type(node.op)](a, b)
        if isinstance(node, ast.UnaryOp) and type(node.op) in _OPS:
            return _OPS[type(node.op)](walk(node.operand))
        raise ValueError("not arithmetic")
    try:
        v = walk(ast.parse(s, mode="eval").body)
        return v if isinstance(v, float) and abs(v) < 1e15 else None
    except (ValueError, SyntaxError, ZeroDivisionError, OverflowError, TypeError, RecursionError, MemoryError):
        return None


def _step(src: str) -> float:
    """적힌 숫자의 마지막 자리 크기. 0.63 이면 0.01."""
    m = re.findall(r"\d+(?:\.(\d+))?", src)
    return 10.0 ** -len(m[-1]) if m else 1.0


def sums(tex: str) -> list[str]:
    """한 식 안에서 "계산 = 값" 이 맞지 않는 것. 반올림（마지막 자리）과 1% 까지는 맞는 것으로 본다."""
    parts = re.split(r"=|\\approx|\\simeq|≈|\\fallingdotseq|\\doteq", tex)
    bad = []
    for a, b in zip(parts, parts[1:]):
        x, y = _value(a), _value(b)
        # 단위가 바뀌면（2 mH → 0.002 H）값이 달라도 된다. 단위가 있는 쪽끼리 다르면 보지 않는다
        ua, ub = (re.findall(r"\\(?:text|mathrm)\{([^{}]*)\}", p) for p in (a, b))
        if x is None or y is None or (ua and ub and ua[-1].strip() != ub[-1].strip()):
            continue
        if abs(x - y) > max(abs(x) * 0.01, _step(b) * 0.51, 1e-9):
            bad.append(f"{a.strip()} = {b.strip()} 이 맞지 않음（계산하면 {x:.6g}）")
    return bad


# ---------- $ 밖의 식 ----------

_NAKED = re.compile(r"\\[a-zA-Z]+|[A-Za-z0-9)]\s*[\^_]\s*[A-Za-z0-9{(]|√|[²³⁻]|[A-Za-z0-9.)]\s*[×÷]\s*[A-Za-z0-9.(]|\b[A-Za-z]\w?\s*=\s*[A-Za-z0-9(−-]")


def naked(text: str) -> str:
    """$ 밖에 적은 식의 첫 조각. 없으면 ""."""
    out = re.sub(r"\$[^$\n]*\$", " ", text)
    m = _NAKED.search(out)
    return out[max(0, m.start() - 8):m.end() + 8].strip() if m else ""


def by_code(items: list[dict], terms: list[dict]) -> list[dict]:
    """코드로 찾은 것 → [{n, what, major}]."""
    out = []
    for n, s in enumerate(items, 1):
        whole = [s["title"], *s["body"]]
        for tex in [s["eq"], *re.findall(r"\$([^$\n]+)\$", "\n".join(whole))]:
            out += [{"n": n, "what": f"계산이 틀림: {b}", "major": True} for b in sums(tex)]
        for t in whole:
            if bit := naked(t):
                out.append({"n": n, "what": f"식이 $ 밖에 있음: 「{bit}」 → $…$ 안에 LaTeX로", "major": True})
    for t in terms:
        name, first = write._str(t.get("name")), write._n(t.get("n"), len(items))
        if len(name) < 2 or first < 2:
            continue
        early = next((n for n, s in enumerate(items[:first - 1], 1) if name in write.plain("\n".join([s["title"], *s["body"]]))), 0)
        if early:
            out.append({"n": early, "what": f"「{name}」의 뜻은 {first}장에서 말하는데 여기서 먼저 씀 → 쉬운 말로 바꾸거나 여기서 뜻을 한 문장으로 말하기", "major": False})
    return out


# ---------- 고치기 ----------

def repair_prompt(items: list[dict], found: list[dict], lang: str) -> str:
    want = {f["n"] for f in found}
    rows = [{"n": n, **{k: s[k] for k in ("title", "body", "eq")}, **({"picture": s["picture"]} if n in want else {})} for n, s in enumerate(items, 1)]
    return f"""\
짚인 곳만 바르게 고칩니다. 나머지 문장은 그대로 둡니다. 지적이 맞지 않으면 고치지 않습니다. 고친 문장이 앞뒤 장면과 어긋나지 않게 합니다. 글은 {lang}로 씁니다.

# 장면
{json.dumps(rows, ensure_ascii=False)}

# 짚인 곳
{json.dumps([{"n": f["n"], "what": f["what"]} for f in found], ensure_ascii=False)}

{FLOOR}

{rules.WRITING}

{rules.MARKUP}

# 출력 (고친 장면만, JSON만)
{{"change":[{{"n":3,"title":"…","body":["…"],"eq":"","picture":"…"}}]}}"""


def repaired(items: list[dict], raw, found: list[dict]) -> list[dict]:
    """고친 장면을 끼운 새 목록. 짚지 않은 장면을 고쳐 왔으면 버린다."""
    out, want = [dict(s) for s in items], {f["n"] for f in found}
    for c in raw.get("change") if isinstance(raw, dict) and isinstance(raw.get("change"), list) else []:
        n = write._n(c.get("n"), len(out)) if isinstance(c, dict) else 0
        body = [b.strip() for b in (c.get("body") if isinstance(c.get("body"), list) else []) if isinstance(b, str) and b.strip()] if n else []
        if n not in want or not body or not write._str(c.get("title")):
            continue
        out[n - 1].update(title=write._str(c["title"]), body=body, eq=write._str(c.get("eq")).strip("$"), picture=write._str(c.get("picture")) or out[n - 1]["picture"])
    return out
