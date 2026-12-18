"""archify 종류: AI 가 쓴 JSON-IR → 다이어그램 HTML. 담당: W2. 계약은 visuals/__init__.py.

렌더러는 third_party/archify/（Node ESM, 외부 패키지 없음）. 데스크톱 앱은 NUGUNA_NODE（Electron 실행 파일）를 Node 로 쓴다.
만든 HTML 에는 다리 스크립트를 끼운다. 화면은 sandbox="allow-scripts" iframe 과 postMessage 로만 말한다:
  보냄 {type:"nuguna-diagram", steps, height}, 받음 {type:"nuguna-step", n} / {type:"nuguna-theme", dark}.
단계는 archify 의 meta.views（최대 5개, focus 노드 목록）다. 없으면 1.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path

from ...app.i18n import tr
from . import Kind, add, fingerprint

ROOT = Path(__file__).resolve().parents[2] / "third_party" / "archify"
TYPES = ("workflow", "sequence", "tree", "timeline", "lifecycle", "dataflow", "architecture", "class", "erd",
         "waterfall")
MAX_IR = 30 * 1024
TIMEOUT = 60
_LOCALES = {"zh": "zh-CN", "zh-Hant": "zh-TW"}  # 앱의 언어 코드 → archify locales/ 이름. 없는 언어는 en


def _locale(lang: str) -> str:
    """lang 은 프롬프트의 언어 이름（langs.reply_lang）. 그 이름의 코드를 찾아 archify 가 아는 locale 로."""
    from ...translate.langs import TARGETS
    code = next((k for k, v in TARGETS.items() if lang in v or lang == k), "en")
    loc = _LOCALES.get(code, code)
    return loc if (ROOT / "locales" / f"{loc}.json").exists() else "en"


def guide(lang: str) -> str:
    locale = _locale(lang)
    return f"""# 다이어그램 그림 (fig kind "archify")
