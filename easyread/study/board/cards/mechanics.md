# 힘·운동·진동·에너지 — 물체 그림의 화살표와 그래프를 같은 시계로
물체에 붙은 화살표(힘, 속도)의 길이가 시간에 따라 바뀌는 그림을 그래프와 나란히 놓습니다. 힘은 속도를 "바꾸는" 것이라는 점을 가장 먼저 보입니다. 에너지는 높이의 막대와 빠르기의 막대가 서로 옮겨 가고 합은 그대로인 그림으로.
흔한 착각: 움직이면 힘이 있다, 무거우면 빨리 떨어진다, 맨 위에서 가속도가 0이다, 원운동에 바깥 힘이 있다.
```board
title 가장 높은 곳에서도 힘은 아래로 당겨요

=== throw 위로 던진 공
t = 0 in [0, 2] step 0.02 { color: purple, play, label: "시간(초)" }
h(q) = 10q - 5q^2
row 1 2
  svg 240 320
    <line x1="20" y1="300" x2="220" y2="300" stroke="soft" stroke-width="4"/>
    <circle cx="120" cy="{{285 - 48 h(t)}}" r="13" fill="blue"/>
    <arrow x1="120" y1="{{285 - 48 h(t)}}" x2="120" y2="{{285 - 48 h(t) - 5 (10 - 10 t) - 0.01}}" stroke="green"/>
    <arrow x1="150" y1="{{285 - 48 h(t)}}" x2="150" y2="{{325 - 48 h(t)}}" stroke="red"/>
    <text x="165" y="{{312 - 48 h(t)}}">당기는 힘</text>
  plot 320
    y = h(x) for x in [0, 2] { color: blue, label: "높이" }
    y = 10 - 10x for x in [0, 2] { color: green, label: "속도" }
    point (t, h(t)) { color: blue }
    point (t, 10 - 10t) { color: green }
    view x [0, 2] "시간(초)" y [-10, 10]
```
