# 복소수·페이저·회전 — i 를 곱하면 90도 돈다
복소수는 바닥에 찍은 점이자 화살입니다. 곱하면 길이는 곱해지고 각도는 더해집니다. $i$ 를 두 번 곱하면 반 바퀴라서 $-1$ 입니다. $e^{i\theta}$ 는 길이 1로 도는 화살이고, 그림자(가로·세로)가 cos·sin 입니다.
흔한 착각: i 를 "없는 수"라고만 한다, 각도를 곱한다, 켤레와 음수를 섞는다.
```board
title 곱하기가 돌리기가 돼요
p = 40 in [0, 360] step 5 { color: orange, label: "처음 각도(도)" }
q = 90 in [0, 180] step 5 { color: blue, label: "더 돌릴 각도(도)" }

=== spin 각도는 더해져요
plot
  circle (0, 0) radius 1 { color: gray }
  vector (0, 0) to (1.4 cos(p pi / 180), 1.4 sin(p pi / 180)) { color: orange, label: "처음" }
  vector (0, 0) to (1.4 cos((p + q) pi / 180), 1.4 sin((p + q) pi / 180)) { color: green, label: "곱한 뒤" }
  arc (0, 0) radius 0.6 from p pi / 180 to (p + q) pi / 180 { color: blue }
  view x [-2, 2] "실수부" y [-1.6, 1.6] "허수부" equal
eq e^{i\cdot @{p}} \times e^{i\cdot @{q}} = e^{i(@{p}+@{q})}, \quad {{p}}^\circ + {{q}}^\circ = {{p + q}}^\circ
```
