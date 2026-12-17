"""Keep figure images the reader uploaded when their page is translated again."""
from __future__ import annotations

from ..pdf.numbered_listings import figure_number


def uploaded(blocks: list[dict]) -> list[dict]:
    """Figure blocks whose translated image was uploaded by the reader."""
    return [b for b in blocks if b.get("type") == "figure" and (b.get("translated_image") or {}).get("manual") is True]


def _number(block: dict) -> str:
    return figure_number(block.get("caption_en")) or str(block.get("num") or "")


def carry_over(before: list[dict], blocks: list[dict], fresh: list[dict]) -> None:
    """Move uploads from replaced blocks in `before` to their counterparts among the `fresh` blocks.

    Re-translation may renumber ids, so the printed figure number decides first. The id, then a lone figure
    on the same page, are used only when the numbers do not contradict. An uncertain match is left without
    an image rather than showing it on the wrong figure; the uploaded file stays on disk."""
    present = {id(b) for b in blocks}
    lost = [b for b in before if id(b) not in present]
    free = [b for b in fresh if b.get("type") == "figure" and not b.get("translated_image")]

    def compatible(old, new):
        return not _number(old) or not _number(new) or _number(old) == _number(new)

    def same_page(old, pool):
        return [b for b in pool if b.get("page") == old.get("page")]

    def by_number(old):
        found = [b for b in free if _number(old) and _number(b) == _number(old)]
        return same_page(old, found) or found

    def by_id(old):
        return [b for b in free if b.get("id") == old.get("id") and compatible(old, b)]

    def by_page(old):
        found = same_page(old, free)
        return found if len(same_page(old, lost)) == 1 and all(compatible(old, b) for b in found) else []

    for match in (by_number, by_id, by_page):
        for old in list(lost):
            found = match(old)
            if len(found) == 1:
                found[0]["translated_image"] = old["translated_image"]
                free = [b for b in free if b is not found[0]]
                lost = [b for b in lost if b is not old]
