# 삼각함수·파동·푸리에 — 도는 점의 높이, 겹쳐서 만드는 모양
사인은 도는 바퀴에 붙은 점의 높이입니다. 바퀴와 물결을 나란히 놓고 같은 각도(같은 색)로 움직이면 진폭=반지름, 주파수=도는 빠르기, 위상=처음 자리가 한눈에 보입니다. 푸리에는 크기와 빠르기가 다른 바퀴를 이어 붙이는 것, 어떤 바퀴가 얼마나 들었나 재는 것은 곱해서 평균 내는 것입니다.
흔한 착각: 각도를 도와 라디안으로 섞는다, 위상이 앞서는 것과 뒤지는 것을 바꾼다.
```board
title 도는 점의 높이가 물결이에요

=== turn 바퀴 하나가 물결 하나
t = 1 in [0, 6.28] step 0.02 { color: orange, play, label: "돈 각도" }
row 2 3
  plot 260
    circle (0, 0) radius 1 { color: gray }
    vector (0, 0) to (cos t, sin t) { color: orange }
    segment (cos t, sin t) to (1.5, sin t) { color: blue, dashed }
    arc (0, 0) radius 0.3 from 0 to t { color: orange }
    view x [-1.5, 1.5] y [-1.5, 1.5] equal
  plot 260
    y = sin(x) for x in [0, t] { color: blue }
    point (t, sin t) { color: blue }
    view x [0, 2pi] "돈 각도" y [-1.5, 1.5] "높이"

=== square 물결을 겹치면 네모가 돼요
n = 1 in [1, 15] step 1 { color: green, label: "겹친 물결 수" }
plot 280
  y = sign(sin(x)) for x in [0, 4pi] { color: gray, dashed }
  y = sum(4 / (pi (2k - 1)) sin((2k - 1) x), k, 1, n) for x in [0, 4pi] { color: green }
  view x [0, 4pi] y [-1.5, 1.5]
```
