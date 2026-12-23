# 신호·필터·제어·보드선도 — 넣은 물결이 얼마나 작아지고 늦어지나
필터는 물결마다 통과시키는 정도가 다른 문입니다. 같은 필터에 느린 물결과 빠른 물결을 넣어 나온 물결을 겹쳐 보이고, 그 크기를 점으로 찍어 모으면 주파수 응답이 됩니다. 되먹임 제어는 "바라는 값 − 지금 값"을 보고 미는 것이고, 너무 세게 밀면 넘치고 흔들립니다.
흔한 착각: dB 를 그냥 배로 읽는다($20\log_{10}$), 위상 지연을 앞섬으로 읽는다.
```board
title 빠른 물결일수록 작아져서 나와요
w = 1 in [0.1, 10] step 0.1 { color: orange, label: "물결 빠르기" }
g(q) = 1 / sqrt(1 + q^2)

=== lowpass 들어간 물결과 나온 물결
row
  plot
    y = sin(w x) for x in [0, 12] { color: gray, dashed }
    y = g(w) sin(w x - atan(w)) for x in [0, 12] { color: orange }
    view x [0, 12] "시간" y [-1.2, 1.2] "크기"
  plot
    y = g(x) for x in [0, 10] { color: blue }
    point (w, g(w)) { color: orange, label: "{{g(w)}}배" }
    view x [0, 10] "물결 빠르기" y [0, 1.1] "나온 크기"

=== step 세게 밀수록 빨리 가지만 흔들려요
k = 2 in [0.3, 20] step 0.1 { color: red, label: "미는 세기" }
d = sqrt(max(0.0001, k - 0.25))
plot 280
  y = 1 - e^(-0.5 x) (cos(d x) + 0.5 / d sin(d x)) for x in [0, 12] { color: red }
  y = 1 for x in [0, 12] { color: gray, dashed, label: "바라는 값" }
  view x [0, 12] "시간" y [0, 2] "지금 값"
```
