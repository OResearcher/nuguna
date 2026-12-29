# 입체와 3D 장면 — 부피·겉넓이·단면·기울어진 면·축을 도는 물체
돌려 보아야 알 수 있는 것(속에 숨은 부분, 앞뒤 관계, 기울기)에만 3D 를 씁니다. 옆에서 본 모습으로 충분하면 `svg` 나 `plot` 이 더 또렷합니다. 겉은 `opacity` 로 비치게 하고, 지금 이야기하는 것 하나만 진하게 칠합니다. `view` 로 범위를 정해 두어야 움직여도 눈금이 그대로입니다.
흔한 착각: 원뿔은 원기둥의 절반이다(3분의 1), 길이가 두 배면 부피도 두 배다(여덟 배), 빗면이 미는 힘은 무게와 같은 방향이다(면에 수직).

## 부어 보면 아는 부피
```board
title 원뿔 세 번이면 원기둥이 가득 차요

=== pour 원뿔에 담아 부으면 3분의 1씩 차올라요
n = 1 in [0, 3] step 0.05 { color: blue, label: "부은 횟수" }
text 두 그릇은 바닥의 둥근 면과 높이가 똑같아요. 원뿔에 가득 담아 @{n}번 부었어요. 원기둥은 {{100 n / 3:0}}% 찼어요.
plot3d 380
  cone (0, 0, 2) to (0, 0, 0) radius 1 { color: orange, opacity: 0.5, label: "원뿔 그릇" }
  cylinder (3, 0, 0) to (3, 0, 2) radius 1 { color: gray, opacity: 0.2, label: "원기둥 그릇" }
  cylinder (3, 0, 0) to (3, 0, 2 n / 3) radius 0.98 { color: blue, opacity: 0.7 }
  view x [-1.2, 4.2] "" y [-1.2, 1.2] "" z [0, 2.4] "높이" turn -70 tilt 18
```

## 기울어진 면 위의 상자
```board
title 빗면은 상자를 면에 수직으로 떠받쳐요

=== slope 가파를수록 아래로 끄는 몫이 커져요
t = 0 in [0, 1] step 0.01 { play, label: "시간(초)" }
A = 30 in [10, 45] step 1 { label: "빗면의 기울기(도)", color: orange }
c = cos(A pi / 180)
b = sin(A pi / 180)
motion t
  s = 0.5 { label: "내려온 거리(m)" }
  s' = 0
  s'' = 9.8 b
  when s > 4 then stop
X = 5 - (5 - s(t)) c + 0.3 b
Z = (5 - s(t)) b + 0.3 c
text 상자는 {{s(t):1}} m 내려왔어요. 초록 화살표는 면이 떠받치는 힘이고 언제나 면에 수직이에요. 빨간 화살표는 무게예요.
plot3d 380
  prism (5 - 5 c, -1, 0) (5, -1, 0) (5 - 5 c, -1, 5 b) by (0, 2, 0) { color: gray, opacity: 0.6 }
  box (X, 0, Z) size (0.9, 0.9, 0.6) rotate A pi / 180 about (0, 1, 0) { color: blue }
  vector (X, 0, Z) to (X, 0, Z - 1.5) { color: red, label: "무게" }
  vector (X, 0, Z) to (X + 1.5 c b, 0, Z + 1.5 c c) { color: green, label: "떠받치는 힘" }
  view x [0, 6] "" y [-1.5, 1.5] "" z [-1, 5] "높이(m)" turn -75 tilt 15
```

## 자주 쓰는 장면
- 축을 돌려 만든 입체: `(x축을 따라 u, 반지름 f(u))` 인 곡면 `(u, f(u) cos(v), f(u) sin(v)) for u in [0, 2], v in [0, a]`. a 를 0에서 2pi 까지 움직이면 만들어지는 모습이 보입니다. 얇은 `cylinder` 여러 개를 나란히 놓으면 적분이 원판의 합이라는 것이 보입니다.
- 단면: 입체를 비치게 하고 자르는 면을 얇은 `box … size (3, 3, 0)` 로 놓습니다.
- 도는 물체: `box … rotate a about (0,0,1)` 의 a 를 시계나 `motion` 의 각도에 겁니다.
- 공과 막대로 된 분자·결정: 원자는 `sphere`, 결합은 가는 `cylinder`.
