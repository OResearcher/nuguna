# 보드 원고 쓰는 법
보드는 글 하나입니다. 줄 단위로 읽고, 칸에 딸린 줄은 들여씁니다. `#` 로 시작하는 줄은 메모입니다.

```board
title 봉우리의 자리가 곧 줄어드는 속도예요
a = 1 in [0.5, 4] step 0.5 { color: orange, label: "빠르기" }
f(t) = e^(-a t)

=== peak 빨리 줄어들수록 봉우리가 왼쪽으로 가요
text
  @{a}를 키우면 남는 양이 더 빨리 줄어요. 지금은 1초 뒤에 {{f(1)}}만 남아요.
ask @{a}를 키우면 봉우리는 어느 쪽으로 갈까요?
  * 왼쪽 => 분모 $s+a$ 가 0이 되는 곳이 $s=-a$ 라서 왼쪽으로 가요.
  오른쪽 => $s=-a$ 의 빼기 부호를 다시 보세요.
---
row 3 2
  plot3d
    z = min(4, 1 / sqrt((x + a)^2 + y^2)) for x in [-5, 1], y in [-3, 3]
    view x [-5, 1] "실수부" y [-3, 3] "허수부" z [0, 4] "높이"
  plot
    y = f(x) for x in [0, 6] { color: blue }
    point (1, f(1)) { color: orange, label: "1초 뒤 {{f(1)}}" }
    view x [0, 6] "시간(초)" y [0, 1] "남은 양"
eq \frac{1}{s+@{a}} \;\leftrightarrow\; e^{-@{a}t} // 봉우리 하나가 줄어드는 모양 하나예요

=== try 직접 맞춰 보기
p = 0.5 in [-0.5, 4] step 0.1 { color: orange }
goal 점선과 똑같이 줄어들도록 동그라미를 옮겨 보세요
  done abs(p - 2.5) < 0.15 | 봉우리가 $s=-2.5$ 에 오니 두 곡선이 겹쳤어요.
  right p = 2.5
  wrong p = 0.5 | 덜 옮기면 천천히 줄어들어요
row
  plot
    point (-p, 0) { color: orange, label: "봉우리" }
    view x [-4.5, 1] y [-2, 2]
  plot
    y = e^(-2.5 x) for x in [0, 4] { color: gray, dashed }
    y = e^(-p x) for x in [0, 4] { color: orange }
    view x [0, 4] y [0, 1.2]
```

## 뼈대
- `title 한 문장` — 첫 줄. 이 문제를 풀고 나면 알게 되는 것.
- `=== id 제목` — 단계 하나. id 는 영어 소문자·숫자·-. 제목은 그 단계에서 알게 되는 것 한 문장.
- `---` — 단계 안의 쉼. 뒤쪽은 배우는 사람이 "이어서"를 누르거나 질문에 답하면 나옵니다. 짐작을 먼저 하게 하려면 `ask` 다음에 둡니다.
- 첫 단계 앞에서 정한 값과 함수는 모든 단계가, 단계 안에서 정한 것은 그 단계만 씁니다. 같은 이름을 두 번 정할 수 없습니다.

## 값과 함수
- `a = 1 in [0, 5] step 0.1 { color: orange, label: "빠르기" }` — 슬라이더. 그 단계의 칸이 쓰는 것만 화면에 나옵니다. 색을 정하면 글·수식·슬라이더에서 같은 색이 됩니다.
- `t = 0 in [0, 6] step 0.05 { play }` — 시계처럼 저절로 흐르는 값.
- `k = 2a + 1` — 계산한 값(슬라이더 없음). `f(t) = e^(-a t)` — 함수. 두 변수도 됩니다: `g(x, y) = x y`.
- 식: `2x`, `a x`, `sin x`, `e^(-a t)`, `|x|`, `sqrt()`, `pi`, `e`. 붙여 쓴 두 글자 이름은 하나의 이름이니 곱은 띄어 씁니다(`a t`).
- 함수: sin cos tan asin acos atan atan2 sinh cosh tanh exp ln log sqrt abs floor ceil round sign min max mod heaviside.
- 묶음: `sum(k^2, k, 1, n)` `prod(k, k, 1, n)` `integral(f(s), s, 0, x)` `diff(f(s), s, x)`. 둘째 칸이 그 안에서만 쓰는 변수입니다.
- 조건 나누기는 `heaviside`, `min`, `max`, `abs` 로 만듭니다. 이름으로 쓸 수 없는 글자: x y z r theta (그래프의 자리), t u v 는 정하면 값이 됩니다.

