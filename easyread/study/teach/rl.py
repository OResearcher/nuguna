"""검토된 직렬 RL 시정수 문제의 계산·원고·설명을 한 번에 만든다.

명시적인 직렬 RL 회로에서 저항 R, 인덕턴스 L, 시정수 τ 중 둘이 주어지고
나머지 하나를 묻는 문제만 다룬다. 원문에서 읽은 값, 독립 계산, 보기 일치,
교재 답이 모두 맞을 때만 write.lesson 입력 모양의 (text, guide, explanation)을
돌려주고, 모호하거나 지원하지 않거나 답이 충돌하면 None을 돌려준다.
"""
from __future__ import annotations

import math
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP, localcontext

from .. import normalize
from . import check, write

RULE = "rl.series.tau@1"
_LANGS = {"한국어", "ko", "ko-kr", "korean"}
_DIMS = ("R", "L", "tau")

_ONE, _MILLI, _MICRO, _NANO = Decimal("1"), Decimal("0.001"), Decimal("0.000001"), Decimal("0.000000001")
_KILO, _MEGA = Decimal("1000"), Decimal("1000000")

# 단위 → (차원, SI 배율, 표준 눈금)
_UNITS = {
    "Ω": ("R", _ONE, "Ω"), "ohm": ("R", _ONE, "Ω"), "ohms": ("R", _ONE, "Ω"), "옴": ("R", _ONE, "Ω"),
    "kΩ": ("R", _KILO, "kΩ"), "kohm": ("R", _KILO, "kΩ"),
    "MΩ": ("R", _MEGA, "MΩ"), "Mohm": ("R", _MEGA, "MΩ"), "mΩ": ("R", _MILLI, "mΩ"),
    "H": ("L", _ONE, "H"), "mH": ("L", _MILLI, "mH"), "μH": ("L", _MICRO, "μH"),
    "µH": ("L", _MICRO, "μH"), "uH": ("L", _MICRO, "μH"), "nH": ("L", _NANO, "nH"),
    "s": ("tau", _ONE, "s"), "초": ("tau", _ONE, "s"), "ms": ("tau", _MILLI, "ms"),
    "밀리초": ("tau", _MILLI, "ms"), "μs": ("tau", _MICRO, "μs"), "µs": ("tau", _MICRO, "μs"),
    "us": ("tau", _MICRO, "μs"), "마이크로초": ("tau", _MICRO, "μs"), "ns": ("tau", _NANO, "ns"),
}
_LABELS = {
    ("R", _ONE): "Ω", ("R", _MILLI): "mΩ", ("R", _KILO): "kΩ", ("R", _MEGA): "MΩ",
    ("L", _ONE): "H", ("L", _MILLI): "mH", ("L", _MICRO): "μH", ("L", _NANO): "nH",
    ("tau", _ONE): "s", ("tau", _MILLI): "ms", ("tau", _MICRO): "μs", ("tau", _NANO): "ns",
}
_KO_TIME = {_ONE: "초", _MILLI: "밀리초", _MICRO: "마이크로초", _NANO: "나노초"}

_NUM = r"[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:\s*×\s*10\s*\^\s*\{?\s*[+-]?\d+\s*\}?)?"
_UNIT_ALT = "|".join(re.escape(u) for u in sorted(_UNITS, key=len, reverse=True))
_VAL_UNIT = re.compile(rf"(?<![\dA-Za-z./+\-,{{}}])(?P<num>{_NUM})\s*(?P<unit>{_UNIT_ALT})(?![A-Za-z])")
_NUM_PARTS = re.compile(r"^(?P<mant>[+-]?(?:\d+(?:\.\d+)?|\.\d+))(?:\s*×\s*10\s*\^\s*\{?\s*(?P<exp>[+-]?\d+)\s*\}?)?$")
_CHOICE_RE = re.compile(rf"^(?P<num>{_NUM})(?:\s*(?P<unit>{_UNIT_ALT})(?![A-Za-z]))?$")
_KW = re.compile(r"시정수|인덕턴스|코일|저항|τ|(?<![A-Za-z])R(?![A-Za-z])|(?<![A-Za-z])L(?![A-Za-z])")
_TEXT_CMD = re.compile(r"\\(?:text|mathrm|mathbf|mathit|mathsf|operatorname)\{([^{}]*)\}")
_THIN = re.compile(r"\\(?:,|;|:|!|quad|qquad| )|~")
_ATTACHED_BRACKET = re.compile(r"\s*(?:의\s*)?(?:값\s*)?[\[\(]\s*([^\[\]\(\)]{1,16}?)\s*[\]\)]")
_BRACKET = re.compile(r"[\[\(]\s*([^\[\]\(\)]{1,16}?)\s*[\]\)]")
_SERIES_BAD = re.compile(r"(?<![A-Za-z])(?:RC|RLC|LC|parallel)(?![A-Za-z])")
_EXTRA_WORDS = ("전압", "볼트", "전류", "암페어", "전원", "기전력", "주파수", "교류", "직류", "스위치", "전력", "에너지", "저항률", "온도", "권수", "투자율")
_NEG_ASK = re.compile(r"아니|옳지|틀린|틀렸|거짓|해당하지|말하지|증가|감소|배로|배가|몇\s*배|반으로|절반|늘어|줄어|늘면|줄면|두\s*배|세\s*배|\d+\s*배")
_EXTRA_VALUE = re.compile(r"(?<![A-Za-z])\d+(?:\.\d+)?\s*[kKmMμu]?(?:V|A)(?![A-Za-z])|(?<![A-Za-z])V\s*=")
_NEG_NUM = re.compile(r"[-−]\s*\d")
_FRAC_INPUT = re.compile(r"\d\s*[/⁄∕]\s*\d|\d+\s*분의\s*\d+|[½¼¾⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]|\\frac")
_SCI_NUM = re.compile(r"×\s*10\s*\^\s*\{?\s*[+-]?\d+\s*\}?")


def _plain(s) -> str:
    """원문·보기의 LaTeX 표기를 단위와 수를 읽을 수 있는 글자로 고친다."""
    s = str(s)
    for _ in range(4):
        s2 = _TEXT_CMD.sub(r"\1", s)
        if s2 == s:
            break
        s = s2
    s = s.replace("$", " ")
    s = s.replace("\\Omega", "Ω").replace("\\omega", "ω").replace("\\mu", "μ").replace("\\tau", "τ")
    s = s.replace("\\times", "×").replace("\\cdot", "×").replace("\\div", "÷")
    s = _THIN.sub(" ", s).replace("\\left", "").replace("\\right", "")
    s = s.replace("−", "-").replace("µ", "μ")
    s = re.sub(r"μ\s+(?=[sH])", "μ", s)
    s = re.sub(r"(?<=[kMmn]) (?=(?:Ω|H)(?![A-Za-z]))", "", s)
    s = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _parse_num(token: str) -> Decimal | None:
    m = _NUM_PARTS.fullmatch(token.strip())
    if not m:
        return None
    try:
        exp = int(m.group("exp") or 0)
        if abs(exp) > 60 or len(m.group("mant")) > 32:
            return None
        with localcontext() as c:
            c.prec = 50
            val = Decimal(m.group("mant")).scaleb(exp)
        return val if val.is_finite() else None
    except (InvalidOperation, ValueError, ArithmeticError):
        return None


def _unit_info(token: str):
    got = _UNITS.get(token.strip().replace("µ", "μ"))
    return None if got is None else {"dim": got[0], "scale": got[1], "label": got[2]}


def _kw_dim(tok: str) -> str:
    if tok in ("시정수", "τ"):
        return "tau"
    return "L" if tok in ("인덕턴스", "코일", "L") else "R"


def _explicit_series_rl(plain: str) -> bool:
    if "직렬" not in plain or "병렬" in plain or _SERIES_BAD.search(plain) or "\\" in plain:
        return False
    if any(w in plain for w in ("콘덴서", "커패시터", "캐패시터", "축전기", "상호유도", "상호 인덕턴스", "비이상", "내부저항", "내부 저항")):
        return False
    if any(w in plain for w in _EXTRA_WORDS) or _NEG_ASK.search(plain) or _EXTRA_VALUE.search(plain) or "±" in plain:
        return False
    if re.search(r"(?<![A-Za-z])V(?![A-Za-z])", plain):
        return False
    scan = _SCI_NUM.sub(" ", plain)  # 지수의 음수 부호는 음수 입력이 아니다
    if _NEG_NUM.search(scan) or _FRAC_INPUT.search(scan):
        return False
    has_r = "저항" in plain or bool(re.search(r"(?<![A-Za-z])R(?![A-Za-z])", plain))
    has_l = any(w in plain for w in ("코일", "인덕턴스")) or bool(re.search(r"(?<![A-Za-z])L(?![A-Za-z])", plain))
    return has_r and has_l


def _num_step(token: str) -> Decimal | None:
    """적힌 수의 마지막 자리 크기. 3.33이면 0.01, 4×10^-3이면 0.001. 정수 끝 0은 반올림 자리로 본다."""
    m = _NUM_PARTS.fullmatch(token.strip())
    if not m:
        return None
    mant = m.group("mant").lstrip("+-")
    frac = mant.split(".")[1] if "." in mant else ""
    exp = int(m.group("exp") or 0)
    try:
        with localcontext() as c:
            c.prec = 50
            if not frac and mant.isdigit() and len(mant) > 1 and mant.endswith("0"):
                return Decimal(1).scaleb(exp + len(mant) - len(mant.rstrip("0")))
            return Decimal(1).scaleb(exp - len(frac))
    except (InvalidOperation, ValueError, ArithmeticError):
        return None


