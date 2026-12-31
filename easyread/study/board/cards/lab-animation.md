# 대화형 실험 7 — 시간 제어와 2D Canvas 애니메이션: 계산을 움직이게 하고 고치기
공기 저항을 바꾸거나 홀수배 물결을 더하는 것처럼 **시간에 따라 변하는 계산**을 2D 캔버스로 보여 주는 실험은 내장 예제 `projectile-motion`과 `fourier-series`에서 시작합니다. 내장 예제는 읽기 전용 본보기이므로 `workspace` 검색에서 식별자를 찾은 뒤, 결과의 `ref`(`template:projectile-motion` 또는 `template:fourier-series`)로 `fork`해 새 초안을 만들고 고칠 파일만 `write`로 바꿉니다. 파일을 통째로 옮겨 적지 말고, `publish`로 새 결과를 만듭니다. 그림이 몇십 개뿐이거나 `motion`·그래프·`{ play }` 시계로 충분하면 보드와 카드 lab·mechanics·waves를 먼저 씁니다(카드 lab).

## 내장 예제 두 가지
- `projectile-motion`: 발사각·처음 속력·중력 가속도를 바꾸며 공의 포물선 궤적, 최고점, 도착 거리와 지금 순간의 거리·높이·빠르기를 봅니다. 출발점과 도착점 높이가 같고 공기 저항이 없으면 45°에서 가장 멀리 갑니다.
- `fourier-series`: 홀수 항 개수를 바꾸며 사각파의 푸리에 부분합 $S_N(\theta)$를 봅니다. 넓은 화면에서는 홀수배로 도는 원을 이어 붙인 높이도 함께 보여 주고, 좁은 화면에서는 물결 그래프만 꽉 차게 보여 줍니다.

두 예제는 여섯 파일로 나뉩니다. `index.html`(본문 조각), `style.css`, `canvas-kit.js`(그리기 공통 도구), `model.js`(순수 계산), `time-controls.js`(시간 공통 도구), `main.js`(상태와 화면). 모두 일반 스크립트(classic script)라 `import`·`export`를 쓰지 않고, 도우미 파일은 두 예제에 같은 내용으로 들어 있습니다. 새 실험을 만들 때 필요한 도구만 골라 복사하고 쓰지 않는 조작은 덜어 냅니다.

## 파일을 나누는 약속
- `model.js`에는 화면·DOM·색을 모르는 계산만 둡니다. `projectile-motion`은 `ProjectileModel.summary({angle, velocity, gravity})`와 `stateAt(time, params)`, `fourier-series`는 `FourierModel.terms(count)`, `partial(theta, count)`, `target(theta)`, `difference(theta, count)`, `radiusSum(count)`, `chain(theta, count)`, `curve(count, samples)`를 씁니다. `main.js`는 계산 결과를 다시 계산하지 않고 읽어서 그립니다.
- `canvas-kit.js`의 전역 `CanvasKit`은 색·크기·도형·글자만 맡습니다. `palette(["--이름"])`, `mount(canvas, draw)`, `axisScale(extent, divisions)`, `frame(rect, domain)`, `line(pen, points, style)`, `arrow(pen, from, to, style)`, `circle`, `dot`, `label`, `font(size, weight)`, `fixed(value, digits, plus)`, `decimals(step)`이 있습니다. 값·축·화살 길이는 `model.js`와 `main.js`의 상태에서만 나옵니다.
- `time-controls.js`의 전역 `TimeControls`는 시간 상태와 기본 조작을 맡습니다. `TimeControls.createClock({duration, initialTime, speed, step, maxDelta, loop, reducedMotion})`이 돌려주는 시계는 `advance(seconds)`, `play`, `pause`, `toggle`, `seek(value)`, `step(direction)`, `reset`, `setSpeed(value)`, `setDuration(value)`, `setReducedMotion(value)`, `snapshot()`, `subscribe(fn)`을 가집니다. `TimeControls.bind(clock, refs, options)`는 `index.html`의 기본 버튼·슬라이더(`play`, `playText`, `back`, `forward`, `reset`, `scrub`, `time`, `speed`, `status`)에 연결하고 `formatTime`, `formatScrub`, `statusText`, `beforeReset`, `scrubStep`을 받습니다. 버튼을 JS로 새로 만들지 말고 HTML에 `id`를 둔 기본 요소를 씁니다.
- `main.js`는 상태 하나와 `draw()` 하나를 둡니다. 모든 조작은 상태를 바꾸고 `draw()`로 이어지며, 화면 글자를 읽어 계산하지 않습니다. 파일 끝에서 `draw()`를 바로 불러 대표 화면을 남깁니다. 첫 그림을 `requestAnimationFrame` 뒤로 미루지 않습니다.
- 파일은 최대 12개, 모두 합쳐 65536 UTF-8바이트입니다. CSS는 이름순, 보조 JS는 이름순, `main.js`는 마지막에 읽습니다. `canvas-kit.js`, `model.js`, `time-controls.js`, `main.js`처럼 맨 바깥 이름을 겹치지 않게 두고, `main.js`는 `(() => { … })()` 안에 둡니다. 바깥 주소·`fetch`·웹 글꼴·`<script>`·`<link>`·인라인 이벤트·`eval`·`Math.random`·`Date.now`·`new Date`는 쓰지 않습니다.

