# 전기 회로·과도현상·교류 — 물의 흐름과 부분마다 짝을 맞춘다
짝: 전압=물 높이의 차이, 전류=흐르는 양, 저항=좁은 관, 커패시터=물통(차오르는 데 시간), 코일=무거운 물레방아(갑자기 돌거나 멈추지 못함). 짝이 안 맞는 데(전선 안에 전자가 이미 가득함)는 말합니다. 회로도 옆에 그 부분의 전압·전류 그래프를 같은 색으로 놓고, 시계(play)로 함께 흐르게 합니다. 교류는 waves 카드의 바퀴(페이저)로.
흔한 착각: 전류가 저항을 지나며 닳는다, 시정수에서 곱과 나누기를 바꾼다($RC$ 는 곱, $L/R$ 은 나누기), mH·μF 를 그대로 넣는다.
```board
title 커패시터는 물통처럼 차올라요
R = 2 in [0.5, 5] step 0.5 { color: orange, label: "저항(kΩ)" }
C = 1 in [0.5, 3] step 0.5 { color: blue, label: "커패시터(mF)" }
tau = R C
v(q) = 1 - e^(-q / tau)

=== fill 처음엔 빨리, 갈수록 천천히
t = 0 in [0, 12] step 0.05 { color: purple, play, label: "시간(초)" }
row 2 3
  svg 380 280
    <battery x1="60" y1="230" x2="60" y2="60"/>
    <resistor x1="60" y1="60" x2="300" y2="60" stroke="orange"/>
    <capacitor x1="300" y1="60" x2="300" y2="230" stroke="blue"/>
    <line x1="60" y1="230" x2="300" y2="230" stroke="ink"/>
    <rect x="330" y="{{230 - 170 v(t)}}" width="26" height="{{170 v(t)}}" fill="blue" fill-opacity="0.45"/>
    <rect x="330" y="60" width="26" height="170" stroke="soft" fill="none"/>
    <arrow x1="120" y1="95" x2="{{122 + 120 (1 - v(t))}}" y2="95" stroke="red"/>
    <text x="120" y="122">흐르는 전류</text>
  plot 280
    y = v(x) for x in [0, 12] { color: blue }
    point (t, v(t)) { color: purple, label: "{{100 v(t):0}}% 찼어요" }
    segment (tau, 0) to (tau, v(tau)) { color: gray, dashed, label: "시정수 {{tau}}초" }
    view x [0, 12] "시간(초)" y [0, 1] "찬 정도"
```