def _parse_choice_parts(raw):
    if isinstance(raw, bool) or not isinstance(raw, (str, int, float)):
        return None
    text = normalize.choice_text(str(raw)).strip()
    if not text:
        return None
    m = _CHOICE_RE.fullmatch(_plain(text))
    if m:
        num = _parse_num(m.group("num"))
        if num is None:
            return None
        unit = _unit_info(m.group("unit")) if m.group("unit") else None
        return None if m.group("unit") and unit is None else {"num": num, "unit": unit, "raw": text, "step": _num_step(m.group("num"))}
    # 산술식 검사기가 단위까지 지워 버리기 전에 해석하지 못한 단위를 거절한다.
    if re.search(r"[a-zA-Z가-힣Ωμ]", re.sub(r"\\(?:frac|sqrt|times|div|cdot)", "", text)):
        return None
    v = check._value(text.strip("$"))
    if isinstance(v, float) and math.isfinite(v):
        return {"num": Decimal(str(v)), "unit": None, "raw": text, "step": None}
    return None


def _matches(part: dict, target: str, target_si: Decimal, target_scale: Decimal) -> bool:
    """보기·답안 글의 수가 계산값과 맞는지. 적힌 마지막 자리의 반올림 폭까지 본다."""
    if part["unit"] is None:
        si, dim, scale = part["num"] * target_scale, target, target_scale
    else:
        si, dim, scale = part["num"] * part["unit"]["scale"], part["unit"]["dim"], part["unit"]["scale"]
    if dim != target:
        return False
    step = part.get("step")
    tol = abs(target_si) * Decimal("1e-12") + (step * scale / 2 if step is not None else abs(target_si) * Decimal("1e-6"))
    tol = min(tol, abs(target_si) * Decimal("0.01"))
    return abs(si - target_si) <= tol


def _q(a: Decimal, b: Decimal) -> Decimal:
    with localcontext() as c:
        c.prec = 28
        return a / b