## 칸
- `text` — 글. 빈 줄로 문단을, `- ` 로 목록을 나눕니다. `**굵게**`, 수식은 `$…$`.
- `eq` — 큰 수식. 여러 줄이면 들여쓴 줄마다 식 하나. ` // ` 뒤에 그 줄에서 무엇을 했는지 쉬운 말로 붙입니다.
- `plot [높이]`, `plot3d [높이]` — 아래 "그래프".
- `ask 질문` — 들여쓴 줄마다 보기 하나, 맞는 것 하나에 `*`. ` => ` 뒤는 골랐을 때 나오는 까닭. 모든 보기에 까닭을 씁니다.
- `goal 할 일` — 값을 움직여 맞추는 연습. `done 조건 | 맞았을 때 말`, `right 이름 = 값`(답), `wrong 이름 = 값 | 까닭`(흔한 틀린 생각). 조건은 `abs(p - 2) < 0.1 and q > 0` 처럼 씁니다. 앱이 확인합니다: 답은 조건에 맞아야 하고, 처음 값과 wrong 은 맞지 않아야 합니다.
- `table` — 한 줄이 한 행, 칸은 `|` 로 나눕니다. 첫 줄은 제목, `* ` 로 시작하면 강조합니다.
- `note` — 옅은 바탕의 짧은 글. 정리나 주의 하나.
- `photo [x0 y0 x1 y1] [| 설명]` — 책의 문제 그림. 숫자(0~1000)를 주면 그 부분만.
- `svg 폭 높이`, `code 높이` — 아래.
- `row [3 2]` — 들여쓴 칸 둘이나 셋을 나란히. 숫자는 너비의 비.

## 글과 수식 속 값
- `{{식}}` 은 지금 값으로 바뀝니다. `{{f(1):2}}` 는 소수 둘째 자리까지. 글, 수식, 이름표, svg 의 글과 좌표 어디서나 됩니다.
- `@{a}` 는 이름 a 를 그 색으로, `@{a|빠르기}` 는 "빠르기"를 a 의 색으로 씁니다. `@{blue|파란 선}` 처럼 색 이름도 됩니다. 수식에서도 됩니다: `e^{-@{a}t}`.

## 그래프
한 줄에 그림 하나. z 를 쓰면 3D(`plot3d`)입니다. 뒤에 `{ color: blue, dashed, label: "글" }` 를 붙입니다. 색: red orange yellow green teal blue purple pink gray. 이름표에는 `$TeX$` 와 `{{식}}` 이 됩니다.
- 곡선: `y = f(x) for x in [0, 6]`, `x = y^2`, `r = 1 + cos(theta)`, `(cos t, sin t) for t in [0, 2pi]`, `x^2 + y^2 = 4`(식 그대로)
- 영역: `y < x^2`, `area f(x) for x in [0, 2]`(축까지), `area f(x) to g(x) for x in [0, 2]`
- 막대: `bars f(x) for x in [0, 4] step 0.5`(넓이 합), `stems f(x) for x in [0, 8] step 1`(띄엄띄엄 있는 값)
- 도형: `point (1, 2)`, `points (0,1) (1,3)`, `segment (0,0) to (1,2)`, `line (0,0) to (1,2)`, `vector (0,0) to (1,2)`, `circle (0,0) radius 2`, `arc (0,0) radius 1 from 0 to pi/3`, `polygon (0,0) (1,0) (0,1)`, `label "글" at (1, 2)`
- 3D: `z = x^2 - y^2 for x in [-2,2], y in [-2,2]`, `(u, v, u v) for u in [0,1], v in [0,1]`, `x^2 + y^2 + z^2 = 1`, `(cos t, sin t, t/4) for t in [0, 4pi]`, 점·선·화살표에 셋째 좌표
- 보는 범위: `view x [0, 6] "시간(초)" y [0, 1] "남은 양"`. 축 이름을 늘 답니다. `equal` 은 가로세로 비율을 같게, `free` 는 칸을 채웁니다. 3D 는 `turn 30 tilt 20` 으로 보는 방향을 바꿉니다.
- `point (p, f(p))` 처럼 슬라이더 값에 걸린 점은 배우는 사람이 손으로 끌 수 있습니다.
- 움직이는 점의 값은 그 점의 `label` 로 답니다(`point (a, f(a)) { label: "{{f(a):2}}" }`). 그러면 점을 따라다닙니다. `label "글" at (…)` 은 자리가 움직이지 않으니 가리키는 것 바로 옆에 둡니다.
- 값 정의는 그래프 안이 아니라 단계에 씁니다. 그래프 안에서 `f(x) = …` 를 쓰면 그 자리에서 정하고 그립니다.

## svg — 비유와 장치 그림
`svg 600 300` 아래에 태그를 씁니다. path line rect circle ellipse polyline polygon text tspan g 만 됩니다. 색은 위 색 이름과 ink(글자색) soft(옅은 글자색) paper(바탕) none. style 과 class 는 쓰지 않습니다. 좌표에 `{{식}}` 을 넣으면 슬라이더를 따라 움직입니다.
이미 그려진 모양: `<arrow x1 y1 x2 y2/>`, `<coil … turns size/>`, `<spring …/>`, `<resistor …/>`, `<capacitor …/>`, `<battery …/>`(모두 두 점 사이에 놓임), `<tex x y>식</tex>`.
글자는 17 크기입니다(한글 한 글자의 폭도 17쯤). 선과 겹치지 않게 자리를 잡습니다.

## code — 위의 것으로 안 될 때
`code 320` 아래에 HTML 과 스크립트를 자유롭게 씁니다. 밖과 이어지지 않은 상자에서 돕니다(그림 파일·글꼴·라이브러리를 불러올 수 없음). `board.onValues(v => …)` 가 값이 바뀔 때마다 불리고, `board.set("a", 2)` 로 값을 바꾸며, `board.theme.blue` 같은 색과 CSS 의 `var(--blue)` `var(--ink)` 를 씁니다. 그래프·svg 로 되는 것은 그쪽으로 합니다.