## 시간 제어 계약
- **처음은 멈춤.** 대표 화면은 배울 것이 보이는 처음 값(예제는 각각 1.00초, 1.20초)에서 시작하되 재생은 사용자가 누를 때만 시작합니다. `reset`은 조건·초기 시간·속도 1×·멈춤을 함께 되돌립니다. 예제는 `beforeReset`으로 조건 슬라이더를 기본값으로 되돌립니다.
- **재생·일시 정지.** `#play`는 기본 `button`이고 `aria-pressed`, 보이는 글자(`재생`/`일시 정지`/`다시 재생`)와 `aria-label`을 함께 바꿉니다. 끝에 닿은 뒤 다시 누르면 처음부터 재생합니다.
- **한 칸 이동.** `#back`·`#forward`는 한 번에 `step`(예제는 0.1초)만 움직이고 재생을 멈춥니다. `loop`이면 끝을 넘어가면 처음으로 이어집니다.
- **스크럽.** `#time`은 `input type="range"`이고 `min`·`max`·`step`을 둡니다. `scrub.max`는 시간 범위가 바뀔 때 `formatScrub`과 함께 갱신합니다. 보이는 `<output>`에는 실제 시간과 단위를 적고, `aria-valuetext`에는 `1.20초 / 4.00초 · 108°`처럼 뜻을 적습니다. 끄는 동안에는 재생을 멈춰 같은 순간을 관찰하게 합니다.
- **속도.** `#speed`는 `0.25×, 0.5×, 1×, 2×`를 고르는 `select`입니다. 프레임 수가 아니라 실제 경과 시간(초)에 배속을 곱하며, 한 프레임에 `maxDelta`(0.1초) 넘게 건너뛰지 않습니다. 창이 가려지면 재생을 멈춥니다.
- **동작 줄이기.** `prefersReducedMotion()`으로 시작 상태를 읽고 `matchMedia("(prefers-reduced-motion: reduce)")` 변화를 듣습니다. 설정이 켜지면 재생을 멈추고, 꺼져 있어도 자동 재생하지 않습니다. 사용자가 직접 재생을 누르는 것은 허용하며, CSS의 장식 애니메이션·전환도 `@media (prefers-reduced-motion: reduce)`에서 끕니다. 소리나 음악은 넣지 않습니다.
- **상태 낭독.** `#status`는 `role="status"`인 시각적 숨김 글자로 재생·멈춤·도착·초기화만 알립니다. 매 프레임 바뀌는 시간을 `aria-live`로 낭독하게 두지 않습니다.

