"""해설 엔진의 규칙을 바꿨을 때 전후를 견주는 시험（docs/lesson-engine-design.md 4절）.

    python scripts/lesson_eval.py <문서 폴더> p007-01 p008-03 … --out <결과 폴더> [--writer sonnet] [--effort high]

문제마다 지금 저장된 해설（old）과 새로 쓴 글（new）을, 해설을 보지 않고 만든 질문 8개로 잰다.
초등 6학년 역할의 AI 둘이 글만 보고 두 번씩 답하고, 글에서 근거를 그대로 옮기지 못하면 틀린 것으로 한다. 채점자는 어느 글의 답인지 모르고, 본보기 답과 말이 달라도 사실에 맞게 까닭을 말하면 맞은 것으로 한다.
그림은 그리지 않는다. 문서 폴더는 읽기만 하고 필요한 것을 결과 폴더에 복사해 쓴다. 같은 입력이면 다시 부르지 않는다（결과 폴더에 남긴다）.

모든 답과 채점이 AI 의 것이다. 같은 답을 다시 채점해도 문제 하나의 점수는 1점 넘게 달라졌으므로, 여러 문제의 평균만 본다.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
OPUS, SONNET, HAIKU = "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"
READERS = (("haiku", HAIKU), ("sonnet", SONNET))
TIMES = 2

QUIZ = """아래 시험 문제를 풀려면 이해해야 하는 **일반적인 까닭과 관계**를 확인할 질문 8개를 만듭니다. 특정 해설을 보지 않고 만드는 공정한 시험입니다.

# 문제
{problem}

# 규칙
- 계산 답이나 보기 번호를 묻지 않습니다. "왜", "무엇이 바뀌면 어떻게 되나", "새 경우라면"을 묻습니다.
- 처음 배우는 사람이 읽을 수 있게 쉬운 말로 묻습니다. 문제에 나온 시험 용어는 써도 됩니다.
- 앞의 넷은 문제에 나온 것이 무엇이고 왜 그런지, 뒤의 넷은 이 문제를 풀 때 쓰는 관계가 왜 그런지를 묻습니다.
- key에는 맞은 답에 꼭 들어가야 하는 핵심을 적습니다.

# 출력 (JSON만)
{{"quiz":[{{"n":1,"q":"…","key":"…"}}]}}"""

READ = """당신은 이 분야를 배운 적이 없는 초등학교 6학년입니다. 아는 것은 아래 '바닥'뿐입니다. 원래 아는 지식은 쓰지 않습니다. 글에 적힌 것만 근거가 됩니다.

{floor}

# 읽을 글
{text}

# 할 일
질문마다 글에서 배운 것만으로 답합니다. 답의 근거가 되는 문장을 글에서 그대로 옮겨 적습니다(quote). 글에 근거가 없으면 answer는 "모름", quote는 빈 글입니다.

# 질문
{quiz}

# 출력 (JSON만)
{{"answers":[{{"n":1,"answer":"…","quote":"…"}}]}}"""

GRADE = """시험 답을 채점합니다. key는 본보기 답 하나일 뿐입니다. 쉬운 말이나 다른 길로 설명해도, 사실에 맞고 질문의 "왜"에 답했으면 맞은 것입니다.
- 1: 묻는 것에 모두 사실대로 답했고 까닭이 있으며, 인용한 글이 그 답을 뒷받침한다.
- 0.5: 묻는 것의 일부에만 그렇게 답했다.
- 0: 틀렸거나, 까닭 없이 말만 되풀이하거나, 모른다고 했거나, 인용한 글과 상관이 없다.

{items}

