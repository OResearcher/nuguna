"""계산 한 묶음을 SymPy 로 푼다. calc.py 가 다른 프로세스로 띄운다: 표준 입력 {"lines": […]} → 표준 출력 {"rows": […]}.

글을 그대로 실행하지 않는다. 파이썬 문법 나무로 읽어 정한 모양과 정한 이름만 식으로 바꾼다（sympify·eval 을 쓰지 않는다）.
"""
from __future__ import annotations

import ast
import json
import re
import sys


def _table():
    import sympy as S
    t = S.Symbol("t", positive=True)

    def laplace(f, *_):
        return S.laplace_transform(f, t, S.Symbol("s"), noconds=True)

    def inverse(F, *_):
        f = S.simplify(S.inverse_laplace_transform(F, S.Symbol("s"), t))
        return min(S.expand(f), f, key=S.count_ops)  # e^(-t) - e^(-4t) 가 (e^(3t) - 1)e^(-4t) 보다 읽기 쉽다

    def equal(a, b):
        gap = S.simplify(a - b)
        if gap == 0:
            return S.true
        names = sorted(gap.free_symbols, key=str)
        for seed in (0.37, 1.41, 2.73):  # 못 줄인 식은 숫자를 넣어 본다
            got = S.N(gap.subs({n: S.Float(seed + 0.31 * i) if not n.is_integer else S.Integer(i + 2) for i, n in enumerate(names)}))
            if not got.is_number or abs(complex(got)) > 1e-7:
                return S.false
        return S.true

    def solve(eqs, *names):
        names = names[0] if len(names) == 1 and isinstance(names[0], (list, tuple)) else names
        return S.solve(eqs, *names, dict=len(names) > 1)

    fns = {n: getattr(S, n) for n in """sin cos tan asin acos atan atan2 sinh cosh tanh exp log sqrt Abs floor ceiling sign factorial binomial gamma erf
        re im arg conjugate Heaviside DiracDelta Min Max Rational simplify expand factor cancel together apart trigsimp limit series diff integrate
        summation product gcd lcm div degree residue Eq nsimplify""".split()}
    fns.update(abs=S.Abs, ln=S.log, heaviside=S.Heaviside, delta=S.DiracDelta, ceil=S.ceiling, min=S.Min, max=S.Max, factorint=S.factorint, sum=S.summation,
               prod=S.product, laplace=laplace, inverse_laplace=inverse, solve=solve, equal=equal, N=lambda x, n=8: S.N(x, int(n)),
               subs=lambda f, a, b: f.subs(a, b), matrix=lambda rows: S.Matrix(rows), det=lambda m: m.det(), inv=lambda m: m.inv(),
               transpose=lambda m: m.T, rank=lambda m: S.Integer(m.rank()), eigen=lambda m: m.eigenvects(), rref=lambda m: m.rref()[0])
    consts = {"pi": S.pi, "e": S.E, "E": S.E, "I": S.I, "i": S.I, "j": S.I, "oo": S.oo, "inf": S.oo, "true": S.true, "false": S.false}
    return S, fns, consts


class Reader:
    def __init__(self):
        self.S, self.fns, self.consts = _table()
        self.names, self.mine = {}, {}

    def symbol(self, name: str):
        S = self.S
        if name in self.names:
            return self.names[name]
        if name == "t":
            return S.Symbol("t", positive=True)
        if name in ("s", "z", "w"):
            return S.Symbol(name)
        return S.Symbol(name, integer=True) if name in ("n", "k", "m") else S.Symbol(name, real=True)

    def expr(self, node, bound=None):
        S, go = self.S, lambda n: self.expr(n, bound)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, bool) or not isinstance(node.value, (int, float)):
                raise ValueError("only numbers, names and formulas are allowed")
            return S.Integer(node.value) if isinstance(node.value, int) else S.Rational(repr(node.value))
        if isinstance(node, ast.Name):
            if bound and node.id in bound:
                return bound[node.id]
            return self.names.get(node.id, self.consts.get(node.id)) if node.id in self.names or node.id in self.consts else self.symbol(node.id)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            return -go(node.operand) if isinstance(node.op, ast.USub) else go(node.operand)
        if isinstance(node, ast.BinOp):
            a, b = go(node.left), go(node.right)
            if isinstance(node.op, ast.Pow):
                if getattr(b, "is_number", False) and abs(complex(b)) > 400:
                    raise ValueError("this power is too big")
                return a ** b
            for op, fn in ((ast.Add, lambda: a + b), (ast.Sub, lambda: a - b), (ast.Mult, lambda: a * b), (ast.Div, lambda: a / b), (ast.Mod, lambda: a % b)):
                if isinstance(node.op, op):
                    return fn()
        if isinstance(node, ast.Compare) and len(node.ops) == 1:
            a, b = go(node.left), go(node.comparators[0])
            for op, fn in ((ast.Eq, S.Eq), (ast.Lt, S.Lt), (ast.LtE, S.Le), (ast.Gt, S.Gt), (ast.GtE, S.Ge)):
                if isinstance(node.ops[0], op):
                    return fn(a, b)
        if isinstance(node, (ast.List, ast.Tuple)):
            return [go(n) for n in node.elts] if isinstance(node, ast.List) else tuple(go(n) for n in node.elts)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            name, args = node.func.id, [go(a) for a in node.args]
            if name in self.mine:
                params, body = self.mine[name]
                if len(params) != len(args):
                    raise ValueError(f"{name} takes {len(params)} value(s)")
                return self.expr(body, {**(bound or {}), **dict(zip(params, args))})
            if name in self.fns:
                return self.fns[name](*args)
            raise ValueError(f"unknown function {name}; known: {', '.join(sorted(self.fns))}")
        raise ValueError("this is not a formula; write products with * and powers with ^")

    def line(self, text: str):
        m = re.fullmatch(r"\s*([A-Za-z]\w*)\s*(?:\(\s*([A-Za-z]\w*(?:\s*,\s*[A-Za-z]\w*)*)\s*\))?\s*=(?!=)\s*(.+)", text)
        body = m.group(3) if m else text
        node = ast.parse(body.replace("^", "**").strip(), mode="eval").body
        if m and m.group(2):
            self.mine[m.group(1)] = ([p.strip() for p in m.group(2).split(",")], node)
            return None
        value = self.expr(node)
        if m:
            self.names[m.group(1)] = value
        return value


def show(S, value) -> dict:
    if value is None:
        return {"value": "defined"}
    row = {"value": str(value)[:1500]}
    try:
        row["tex"] = S.latex(value)[:1500]
    except Exception:  # noqa: BLE001  글로는 이미 보였다
        pass
    if getattr(value, "is_number", False) and not getattr(value, "is_Integer", False):
        row["number"] = str(S.N(value, 8))
    return row


def main(argv: list[str]) -> int:
    for stream in (sys.stdin, sys.stdout):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    reader, rows = Reader(), []
    for text in json.load(sys.stdin).get("lines") or []:
        try:
            rows.append({"line": text, **show(reader.S, reader.line(str(text)))})
        except RecursionError:
            rows.append({"line": text, "error": "too deep"})
        except SyntaxError:
            rows.append({"line": text, "error": "cannot read this; write products with * and powers with ^"})
        except Exception as e:  # noqa: BLE001  한 줄이 틀려도 나머지는 푼다
            rows.append({"line": text, "error": str(e)[:300] or type(e).__name__})
        sys.stdout.write(json.dumps(rows[-1], ensure_ascii=False) + "\n")
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
