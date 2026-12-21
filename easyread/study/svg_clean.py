"""모델이 그린 SVG를 허용 목록만 남기고 다시 쓴다. 계약서 1.4절.
스크립트, 스타일, 바깥 주소, 그림·use·foreignObject는 모두 사라진다."""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET

MAX_BYTES = 60 * 1024
NS = "http://www.w3.org/2000/svg"
ELEMENTS = {"svg", "g", "path", "line", "rect", "circle", "ellipse", "polyline", "polygon", "text", "tspan", "title"}
CLASSES = {"ln", "thin", "dash", "sa", "sb", "sc", "st", "pa", "pb", "pc", "pt", "pi", "h", "s", "d", "big", "fa", "fb", "fc", "ft", "dr"}
NUM = re.compile(r"^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$")
PATH = re.compile(r"^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]*$")
NUMBERS = {"x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "dx", "dy", "font-size", "opacity", "pathLength"}
ANCHORS = {"text-anchor": {"start", "middle", "end"},
           "dominant-baseline": {"auto", "middle", "central", "hanging", "alphabetic", "text-after-edge", "text-before-edge"}}
TRANSFORM = re.compile(r"^\s*((translate|rotate|scale)\(\s*-?[\d.eE+-]+(\s*[ ,]\s*-?[\d.eE+-]+){0,2}\s*\)\s*)+$")
DASH = re.compile(r"^\s*-?[\d.]+([\s,]+-?[\d.]+)*\s*$")
DEFAULT_BOX = "0 0 940 388"


def _num(v: str) -> bool:
    return bool(NUM.match(v.strip()))


def _attr(name: str, value: str) -> str | None:
    """허용한 속성이면 값을, 아니면 None."""
    if name in NUMBERS:
        return value.strip() if _num(value) or (name != "font-size" and re.match(r"^-?[\d.]+%$", value.strip())) else None
    if name in ("d", "points"):
        return value if PATH.match(value) else None
    if name == "transform":
        return value if TRANSFORM.match(value) else None
    if name in ANCHORS:
        return value if value in ANCHORS[name] else None
    if name == "stroke-dasharray":
        return value.strip() if DASH.match(value) else None
    if name == "class":
        kept = [c for c in value.split() if c in CLASSES]
        return " ".join(kept) if kept else None
    if name == "data-step":
        return value.strip() if re.match(r"^\d{1,3}$", value.strip()) else None
    return None


def _walk(src: ET.Element, parent: ET.Element | None) -> ET.Element | None:
    tag = src.tag.rsplit("}", 1)[-1] if isinstance(src.tag, str) else ""
    if tag not in ELEMENTS or (tag == "svg" and parent is not None) or (src.tag.startswith("{") and not src.tag.startswith("{" + NS + "}")):
        return None
    out = ET.Element(tag) if parent is None else ET.SubElement(parent, tag)
    for key, value in src.attrib.items():
        if key.startswith("{"):  # xlink:* 같은 이름 공간 속성
            continue
        got = _attr(key, value)
        if got is not None:
            out.set(key, got)
    if tag in ("text", "tspan", "title"):
        out.text = src.text
    for child in src:
        kid = _walk(child, out)
        if kid is not None and tag in ("text", "tspan"):
            kid.tail = child.tail
    return out


def _box(root: ET.Element) -> str:
    parts = re.split(r"[\s,]+", (root.get("viewBox") or "").strip())
    if len(parts) == 4 and all(_num(p) for p in parts) and float(parts[2]) > 0 and float(parts[3]) > 0:
        return " ".join(parts)
    return DEFAULT_BOX


def clean(text: str) -> str | None:
    if not isinstance(text, str) or len(text.encode("utf-8")) > MAX_BYTES:
        return None
    low = text.lower()
    if "<!doctype" in low or "<!entity" in low:
        return None
    try:
        src = ET.fromstring(text.strip())
    except ET.ParseError:
        return None
    if src.tag != "{" + NS + "}svg" and src.tag != "svg":
        return None
    root = ET.Element("svg", {"xmlns": NS, "viewBox": _box(src)})
    for child in src:
        _walk(child, root)
    return ET.tostring(root, encoding="unicode").replace(" />", "/>")  # 글 안의 ">"는 &gt;로 나오므로 안전


SHAPES = {"path", "line", "rect", "circle", "ellipse", "polyline", "polygon"}
PAINT = {"ln", "pa", "pb", "pc", "pt", "pi", "fa", "fb", "fc", "ft"}  # 화면의 CSS 가 선이나 면을 칠하는 class


def hidden(text: str) -> int:
    """깨끗이 한 SVG 에서 칠해지지 않는 도형의 수. 그림 판은 fill:none, stroke:none 이라 class 가 없는 도형은
    화면에 보이지 않는다（글자는 따로 칠한다）. 조상 g 의 class 도 물려받는다."""
    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        return 0

    def count(el: ET.Element, painted: bool) -> int:
        tag = el.tag.rsplit("}", 1)[-1]
        painted = painted or bool(PAINT & set((el.get("class") or "").split()))
        n = 1 if tag in SHAPES and not painted else 0
        return n + sum(count(kid, painted) for kid in el)
    return count(root, False)
