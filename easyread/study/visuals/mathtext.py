"""해설 표기（$수식$, [[a|색 글자]], **굵게**）→ 글자만으로 읽히는 한 줄. 수식을 못 그리는 그림 도구에 이 글을 준다.

칸의 크기를 이 글로 잡고, 화면은 같은 자리에 KaTeX 로 그린 원문을 놓는다（archify.py 의 다리）. 화면이 답하지 않아도 이 글은 읽을 수 있다.
"""
from __future__ import annotations

import re
import unicodedata

_MARK = re.compile(r"\$([^$\n]+)\$|\[\[[abct]\|([^\]\n]+)\]\]|\*\*([^*\n]+)\*\*")
_TEX = re.compile(r"\\[a-zA-Z]{2,}|[_^]\{")
_HANGUL = re.compile(r"[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]")
_TOKEN = re.compile(r"\\[a-zA-Z]+|\\.|[{}_^]|\s+|[^\\{}_^\s]")
_WRAP = re.compile(r"c[abct]|text|mathrm|mathbf|operatorname")  # 모양만 정하는 명령. 뒤의 {…} 는 그대로 읽힌다
_SIGNS = {"times": "×", "div": "÷", "cdot": "·", "pm": "±", "approx": "≈", "neq": "≠", "ne": "≠", "leq": "≤", "le": "≤", "geq": "≥", "ge": "≥",
          "to": "→", "rightarrow": "→", "Rightarrow": "⇒", "infty": "∞", "angle": "∠", "circ": "°", "propto": "∝", "sum": "∑", "int": "∫",
          "cdots": "⋯", "ldots": "…", "dots": "…", "quad": " ", "qquad": " ", "left": "", "right": "", "displaystyle": ""}
_LOW = str.maketrans("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")
_HIGH = str.maketrans("0123456789+-=()n", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")


def _greek(name: str) -> str:
    try:
        return unicodedata.lookup(f"GREEK {'CAPITAL' if name[0].isupper() else 'SMALL'} LETTER {name.replace('var', '').upper().replace('LAMBDA', 'LAMDA')}")
    except KeyError:
        return ""


def _group(s: str) -> str:
    return s if len(s) < 2 or re.fullmatch(r"[\d.]+|\w[₀-₉]*", s) else f"({s})"


def glyphs(tex: str) -> str:
    """LaTeX 한 덩어리 → 글자. 모르는 명령은 이름만 남는다."""
    tokens, at = _TOKEN.findall(tex), 0

    def item() -> str:
        """다음 한 덩어리: {…} 이거나 글자 하나이거나 명령 하나."""
        nonlocal at
        while at < len(tokens) and tokens[at].isspace():
            at += 1
        if at >= len(tokens):
            return ""
        token = tokens[at]
        at += 1
        if token == "{":
            return run(True)
        if not token.startswith("\\"):
            return token
        name = token[1:]
        if name in ("frac", "dfrac", "tfrac"):
            top = _group(item())
            return f"{top}/{_group(item())}"
        if name == "sqrt":
            return "√" + _group(item())
        if not name[0].isalpha():
            return " " if name in ",;: " else "" if name == "!" else name
        if name in _SIGNS:
            return _SIGNS[name]
        return "" if _WRAP.fullmatch(name) else _greek(name) or name

    def run(inner: bool) -> str:
        nonlocal at
        out = []
        while at < len(tokens):
            token = tokens[at]
            if token == "}":
                at += 1
                if inner:
                    break
            elif token in "_^":
                at += 1
                part, table = item(), _LOW if token == "_" else _HIGH
                small = part.translate(table)
                out.append(small if part and all(a != b for a, b in zip(part, small)) else token + _group(part))
            elif token.isspace():
                at += 1
                out.append(" ")
            else:
                out.append(item())
        return "".join(out)

    return re.sub(r"\s+", " ", run(False)).strip()


def source(text: str) -> str:
    """수식이나 색이 든 글이면 화면이 그릴 원문, 아니면 "". $ 를 빠뜨린 LaTeX 도 한글이 없으면 통째로 수식으로 본다（fig-text.js 와 같은 규칙）."""
    s = text.strip()
    return s if _MARK.search(s) else f"${s}$" if _TEX.search(s) and not _HANGUL.search(s) and "$" not in s else ""


def plain(text: str) -> str:
    return _MARK.sub(lambda m: glyphs(m[1]) if m[1] else m[2] or m[3], source(text) or text)