## 그림과 수치
- **캔버스 밖의 수치.** 그림 속 글자는 확대하거나 소리로 읽기 어렵습니다. 핵심 수치(시간, 거리, 높이, 빠르기, 각도, 부분합, 목표값, 차이)는 꼭 HTML의 `<output>`에 단위와 함께 적습니다. 캔버스에는 `role="img"`, `aria-label`, `aria-describedby`를 두고, 가정과 가리키는 값을 설명 글에 잇습니다.
- **색 의미.** `style.css`의 `:root` 변수와 `@media (prefers-color-scheme: dark)` 값만 쓰고, 그림은 그릴 때마다 `CanvasKit.palette`로 읽습니다. 색만으로 구별하지 말고 범례의 선 모양(실선·점선·점·화살)·이름과 수치를 함께 둡니다. 다크 모드용 앱 자체 토글은 만들지 않습니다.
- **크기와 선명도.** `CanvasKit.mount`가 CSS 크기를 재고 `devicePixelRatio`를 최대 2배까지만 곱하며, `ResizeObserver`·창 크기·색 설정이 바뀌면 다시 그립니다. 캔버스 높이는 `clamp()`로 0이 되지 않게 하고, 2D 문맥을 만들 수 없으면 캔버스를 숨기고 `#noview` 안내를 보이며 수치와 조작은 그대로 동작하게 합니다. `try`로 오류를 숨겨 통과시키지 않습니다.
- **눈금과 겹침.** `CanvasKit.axisScale`로 1·2·2.5·5·10배의 깔끔한 눈금을 잡고, 슬라이더 양 끝에서도 곡선·점·화살표가 그림 밖으로 나가지 않게 합니다. 화살표만 `clip`으로 자르고, 값과 단위를 축 이름에 적습니다. 범례·축 이름·점 이름이 서로 겹치지 않는지 처음·가운데·끝 값에서 확인합니다.
- **글자와 조작 크기.** 한국어는 시스템 글꼴 더미(`system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`)를 쓰고 본문 15px, 라벨·주석 13px 이상, 수치는 `font-variant-numeric: tabular-nums`, 제목은 21~25px의 굵은 한 단계로 정리합니다. 버튼은 40px 높이, 아이콘만 있는 버튼은 `aria-label`·`title`을 두고, `:focus-visible` 3px 테두리를 지우지 않습니다. 좁은 창에서 가로 스크롤이 생기지 않게 `minmax(0,1fr)`·`min-width:0`·줄바꿈을 확인합니다.
- **분리와 재현.** 처음 그림은 무작위나 현재 시각에 기대지 않습니다. 한 상태에서 한 번에 전체를 그리므로 프레임이 빠지거나 기기가 달라도 같은 시간은 같은 그림을 냅니다.

## 맞는지 확인하기
- **수치의 출처.** 정답은 실험 코드 밖에서 먼저 구합니다. 간단하면 `calc`, 여러 조건이면 `program`(Python)이나 테스트를 씁니다. 예제 코드의 출력을 그대로 정답으로 옮겨 적지 않습니다.
- **`projectile-motion`.** 독립 검산식은 비행 시간 $T=2v\sin\theta/g$, 최고 높이 $H=v^2\sin^2\theta/(2g)$, 도착 거리 $R=v^2\sin(2\theta)/g$, 지금 위치 $(v\cos\theta\,t,\; v\sin\theta\,t-\frac12 g t^2)$입니다. 확인할 것: $t=0$과 $t=T$에서 높이 0, $t=T/2$에서 $H$, 가로 빠르기에 $x/t$가 같음, 45°에서 $R=v^2/g$로 가장 큼, 속력 $=\sqrt{v_x^2+v_y^2}$. 가정(공기 저항 없음, 출발·도착 높이 같음)을 화면 설명에 적습니다.
- **`fourier-series`.** 사각파는 $(0,\pi)$에서 $+1$, $(\pi,2\pi)$에서 $-1$, 점프점 $0,\pi,2\pi$에서 0입니다. 부분합은 $S_N(\theta)=\sum_{k=1}^{N}\frac{4}{\pi(2k-1)}\sin((2k-1)\theta)$이고 원사슬 끝의 $y$좌표와 같습니다. 확인할 것: 각 계수를 수치 적분 $\frac1\pi\int_0^{2\pi} f(x)\sin((2k-1)x)\,dx$로 따로 구한 값과 비교, $S_N(\pi/2)=1$에 수렴하는 진동, $S_N(2\pi-\theta)=-S_N(\theta)$ 대칭, 양 끝에서 0, 봉우리 근처에서 1을 살짝 넘는 잔물결. 항이 늘수록 잔물결이 없어지지는 않는다는 한계를 글에 남깁니다.
- **실패를 먼저 본다.** 오류·경고·빈 캔버스·겹친 글자가 있으면 원인을 고칩니다. 같은 오류가 두 번 고쳐도 남으면 장면을 줄이거나 보드로 바꿉니다(카드 lab·lab-fix).

