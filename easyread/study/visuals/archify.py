"""archify 종류: AI 가 쓴 JSON-IR → 다이어그램 HTML. 담당: W2. 계약은 visuals/__init__.py.

렌더러는 third_party/archify/（Node ESM, 외부 패키지 없음）. 데스크톱 앱은 NUGUNA_NODE（Electron 실행 파일）를 Node 로 쓴다.
만든 HTML 에는 다리 스크립트를 끼운다. 화면은 sandbox="allow-scripts" iframe 과 postMessage 로만 말한다:
  보냄 {type:"nuguna-diagram", steps, height, fresh?, math?}（fresh: 막 읽혔다）, 받음 {type:"nuguna-step", n} / {type:"nuguna-theme", dark, colors} / {type:"nuguna-math", css, html}.
수식: archify 는 수식을 모르므로 글자로 푼 글（mathtext）로 칸을 잡고, 원문을 math 로 화면에 보내 KaTeX 로 그린 것을 받아 그 자리에 놓는다.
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
import unicodedata
from pathlib import Path

from ...app.i18n import tr
from . import Kind, add, fingerprint
from .mathtext import plain, source

ROOT = Path(__file__).resolve().parents[2] / "third_party" / "archify"
TYPES = ("workflow", "sequence", "tree", "timeline", "lifecycle", "dataflow", "architecture", "class", "erd",
         "waterfall")
MAX_IR = 30 * 1024
TIMEOUT = 60
LABEL = 28  # 이름표 하나의 폭（영문 글자 수, 한글·한자는 2）
PAGE = 770  # 해설 종이의 폭 px. 글자가 13px 로 보일 때 이보다 넓은 배치는 옆으로 밀어야 보인다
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
ir 의 글자는 {lang}로, meta={{"title":"…","locale":"{locale}"}}. 노드 id 는 영문·숫자·_- 만, 가리키는 id 는 꼭 있어야 합니다. 아래에 없는 칸은 쓰지 않습니다. 노드는 적고 짧게: 8개 이하, 이름표는 한글 14자 이하（문장은 본문에）, 가로로는 3칸까지이고 더 있으면 다음 레인으로.
글자 칸의 수식은 $…$ 로 씁니다（짧게）. 단계별 강조（선택, 5개 이하）: meta.views=[{{"id":"s1","label":"…","focus":["노드 id"]}}]. 장면의 걸음과 맞추면 걸음마다 그 부분이 강조됩니다.
type 별 필수 칸（meta 말고）:
workflow lanes[id,label（번호는 저절로 붙으니 쓰지 않음）] nodes[id,lane,col(0~5),type,label] edges[from,to,label?]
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


def _wide(text) -> int:
    return sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in plain(text)) if isinstance(text, str) else 0


def problems(fig: dict) -> list[str]:
    """화면에서 잘릴 것을 만들기 전에 찾는다: 긴 이름표, 종이보다 넓은 흐름도."""
    boxes = [b for rows in fig["ir"].values() if isinstance(rows, list) for b in rows if isinstance(b, dict) and "id" in b]
    bad = [f'이름표가 김: "{b["label"]}". 한글 {LABEL // 2}자 이하로 줄이고 나머지는 본문에 맡김' for b in boxes if _wide(b.get("label")) > LABEL]
    columns: dict = {}
    for n in (compact_columns(candidate(fig)) or fig["ir"]).get("nodes") or [] if fig["type"] == "workflow" else []:
        if isinstance(n, dict):
            columns[n.get("col")] = max(columns.get(n.get("col"), 0), _wide(n.get("label")))
    if sum(columns.values()) * 6.5 + len(columns) * 60 > PAGE:
        bad.append(f"가로로 {len(columns)}칸이라 화면보다 넓음. 이름표를 줄이거나 다음 레인으로 내려 세로로 잇기")
    return bad


def key(fig: dict) -> str:
    return fingerprint("archify", 3, fig.get("type"), fig.get("ir"))  # 3: 만든 파일의 모양이 바뀌면 올린다. 다음 render 작업이 다시 만든다


def _without_brand(value):
    """brand 는 렌더러가 바깥 사이트에서 아이콘을 받아 올 수 있어 뺀다."""
    if isinstance(value, dict):
        return {k: _without_brand(v) for k, v in value.items() if k != "brand"}
    if isinstance(value, list):
        return [_without_brand(v) for v in value]
    return value


def spell(value, math: dict | None = None):
    """모든 글자 칸의 수식과 색 표시를 글자로 푼다. math 에는 {푼 글: 원문} 을 모은다."""
    if isinstance(value, dict):
        wide = isinstance(value.get("label"), str) and source(value["label"])  # 칸의 폭은 수식 원문의 길이로 정한 것이라 버린다
        return {k: spell(v, math) for k, v in value.items() if not (wide and k == "width")}
    if isinstance(value, list):
        return [spell(v, math) for v in value]
    if not isinstance(value, str) or not source(value):
        return value
    text = plain(value)
    if math is not None:
        math.setdefault(text, source(value))
    return text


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
html[data-embed="true"] body,html[data-embed="true"] .diagram-container{background:var(--bg)}
html[data-embed="true"][data-theme="light"]{--bg:#fff}
.page-feedback,.toolbar{display:none!important}
/* archify 의 기본 글꼴은 고정폭이라 한글·한자가 좁고 빽빽하다. 앱의 글꼴로（자리 계산은 글자 수 기준이라 넘치지 않는다） */
svg text,svg tspan{font-family:"Segoe UI",system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","PingFang SC","Microsoft YaHei UI",sans-serif!important;letter-spacing:0!important}
/* 노드 종류의 아이콘（코드, 데이터베이스…）은 학습 화면에서 뜻이 없다 */
.semantic-sigil{display:none}
.ng-dim{opacity:.18}
[data-node-id],[data-edge-from]{transition:opacity .25s}
.st-ca{color:var(--ng-a)}.st-cb{color:var(--ng-b)}.st-cc{color:var(--ng-c)}.st-ct{color:var(--ng-t)}
.ng-math{overflow:visible;pointer-events:none}
.ng-math div{white-space:nowrap;line-height:1.2}.ng-math i{display:inline-block;width:0}.ng-math .katex{font-size:1.08em}
html[data-embed="true"] .diagram-container{overflow-x:auto}
</style>
<script>
(function(){
  var views=__VIEWS__, steps=views.length||1, last=0;
  var math=__MATH__, drawn=[], W=1200;
  var root=document.documentElement;
  function theme(dark,colors){
    root.setAttribute("data-theme",dark?"dark":"light");
    // 해설 종이의 색을 그대로 입는다: 화면이 준 색 → 그 색을 쓰는 archify 변수
    var use={a:["--ng-a"],b:["--ng-b"],c:["--ng-c"],t:["--ng-t"],paper:["--bg","--panel","--mask"],ink:["--text"],
      ink2:["--text-muted","--edge-label","--arrow"],line:["--lane-stroke"]};
    Object.keys(use).forEach(function(k){if(colors&&colors[k])use[k].forEach(function(v){root.style.setProperty(v,colors[k]);});});
    drawn.forEach(function(d){d.div.style.color=getComputedStyle(d.text).fill;});
  }
  // 글자로 푼 수식 자리에 화면이 그려 준 수식을 놓는다. 원래 글자는 숨기기만 해 색과 크기의 기준으로 남긴다.
  function typeset(css,html){
    if(drawn.length)return;
    var style=document.createElement("style"), NS="http://www.w3.org/2000/svg";
    style.textContent=css;document.head.insertBefore(style,document.head.firstChild);
    document.querySelectorAll(".diagram-container svg text").forEach(function(t){
      var got=html[math[t.textContent.trim()]];
      if(!got)return;
      var cs=getComputedStyle(t), size=parseFloat(cs.fontSize), rise=size*3, at={middle:W/2,end:W}[cs.textAnchor]||0;
      var box=document.createElementNS(NS,"foreignObject"), div=document.createElement("div");
      box.setAttribute("class","ng-math");
      [["x",t.getAttribute("x")-at],["y",t.getAttribute("y")-rise],["width",W],["height",rise+size*2]].forEach(function(p){box.setAttribute(p[0],p[1]);});
      div.style.cssText="text-align:"+({middle:"center",end:"right"}[cs.textAnchor]||"left")+";font-size:"+size+"px;font-weight:"+cs.fontWeight+";font-family:"+cs.fontFamily+";color:"+cs.fill;
      div.innerHTML='<i style="height:'+rise+'px"></i><span>'+got+'</span>';
      box.appendChild(div);t.parentNode.insertBefore(box,t.nextSibling);t.style.visibility="hidden";
      drawn.push({text:t,div:div,size:size});
    });
    tighten();
    if(document.fonts)document.fonts.ready.then(tighten);  // 수식 글꼴은 뒤늦게 읽혀 폭이 달라진다
  }
  function tighten(){
    drawn.forEach(function(d){
      var node=d.text.closest("[data-node-id]"), rect=node&&node.querySelector("rect"), scale=d.text.ownerSVGElement.getScreenCTM().a;
      if(!rect)return;
      d.div.style.fontSize=d.size+"px";
      var wide=d.div.lastChild.getBoundingClientRect().width/scale, room=rect.getBBox().width-18;
      if(wide>room)d.div.style.fontSize=d.size*room/wide+"px";
    });
  }
  function step(n){
    if(!views.length)return;
    var on={}, all=!(n>=1&&n<steps);
    if(!all)views.slice(0,n).forEach(function(ids){ids.forEach(function(id){on[id]=1;});});
    document.querySelectorAll(".diagram-container svg [data-node-id]").forEach(function(el){
      el.classList.toggle("ng-dim",!all&&!on[el.getAttribute("data-node-id")]);});
    document.querySelectorAll(".diagram-container svg [data-edge-from]").forEach(function(el){
      el.classList.toggle("ng-dim",!all&&!(on[el.getAttribute("data-edge-from")]&&on[el.getAttribute("data-edge-to")]));});
  }
  // 노드 글자가 화면에서 13px 이상이 되게: 상자에 남는 만큼 키우고（글자가 하나뿐이면 칸 가운데로）, 빈 여백을 잘라 내고, 그래도 넓으면 옆으로 민다.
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
      var b=box.getBBox();
      if(g.querySelectorAll("text").length===1)t.setAttribute("y",b.y+b.height/2+size*0.35);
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
    var msg={type:"nuguna-diagram",steps:steps,height:h}, list=Object.keys(math).map(function(k){return math[k];});
    if(force)msg.fresh=true;
    if(force&&list.length)msg.math=list;
    parent.postMessage(msg,"*");
  }
  window.addEventListener("message",function(e){
    if(e.source!==parent||!e.data)return;
    if(e.data.type==="nuguna-step")step(Number(e.data.n));
    else if(e.data.type==="nuguna-theme")theme(!!e.data.dark,e.data.colors);
    else if(e.data.type==="nuguna-math")typeset(String(e.data.css||""),e.data.html||{});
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


def add_bridge(html: str, ir: dict, math: dict | None = None) -> str:
    """archify 의 embed 모드를 켜고 </body> 앞에 다리 스크립트를 끼운다."""
    html = html.replace("<html ", '<html data-embed="true" ', 1)
    data = [json.dumps(v, ensure_ascii=False).replace("<", "\\u003c") for v in (views_of(ir), math or {})]
    bridge = _BRIDGE.replace("__VIEWS__", data[0]).replace("__MATH__", data[1])
    at = html.rfind("</body>")
    return html + bridge if at < 0 else html[:at] + bridge + html[at:]


def _build(fig: dict, out_dir: Path, cancel: threading.Event | None) -> str:
    node, env = node_command()
    math: dict = {}
    ir = spell(candidate(fig), math)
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
    (Path(out_dir) / name).write_text(add_bridge(html, ir, math), encoding="utf-8")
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


add(Kind(name="archify", guide=guide, normalize=normalize, key=key, render=render, problems=problems))
