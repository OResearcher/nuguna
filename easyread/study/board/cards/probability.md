# 확률·통계 — 백 명을 그려 놓고 센다
확률은 나누기 전의 "몇 명 중 몇 명"으로 보입니다. 네모판을 사건으로 칠하고, 조건부 확률은 판을 좁혀 다시 세는 것으로. 분포는 막대를 쌓아 넓이가 1이 되는 그림, 평균은 저울의 받침점, 표준편차는 퍼진 폭입니다.
흔한 착각: $P(A|B)$ 와 $P(B|A)$ 를 바꾼다, 독립과 배반을 섞는다, 정규분포의 높이를 확률로 읽는다(넓이가 확률).
```board
title 확률은 곡선 아래 넓이예요
m = 0 in [-2, 2] step 0.1 { color: orange, label: "평균" }
s = 1 in [0.4, 2] step 0.1 { color: blue, label: "퍼진 폭" }
g(q) = e^(-(q - m)^2 / (2 s^2)) / (s sqrt(2pi))

=== normal 가운데 한 폭 안에 열 중 일곱
plot 300
  area g(x) for x in [m - s, m + s] { color: green, label: "{{100 integral(g(q), q, m - s, m + s):0}}%" }
  y = g(x) for x in [-6, 6] { color: blue }
  segment (m, 0) to (m, g(m)) { color: orange, dashed }
  view x [-6, 6] "값" y [0, 1] "몰린 정도"

=== coin 동전 여러 번
n = 10 in [2, 40] step 1 { color: purple, label: "던진 횟수" }
plot 260
  stems 0.5^n prod((n - k + 1) / k, k, 1, x) for x in [0, 40] step 1 { color: purple }
  view x [0, 40] "앞면이 나온 횟수" y [0, 0.5] "확률"
```