# 출력 (JSON만)
{{"marks":[{{"i":0,"ok":1}}]}}"""


def flat(s: str) -> str:
    return re.sub(r"\[\d+\]|[\s$\"'“”‘’]+", "", s)


def quoted(quote: str, text: str) -> bool:
    """인용한 문장이 모두 글에 있나. 떨어진 두 문장을 이어 옮긴 것도 인용이다."""
    parts = [p for p in (flat(x) for x in re.split(r"(?<=[.?!])\s+|\n|…", quote)) if len(p) > 3]
    return bool(parts) and all(p in text for p in parts)


class Models:
    """설정·도구·기억이 섞이지 않는 따로 떼어 낸 모델 부르기."""

    def __init__(self, out: Path):
        self.out, self.empty = out / "calls", out / "empty"
        self.out.mkdir(parents=True, exist_ok=True)
        self.empty.mkdir(exist_ok=True)

    def __call__(self, name: str, prompt: str, model: str) -> dict:
        path = self.out / f"{name}-{hashlib.sha256((model + prompt).encode()).hexdigest()[:10]}.json"
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
        args = [shutil.which("claude") or "claude", "-p", "--model", model, "--system-prompt", "요청한 JSON만 출력합니다. 다른 글은 쓰지 않습니다.", "--tools", "",
                "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands", "--output-format", "json"]
        for attempt in (1, 2):
            done = subprocess.run(args, input=prompt, capture_output=True, text=True, encoding="utf-8", cwd=self.empty, timeout=600)
            try:
                text = json.loads(done.stdout)["result"]
                got = json.loads(text[text.index("{"):text.rindex("}") + 1])
                break
            except (ValueError, KeyError):
                if attempt == 2:
                    raise RuntimeError(f"{name}: {(done.stdout or done.stderr)[:300]}") from None
        path.write_text(json.dumps(got, ensure_ascii=False, indent=1), encoding="utf-8")
        return got


def lesson_text(lesson: dict, concepts: dict) -> str:
    """저장된 해설 → 읽을 글. 옛 형식은 공통 개념을 제자리에 펼친다."""
    from easyread.study.teach import write
    scenes = []
    for s in lesson.get("scenes") or []:
        scenes += (concepts.get(lesson.get("concept")) or {}).get("scenes") or [] if s.get("use") == "concept" else [s]
    return write.numbered([{"title": s.get("title") or "", "body": s.get("body") or [], "eq": s.get("eq") or ""} for s in scenes if s.get("body")])


def copy_doc(src: Path, out: Path) -> Path:
    """시험에 쓸 문서의 사본: 책 PDF, 문제와 해설. 원본은 건드리지 않는다."""
    doc = out / "library" / src.name
    if not doc.exists():
        shutil.copytree(src / "study", doc / "study", ignore=shutil.ignore_patterns("work", "media", "edits"))
        for name in ("source.pdf", "paper.json", "item.json"):
            if (src / name).exists():
                shutil.copy(src / name, doc / name)
    return doc


def write_new(ws, pid: str, writer: str, effort: str) -> tuple[str, dict]:
    """새 엔진의 글 부분만（쓰기 → 틀린 말 → 고치기）. 설정한 모델을 앱과 같은 길로 부른다."""
    from easyread.app import config
    from easyread.study import files, generate, pictures
    from easyread.study.teach import run, write
    ecfg = generate.vision({**config.load(), "engine": "claude"})
    ecfg["claude"] = {**ecfg["claude"], "model": writer, "reasoning_effort": effort}
    problem = files.problem(ws, pid)
    path, _ = pictures.problem_image(ws, problem)
    look, images = generate._look(ws, ecfg, path, problem["page"])
    work, start = run.Work(ws, f"eval-{pid}", run.key_of(problem, {"model": writer, "effort": effort}, "한국어")), time.time()
    text, _ = run.text_of(problem, generate._asker(ws, ecfg, images, threading.Event(), None), look, "한국어", False, work)
    return write.numbered(text["scenes"]), {"sec": round(time.time() - start), "scenes": len(text["scenes"]), "same": text["same"]}


def judge(ask: Models, pid: str, problem: dict, texts: dict[str, str]) -> dict[str, float]:
    """글 이름 → 맞은 수의 평균（8점 만점）."""
    from easyread.study.teach.floor import FLOOR
    from easyread.study.teach.write import _problem
    quiz = ask(f"{pid}-quiz", QUIZ.format(problem=_problem(problem)), OPUS)["quiz"]
    listed = "\n".join(f"{q['n']}. {q['q']}" for q in quiz)
    runs = [(name, reader, model, k) for name in texts for reader, model in READERS for k in range(TIMES)]
    with ThreadPoolExecutor(4) as pool:
        got = list(pool.map(lambda r: ask(f"{pid}-read-{r[0]}-{r[1]}-{r[3]}", READ.format(floor=FLOOR, text=texts[r[0]], quiz=listed) + " " * r[3], r[2]), runs))
    items, owner = [], []
    for k, (r, g) in enumerate(zip(runs, got)):
        for a in g.get("answers") or []:
            q = next((q for q in quiz if q["n"] == a.get("n")), None)
            if q and a.get("quote") and a.get("answer") != "모름" and quoted(a["quote"], flat(texts[r[0]])):
                items.append({"q": q["q"], "key": q["key"], "answer": a["answer"], "quote": a["quote"]})
                owner.append(k)
    total = dict.fromkeys(texts, 0.0)
    for seed in (7, 11):  # 섞는 차례를 바꿔 두 번 채점해 평균낸다. 채점자는 어느 글의 답인지 모른다
        order = list(range(len(items)))
        random.Random(seed).shuffle(order)
        marks = ask(f"{pid}-grade{seed}", GRADE.format(items=json.dumps([{"i": i, **items[j]} for i, j in enumerate(order)], ensure_ascii=False)), OPUS)["marks"]
        for m in marks:
            if 0 <= m.get("i", -1) < len(order):
                total[runs[owner[order[m["i"]]]][0]] += min(1, max(0, float(m.get("ok") or 0)))
    return {name: v / (2 * len(READERS) * TIMES) for name, v in total.items()}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("doc", type=Path)
    p.add_argument("problems", nargs="+")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--writer", default="sonnet")
    p.add_argument("--effort", default="")
    a = p.parse_args()
    out = a.out.resolve()
    doc = copy_doc(a.doc.resolve(), out)
    os.environ.update(EASYREAD_HOME=str(out / "home"), EASYREAD_LIBRARY=str(doc.parent))  # 사용자의 설정·서재를 건드리지 않는다
    from easyread.library.store import Workspace
    from easyread.study import files
    ws, ask = Workspace(doc), Models(out)

    def one(pid: str):
        problem, old = files.problem(ws, pid), files.load_lesson(ws, pid)
        new, info = write_new(ws, pid, a.writer, a.effort)
        texts = {**({"old": lesson_text(old, files.concepts(ws))} if old else {}), "new": new}
        for name, t in texts.items():
            (out / f"{pid}-{name}.txt").write_text(t, encoding="utf-8")
        return pid, judge(ask, pid, problem, texts), {n: len(t) for n, t in texts.items()}, info

    rows = []
    with ThreadPoolExecutor(4) as pool:
        for f in [pool.submit(one, pid) for pid in a.problems]:
            try:
                rows.append(f.result())
                pid, score, size, info = rows[-1]
                print(pid, " ".join(f"{n} {score[n]:.1f}/8 ({size[n]}자)" for n in score), info, flush=True)
            except Exception as e:  # noqa: BLE001  하나가 안 되어도 나머지는 잰다
                print("실패:", e, flush=True)
    both = [r for r in rows if "old" in r[1]]
    if both:
        print(f"평균（{len(both)}문제） old {sum(r[1]['old'] for r in both) / len(both):.1f}  new {sum(r[1]['new'] for r in both) / len(both):.1f}")
    (out / "result.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
