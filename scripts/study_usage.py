"""문제집 작업 사용량 저장 폴더 1~2개를 집계하고 합산 비교한다.

    python scripts/study_usage.py <사용량 폴더|문서 폴더> [<비교 폴더>] [--json]

미보고 시도는 0과 구분해 표시하고, 미보고가 있거나 모델·작업 유형 구성이 다르면 절감률을 확정하지 않는다.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from easyread.study.meter import aggregate_folder, compare  # noqa: E402


def _token(summary: dict, key: str) -> str:
    if int(summary.get("reported") or 0) == 0:
        return "호출 없음" if int(summary.get("attempts") or 0) == 0 else "미보고"
    value = summary.get(key)
    return "미보고" if value is None else str(value)


def _line(label: str, s: dict) -> str:
    states = s.get("states") or {}
    cost = "미보고" if s.get("cost_usd") is None else f"{s['cost_usd']:.4f}"
    return (f"{label}: 작업 {s['jobs']} (성공 {states.get('done', 0)} 실패 {states.get('error', 0)} "
            f"취소 {states.get('cancelled', 0)}) | 시도 {s['attempts']} 보고 {s['reported']} "
            f"미보고 {s['unreported']} 응답 {s['reports']} | 입력 {_token(s, 'input')} "
            f"캐시 {_token(s, 'cached')} 미캐시 {_token(s, 'uncached')} 출력 {_token(s, 'output')} "
            f"합계 {_token(s, 'total')} | 비용 {cost} | 소요 {s['elapsed_s']:.3f}s")


def _print_summary(title: str, result: dict) -> None:
    print(f"[{title}] {_line('합산', result['total'])}")
    for kind, summary in result["by_kind"].items():
        print("  " + _line(f"유형 {kind}", summary))
    for model, summary in result["by_model"].items():
        print("  " + _line(f"모델 {model or '-'}", summary))


def _signed(value) -> str:
    if value is None:
        return "미보고"
    return f"{value:+.4f}" if isinstance(value, float) else f"{value:+d}"


def _print_compare(cmp: dict) -> None:
    old, new, delta = cmp["old"], cmp["new"], cmp["delta"]
    print(f"합산 비교: 합계 {_token(old, 'total')} → {_token(new, 'total')} (Δ {_signed(delta.get('total'))}) | "
          f"입력 {_token(old, 'input')} → {_token(new, 'input')} (Δ {_signed(delta.get('input'))}) | "
          f"출력 {_token(old, 'output')} → {_token(new, 'output')} (Δ {_signed(delta.get('output'))})")
    print(f"시도 {old['attempts']} → {new['attempts']} (Δ {_signed(delta.get('attempts'))}) | "
          f"미보고 {old['unreported']} → {new['unreported']} (Δ {_signed(delta.get('unreported'))})")
    if cmp["savings_pct"] is not None:
        print(f"토큰 절감률: {cmp['savings_pct'] * 100:.1f}% "
              f"(1 - {new['total']}/{old['total']}, 입력+출력 보고 기준)")
        return
    names = {"old_unreported": "기준 폴더에 미보고 시도 있음", "new_unreported": "비교 폴더에 미보고 시도 있음",
             "old_total_unreported": "기준 폴더에 보고된 합계 없음", "new_total_unreported": "비교 폴더에 보고된 합계 없음",
             "models_differ": "모델 구성이 다름", "kinds_differ": "작업 유형 구성이 다름"}
    reasons = [names.get(issue, issue) for issue in cmp["issues"]] or ["기준 합계가 0"]
    print("토큰 절감률: 비교 불가 (" + ", ".join(reasons) + ")")
    if cmp["reported_savings_pct"] is not None:
        print(f"  보고된 값만의 참고 절감률: {cmp['reported_savings_pct'] * 100:.1f}% (미보고·기준 차이로 확정 아님)")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("folders", nargs="+", type=Path)
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    if len(a.folders) not in (1, 2):
        p.error("저장 폴더는 1개 또는 2개만 주세요")
    results = [aggregate_folder(folder) for folder in a.folders]
    if len(results) == 1:
        if a.json:
            print(json.dumps(results[0], ensure_ascii=False, indent=1))
        else:
            _print_summary(str(a.folders[0]), results[0])
        return 0
    cmp = compare(results[0], results[1])
    if a.json:
        print(json.dumps({"old": results[0], "new": results[1], "compare": cmp}, ensure_ascii=False, indent=1))
    else:
        _print_summary(f"기준 {a.folders[0]}", results[0])
        _print_summary(f"비교 {a.folders[1]}", results[1])
        _print_compare(cmp)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
