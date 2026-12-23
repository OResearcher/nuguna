# 라플라스 변환·전달함수·극점 — 봉우리의 자리로 시간의 모양을 읽는다
핵심 그림: s 의 자리마다 $|F(s)|$ 를 높이로 세우면 분모가 0이 되는 곳에 봉우리(극점)가 솟습니다. 봉우리가 왼쪽일수록 빨리 줄고, 0에 있으면 그대로, 오른쪽이면 커지고, 위아래로 떨어져 있으면 흔들립니다.
순서의 예: 줄어드는 것 하나를 숫자로 겪기(남는 양이 매초 같은 비율) → $e^{-at}$ 라는 짧은 적기 → "재는 자" $e^{-st}$ 를 곱해 넓이를 모으면 수 하나(변환) → s 를 바꿔 가며 모은 값이 $1/(s+a)$ → 봉우리 → 문제의 식을 봉우리마다 나누기(부분분수: 봉우리 하나를 손으로 가리고 그 자리를 넣는 까닭도) → 시간으로 되돌려 더하기 → t=0 과 먼 미래에서 확인.
```board
title 변환은 곱해서 모은 넓이예요
a = 1 in [0.5, 3] step 0.1 { color: orange, label: "줄어드는 빠르기" }
s = 1 in [0.2, 4] step 0.1 { color: blue, label: "재는 자" }

=== area 곱한 곡선 아래 넓이가 변환이에요
plot 280
  area e^(-(a + s) x) for x in [0, 6] { color: green, label: "넓이 {{1 / (s + a)}}" }
  y = e^(-a x) for x in [0, 6] { color: orange, label: "신호" }
  y = e^(-s x) for x in [0, 6] { color: blue, dashed, label: "자" }
  view x [0, 6] "시간" y [0, 1] "크기"
eq \int_0^\infty e^{-@{a}t}\, e^{-@{s}t}\,dt = \frac{1}{@{s}+@{a}} = {{1 / (s + a)}}

=== poles 봉우리 두 개를 더하면
row
  plot3d
    z = min(3, 3 / sqrt(((x + 1)^2 + y^2) ((x + 4)^2 + y^2))) for x in [-6, 1], y in [-3, 3]
    view x [-6, 1] "실수부" y [-3, 3] "허수부" z [0, 3] "높이" turn 60 tilt 30
  plot
    y = e^(-x) for x in [0, 5] { color: orange, dashed }
    y = -e^(-4 x) for x in [0, 5] { color: blue, dashed }
    y = e^(-x) - e^(-4 x) for x in [0, 5] { color: green, label: "더한 것" }
    view x [0, 5] "시간" y [-1, 1] "크기"
```