과정·순서·구조·관계·시간 흐름을 한눈에 보여 줄 때 씁니다（풀이 흐름 workflow, 개념의 갈래 tree, 순서 timeline, 상태 변화 lifecycle）. 문제 하나에 많아야 2 장면. 수식과 함수 그래프는 graph·lines 가 낫습니다.
모양: {{"kind":"archify","type":"…","alt":"다이어그램이 보여 주는 것을 한 문장으로","ir":{{…}}}}
ir 의 글자는 {lang}로, meta={{"title":"…","locale":"{locale}"}}. 노드 id 는 영문·숫자·_- 만, 가리키는 id 는 꼭 있어야 합니다. 아래에 없는 칸은 쓰지 않습니다. 노드는 적고 짧게（8개 이하）.
단계별 강조（선택, 5개 이하）: meta.views=[{{"id":"s1","label":"…","focus":["노드 id"]}}]. 장면의 걸음과 맞추면 걸음마다 그 부분이 강조됩니다.
type 별 필수 칸（meta 말고）:
workflow lanes[id,label] nodes[id,lane,col(0~5),type,label] edges[from,to,label?]
tree nodes[id,label,parent?]（parent 가 없는 뿌리는 하나）
timeline events[id,at,title], at 은 "2026-01-01T09:00Z" 같은 시각만（순서만 있고 시각이 없으면 workflow）
lifecycle states[id,type,label] transitions[from,to,label?] mainPath[상태 id]
sequence participants[id,type,label] messages[from,to,y(160 부터 하나마다 +60),label]
dataflow stages[label] nodes[id,type,label,stage(0부터)] flows[from,to,label]
architecture components[id,type,label,pos[x,y]] connections[from,to]
class types[id,label,kind(class|interface…),row,col] relationships[from,to,kind]
erd entities[id,label,row,col（정수）] relationships[from,to,fromCardinality,toCardinality(one|many)]
waterfall spans[id,name,start,duration]（숫자）
노드·참여자·구성요소의 type: frontend|backend|database|cloud|security|messagebus|external, 상태의 type: start|active|waiting|decision|success|failure
예 workflow ir: {{"meta":{{"title":"T","locale":"{locale}"}},"lanes":[{{"id":"a","label":"A"}}],"nodes":[{{"id":"n1","lane":"a","col":0,"type":"backend","label":"1"}},{{"id":"n2","lane":"a","col":2,"type":"backend","label":"2"}}],"edges":[{{"from":"n1","to":"n2"}}]}}
예 tree ir: {{"meta":{{"title":"T","locale":"{locale}"}},"nodes":[{{"id":"r","label":"R"}},{{"id":"c","label":"C","parent":"r"}}]}}"""


def normalize(fig: dict) -> dict | None:
    kind_type, ir = fig.get("type"), fig.get("ir")
    if kind_type not in TYPES or not isinstance(ir, dict) or not ir:
        return None
    try:
        if len(json.dumps(ir, ensure_ascii=False).encode("utf-8")) > MAX_IR:
            return None
    except (TypeError, ValueError):
        return None
    return {"kind": "archify", "type": kind_type, "alt": str(fig.get("alt") or "").strip(), "ir": ir}


def key(fig: dict) -> str:
    return fingerprint("archify", fig.get("type"), fig.get("ir"))


def _without_brand(value):
    """brand 는 렌더러가 바깥 사이트에서 아이콘을 받아 올 수 있어 뺀다."""
    if isinstance(value, dict):
        return {k: _without_brand(v) for k, v in value.items() if k != "brand"}
    if isinstance(value, list):
        return [_without_brand(v) for v in value]
    return value


def candidate(fig: dict) -> dict:
    """AI 가 빠뜨리기 쉬운 머리 칸을 채운 archify 입력."""
    ir = _without_brand(fig["ir"])
    ir["diagram_type"] = fig["type"]
    if fig["type"] == "lifecycle":
        ir["schema_version"] = 3
    ir.setdefault("schema_version", 2 if fig["type"] == "workflow" else 1)
    if fig["type"] in ("class", "erd"):
        ir.setdefault("layout", {"mode": "grid"})
    meta = dict(ir.get("meta") or {})
    meta.setdefault("title", fig.get("alt") or fig["type"])
    meta["output"] = "diagram.html"
    if fig["type"] in ("timeline", "waterfall"):
        meta.setdefault("evidence", "illustrative")
        ir.setdefault("layout", {"width": 600 if fig["type"] == "timeline" else 440})  # 기본 폭（약 1000）은 화면에서 글자가 작다
    meta.setdefault("legend", {"mode": "hidden"})  # 기본 범례 말（Agent 로직 등）은 학습 화면에 안 맞는다
    ir["meta"] = meta
    return ir


def compact_columns(ir: dict) -> dict | None:
    """workflow 의 빈 열을 없애고, 레인이 겹치지 않는 이웃 열은 합친다. 캔버스가 좁아야 화면에서 글자가 크다.
    바꿀 것이 없으면 None. 열 번호에 기대는 칸（phases·groups）이 있으면 그대로 둔다."""
    nodes = ir.get("nodes")
    if ir.get("diagram_type") != "workflow" or ir.get("phases") or ir.get("groups") or not isinstance(nodes, list):
        return None
    if not all(isinstance(n, dict) and isinstance(n.get("col"), (int, float)) for n in nodes):
        return None
    new, taken, column = {}, set(), 0
    for col in sorted({n["col"] for n in nodes}):
        lanes = {str(n.get("lane")) for n in nodes if n["col"] == col}
        if taken & lanes:
            column, taken = column + 1, set()
        taken |= lanes
        new[col] = column
    if all(col == to for col, to in new.items()):
        return None
    return {**ir, "nodes": [{**n, "col": new[n["col"]]} for n in nodes]}


def node_command() -> tuple[str, dict]:
    """(Node 실행 파일, 환경). NUGUNA_NODE 는 Electron 이라 ELECTRON_RUN_AS_NODE 가 필요하다."""
    env = dict(os.environ)
    node = env.get("NUGUNA_NODE")
    if node:
        env["ELECTRON_RUN_AS_NODE"] = "1"
    else:
        node = shutil.which("node")
    if not node:
        raise RuntimeError(tr("找不到 Node.js，无法生成图表。请安装 Node.js 18 以上，或使用桌面应用。"))
    return node, env


def command(node: str, kind_type: str, source: Path, out: Path) -> list[str]:
    return [node, str(ROOT / "renderers" / kind_type / f"render-{kind_type}.mjs"), str(source), str(out)]


def _run(args: list[str], env: dict, cwd: str, cancel: threading.Event | None) -> None:
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    with tempfile.TemporaryFile() as log:  # 파일로 받아야 진단이 길어도 파이프가 막히지 않는다
        proc = subprocess.Popen(args, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                creationflags=flags)
        end = time.monotonic() + TIMEOUT
        while proc.poll() is None:
            cancelled = cancel is not None and cancel.is_set()
            if cancelled or time.monotonic() > end:
                proc.kill()
                proc.wait()
                raise RuntimeError(tr("已取消生成图表") if cancelled else tr("生成图表超时"))
            time.sleep(0.05)
        if proc.returncode:
            log.seek(0)
            raise ValueError(log.read().decode("utf-8", "replace").strip()[-3000:])


_BRIDGE = """<style>
html[data-embed="true"],html[data-embed="true"] body{height:auto;min-height:0;margin:0}
html[data-embed="true"][data-theme="light"] body,html[data-embed="true"][data-theme="light"] .diagram-container{background:#fff}
.page-feedback,.toolbar{display:none!important}
/* archify 의 기본 글꼴은 고정폭이라 한글·한자가 좁고 빽빽하다. 앱의 글꼴로（자리 계산은 글자 수 기준이라 넘치지 않는다） */
svg text,svg tspan{font-family:"Segoe UI",system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","PingFang SC","Microsoft YaHei UI",sans-serif!important;letter-spacing:0!important}
.ng-dim{opacity:.18}
[data-node-id],[data-edge-from]{transition:opacity .25s}
html[data-embed="true"] .diagram-container{overflow-x:auto}
</style>
<script>
(function(){
  var views=__VIEWS__, steps=views.length||1, last=0;
  var root=document.documentElement;
  function theme(dark){root.setAttribute("data-theme",dark?"dark":"light");}
  function step(n){
    if(!views.length)return;
    var on={}, all=!(n>=1&&n<steps);
    if(!all)views.slice(0,n).forEach(function(ids){ids.forEach(function(id){on[id]=1;});});
    document.querySelectorAll(".diagram-container svg [data-node-id]").forEach(function(el){
      el.classList.toggle("ng-dim",!all&&!on[el.getAttribute("data-node-id")]);});
    document.querySelectorAll(".diagram-container svg [data-edge-from]").forEach(function(el){
      el.classList.toggle("ng-dim",!all&&!(on[el.getAttribute("data-edge-from")]&&on[el.getAttribute("data-edge-to")]));});
  }
  // 노드 글자가 화면에서 13px 이상이 되게: 상자에 남는 만큼 키우고, 빈 여백을 잘라 내고, 그래도 넓으면 옆으로 민다.
  function fit(){
    var svg=document.querySelector(".diagram-container > svg[viewBox]");
    if(!svg)return;
    var min=Infinity;
    svg.querySelectorAll("[data-node-id]").forEach(function(g){
      var box=g.querySelector("rect"), t=g.querySelector("text");
      if(!box||!t)return;
      var size=parseFloat(getComputedStyle(t).fontSize), len=t.getComputedTextLength();
      if(len){
        var grown=Math.min(14,size*(box.getBBox().width-20)/len);
        if(grown>size){t.style.fontSize=grown+"px";size=grown;}
      }
      min=Math.min(min,size);
    });
    if(min===Infinity)min=11;
    var full=svg.viewBox.baseVal, x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
    [].forEach.call(svg.children,function(el){
      if(!el.getBBox||/^(defs|style|title|desc)$/.test(el.tagName))return;
      var b=el.getBBox();
      if((!b.width&&!b.height)||(b.width>=full.width&&b.height>=full.height))return;
      x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.width);y1=Math.max(y1,b.y+b.height);
    });
    if(!(x1>x0))return;
    var w=x1-x0+16;
    svg.setAttribute("viewBox",[x0-8,y0-8,w,y1-y0+16].join(" "));
    [["width","100%"],["height","auto"],["min-width",Math.ceil(w*13/min)+"px"],["max-width",Math.ceil(w*16/min)+"px"],
     ["margin","0 auto"],["display","block"]].forEach(function(p){svg.style.setProperty(p[0],p[1],"important");});
  }
  function report(force){
    var box=document.querySelector(".container")||document.body;
    var h=Math.ceil(box.getBoundingClientRect().height);
    if(!h||(!force&&h===last))return;
    last=h;
    parent.postMessage({type:"nuguna-diagram",steps:steps,height:h},"*");
  }
  window.addEventListener("message",function(e){
    if(e.source!==parent||!e.data)return;
    if(e.data.type==="nuguna-step")step(Number(e.data.n));
    else if(e.data.type==="nuguna-theme")theme(!!e.data.dark);
  });
  window.addEventListener("load",function(){
    theme(false);
    fit();
    report(true);
    if(window.ResizeObserver)new ResizeObserver(function(){report(false);}).observe(document.querySelector(".container")||document.body);
  });
})();
</script>
"""


def views_of(ir: dict) -> list[list[str]]:
    views = (ir.get("meta") or {}).get("views")
    if not isinstance(views, list):
        return []
    return [[str(i) for i in v.get("focus") or []] for v in views if isinstance(v, dict)]


def add_bridge(html: str, ir: dict) -> str:
    """archify 의 embed 모드를 켜고 </body> 앞에 다리 스크립트를 끼운다."""
    html = html.replace("<html ", '<html data-embed="true" ', 1)
    data = json.dumps(views_of(ir)).replace("<", "\\u003c")
    bridge = _BRIDGE.replace("__VIEWS__", data)
    at = html.rfind("</body>")
    return html + bridge if at < 0 else html[:at] + bridge + html[at:]


def _build(fig: dict, out_dir: Path, cancel: threading.Event | None) -> str:
    node, env = node_command()
    ir = candidate(fig)
    with tempfile.TemporaryDirectory(prefix="nuguna-archify-") as tmp:
        source, out = Path(tmp) / "in.json", Path(tmp) / "out.html"

        def run(data: dict) -> None:
            source.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            _run(command(node, fig["type"], source, out), env, tmp, cancel)

        compact = compact_columns(ir)
        try:
            run(compact or ir)
        except ValueError:
            if not compact:
                raise
            run(ir)  # 좁힌 배치를 archify 가 거절하면 쓴 대로
        html = out.read_text(encoding="utf-8")
    name = key(fig) + ".html"
    Path(out_dir).mkdir(parents=True, exist_ok=True)
    (Path(out_dir) / name).write_text(add_bridge(html, ir), encoding="utf-8")
    return name


def _fixed(fig: dict, reply: str) -> dict | None:
    """AI 가 돌려준 원본（코드 울타리가 있어도 된다）을 다시 검사한다."""
    start, end = reply.find("{"), reply.rfind("}")
    try:
        ir = json.loads(reply[start:end + 1])
    except ValueError:
        return None
    if isinstance(ir.get("ir"), dict):
        ir = ir["ir"]
    return normalize({**fig, "ir": ir})


def render(ws, fig: dict, out_dir, ctx: dict) -> dict:
    cancel, fix = ctx.get("cancel"), ctx.get("fix")
    try:
        return {"file": _build(fig, out_dir, cancel)}
    except ValueError as error:  # 원본이 틀림: 한 번만 고쳐 다시
        fixed = None
        if fix:
            reply = fix(str(error), json.dumps(fig["ir"], ensure_ascii=False))
            fixed = _fixed(fig, reply or "")
        if not fixed:
            raise RuntimeError(tr("生成图表失败：{error}", error=error)) from error
    try:
        return {"file": _build(fixed, out_dir, cancel), "ir": fixed["ir"]}
    except ValueError as error:
        raise RuntimeError(tr("生成图表失败：{error}", error=error)) from error


add(Kind(name="archify", guide=guide, normalize=normalize, key=key, render=render))
