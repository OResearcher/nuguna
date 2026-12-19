"""노베이스가 모르는 말은 그 말을 다루는 장보다 앞서 자막에 나오면 안 된다."""
from __future__ import annotations

import re

from ..model import Issue, Script
from . import Subject, add

HARD = ("미분", "적분", "도함수", "편미분", "미분방정식", "지수", "로그", "벡터", "행렬", "행렬식", "복소수", "허수", "위상", "극좌표",
        "삼각함수", "사인", "코사인", "탄젠트", "라디안", "고유값", "고유벡터", "선형", "수렴", "발산", "극한", "라플라스",
        "푸리에", "합성곱", "내적", "기울기벡터", "전달함수", "주파수")


def homes(script: Script) -> dict[str, int]:
    """노드 id → 그 노드를 다루는 장의 차례(0부터). 장이 아닌 swap 은 그것을 needs 로 가진 장에서 다룬다."""
    order = [c.node for c in script.chapters()]
    found = {id: i for i, id in enumerate(order)}

    def home(id: str, seen: frozenset) -> int | None:
        if id in found:
            return found[id]
        parents = [n.id for n in script.nodes if id in n.needs and n.id not in seen]
        indexes = [i for p in parents if (i := home(p, seen | {id})) is not None]
        if id in script.needs:
            indexes.append(len(order) - 1)
        return min(indexes, default=None)

    for node in script.nodes:
        if (i := home(node.id, frozenset())) is not None:
            found[node.id] = i
    return found


def _uses(word: str, text: str) -> bool:
    return re.search(rf"(?<![가-힣]){word}", text) is not None


@add("words", at="script")
def words(s: Subject):
    script = s.script
    if not script:
        return
    at = homes(script)
    chapters = script.chapters()
    for word in HARD:
        covering = [n for n in script.nodes if word in n.title or word in n.swap]
        floor = next((n for n in covering if n.how == "floor"), None)
        if floor:
            yield Issue("words", f"‘{floor.title}’ 는 배우는 사람이 아는 바닥이 아닙니다. 그림이나 숫자로 바꿔치기(swap)하거나 빼세요", node=floor.id)
            continue
        if any(n.how == "film" for n in covering):
            continue
        covered = min((at[n.id] for n in covering if n.id in at), default=None)
        for i, chapter in enumerate(chapters):
            if covered is not None and i >= covered:
                break
            # 처음 장에서 물음에 든 말은 묻는 사람이 꺼낸 말이다
            if _uses(word, chapter.say) and not (i == 0 and word in script.question):
                yield Issue("words", f"{i + 1}장 자막의 ‘{word}’ 는 아직 설명하지 않은 말입니다. 쉬운 말로 바꾸거나 "
                            f"‘{word}’ 를 다루는 노드를 이 장이나 앞 장에 두세요", node=chapter.node, beat=i + 1)
                break