## 미리보기와 `actions`
`preview`는 열 때마다 처음 상태에서 시작합니다. `actions`는 최대 6개이고 `index.html`에 있는 `id`를 써야 합니다. `input`은 슬라이더의 `min`·`max`·`step`이나 `select`의 선택지 값이어야 하고, 버튼은 `click`을 씁니다. 재생 시작은 화면이 찍히는 순간이 프레임에 따라 달라지므로, 프레임 독립성은 테스트나 직접 열어 확인하고 `actions`는 멈춘 상태의 값·스크럽·초기화로 확인합니다.
- `projectile-motion`의 검증 순서 예: `angle` 60 → `velocity` 24 → `time` 1.4 → `reset` → `angle` 30 → `velocity` 18. 마지막 화면은 기본 조건과 달라진 30°·18 m/s를 보여 줍니다.
- `fourier-series`의 검증 순서 예: `terms` 6 → `time` 1.5 → `speed` 0.5 → `reset` → `terms` 5. 마지막 화면은 처음 시간·기본 속도에서 홀수항 5개를 보여 줍니다.
- 파일이나 `libraries`를 바꿨거나 확인이 실패하면 `actions` 없이 기본 화면을 다시 `preview`한 뒤 `publish`합니다. 새 결과는 새 ID를 갖고 옛 결과는 남습니다. 단계 글에는 무엇을 바꿔 보는지, 대표 수치와 가정을 한두 문장으로 함께 적습니다.

## 재사용할 제작 방법
움직임이나 영상에 두루 통하는 법(시계 하나로 그림과 수치 맞추기, 장면을 나누는 순서, 멈춘 화면으로 확인하기)을 새로 찾았으면 `lab` 카드에서 설명한 `technique` 필드에 남길 수 있습니다. 이 문제의 주제, 식, 수치는 빼고 적습니다.

## 새 실험으로 고치기
1. 먼저 보드로 충분한지 가립니다. 시간에 따라 변하는 계산이 정말 필요할 때만 Canvas 실험을 만듭니다.
2. `workspace` 검색에서 내장 예제를 찾아 `ref`(`template:projectile-motion` 또는 `template:fourier-series`)로 `fork`합니다. 원본 예제는 고치지 않고, 새 초안에서 바꿀 파일만 `write`합니다.
3. `fork`는 실행하지 않으므로 파일을 고친 뒤 `preview`로 처음 화면을 봅니다. `model.js`를 먼저 고치고 독립 계산으로 대표 조건·가운데·양 끝·뒤집히는 경우를 확인합니다. `main.js`의 HTML 출력과 캔버스 눈금·범례·설명도 새 단위와 가정에 맞춥니다.
4. 시간 범위가 조건에 따라 달라지면 `clock.setDuration(...)`으로 맞추고 `beforeReset`에서 기본 조건과 시간을 되돌립니다. 주기 운동이면 `loop: true`와 지나간 주기를 쌓는 계산으로 바꿉니다.
5. 좁은 창, 다크 모드, `prefers-reduced-motion: reduce`, 키보드 Tab·화살표·Space/Enter, 빠른 속도 2×에서 장면·출력·포커스가 모두 맞는지 봅니다. 확인한 것만 확인했다고 적고, 하지 못한 것은 남깁니다.
