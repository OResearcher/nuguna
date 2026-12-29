# 규칙으로 움직이는 것 — 진자·튀는 공·공기 저항·궤도·충전처럼 시간의 식을 모를 때
"지금 이만큼이면 이렇게 변한다"는 규칙만 적으면 앱이 풀어서 시간의 함수로 줍니다. 식을 외워 쓰거나 어림한 식을 진짜처럼 그리지 않아도 됩니다. 규칙의 줄마다 어떤 힘(까닭)에서 나왔는지 그림의 화살표와 짝을 지어 보여 줍니다.
흔한 착각: 진자는 얼마나 크게 흔들어도 걸리는 시간이 같다(작게 흔들 때만), 저항이 있으면 속도가 줄기만 한다(떨어질 때는 어떤 빠르기에서 멈춘다), 도는 것은 바깥으로 당겨진다.

## 어림한 식과 진짜 움직임을 겹쳐 보기
```board
title 크게 흔들면 진자는 더 느리게 오가요

=== swing 많이 기울여 놓을수록 한 번 오가는 데 오래 걸려요
t = 0 in [0, 8] step 0.02 { play, label: "시간(초)" }
A = 120 in [10, 170] step 5 { label: "처음 기울기(도)", color: orange }
motion t
  q = A pi / 180 { color: blue, label: "줄이 기운 각도" }
  q' = 0
  q'' = -9.8 sin(q)
  keep q'^2 / 2 - 9.8 cos(q)
text 줄의 길이는 1 m예요. @{A}를 바꿔 놓고 재생해 보세요. 파란 선이 진짜 움직임이고, 점선은 살짝만 흔들 때 맞는 식이에요.
row 2 3
  svg 260 260
    <line x1="130" y1="130" x2="{{130 + 100 sin(q(t))}}" y2="{{130 + 100 cos(q(t))}}" stroke="ink" stroke-width="2"/>
    <circle cx="130" cy="130" r="4" fill="ink"/>
    <circle cx="{{130 + 100 sin(q(t))}}" cy="{{130 + 100 cos(q(t))}}" r="13" fill="blue"/>
  plot 260
    y = A cos(sqrt(9.8) x) for x in [0, 8] { color: gray, dashed }
    y = 180 q(x) / pi for x in [0, 8] { color: blue }
    point (t, 180 q(t) / pi) { color: blue }
    view x [0, 8] "시간(초)" y [-180, 180] "기울기(도)"
note 처음 기울기를 10도로 줄이면 두 선이 거의 겹쳐요. 그 식은 살짝 흔들 때만 쓸 수 있다는 뜻이에요.
```

## 부딪히고 멈추기
```board
title 튈 때마다 높이가 같은 비율로 줄어요

=== bounce 바닥에 닿을 때마다 빠르기를 조금씩 잃어요
t = 0 in [0, 6] step 0.01 { play, label: "시간(초)" }
k = 0.8 in [0.3, 0.95] step 0.05 { label: "튄 뒤에 남는 빠르기의 비율", color: orange }
motion t
  h = 3 { color: blue, label: "높이(m)" }
  h' = 0 { label: "속도" }
  h'' = -10
  when h < 0 then h' = -k h'
text 바닥에 닿는 순간 빠르기가 @{k}배가 돼요. 다시 오르는 높이는 {{k^2}}배예요. 지금 높이는 {{h(t):2}} m예요.
plot 280
  y = h(x) for x in [0, 6] { color: blue }
  y = 3 k^2 for x in [0, 6] { color: orange, dashed, label: "첫 번째로 튀어 오르는 높이" }
  point (t, h(t)) { color: blue }
  view x [0, 6] "시간(초)" y [0, 3.2] "높이(m)"
```

## 자주 쓰는 규칙
- 공기 저항으로 떨어지기: `v = 0`, `v' = 9.8 - k v^2`. 빠르기가 `sqrt(9.8 / k)` 에 다가갑니다. 그 값을 점선으로 함께 그립니다.
- 전지로 축전기 채우기: `V_c = 0`, `V_c' = (E - V_c) / (R C)`.
- 용수철에 매단 물체와 저항: `s'' = -(k s + b s') / m`.
- 미끄러지다 서기: `s = 0`, `s' = 8`, `s'' = -3`, `when s' < 0 then stop`.
- 태양 둘레를 돌기: `px'' = -G px / (px^2 + py^2)^1.5` 과 `py''` 도 같은 모양. 지나온 길은 `(px(s), py(s)) for s in [0, t]`, 힘은 `vector (px(t), py(t)) to (px(t) + px''(t), py(t) + py''(t))`.
- 줄 하나에 이어진 두 진자처럼 여럿이 얽히면 한 `motion` 안에 함께 적습니다. 서로의 값을 그대로 씁니다.
