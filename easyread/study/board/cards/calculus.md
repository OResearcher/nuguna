# 미분·적분·극한 — 아주 가까이 당겨 본 기울기, 아주 잘게 나눈 넓이
미분은 "지금 이 순간 얼마나 빨리 변하나"입니다. 두 점을 이은 선의 기울기에서 간격 h 를 줄여 갑니다. 적분은 "조금씩 모은 것"입니다. 막대의 넓이를 더하고 폭을 줄여 갑니다. 둘이 서로를 되돌린다는 것은 넓이 함수의 기울기가 원래 높이라는 그림으로 보입니다.
흔한 착각: 높이와 기울기를 섞는다, 곱의 미분을 미분의 곱으로 한다, 축 아래 넓이를 더한다.
```board
title 간격을 줄이면 순간의 기울기가 보여요
f(t) = t^2 / 4 + 1

=== slope 두 점을 점점 가까이
p = 2 in [0.5, 4] step 0.1 { color: orange, label: "보는 자리" }
h = 1.5 in [0.05, 2] step 0.05 { color: blue, label: "간격" }
plot
  y = f(x) for x in [0, 6] { color: gray }
  y = f(p) + (f(p + h) - f(p)) / h (x - p) for x in [0, 6] { color: blue }
  y = f(p) + diff(f(s), s, p) (x - p) for x in [0, 6] { color: orange, dashed }
  point (p, f(p)) { color: orange }
  point (p + h, f(p + h)) { color: blue }
  view x [0, 6] "자리" y [0, 9] "높이"
eq \frac{f(@{p}+@{h})-f(@{p})}{@{h}} = {{(f(p + h) - f(p)) / h}} \;\to\; {{diff(f(s), s, p)}}

=== sum 막대를 잘게 나누면 넓이
w = 1 in [0.1, 1] step 0.1 { color: green, label: "막대 폭" }
plot
  bars f(x) for x in [0, 4] step w { color: green }
  y = f(x) for x in [0, 4] { color: gray }
  view x [0, 4] "자리" y [0, 5] "높이"
text
  막대를 다 더하면 {{sum(w f((k - 0.5) w), k, 1, round(4 / w)):3}}, 정확한 넓이는 {{integral(f(s), s, 0, 4):3}}이에요.
```
