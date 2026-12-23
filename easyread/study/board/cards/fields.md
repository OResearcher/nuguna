# 전자기·장·열과 유체·여러 변수 함수 — 자리마다 붙은 값과 화살
자리마다 값이 하나면 높이나 색(3D 곡면), 화살이 하나면 바람 지도입니다. 기울기는 가장 가파른 오르막 화살, 발산은 솟는 곳, 회전은 물레방아가 도는 곳. 앙페르·가우스 법칙은 둘레나 겉면을 따라 더하는 그림으로 시작합니다. 화살 여러 개는 svg 나 code 로 그립니다.
흔한 착각: 전기장과 전위를 섞는다, 거리가 2배면 힘이 반(제곱이라 4분의 1).
```board
title 가장 가파른 쪽으로 화살이 서요
p = 1 in [-1.8, 1.8] step 0.1 { color: orange, label: "가로 자리" }
q = 0.6 in [-1.8, 1.8] step 0.1 { color: blue, label: "세로 자리" }
f(x, y) = 2 e^(-(x^2 + y^2) / 2)

=== hill 언덕 위의 한 점
row 3 2
  plot3d
    z = f(x, y) for x in [-2, 2], y in [-2, 2] { color: green }
    point (p, q, f(p, q)) { color: orange }
    vector (p, q, f(p, q)) to (p - 0.6p f(p, q), q - 0.6q f(p, q), f(p, q)) { color: red, label: "오르막" }
    view x [-2, 2] y [-2, 2] z [0, 2.5] "높이"
  plot
    circle (0, 0) radius 0.5 { color: gray }
    circle (0, 0) radius 1 { color: gray }
    circle (0, 0) radius 1.5 { color: gray }
    vector (p, q) to (p - 0.6p f(p, q), q - 0.6q f(p, q)) { color: red }
    point (p, q) { color: orange, label: "끌어 보세요" }
    view x [-2, 2] y [-2, 2] equal
```
