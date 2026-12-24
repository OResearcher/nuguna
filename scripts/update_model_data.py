"""models.dev 의 공개 목록에서 앱에 넣을 모델 자료(이름, 사진, 도구, 추론 레벨, 길이)만 뽑는다.

    python scripts/update_model_data.py            # 내려받아 easyread/engines/model_data.json 을 새로 쓴다
    python scripts/update_model_data.py api.json   # 이미 받은 파일로

자료: https://models.dev (MIT, Copyright (c) 2025 models.dev)
"""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "easyread" / "engines" / "model_data.json"
# 앞의 것이 모델을 만든 회사, 뒤의 것이 다른 회사 모델도 파는 곳. 모르는 곳의 모델은 만든 회사 자료로만 짐작한다
VENDORS = ("deepseek", "zhipuai", "zai", "alibaba", "alibaba-cn", "moonshotai", "moonshotai-cn", "openai", "anthropic", "google",
           "xai", "mistral", "minimax", "xiaomi")
HOSTS = ("siliconflow-cn", "modelscope", "groq", "cerebras", "opencode-go", "opencode")


def row(m: dict) -> dict:
    inputs = (m.get("modalities") or {}).get("input") or ["text"]
    options = m.get("reasoning_options") or []
    levels = next((o["values"] for o in options if o.get("type") == "effort" and o.get("values")), [])
    out = {"name": m.get("name") or m["id"]}
    if "image" in inputs:
        out["vision"] = 1
    if m.get("tool_call"):
        out["tools"] = 1
    if levels:
        out["levels"] = [str(v) for v in levels if v is not None]
    if any(o.get("type") == "toggle" for o in options):
        out["toggle"] = 1
    if (m.get("limit") or {}).get("context"):
        out["context"] = m["limit"]["context"]
    return out


def main() -> None:
    if len(sys.argv) > 1:
        data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    else:
        req = urllib.request.Request("https://models.dev/api.json", headers={"User-Agent": "Nuguna model data"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = json.loads(r.read())
    picked = {}
    for name in (*VENDORS, *HOSTS):
        models = (data.get(name) or {}).get("models") or {}
        rows = {i: row(m) for i, m in models.items() if "text" in ((m.get("modalities") or {}).get("output") or ["text"])}
        if not rows:
            raise SystemExit(f"{name}: 모델이 없음. models.dev 의 이름이 바뀌었는지 확인")
        picked[name] = rows
    lines = [f'  {json.dumps(p)}: {{\n' + ",\n".join(f"    {json.dumps(i, ensure_ascii=False)}: {json.dumps(r, ensure_ascii=False)}"
                                                      for i, r in sorted(rows.items())) + "\n  }" for p, rows in picked.items()]
    head = {"source": "https://models.dev (MIT, Copyright (c) 2025 models.dev)", "vendors": list(VENDORS)}
    OUT.write_text("{\n" + f'  "_about": {json.dumps(head)},\n' + ",\n".join(lines) + "\n}\n", encoding="utf-8", newline="\n")
    print(OUT.name, sum(map(len, picked.values())), "models", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
