# 벡터·행렬·선형대수 — 행렬은 바닥의 모눈을 옮기는 기계
행렬의 첫째 열은 (1,0) 이 가는 곳, 둘째 열은 (0,1) 이 가는 곳입니다. 그 둘로 모눈 한 칸이 어떤 평행사변형이 되는지 보이면 곱·행렬식(넓이가 몇 배)·역행렬(되돌리기)·고유벡터(방향이 안 바뀌는 화살)가 한 그림에서 나옵니다. 내적은 그림자의 길이, 외적은 평행사변형의 넓이와 수직 방향(3D)으로.
흔한 착각: 곱의 순서를 바꾼다, 행렬식을 길이로 안다.
```board
title 행렬은 모눈을 옮겨요
a = 2 in [-2, 3] step 0.5 { color: orange }
b = 1 in [-2, 3] step 0.5 { color: blue }
c = 0 in [-2, 3] step 0.5 { color: orange }
d = 1.5 in [-2, 3] step 0.5 { color: blue }

=== map 두 화살이 가는 곳이 전부예요
row 3 2
  plot
    polygon (0, 0) (1, 0) (1, 1) (0, 1) { color: gray }
    polygon (0, 0) (a, c) (a + b, c + d) (b, d) { color: green }
    vector (0, 0) to (a, c) { color: orange }
    vector (0, 0) to (b, d) { color: blue }
    view x [-3, 5] y [-3, 4] equal
  eq
    \begin{pmatrix} @{a} & @{b} \\ @{c} & @{d} \end{pmatrix} = \begin{pmatrix} {{a}} & {{b}} \\ {{c}} & {{d}} \end{pmatrix}
    ad-bc = {{a d - b c}} // 모눈 한 칸의 넓이가 이만큼 배가 돼요

=== cross 외적은 두 화살에 모두 수직이에요
plot3d
  vector (0, 0, 0) to (2, 0, 0) { color: orange, label: "A" }
  vector (0, 0, 0) to (1, 2, 0) { color: blue, label: "B" }
  vector (0, 0, 0) to (0, 0, 4) { color: green, label: "A×B" }
  (2u + v, 2v, 0) for u in [0, 1], v in [0, 1] { color: green }
  view x [-1, 4] y [-1, 4] z [0, 4]
```
