# 산수·방정식·함수·지수와 로그 — 저울, 넓이 그림, 몇 배
방정식은 양쪽이 같은 저울입니다(양쪽에서 같은 것을 덜어 낸다). 곱하기와 인수분해는 네모의 넓이를 자르고 붙이는 것입니다. 함수는 넣으면 나오는 기계이고 그래프는 그 짝을 모두 찍은 것입니다. 지수는 "같은 배로 되풀이", 로그는 "몇 번 되풀이했나"를 묻는 것입니다.
흔한 착각: $(a+b)^2=a^2+b^2$, 부등식에 음수를 곱하고 방향을 그대로 둔다, $\log(a+b)=\log a+\log b$.
```board
title 네모를 자르면 식이 보여요
a = 3 in [1, 5] step 0.5 { color: orange }
b = 1.5 in [0.5, 3] step 0.5 { color: blue }

=== square 가운데 두 조각을 잊지 마세요
row 3 2
  plot
    polygon (0, 0) (a, 0) (a, a) (0, a) { color: orange }
    polygon (a, a) (a + b, a) (a + b, a + b) (a, a + b) { color: blue }
    polygon (a, 0) (a + b, 0) (a + b, a) (a, a) { color: green }
    polygon (0, a) (a, a) (a, a + b) (0, a + b) { color: green }
    label "$a^2$" at (a / 2, a / 2)
    label "$ab$" at (a + b / 2, a / 2)
    label "$ab$" at (a / 2, a + b / 2)
    label "$b^2$" at (a + b / 2, a + b / 2)
    view x [-0.5, 8.5] y [-0.5, 8.5] equal
  eq
    (@{a}+@{b})^2 = @{a}^2 + @{green|2ab} + @{b}^2 // 큰 네모는 네 조각의 합
    {{(a + b)^2}} = {{a^2}} + {{2 a b}} + {{b^2}}
```