def _fmt(x, digits: int = 6) -> str:
    """사람에게 보여 줄 숫자. 반올림은 화면에 낼 때 한 번만 한다."""
    d = Decimal(str(x)) if not isinstance(x, Decimal) else x
    if d == 0:
        return "0"
    if abs(d.adjusted()) > 30:
        return format(d.normalize(), "g")
    with localcontext() as c:
        c.prec = 50
        exp = d.adjusted()
        q = Decimal(1).scaleb(exp - digits + 1)
        d = d.quantize(q, rounding=ROUND_HALF_UP)
    s = format(d.normalize(), "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s or "0"


def _fmt_c(x) -> str:
    """보기에서 고른 답처럼 이미 정해진 유효숫자를 그대로 보여 준다."""
    d = Decimal(str(x)) if not isinstance(x, Decimal) else x
    if d == 0:
        return "0"
    s = format(d.normalize(), "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s or "0"


def _unit_suffix(dim: str, scale: Decimal) -> str:
    if dim == "tau":
        return _KO_TIME.get(scale, " " + _LABELS.get((dim, scale), "s"))
    return " " + _LABELS.get((dim, scale), "")


def _amount_text(dim: str, text: str, scale: Decimal) -> str:
    return f"{text}{_unit_suffix(dim, scale)}".rstrip()


def _amount(dim: str, num: Decimal, scale: Decimal) -> str:
    return _amount_text(dim, _fmt(num), scale)


def _batchim(s: str) -> bool:
    t = s.rstrip()
    if not t:
        return False
    if t.endswith("Ω"):
        return True
    return "가" <= t[-1] <= "힣" and (ord(t[-1]) - 0xAC00) % 28 != 0


def _topic(s: str) -> str:
    return s + ("은" if _batchim(s) else "는")


def _subj(s: str) -> str:
    return s + ("이" if _batchim(s) else "가")


def _obj(s: str) -> str:
    return s + ("을" if _batchim(s) else "를")


def _instr(s: str) -> str:
    return s + ("으로" if _batchim(s) else "로")


def _and(s: str) -> str:
    return s + ("과" if _batchim(s) else "와")


def _cop(s: str) -> str:
    return s + ("이에요" if _batchim(s) else "예요")


def _circled(n: int) -> str:
    return chr(0x2460 + n - 1) if 1 <= n <= 20 else f"{n}번"


def _choice_display(raw, dim: str, scale: Decimal) -> str:
    s = normalize.choice_text(str(raw)).strip()
    parts = _parse_choice_parts(raw)
    has_unit = bool(parts and parts["unit"] is not None)
    if not has_unit:
        if s.startswith("$") and s.endswith("$") and s.count("$") == 2:
            inner = s[1:-1].strip()
            if not re.search(r"[\\^×÷√]", inner):
                s = inner
        if re.search(r"[\\^×÷√]", s) and "$" not in s:
            s = f"${s}$"
        s += _KO_TIME.get(scale, " " + _LABELS.get((dim, scale), "")).rstrip() if dim == "tau" else f" {_LABELS.get((dim, scale), '')}"
    elif re.search(r"[\\^×÷√]", s) and "$" not in s:
        s = f"${s}$"
    return s.strip()


def _bracket_unit(plain: str, remaining: list, target: str):
    found = []
    for _, (start, end, dim) in remaining:
        if dim != target:
            continue
        m = _ATTACHED_BRACKET.match(plain, end)
        if m:
            u = _unit_info(m.group(1))
            if u is None or u["dim"] != target:
                return "bad", None
            found.append(u)
    if found:
        keys = {(u["dim"], u["scale"], u["label"]) for u in found}
        return ("ok", found[0]) if len(keys) == 1 else ("bad", None)
    for m in _BRACKET.finditer(plain):
        u = _unit_info(m.group(1))
        if u is None:
            continue
        if u["dim"] != target:
            return "bad", None
        found.append(u)
    if found:
        keys = {(u["dim"], u["scale"], u["label"]) for u in found}
        return ("ok", found[0]) if len(keys) == 1 else ("bad", None)
    for m in re.finditer(rf"몇\s*({_UNIT_ALT})(?![A-Za-z])", plain):
        u = _unit_info(m.group(1))
        if u is None:
            continue
        if u["dim"] != target:
            return "bad", None
        found.append(u)
    if found:
        keys = {(u["dim"], u["scale"], u["label"]) for u in found}
        return ("ok", found[0]) if len(keys) == 1 else ("bad", None)
    return "none", None


def _prepare(problem: dict):
    """문제 원문·보기·답 → 값과 단위 문맥. 확정할 수 없으면 None."""
    if not isinstance(problem, dict):
        return None
    text = problem.get("text")
    if not isinstance(text, str) or not text.strip():
        return None
    if problem.get("figure"):  # 그림이 조건을 정하면 글만으로 추측하지 않는다
        return None
    plain = _plain(text)
    if not _explicit_series_rl(plain):
        return None
    matches = list(_VAL_UNIT.finditer(plain))
    kws = [(m.start(), m.end(), _kw_dim(m.group(0))) for m in _KW.finditer(plain)]
    used: set[int] = set()
    given: dict[str, dict] = {}
    prev_end = 0
    for m in matches:
        unit, raw = _unit_info(m.group("unit")), _parse_num(m.group("num"))
        if unit is None or raw is None or raw <= 0 or prev_end > m.start():
            return None
        inside = [i for i, k in enumerate(kws) if k[0] >= prev_end and k[1] <= m.start()]
        if not inside:
            return None
        dims = {kws[i][2] for i in inside}
        if len(dims) == 1:
            if kws[inside[0]][2] != unit["dim"]:
                return None
            chosen = inside
        else:
            last = inside[-1]
            if kws[last][2] != unit["dim"]:
                return None
            chosen = [last]
        used.update(chosen)
        dim = unit["dim"]
        if dim in given:
            return None
        given[dim] = {"si": raw * unit["scale"], "raw": raw, "unit": unit}
        prev_end = m.end()
    if len(given) != 2 or re.search(r"\d", _VAL_UNIT.sub("", plain)):
        return None
    remaining = [(i, k) for i, k in enumerate(kws) if i not in used]
    rem_dims = {k[2] for _, k in remaining}
    if len(rem_dims) != 1:
        return None
    target = next(iter(rem_dims))
    if target in given or set(given) | {target} != set(_DIMS):
        return None
    status, target_unit = _bracket_unit(plain, remaining, target)
    if status == "bad":
        return None
    raw_choices = problem.get("choices")
    if not isinstance(raw_choices, list) or not raw_choices:
        return None
    parts = []
    for c in raw_choices:
        p = _parse_choice_parts(c)
        if p is None:
            return None
        parts.append(p)
    if status == "none":
        if not all(p["unit"] is not None and p["unit"]["dim"] == target for p in parts):
            return None
        if len({(p["unit"]["dim"], p["unit"]["scale"], p["unit"]["label"]) for p in parts}) != 1:
            return None
        target_unit = parts[0]["unit"]
    values = {d: g["si"] for d, g in given.items()}
    with localcontext() as c:
        c.prec = 50
        if target == "tau":
            values["tau"] = values["L"] / values["R"]
        elif target == "L":
            values["L"] = values["tau"] * values["R"]
        else:
            values["R"] = values["L"] / values["tau"]
    if not all(v.is_finite() and v > 0 for v in values.values()):
        return None
    target_si = values[target]
    matches_idx = [i for i, p in enumerate(parts, 1) if _matches(p, target, target_si, target_unit["scale"])]
    if len(matches_idx) != 1:
        return None
    choice_no = matches_idx[0]
    ans = problem.get("answer") if isinstance(problem.get("answer"), dict) else {}
    claimed_no = normalize._int(ans.get("no")) if ans else 0
    if claimed_no and (claimed_no < 1 or claimed_no > len(raw_choices) or claimed_no != choice_no):
        return None
    claimed_text = ans.get("text") if ans else ""
    if isinstance(claimed_text, str) and claimed_text.strip():
        ap = _parse_choice_parts(claimed_text)
        if ap is None or not _matches(ap, target, target_si, target_unit["scale"]):
            return None
    elif claimed_text not in (None, ""):
        return None
    chosen = parts[choice_no - 1]
    answer_si = chosen["num"] * (chosen["unit"]["scale"] if chosen["unit"] is not None else target_unit["scale"])
    with localcontext() as c:
        c.prec = 50
        answer_display = answer_si / target_unit["scale"]
    return {
        "given": given, "values": values, "target": target, "unit": target_unit,
        "choice_no": choice_no, "choice_raw": raw_choices[choice_no - 1],
        "choice_text": _choice_display(raw_choices[choice_no - 1], target, target_unit["scale"]),
        "answer_si": answer_si, "answer_display": answer_display,
    }


def _scene(title: str, body: list[str], eq: str = "") -> dict:
    return {"title": title, "body": body, "eq": eq, "as": "none", "picture": ""}


def _raw_text(ctx: dict, scenes: list[dict]) -> dict:
    return {"mine": {"no": ctx["choice_no"], "text": normalize.choice_text(str(ctx["choice_raw"])).strip()},
            "same": True, "note": "", "world": "", "colors": {"a": "", "b": "", "c": "", "t": ""}, "scenes": scenes}


def _guide_raw(ids: list[str], ideas: list[str], steps: list[dict], terms: list[dict], end: int, why_q: str, why_n: int) -> dict:
    return {"steps": steps, "end": end, "terms": terms, "spots": [],
            "scenes": [{"n": n, "id": sid, "idea": idea} for n, (sid, idea) in enumerate(zip(ids, ideas), 1)],
            "why": {"q": why_q, "n": why_n}}


def _step(question: str, reason: str, conclusion: str, more: str) -> dict:
    return {"question": question, "reason": reason, "conclusion": conclusion, "more": more}


def _g_amt(ctx: dict, dim: str) -> str:
    g = ctx["given"][dim]
    return _amount(dim, g["raw"], g["unit"]["scale"])


def _si_amt(dim: str, val: Decimal) -> str:
    return _amount(dim, val, _ONE)


def _target_amt(ctx: dict) -> str:
    u = ctx["unit"]
    return _amount_text(ctx["target"], _fmt_c(ctx["answer_display"]), u["scale"])


def _tau_lesson(ctx: dict):
    vR, vL = ctx["values"]["R"], ctx["values"]["L"]
    vT = ctx["answer_si"]  # 화면에 쓰는 시정수는 보기와 같은 반올림 값
    R_amt, L_amt = _g_amt(ctx, "R"), _g_amt(ctx, "L")
    R_si, L_si = _si_amt("R", vR), _si_amt("L", vL)
    scale = ctx["given"]["L"]["unit"]["scale"]
    conversion = f"이 코일의 인덕턴스는 {L_si}예요."
    if scale != _ONE:
        conversion = f"1 H는 {_fmt(_ONE / scale)} {ctx['given']['L']['unit']['label']}이므로 {_obj(L_amt)} 헨리로 바꾸면 {L_si}예요."
    R_n, L_n, tau_n = _fmt(vR), _fmt(vL), _fmt_c(vT)
    tau_ms = _amount_text("tau", _fmt_c(_q(vT, _MILLI)), _MILLI)
    tau_ms_n = _fmt_c(_q(vT, _MILLI))
    tau_amt, cno, ct = _target_amt(ctx), _circled(ctx["choice_no"]), ctx["choice_text"]
    V1, V2 = Decimal("5"), Decimal("10")
    end1_A = _q(V1, vR)
    end1_mA_dec = _q(V1 * Decimal(1000), vR)
    end1_A_n, end1_mA_n = _fmt(end1_A), _fmt(end1_mA_dec)
    rate1 = _q(V1, vL)
    rate1_n = _fmt(rate1)
    rate1_mA_s_n = _fmt(rate1 * Decimal(1000))
    approx63_n = _fmt(end1_mA_dec * Decimal("0.632"))
    end2_mA_n, rate2_n = _fmt(_q(V2 * Decimal(1000), vR)), _fmt(_q(V2, vL))
    R2 = vR * Decimal(2)
    R2_n, R2_amt = _fmt(R2), _amount("R", R2, _ONE)
    end3_mA_n, tau3_n = _fmt(_q(V1 * Decimal(1000), R2)), _fmt_c(_q(vT, Decimal(2)))
    scenes = [
        _scene(_cop(f"정답은 {cno} {tau_amt}"), [
            f"원문에서 저항은 {R_amt}, 코일은 {L_amt}이고 두 부품이 한 줄로 연결되어 있어요. 이 회로의 시정수는 {_cop(tau_amt)}.",
            f"시정수는 전기를 켰을 때 전선에 흐르는 전류가 얼마나 빨리 늘어나는지 비교하는 기준 시간이에요. {tau_ms}가 지나도 전류는 계속 늘어요.",
        ]),
        _scene("전류가 다 늘어나는 순간은 콕 집기 어려워요", [
            "전선 한 곳을 1초 동안 얼마나 많은 전기가 지나가는지 나타내는 양이 전류예요. 단위는 암페어(A)예요.",
            "처음에 전류가 흐르지 않는 이 회로에 전지를 연결하면 처음엔 전류가 빠르게 늘고, 나중엔 거의 늘지 않아요. 그래서 다 늘어난 순간을 콕 집기 어려워요.",
            "그래프에서 가로는 시간, 세로는 전류예요. 맨 처음 올라가던 빠르기가 그대로 이어진다고 상상해 보세요. 점선을 그대로 따라가서 마지막 전류 높이에 닿을 때까지의 시간을 시정수라고 해요.",
            "아래 그래프의 5 V는 변화를 살펴보려고 정한 예시예요. 시간을 구하려면 두 가지를 알아야 해요. 얼마나 높이 올라가는지, 처음에 얼마나 빨리 올라가는지예요.",
        ], "\\tau=\\frac{\\text{마지막 전류}}{\\text{처음에 전류가 늘어나는 빠르기}}"),
        _scene("높이와 처음 빠르기는 전지와 두 부품이 정해요", [
            "전지가 전기를 밀어 주는 정도를 전압이라고 해요. 단위는 볼트(V)예요. 원문에는 전압 값이 없으니, 계산을 보여 줄 때만 예시로 5 V짜리 전지를 써 볼게요.",
            "저항과 코일이 한 줄로 이어진 것을 직렬이라고 해요. 전류가 지나갈 길이 하나라 둘에는 같은 전류가 흘러요. 이 회로에서 저항과 코일에 걸리는 두 전압을 더하면 언제나 예시 전지의 5 V예요.",
            "두 부품은 서로 다른 것에 반응해요. 저항은 지금 흐르는 전류가 클수록 더 큰 전압이 필요해요. 코일은 전류를 더 빨리 바꿀수록 더 큰 전압이 필요해요. 그래서 전류가 크더라도 그대로 유지하기만 할 때는 이상적인 코일에 전압이 필요 없어요.",
        ], "V_R+V_L=V"),
        _scene("한참 뒤 전류는 전압을 저항으로 나눈 값에 가까워져요", [
            "한참 뒤에는 전류가 더는 변하지 않는다고 볼 수 있어요. 코일에 걸리는 전압이 0에 가까워져서 전지 전압의 거의 전부가 저항에 걸려요.",
            f"{R_amt}이라는 말은 전류 1 A당 {R_n} V가 필요하다는 뜻이에요. 그래서 예시 5 V에서 마지막 전류는 $\\frac{{5}}{{{R_n}}}={end1_A_n}$ A예요. 1 A는 1,000 mA이므로 {end1_mA_n} mA예요.",
            f"여기서 5 V는 원문에 없는 예시 값이고, 원문에서 읽은 값은 저항 {R_amt}과 코일 {L_amt}예요.",
        ], "I_{\\text{끝}}=\\frac{V}{R}"),
        _scene("막 켠 순간 전류가 늘어나는 빠르기는 전압을 코일 값으로 나눈 값이에요", [
            "막 켠 순간에는 전류가 0이라 저항에 걸리는 전압도 0이에요. 이번에는 코일에 예시 전지의 5 V가 모두 걸려요.",
            "코일에 적힌 값은 전류의 변화를 얼마나 어렵게 하는지 나타내요. 이 값을 인덕턴스라고 부르고 헨리(H)로 나타내요. 1 H짜리 코일에 1 V가 걸리면 전류는 1초에 1 A씩 변해요.",
            f"{conversion} 코일에 걸린 5 V를 인덕턴스 {_instr(L_si)} 나누면 처음 기울기는 {rate1_n} A/s예요. 전류가 늘면서 이 기울기는 점점 작아져요.",
        ], f"\\frac{{V}}{{L}}=\\frac{{5}}{{{L_n}}}={rate1_n}"),
        _scene("그래프 눈금을 밀리암페어와 밀리초로 바꿔요", [
            f"그래프의 작은 눈금으로 옮겨 볼게요. 1 A는 1,000 mA라 마지막 전류는 {end1_mA_n} mA예요. 처음 빠르기는 1초에 {rate1_mA_s_n} mA예요.",
            f"1초를 1,000칸으로 나누면 한 칸이 1밀리초이고, 점선은 한 칸에 {rate1_n} mA씩 올라가요.",
        ], "1\\,\\text{A}=1000\\,\\text{mA}"),
        _scene("점선이 마지막 높이에 닿는 시간은 시정수와 같아요", [
            f"{rate1_n} mA씩 {tau_ms_n}밀리초 동안 올라가면 {end1_mA_n} mA예요. 처음 빠르기 그대로라면 {tau_ms}에 마지막 높이에 닿아요.",
            f"이때 실제 전류는 {approx63_n} mA 정도예요. 전류가 늘면서 저항에 걸리는 전압도 커지거든요. 그만큼 코일에 남는 전압이 줄어서 실제 선은 점선 아래로 휘어요.",
            "그래서 시정수는 점선이 마지막 높이에 닿는 시간이지, 실제 전류가 그 시간에 마지막 높이까지 올라간다는 뜻은 아니에요.",
        ], f"\\frac{{{end1_mA_n}}}{{{rate1_n}}}={tau_ms_n}"),
        _scene("전지를 10 V로 바꿔도 시정수는 그대로예요", [
            f"그래프에서 전지를 10 V로 바꿔 보세요. 마지막 높이는 {end2_mA_n} mA, 처음 빠르기는 1밀리초에 {rate2_n} mA예요. 두 배 높이까지 두 배 빠르게 가니 여전히 {tau_ms}예요.",
            "전압이 바뀌면 마지막 높이와 처음 빠르기가 같은 비율로 함께 바뀌어요. 그래서 높이를 빠르기로 나눈 시간에서는 전압이 사라져요.",
        ]),
        _scene("마지막 높이를 처음 빠르기로 나누면 $L/R$이에요", [
            "이걸 기호로 적어 볼게요. 전압을 $V$, 저항을 $R$, 코일 값을 $L$이라고 해요. 숫자 뒤에 붙은 V는 볼트라는 단위이고, 식에서 홀로 쓰는 $V$는 전압을 나타내는 기호예요.",
            "마지막 높이는 $V/R$, 처음 빠르기는 $V/L$이에요. 두 양을 나누면 전류의 단위가 소거되고 시간만 남아요.",
            "시정수를 나타내는 글자가 $\\tau$예요. 복잡해 보이는 분수에서 위아래에 똑같이 $L$을 곱하면 아래쪽에는 $V$만 남아요. 이제 위아래를 같은 $V$로 나누면 코일 값과 저항만 남아요.",
        ], "\\tau=\\frac{V/R}{V/L}=\\frac{VL/R}{V}=\\frac{L}{R}"),
        _scene("원문의 값만 넣으면 시정수가 나와요", [
            f"문제의 값만 넣으면 $\\frac{{{L_n}}}{{{R_n}}}={tau_n}$초예요. 인덕턴스는 헨리 단위로 {L_si}, 저항은 옴 단위로 {_cop(R_si)}.",
            f"보기와 견줘 보면 계산한 {_and(tau_amt)} 같은 값은 {cno} {ct} 하나예요. 정리하면 원문의 저항 {R_amt}과 코일 {L_amt}로 계산한 시정수는 {tau_amt}이고, 정답은 {cno} {ct}예요.",
        ], f"\\tau=\\frac{{{L_n}}}{{{R_n}}}={tau_n}"),
        _scene("코일 값을 저항으로 나누는 이유는 변화 방향으로 확인해요", [
            "코일 값이 커지면 처음에 더 천천히 올라가요. 같은 높이까지 더 오래 걸려야 해요. $R/L$로 계산하면 오히려 시간이 짧아져요.",
            f"예시로 저항만 두 배인 {R2_amt}으로 바꿔 볼게요. 5 V 예시 전지에서 처음 빠르기는 {rate1_n} mA/ms 그대로인데 마지막 높이는 {end3_mA_n} mA로 절반이 돼요. 그래서 점선이 마지막 높이에 닿는 시간은 {_amount_text('tau', _fmt_c(_q(vT, Decimal(2))), _ONE)}로 절반이에요.",
            f"출발할 때 올라가는 빠르기는 그대로인데 도착할 높이가 절반이 됐어요. 원문의 저항은 {R_amt} 그대로이고, 저항이 커지면 시간이 짧아지므로 저항을 분모에 두는 $\\tau=L/R$이 맞아요.",
        ], f"\\tau=\\frac{{{L_n}}}{{{R2_n}}}={tau3_n}"),
    ]
    ids = ["answer", "measure", "two-things", "end-current", "initial-rate", "units", "four-ms", "same-test", "formula", "calculate", "why-not-flip"]
    ideas = ["정답 확인", "기준 시간", "직렬과 전압", "마지막 높이", "처음 빠르기", "단위 눈금", "점선과 실제", "전압 상쇄", "L/R 유도", "값 대입", "반례 검사"]
    steps = [
        {"n": 2, "name": "기준 시간 정하기", "plan": "처음 빠르기를 이은 점선이 마지막 높이에 닿는 시간으로 시정수를 정해요.",
         "need": "전류 그래프와 처음 빠르기", "full": "\\tau=\\frac{\\text{마지막 전류}}{\\text{처음에 전류가 늘어나는 빠르기}}",
         "ask": "전류가 계속 느려지는데 시정수는 어떻게 정하나요?", "answer": "처음 빠르기를 그대로 이은 점선이 마지막 높이에 닿는 시간이에요."},
        {"n": 3, "name": "두 가지 값 구하기", "plan": "정상 상태와 시작 순간의 전압을 비교해 마지막 높이와 처음 빠르기를 구해요.",
         "need": "직렬 연결과 두 부품의 전압 관계", "full": "I_{\\text{끝}}=\\frac{V}{R},\\quad \\left(\\frac{\\Delta I}{\\Delta t}\\right)_{\\text{처음}}=\\frac{V}{L}",
         "ask": "마지막 전류 높이와 처음 증가 빠르기는 무엇으로 정해지나요?", "answer": "마지막 높이는 V/R, 처음 빠르기는 V/L이에요."},
        {"n": 8, "name": "전압 지우기", "plan": "높이와 빠르기에 같은 전압이 들어가서 나눗셈에서 약분됨을 확인해요.",
         "need": "같은 전압을 두 배로 바꾼 예시", "full": "\\tau=\\frac{V/R}{V/L}=\\frac{L}{R}",
         "ask": "문제에 전압이 없는데 어떻게 시정수를 구하나요?", "answer": "높이와 빠르기에 들어간 같은 전압이 나눗셈에서 약분돼 없어져요."},
        {"n": 10, "name": "값 대입과 보기 확인", "plan": "원문의 값을 SI 단위로 바꿔 넣고 보기에서 같은 값을 찾아요.",
         "need": f"L={L_si}, R={R_si}", "full": f"\\tau=\\frac{{{L_n}}}{{{R_n}}}={tau_n}",
         "ask": "원문의 값으로 계산한 시정수는 얼마이고 어느 보기와 일치하나요?", "answer": f"{tau_amt}이고 보기 {cno}예요."},
    ]
    terms = [
        {"key": "", "sym": "\\tau", "name": "시정수", "note": "처음 빠르기를 그대로 이은 점선이 마지막 높이에 닿는 시간이에요.", "n": 1},
        {"key": "", "sym": "R", "name": "저항", "note": "흐르는 전류가 클수록 더 큰 전압이 필요한 정도예요.", "n": 1},
        {"key": "", "sym": "", "name": "직렬", "note": "전류가 지나갈 길이 하나라 두 부품에 같은 전류가 흘러요.", "n": 3},
        {"key": "", "sym": "V", "name": "전압", "note": "전지가 전기를 밀어 주는 정도이고 볼트(V)로 나타내요.", "n": 3},
        {"key": "", "sym": "L", "name": "인덕턴스", "note": "코일이 전류의 변화를 얼마나 어렵게 하는지 나타내는 값이에요.", "n": 5},
    ]
    explanation = {
        "answer": _step(f"저항 {R_amt}과 코일 {L_amt}를 직렬로 연결한 회로의 시정수는 얼마일까요?",
                        f"직렬 RL 회로의 시정수는 코일 값과 저항만으로 정해져요. 원문의 {L_amt}를 {L_si}로 바꿔 저항 {_instr(R_si)} 나누면 {tau_amt}예요.",
                        f"계산한 시정수 {_topic(tau_amt)} 보기 {cno}와 일치해요.",
                        "시정수는 전류가 변하는 빠르기를 비교하는 기준 시간이에요. 실제 전류는 이 시간에 최종값의 약 63.2%에 도달해요."),
        "measure": _step("계속 느려지는데 시간을 어떻게 재나요?",
                         "전류는 시간이 지날수록 증가 폭이 줄어서 다 늘어난 순간이 뚜렷하지 않아요. 그래서 처음 기울기를 그대로 이은 점선이 마지막 높이에 닿는 시간을 기준으로 정해요.",
                         "시정수는 마지막 전류 높이를 처음 전류 증가 빠르기로 나눈 시간이에요.",
                         "실제 전류 곡선은 저항에 걸리는 전압이 커지면서 점선 아래로 휘어요. 그 곡선이 정확히 어떻게 생겼는지는 펼침 설명에서 지수 함수로 확인해요."),
        "two-things": _step("높이와 처음 빠르기를 무엇이 정하나요?",
                            "직렬 회로에서는 두 부품에 같은 전류가 흐르고, 저항은 전류의 크기에, 코일은 전류 변화의 빠르기에 반응해요. 두 부품의 전압 합은 전원 전압과 같아요.",
                            "정상 상태와 시작 순간의 전압 분배를 알면 마지막 전류와 처음 증가 빠르기를 구할 수 있어요.",
                            "5 V는 원문에 있는 값이 아니라 계산을 보여 주려고 고른 예시 전압이에요. 전압을 바꿔도 시정수가 같은 이유는 뒤에서 확인해요."),
        "end-current": _step("한참 뒤에도 전류가 흐른다면 그 크기는 무엇이 정할까요?",
                              "전류가 더는 변하지 않으면 이상적인 코일에는 전압이 필요 없어요. 그래서 저항에 전원 전압이 모두 걸리고 전류는 V/R이 돼요.",
                              f"마지막 전류 높이는 V/R이고, 원문의 {R_amt}과 예시 5 V로 계산하면 {end1_A_n} A, 즉 {end1_mA_n} mA예요.",
                              f"5 V는 예시 값이고 원문에서 읽은 값은 저항 {R_amt}과 코일 {L_amt}예요. 마지막 높이 V/R에는 코일 값 L이 들어가지 않아요."),
        "initial-rate": _step("막 켠 순간 코일에는 왜 전원 전압이 모두 걸리나요?",
                               "처음에는 전류가 0이라 저항의 전압도 0이에요. 직렬 회로의 전압 합이 전원 전압이므로 코일에 전원 전압이 모두 걸리고, 전류 증가 빠르기는 V/L이 돼요.",
                               f"처음 전류 증가 빠르기는 V/L이고, 원문의 {L_amt}를 {L_si}로 바꿔 예시 5 V로 계산하면 {rate1_n} A/s예요.",
                               f"인덕턴스 {L_amt}를 {L_si}로 바꾼 것은 원문 값을 SI 단위로 고친 것이에요. 예시 전압을 10 V로 두 배로 하면 처음 빠르기도 두 배가 돼요."),
        "units": _step("그래프의 눈금은 왜 밀리암페어와 밀리초로 바꿔 읽나요?",
                       f"1 A는 1,000 mA이고 1초는 1,000밀리초예요. 1초에 {rate1_mA_s_n} mA씩 늘어난다는 빠르기는 1밀리초에 {rate1_n} mA씩 늘어난다는 뜻과 같아 눈금 한 칸의 변화가 바로 보여요.",
                       f"점선은 1밀리초마다 {rate1_n} mA씩 올라가고, {end1_mA_n} mA 높이까지는 {tau_ms}가 걸려요.",
                       "A/s를 mA/ms로 바꿀 때는 1,000을 곱하고 1,000으로 나누므로 숫자가 그대로 같아요. 단위를 바꿔도 시간의 값 자체는 변하지 않아요."),
        "four-ms": _step(f"실제 전류는 {tau_ms}에 마지막 높이에 닿나요?",
                         f"실제 회로에서는 전류가 늘수록 저항이 전압을 더 가져가고 코일 몫이 줄어요. 그래서 실제 곡선은 처음 기울기를 이은 점선보다 아래로 휘고, 시정수 {tau_ms}에는 마지막 높이의 약 63.2%에 도달해요.",
                         f"점선이 마지막 높이 {end1_mA_n} mA에 닿는 {tau_ms}가 시정수이고, 실제 전류는 그때 약 {approx63_n} mA예요.",
                         "정확한 실제 전류는 $i(t)=\\frac{V}{R}(1-e^{-t/\\tau})$예요. $t=\\tau$일 때 $1-e^{-1}\\approx0.63212$이므로 마지막 높이의 약 63.2%가 돼요. 63%라는 근삿값은 계산 결과이지 시정수를 정한 이유가 아니에요."),
        "same-test": _step("문제에 전압이 없는데 어떻게 시정수를 구하죠?",
                           "예시 전압을 5 V에서 10 V로 바꾸면 마지막 높이와 처음 빠르기가 모두 두 배가 돼요. 높이를 빠르기로 나눌 때 같은 배율이 약분되므로 시정수는 전압과 상관없어요.",
                           f"전압을 10 V로 바꿔도 시정수는 {tau_ms} 그대로이므로 원문에 전압이 없어도 저항과 코일 값만으로 구할 수 있어요.",
                           f"5 V와 10 V는 모두 계산을 보여 주려고 고른 예시 값이에요. 원문에 적힌 값은 저항 {R_amt}과 코일 {L_amt}이고, 시정수 {tau_amt}는 어느 전압을 넣어도 같아요."),
        "formula": _step("왜 코일 값을 저항으로 나눈 것이 시정수가 되나요?",
                         "마지막 높이는 V/R, 처음 빠르기는 V/L이에요. 높이를 빠르기로 나눈 (V/R)/(V/L)에서 위아래에 L을 곱하고 같은 V로 나누면 V가 지워지고 L/R만 남아요.",
                         "직렬 RL 회로의 시정수는 전압과 상관없이 τ=L/R이에요.",
                         "숫자 뒤의 V는 볼트라는 단위이고 식에서 홀로 쓰는 V는 전압 기호라서 같은 글자라도 뜻이 달라요. 이 약분은 직렬 회로에서 두 부품에 같은 전류가 흐를 때 성립해요."),
        "calculate": _step(f"원문의 {R_amt}과 {L_amt}를 그대로 넣으면 단위가 섞이지 않나요?",
                           f"원문의 값은 각각 {_and(L_si)} {_cop(R_si)}. {L_n}을 {R_n}으로 나누면 {tau_n}초예요. 보기의 단위로 나타내면 {_cop(tau_amt)}.",
                           f"원문 값으로 계산한 시정수 {_topic(tau_amt)} 보기 {cno} {_and(ct)} 일치해요.",
                           "H를 Ω으로 나누면 s가 돼요. 단위를 맞추지 않고 접두어 숫자만 그대로 넣으면 값이 크게 달라지므로 SI 단위로 고친 뒤 계산해요." if scale != _ONE or ctx["given"]["R"]["unit"]["scale"] != _ONE
                           else "H를 Ω으로 나누면 s가 돼요. 단위를 바꾸지 않아도 주어진 값이 이미 SI 단위라 그대로 계산할 수 있어요."),
        "why-not-flip": _step("거꾸로 저항을 코일 값으로 나누면 왜 안 되나요?",
                              f"코일 값이 커지면 전류가 천천히 늘어 같은 높이까지 더 오래 걸려요. 저항만 두 배로 바꾼 예시 {R2_amt}에서는 처음 빠르기가 그대로이고 높이가 절반이 되어 시간도 절반이 됐어요.",
                              "저항이 커질수록 시간이 짧아지고 코일 값이 커질수록 길어지므로 시정수는 L/R이에요.",
                              f"저항만 두 배로 바꾼 {R2_amt}은 원문의 값이 아니라 변화 방향을 확인하려고 고른 예시예요. 원문의 저항은 {R_amt} 그대로예요. 단위로 봐도 H를 Ω으로 나누면 초가 되고, Ω을 H로 나누면 1/초가 되어 시간이 아니에요."),
    }
    return _raw_text(ctx, scenes), _guide_raw(ids, ideas, steps, terms, 11, "왜 코일 값을 저항으로 나눈 것이 시정수가 될까요?", 9), explanation


def _target_unit_note(dim: str, label: str, scale: Decimal, factor_n: str, base: str) -> str:
    if scale == _ONE:
        return f"원문은 {base}을 {_instr(label)} 물어요. {_topic(label)} 기본 단위라 값을 그대로 써요."
    if scale == _MILLI:
        if dim == "R":
            return f"원문은 {base}을 mΩ으로 물어요. 1 Ω은 1,000 mΩ이고, 작은 m은 천분의 일을 뜻해요."
        if dim == "L":
            return f"원문은 {base}을 mH로 물어요. 1 H는 1,000 mH이고, 작은 m은 천분의 일을 뜻해요."
        return f"원문은 {base}을 ms로 물어요. 1 s는 1,000 ms이고, 작은 m은 천분의 일을 뜻해요."
    if scale == _MICRO:
        return f"원문은 {base}을 {_instr(label)} 물어요. 1 {_LABELS[(dim, _ONE)]}은 1,000,000 {label}이고, μ는 백만분의 일을 뜻해요."
    if dim == "R" and scale == _KILO:
        return f"원문은 {base}을 kΩ으로 물어요. 1 kΩ은 1,000 Ω이고, k는 천 배를 뜻해요."
    if dim == "R" and scale == _MEGA:
        return f"원문은 {base}을 MΩ으로 물어요. 1 MΩ은 1,000,000 Ω이고, M은 백만 배를 뜻해요."
    return f"원문은 {base}을 {_instr(label)} 물어요. 1 {_LABELS[(dim, _ONE)]}은 {factor_n} {label}예요."


def _principle() -> list[str]:
    """시정수를 알고 저항이나 인덕턴스를 역산할 때 함께 쓰는 설명."""
    return [
        "직렬로 연결된 저항과 코일에는 같은 전류가 흘러요. 저항은 전류의 크기에, 코일은 전류가 변하는 빠르기에 따라 전압이 걸려요.",
        "처음에 전류가 0인 회로에 전압 $V$인 전지를 연결해 봐요. 전류가 아직 0이라 저항에 걸리는 전압도 0이에요. 코일에 전압이 모두 걸리므로 처음에 전류가 늘어나는 빠르기는 $V/L$이에요. 여기서 $L$은 코일의 인덕턴스예요.",
        "시간이 지나 전류가 거의 일정해지면 코일에 걸리는 전압은 0에 가까워져요. 이제 전지 전압이 거의 모두 저항 $R$에 걸리므로 전류는 $V/R$에 가까워져요.",
        "그래프에서 처음 기울기를 그대로 이은 점선이 마지막 전류 높이에 닿기까지 걸리는 시간이 시정수예요. 높이를 기울기로 나누면 시간만 남아요. 이때 분자와 분모의 $V$가 약분돼요.",
    ]


def _l_lesson(ctx: dict):
    vR, vT = ctx["values"]["R"], ctx["values"]["tau"]
    vL = ctx["answer_si"]  # 화면에 쓰는 코일 값은 보기와 같은 반올림 값
    R_amt, tau_amt = _g_amt(ctx, "R"), _g_amt(ctx, "tau")
    R_si, L_si, tau_si = _si_amt("R", vR), _amount_text("L", _fmt_c(vL), _ONE), _amount_text("tau", _fmt_c(vT), _ONE)
    R_n, L_n, tau_n = _fmt_c(vR), _fmt_c(vL), _fmt_c(vT)
    u = ctx["unit"]
    factor = _q(_ONE, u["scale"])
    factor_n, target_num = _fmt_c(factor), _fmt_c(ctx["answer_display"])
    label, target_amt, cno, ct = u["label"], _target_amt(ctx), _circled(ctx["choice_no"]), ctx["choice_text"]
    R2 = vR * Decimal(2)
    R2_n, R2_amt = _fmt(R2), _amount("R", R2, _ONE)
    tau2_n = _fmt(_q(vL, R2))
    scenes = [
        _scene(_cop(f"정답은 {cno} {target_amt}"), [
            f"원문에서 저항은 {R_amt}, 시정수는 {tau_amt}이고 코일의 인덕턴스를 묻고 있어요. 이 직렬 RL 회로의 시정수는 코일 값을 저항으로 나눈 시간이라, 거꾸로 코일 값은 시정수에 저항을 곱해 구해요.",
            f"시정수 {tau_amt}에 저항 {_obj(R_amt)} 곱하면 {_cop(L_si)}. {_obj(L_si)} {label} 단위로 나타내면 {target_amt}이고, 다시 {_instr(R_si)} 나누면 문제에서 준 시정수가 나와요.",
        ]),
        _scene("시정수는 코일 값을 저항으로 나눈 시간이에요", [
            *_principle(),
            f"이 문제에서는 저항이 {R_amt}이고 시정수가 {tau_amt}예요. 그러니 코일 값을 저항 {_instr(R_si)} 나눈 결과가 {_and(tau_amt)} 같아야 해요.",
        ], "\\tau=\\frac{V/R}{V/L}=\\frac{L}{R}"),
        _scene("시정수에 저항을 곱해 코일 값을 구해요", [
            f"시정수가 코일 값을 저항으로 나눈 값이므로, 반대로 코일 값은 시정수에 저항을 곱해 구해요. $L=\\tau R={tau_n}\\times{R_n}={L_n}$ H예요.",
            f"원문의 {_and(tau_amt)} {_obj(R_amt)} SI 단위로 맞추면 {_and(tau_si)} {_cop(R_si)}. 나온 코일 값 {_topic(L_si)} 문제에서 묻는 코일의 인덕턴스예요.",
        ], f"L=\\tau R={tau_n}\\times{R_n}={L_n}"),
        _scene(_cop(f"{_topic(L_si)} {target_amt}") if u["scale"] != _ONE else _cop(f"코일 값은 {target_amt}"), [
            _target_unit_note("L", label, u["scale"], factor_n, "코일 값"),
            f"그래서 {L_si}에 {factor_n}을 곱하면 ${L_n}\\times{factor_n}={target_num}$이에요. 단위를 붙이면 {_cop(target_amt)}." if u["scale"] != _ONE
            else f"{_subj(L_si)} 이미 {_cop(target_amt)}.",
            f"보기에서 {_and(target_amt)} 같은 값은 {cno} {ct} 하나예요. 정답은 {_cop(f'{cno} {ct}')}.",
        ], f"{L_n}\\times{factor_n}={target_num}" if u["scale"] != _ONE else f"L={L_n}"),
        _scene("다시 나눠 시정수를 확인해요", [
            f"구한 코일 값이 맞는지 거꾸로 확인해 볼게요. {L_si}를 저항 {_instr(R_si)} 나누면 $\\frac{{{L_n}}}{{{R_n}}}={tau_n}$초예요.",
            f"계산 결과는 문제에서 준 시정수 {tau_amt}와 SI 단위로 같은 값이고, H를 Ω으로 나누면 초가 되는 단위도 맞아요.",
            f"예시로 저항만 두 배인 {R2_amt}으로 바꾸면 같은 코일 {L_si}에서 시정수는 $\\frac{{{L_n}}}{{{R2_n}}}={tau2_n}$초가 되어 원래의 절반으로 줄어요. 원문의 저항은 {_cop(R_amt)}.",
        ], f"\\frac{{{L_n}}}{{{R_n}}}={tau_n}"),
    ]
    ids = ["answer", "why-divide", "solve", "milli", "check"]
    ideas = ["정답 확인", "나누는 까닭", "코일 값 계산", "단위 바꾸기", "거꾸로 검산"]
    steps = [
        {"n": 2, "name": "나누는 관계 확인", "plan": "마지막 높이와 처음 빠르기를 견줘 시정수가 L/R임을 이 문제 값으로 확인해요.",
         "need": "직렬 RL 회로의 전류 높이와 처음 빠르기", "full": "\\tau=\\frac{V/R}{V/L}=\\frac{L}{R}",
         "ask": "왜 시정수가 코일 값을 저항으로 나눈 시간이 되나요?", "answer": "마지막 높이 V/R을 처음 빠르기 V/L로 나누면 같은 전압이 약분되어 L/R만 남아요."},
        {"n": 3, "name": "코일 값 계산", "plan": "시정수와 저항을 곱해 코일 값을 헨리 단위로 구해요.",
         "need": f"τ={tau_si}, R={R_si}", "full": f"L=\\tau R={tau_n}\\times{R_n}={L_n}\\,\\text{{H}}",
         "ask": f"시정수 {_and(tau_amt)} 저항 {_obj(R_amt)} 곱하면 코일 값은 얼마인가요?", "answer": f"{_cop(L_si)}."},
        {"n": 4, "name": "단위와 보기 맞추기", "plan": f"헨리를 {label} 단위로 바꿔 보기에서 같은 값을 찾아요.",
         "need": f"1 H={factor_n} {label}", "full": f"{L_n}\\,\\text{{H}}\\times{factor_n}={target_num}\\,\\text{{{label}}}",
         "ask": f"{L_si}는 {label} 단위로 얼마이고 어느 보기인가요?", "answer": f"{target_amt}로 보기 {cno}예요."},
    ]
    terms = [
        {"key": "", "sym": "\\tau", "name": "시정수", "note": "코일 값을 저항으로 나눈 기준 시간이에요.", "n": 1},
        {"key": "", "sym": "R", "name": "저항", "note": "전류가 지날 때 전압이 걸리는 정도예요.", "n": 1},
        {"key": "", "sym": "L", "name": "인덕턴스", "note": "코일이 전류의 변화를 어렵게 하는 정도예요.", "n": 1},
        {"key": "", "sym": "", "name": "직렬", "note": "전류가 지나갈 길이 하나라 두 부품에 같은 전류가 흘러요.", "n": 1},
        {"key": "", "sym": "V", "name": "전압", "note": "전지가 전기를 밀어 주는 정도이고 볼트(V)로 나타내요.", "n": 2},
    ]
    explanation = {
        "answer": _step(f"저항 {R_amt}, 시정수 {tau_amt}일 때 코일의 인덕턴스는 몇 {label}인가요?",
                        f"직렬 RL 회로에서 시정수는 코일 값을 저항으로 나눈 시간이므로, 양변을 바꾸면 코일 값은 시정수에 저항을 곱한 값이에요. {_and(tau_amt)} {_obj(R_amt)} 곱하면 {L_si}이고, 이를 {_instr(label)} 바꾸면 {_cop(target_amt)}.",
                        f"계산한 코일 값 {L_si}는 {target_amt}로 보기 {cno}와 같아요.",
                        f"{L_si}를 {_instr(R_si)} 다시 나누면 {tau_amt}가 나와 계산이 맞는지 확인할 수 있어요. 원문에서 읽은 값과 계산한 값, 예시 값을 섞지 않았어요."),
        "why-divide": _step("왜 코일 값을 저항으로 나누면 시간이 될까요?",
                             "마지막 전류 높이는 V/R, 처음 증가 빠르기는 V/L이에요. 높이를 빠르기로 나누면 (V/R)/(V/L)이고 위아래의 같은 전압 V가 약분되어 L/R만 남아요.",
                             f"이 문제에서도 시정수 {tau_amt}는 코일 값을 {_instr(R_si)} 나눈 값과 같아야 해요.",
                             "전압 V는 문제에 숫자로 주어지지 않았으므로 기호로만 둔 것이에요. 그래서 전압 값을 지어내지 않아도 코일 값을 구할 수 있어요."),
        "solve": _step("시정수와 저항으로 코일 값을 어떻게 계산하나요?",
                       f"시정수가 코일 값을 저항으로 나눈 값이므로 양변을 바꾸면 코일 값은 시정수에 저항을 곱한 값이에요. {tau_amt}에 {_obj(R_amt)} 곱하면 {L_si}가 돼요.",
                       f"코일의 인덕턴스는 {_cop(target_amt)}.",
                       f"곱셈과 나눗셈은 서로 되돌리는 관계예요. {L_si}를 {_instr(R_si)} 다시 나누면 {tau_amt}가 되어 문제의 시정수와 일치해요."),
        "milli": _step(f"{_topic(L_si)} {label} 단위 보기와 어떻게 맞추나요?",
                       f"1 H는 {factor_n} {label}이므로 헨리 값에 {factor_n}을 곱해 {_instr(label)} 바꿔요. {L_n}×{factor_n}={target_num}이에요." if u["scale"] != _ONE
                       else f"원문이 묻는 단위가 {label}이고 계산한 값도 {L_si}라서 그대로 보기와 견줘요.",
                       f"{L_si}는 {target_amt}이고, 보기 {cno} {_and(ct)} 일치해요.",
                       f"단위를 바꿀 때는 숫자만 보지 않고 {label}와 기본 단위의 관계를 함께 확인해요. {target_amt}를 다시 {_LABELS[('L', _ONE)]}로 바꾸면 {L_si}예요." if u["scale"] != _ONE
                       else "단위를 바꿀 때는 숫자만 보지 않고 두 단위의 관계를 함께 확인해요."),
        "check": _step("계산한 코일 값이 맞는지 어떻게 확인하나요?",
                       f"구한 {L_si}를 {_instr(R_si)} 나누면 {tau_amt}가 나와 문제에서 준 시정수와 같아요. 저항만 두 배로 바꾼 예시 {R2_amt}에서도 시정수가 절반이 되어 L/R 관계와 맞아요.",
                       f"{L_si}는 문제의 시정수 {tau_amt}와 저항 {_obj(R_amt)} 모두 만족하고, {_subj(f'보기 {cno} {ct}')} 정답이에요.",
                       f"저항을 두 배로 바꾼 {R2_amt}은 관계를 확인하려고 고른 예시예요. 문제의 원래 값은 저항 {R_amt}과 시정수 {tau_amt}이고, 원문에서 읽은 값과 예시 값을 섞지 않았어요."),
    }
    return _raw_text(ctx, scenes), _guide_raw(ids, ideas, steps, terms, 5, "왜 시정수에 저항을 곱하면 코일 값이 될까요?", 2), explanation


def _r_lesson(ctx: dict):
    vL, vT = ctx["values"]["L"], ctx["values"]["tau"]
    vR = ctx["answer_si"]  # 화면에 쓰는 저항은 보기와 같은 반올림 값
    L_amt, tau_amt = _g_amt(ctx, "L"), _g_amt(ctx, "tau")
    R_si, L_si, tau_si = _amount_text("R", _fmt_c(vR), _ONE), _amount_text("L", _fmt_c(vL), _ONE), _amount_text("tau", _fmt_c(vT), _ONE)
    R_n, L_n, tau_n = _fmt_c(vR), _fmt_c(vL), _fmt_c(vT)
    u = ctx["unit"]
    scale = u["scale"]
    factor = _q(_ONE, scale)
    factor_n, target_num = _fmt_c(factor), _fmt_c(ctx["answer_display"])
    label, target_amt, cno, ct = u["label"], _target_amt(ctx), _circled(ctx["choice_no"]), ctx["choice_text"]
    R2 = vR * Decimal(2)
    R2_n, R2_amt = _fmt(R2), _amount("R", R2, _ONE)
    tau2_n = _fmt(_q(vL, R2))
    if scale == _ONE:
        conv_body = f"{_obj(target_amt)} 그대로 보기와 견줘요."
        conv_eq, step_full = f"R={R_n}", f"R={R_n}\\,\\Omega"
        unit_reason = f"원문이 묻는 단위가 {label}이고 계산한 값도 {_and(target_amt)} 같아서 그대로 보기와 견줘요."
        unit_more = "단위를 바꿀 때는 숫자만 보지 않고 저항의 기본 단위가 Ω임을 확인해요."
    elif scale < _ONE:
        mult_n = _fmt_c(_q(_ONE, scale))
        conv_body = f"그래서 {R_si}에 {mult_n}을 곱하면 ${R_n}\\times{mult_n}={target_num}$이에요. 단위를 붙이면 {_cop(target_amt)}."
        conv_eq, step_full = f"{R_n}\\times{mult_n}={target_num}", f"{R_n}\\,\\text{{Ω}}\\times{mult_n}={target_num}\\,\\text{{{label}}}"
        unit_reason = f"1 Ω은 {mult_n} {label}이므로 옴 값에 {mult_n}을 곱해 {_instr(label)} 바꿔요. {R_n}×{mult_n}={target_num}이에요."
        unit_more = "단위를 바꿀 때는 숫자만 보지 않고 Ω와 mΩ의 관계를 함께 확인해요."
    else:
        div_n = _fmt_c(scale)
        conv_body = f"그래서 {_obj(R_si)} {div_n}으로 나누면 ${R_n}\\div{div_n}={target_num}$이에요. 단위를 붙이면 {_cop(target_amt)}."
        conv_eq, step_full = f"{R_n}\\div{div_n}={target_num}", f"{R_n}\\,\\text{{Ω}}\\div{div_n}={target_num}\\,\\text{{{label}}}"
        unit_reason = f"1 {label}은 {div_n} Ω이므로 옴 값을 {div_n}으로 나눠 {_instr(label)} 바꿔요. {R_n}÷{div_n}={target_num}이에요."
        unit_more = f"단위를 바꿀 때는 숫자만 보지 않고 Ω와 {label}의 관계를 함께 확인해요."
    scenes = [
        _scene(_cop(f"정답은 {cno} {target_amt}"), [
            f"원문에서 코일의 인덕턴스는 {L_amt}, 시정수는 {tau_amt}이고 저항을 묻고 있어요. 직렬 RL 회로에서 시정수는 코일 값을 저항으로 나눈 시간이라, 거꾸로 저항은 코일 값을 시정수로 나눠 구해요.",
            f"코일 값 {L_si}를 시정수 {tau_si}로 나누면 {_cop(R_si)}. " + (
                f"{_topic(R_si)} {label} 단위로 나타내면 {target_amt}이고, 다시 시정수 {tau_si}를 곱하면 {L_si}가 나와요."
                if scale != _ONE else f"다시 시정수 {tau_si}를 곱하면 {L_si}가 나와요."),
        ]),
        _scene("시정수는 코일 값을 저항으로 나눈 시간이에요", [
            *_principle(),
            f"이 문제에서는 코일 값이 {L_amt}이고 시정수가 {tau_amt}예요. 시정수는 코일 값을 저항으로 나눈 값이므로, 저항은 코일 값을 시정수로 나눠 구해요.",
        ], "\\tau=\\frac{V/R}{V/L}=\\frac{L}{R}"),
        _scene("코일 값을 시정수로 나눠 저항을 구해요", [
            f"시정수가 코일 값을 저항으로 나눈 값이므로, 저항은 코일 값을 시정수로 나눠 구해요. $R=\\frac{{L}}{{\\tau}}=\\frac{{{L_n}}}{{{tau_n}}}={R_n}$ Ω예요.",
            f"원문의 {_and(L_amt)} {_obj(tau_amt)} SI 단위로 맞추면 {_and(L_si)} {_cop(tau_si)}. 나온 저항은 {_cop(R_si)}. 이 값이 문제에서 묻는 저항이에요.",
        ], f"R=\\frac{{L}}{{\\tau}}=\\frac{{{L_n}}}{{{tau_n}}}={R_n}"),
        _scene(_cop(f"{_topic(R_si)} {target_amt}") if scale != _ONE else _cop(f"저항은 {target_amt}"), [
            _target_unit_note("R", label, scale, factor_n, "저항"),
            conv_body,
            f"보기에서 {_and(target_amt)} 같은 값은 {cno} {ct} 하나예요. 정답은 {_cop(f'{cno} {ct}')}.",
        ], conv_eq),
        _scene("다시 나눠 시정수를 확인해요", [
            f"구한 저항이 맞는지 거꾸로 확인해 볼게요. 코일 값 {L_si}를 저항 {_instr(R_si)} 나누면 $\\frac{{{L_n}}}{{{R_n}}}={tau_n}$초예요.",
            f"계산 결과는 문제에서 준 시정수 {tau_amt}와 SI 단위로 같은 값이고, H를 Ω으로 나누면 초가 되는 단위도 맞아요.",
            f"예시로 같은 코일에서 저항만 두 배인 {R2_amt}으로 바꾸면 시정수는 $\\frac{{{L_n}}}{{{R2_n}}}={tau2_n}$초가 되어 원래의 절반으로 줄어요. 문제에서 구한 저항은 {_cop(R_si)}.",
        ], f"\\frac{{{L_n}}}{{{R_n}}}={tau_n}"),
    ]
    ids = ["answer", "why-divide", "solve", "unit", "check"]
    ideas = ["정답 확인", "나누는 까닭", "저항 계산", "단위 바꾸기", "거꾸로 검산"]
    steps = [
        {"n": 2, "name": "나누는 관계 확인", "plan": "시정수가 L/R임을 확인하고 저항을 구하는 식으로 바꿔요.",
         "need": "직렬 RL 회로의 시정수 관계", "full": "\\tau=\\frac{V/R}{V/L}=\\frac{L}{R}",
         "ask": "왜 코일 값을 시정수로 나누면 저항이 되나요?", "answer": "시정수 τ=L/R을 R=L/τ로 바꾸면 코일 값을 시정수로 나눈 값이 저항이 돼요."},
        {"n": 3, "name": "저항 계산", "plan": "코일 값을 시정수로 나눠 저항을 헨리와 초 단위로 계산해요.",
         "need": f"L={L_si}, τ={tau_si}", "full": f"R=\\frac{{L}}{{\\tau}}=\\frac{{{L_n}}}{{{tau_n}}}={R_n}\\,\\Omega",
         "ask": f"코일 값 {L_amt}와 시정수 {tau_amt}로 저항을 구하면 몇 Ω인가요?", "answer": f"{_cop(R_si)}."},
        {"n": 4, "name": "단위와 보기 맞추기", "plan": f"구한 저항을 {label} 단위로 바꿔 보기에서 같은 값을 찾아요.",
         "need": f"구한 저항 {R_si}", "full": step_full,
         "ask": f"{_topic(R_si)} {label} 단위로 얼마이고 어느 보기인가요?", "answer": f"{_instr(target_amt)} 보기 {cno}예요."},
    ]
    terms = [
        {"key": "", "sym": "\\tau", "name": "시정수", "note": "코일 값을 저항으로 나눈 기준 시간이에요.", "n": 1},
        {"key": "", "sym": "R", "name": "저항", "note": "전류가 지날 때 전압이 걸리는 정도예요.", "n": 1},
        {"key": "", "sym": "L", "name": "인덕턴스", "note": "코일이 전류의 변화를 어렵게 하는 정도예요.", "n": 1},
        {"key": "", "sym": "", "name": "직렬", "note": "전류가 지나갈 길이 하나라 두 부품에 같은 전류가 흘러요.", "n": 1},
        {"key": "", "sym": "V", "name": "전압", "note": "전지가 전기를 밀어 주는 정도이고 볼트(V)로 나타내요.", "n": 2},
    ]
    explanation = {
        "answer": _step(f"코일 {L_amt}, 시정수 {tau_amt}일 때 저항은 몇 {label}인가요?",
                        f"직렬 RL 회로에서 시정수는 코일 값을 저항으로 나눈 시간이므로, 저항은 코일 값을 시정수로 나눈 값이에요. {L_si}를 {_instr(tau_si)} 나누면 {_cop(R_si)}. 이 값을 {_instr(label)} 바꾸면 {_cop(target_amt)}." if scale != _ONE
                        else f"직렬 RL 회로에서 시정수는 코일 값을 저항으로 나눈 시간이므로, 저항은 코일 값을 시정수로 나눈 값이에요. {L_si}를 {_instr(tau_si)} 나누면 {_cop(R_si)}.",
                        f"계산한 저항은 {target_amt}이고, 보기 {cno}와 같아요.",
                        f"{R_si}에 {tau_si}를 다시 곱하면 {L_si}가 나와 계산이 맞는지 확인할 수 있어요."),
        "why-divide": _step("왜 코일 값을 시정수로 나눈 것이 저항이 되나요?",
                             "마지막 전류 높이는 V/R, 처음 증가 빠르기는 V/L이에요. 높이를 빠르기로 나눈 (V/R)/(V/L)에서 같은 전압 V가 약분되어 τ=L/R이 돼요. 이를 R에 대해 풀면 R=L/τ예요.",
                             f"이 문제에서도 코일 값 {L_amt}를 시정수 {tau_amt}로 나눈 값이 저항과 같아야 해요.",
                             "전압 V는 문제에 숫자로 주어지지 않았으므로 기호로만 둔 것이에요. 그래서 전압 값을 지어내지 않아도 저항을 구할 수 있어요."),
        "solve": _step("코일 값과 시정수로 저항을 어떻게 계산하나요?",
                       f"시정수가 코일 값을 저항으로 나눈 값이므로, 저항은 코일 값을 시정수로 나눈 값이에요. {L_si}를 {_instr(tau_si)} 나누면 {_cop(R_si)}.",
                       f"저항은 {_cop(target_amt)}.",
                       f"{R_si}에 {tau_si}를 다시 곱하면 {L_si}가 되어 문제의 코일 값과 일치해요."),
        "unit": _step(f"{_topic(R_si)} {label} 단위 보기와 어떻게 맞추나요?",
                      unit_reason,
                      f"{_topic(R_si)} {target_amt}이고, 보기 {cno} {_and(ct)} 일치해요.",
                      unit_more),
        "check": _step("계산한 저항이 맞는지 어떻게 확인하나요?",
                       f"구한 {_instr(R_si)} 시정수를 계산하면 {L_si}를 {_instr(R_si)} 나눈 값이 {tau_si}가 나와 문제에서 준 시정수와 같아요. 저항만 두 배로 바꾼 예시 {R2_amt}에서는 시정수가 절반이 되어 L/R 관계와 맞아요.",
                       f"{R_si}는 문제의 코일 값 {L_amt}와 시정수 {tau_amt}를 모두 만족하고, {_subj(f'보기 {cno} {ct}')} 정답이에요.",
                       f"저항을 두 배로 바꾼 {R2_amt}은 관계를 확인하려고 고른 예시예요. 문제에서 구한 저항은 {R_si}이고, 원문에서 읽은 값과 예시 값을 섞지 않았어요."),
    }
    return _raw_text(ctx, scenes), _guide_raw(ids, ideas, steps, terms, 5, "왜 코일 값을 시정수로 나누면 저항이 될까요?", 2), explanation


def build(problem: dict, lang: str):
    """명시적인 직렬 RL 시정수 문제를 검토형 원고·길잡이·설명으로 만든다.

    Args:
        problem: 문제 원문·보기·답이 담긴 사전.
        lang: 원고 언어. 한국어만 지원한다.

    Returns:
        (text, guide, explanation) 또는 지원하지 않거나 모호하거나 답이 충돌하면 None.
        text와 guide는 write.lesson에 그대로 넣을 수 있는 정규화 모양이다.
    """
    if not isinstance(lang, str) or lang.strip().lower() not in _LANGS:
        return None
    ctx = _prepare(problem)
    if ctx is None:
        return None
    make = {"tau": _tau_lesson, "L": _l_lesson, "R": _r_lesson}[ctx["target"]]
    raw_text, raw_guide, raw_steps = make(ctx)
    if ctx["answer_si"] != ctx["values"][ctx["target"]]:
        raw_text["scenes"][0]["body"].insert(0, "보기의 자릿수에 맞춰 반올림한 답이에요. 그래프는 반올림하기 전 값으로 그렸어요.")
    try:
        text = write.scenes(raw_text)
    except ValueError:
        return None
    if len(text["scenes"]) != len(raw_guide["scenes"]):
        return None
    guide = write.outline(raw_guide, len(text["scenes"]))
    ids = [s["id"] for s in raw_guide["scenes"]]
    if guide["ids"] != ids or any(sid not in raw_steps for sid in ids):
        return None
    values = {k: float(ctx["values"][k]) for k in _DIMS}
    if not all(math.isfinite(v) and v > 0 for v in values.values()):
        return None
    explanation = {"version": 1, "rule": RULE, "values": values,
                   "steps": {sid: raw_steps[sid] for sid in ids}}
    return text, guide, explanation
