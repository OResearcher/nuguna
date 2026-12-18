# 그리기 도구（핵심）

장면 코드의 틀. 화면의 글은 이름표와 식뿐이고, 설명은 모두 자막（say）에 쓴다. 위쪽 제목은 두지 않는다.

```python
# tags: rotor, formula
# 묻는 것: 왜 …인가
from manim import *
from nuguna_manim import *

class Lesson(Film):          # 입체가 필요하면 Film3D
    def construct(self):
        self.beat("장 이름", "이 장의 첫 자막.")   # 새 장
        self.say("같은 장에서 자막만 바꾼다.")
```

색은 뜻으로 쓴다: `A`·`B`·`C` 첫째·둘째·셋째 값, `G` 구하는 것, `GOLD` 지금 볼 곳, `INK` 글자, `MUTED` 덜 중요한 것, `GRID` 보조선, `PANEL` 면, `BG` 바탕. 같은 값은 끝까지 같은 색.

## 식과 이름표
- `Formula(*조각, color, colors={조각: 색}, scale)` 식을 조각으로 나눠 한 줄에 놓는다. 조각은 LaTeX 수식 문법. `f["I_L"]` 이나 `f[0]` 으로 꺼낸다.
  `f = Formula("I_L", "=", r"\sqrt{3}", r"\times", "I_P", colors={"I_L": G, "I_P": A}, scale=1.5).move_to([3.5, 0.5, 0])`
- `Morph(식1, 식2)` 같은 조각은 새 자리로 옮겨 가고 나머지만 바뀐다. 식은 늘 이렇게 한 걸음씩 바꾼다.
  `self.play(Morph(f1, f2))`
- `Morph({조각: 이름표}, 식)` 그림의 이름표가 날아가서 식의 조각이 된다. 앞 식도 있으면 `Morph(f1, f2, fly={"3.33": tag})`. 같은 조각이 둘이면 번호로 적는다.
  `self.play(Morph({0: tag_a, 2: tag_b}, Formula("3", "+", "3", "=", "6")))`
- `Tag(대상, "이름표", side=UP, color, font_size)` 대상을 따라다니는 이름표. 12자 이하. 선에는 가운데 옆에 붙는다. 글 자리에 함수를 주면 값이 바뀐다.
  `tag = Tag(line, lambda: f"{x.get_value():.2f} A", LEFT)`
- `T("글자", font_size=32, color=INK)` 보통 글자.

## 다가가서 보기
- `self.zoom(물체나 점, width=5)` 카메라가 다가간다. `self.zoom()` 처음 화면으로. 작은 조각을 볼 때 크게 다시 그리지 않는다（Film 에서만）.

## 도는 화살표（교류·위상）
- `Rotor(중심, 반지름, arms=[(각도, 색, 이름), …])` 화살표들이 `rotor.turn` 하나로 같이 돈다. 이름이 필요 없으면 "".
  `rotor = Rotor([-4.5, 0.5, 0], 2.1, arms=[(0, A, "가"), (-120 * DEGREES, B, "나")])`
- `rotor.wave(번호, 시작 x, 한 바퀴의 너비)` 화살표 끝의 높이를 오른쪽에 파형으로 그린다. add 한 뒤 turn 을 돌리면 자란다.
  `self.add(rotor.wave(0, -1.9, 8.4)); self.play(rotor.turn.animate.set_value(TAU), run_time=6, rate_func=linear)`
- `rotor.arm(번호)` 지금 각도의 보통 화살표. 떼어서 뒤집거나 이을 때.
  `a = rotor.arm(0); self.add(a); self.play(a.animate.shift(RIGHT))`
- `Vec(시작, 끝, 색)` 굵기가 맞는 화살표.

## 그래프
- `Plot(x=(처음, 끝, 간격), y=(…), width, height, at, x_name, y_name, x_marks={값: "글"}, y_marks={})` 숫자 눈금이 붙은 축. `{}` 를 주면 눈금 글이 없다.
  `plot = Plot(x=(0, 6, 1), y=(0, 2, 1), width=11, height=4.6, at=[0, 0.2, 0], x_name="시간 t")`
- `plot.p(x, y)` 그래프의 값 → 화면의 점.
- `plot.curve(함수, 색, a, b)` 곡선. 값이 변하면 다시 그린다.
  `line = always_redraw(lambda: plot.curve(lambda t: np.exp(-s.get_value() * t), A))`
- `plot.area(함수, a, b, 색)` 곡선과 가로축 사이의 넓이.
- `plot.slices(함수, a, b, n, 색)` 그 넓이를 얇은 네모 n 개로 자른 묶음. 넓이를 다른 모양으로 옮길 때는 통째로 변형하지 말고 하나씩 옮긴다.
  `bars = plot.slices(f, 0, 2, 10, G); self.play(LaggedStart(*[m.animate.shift(DOWN) for m in bars], lag_ratio=0.1))`
- `plot.dot(tracker, 함수, 색)` 곡선을 따라가는 점과 두 축까지의 점선. `self.add(plot.dot(x, np.sin, G))`
- `plot.stack(x, [(값, 색), …])` 한 시각의 값들을 위아래로 쌓는다. 꼭대기가 합. `self.play(Create(plot.stack(2, [(0.8, A), (0.5, B)])))`
- `plot.resize(0.5, [-6.4, -1.9, 0])` 줄이면서 원점을 옮긴다（글자 크기는 그대로）. 옆에 다른 그림을 놓을 때. `self.play(plot.resize(0.5, [-6.4, -1.9, 0]))`
- `plot.into(plot2)` 축의 범위를 바꿀 때. 선은 변형되고 숫자는 바꿔 끼워진다. 축을 ReplacementTransform 으로 바꾸면 숫자가 뭉개진다. `self.play(plot.into(wide))`

## 입체（Film3D 에서만. 바닥은 z=0）
- 카메라: `self.set_camera_orientation(phi=62 * DEGREES, theta=-62 * DEGREES, zoom=0.9, frame_center=[0, 0, 0.6])`, 위에서 보기는 `self.move_camera(phi=0, theta=-90 * DEGREES)`.
- `Floor(크기, 간격)` 격자 바닥. `floor.names(self, "가로", "세로")` 축 이름이 카메라를 따라 똑바로 선다.
  `floor = Floor(8); self.play(Create(floor)); self.play(FadeIn(floor.names(self, "가로", "세로")))`
- `Skin(함수(x, y), x=(-4, 4), y=(-4, 4), top=3.4, low=G, high=B, n=20)` 높이로 세운 면. top 위는 잘려 뚫린다. 솟는 자리가 격자점（n 등분한 자리）에 오면 봉우리가 반듯하다. 바닥에서 솟게 하려면
  `low = skin.copy().stretch(0.01, 2, about_point=ORIGIN); self.play(ReplacementTransform(low, skin))`
- `Disc(반지름, [x, y, z])` 극좌표 격자가 비치는 얇은 원판. `self.play(FadeIn(Disc(0.45, [-1, 2, 0.01])))`
- `drop([x, y, z], 색)` 공중의 점에서 바닥까지 내린 점선. `self.play(Create(drop([-1, 2, 3], GOLD)))`
- 느리다: 면은 하나만, 24×24 조각 이하, 면이 보이는 채로 카메라가 도는 것은 5초 이하.

## 자주 틀리는 것
- LaTeX 가 없다. `Tex`, `MathTex`, `DecimalNumber`, `Integer`, `include_numbers=True`, `get_axis_labels` 는 쓰지 못한다. 식은 `Formula`, 변하는 숫자는 `Tag(대상, lambda: …)`.
- `Formula` 안에는 한글을 넣지 않는다. 한글은 `T` 나 `Tag`.
- `A`, `B`, `C`, `G`, `T` 는 색과 글자 도구의 이름이다. 점이나 값의 이름으로 다시 쓰지 않는다.
- 값을 따라 변하는 것은 `ValueTracker` 와 `always_redraw(lambda: …)` 로 만들고, 처음 한 번 `self.add` 한다. 매 프레임 `Formula` 를 새로 만들지 않는다（느리다）.
- `always_redraw` 로 만든 것의 색·자리를 `.animate` 로 바꿔도 다음 프레임에 되돌아간다. 멈춰 둘 때는 `.clear_updaters()`.
- `Film3D` 에서 화면에 붙어 있어야 하는 글자·그래프는 `self.add_fixed_in_frame_mobjects(물체)` 를 부른 다음에 play 한다.
- 화면은 가로 14.2（-7.1 ~ 7.1）, 세로 8（-4 ~ 4）. 글자와 그림은 x -6.7 ~ 6.7, y -3.6 ~ 3.7 안에 둔다. 자막은 영상 밖 아래에 나온다.
- 글자끼리 조금 겹치면 앱이 가까운 빈자리로 옮긴다. 하지만 한 자리에 두 가지를 두면 옮길 곳이 없다. 새 식이나 이름표가 들어올 자리의 것은 먼저 FadeOut 하거나 Morph 로 바꾼다.
- 그림이 화면의 60% 이상을 채우게 크게 그린다. 한 번에 하나만 움직이고 `self.wait(0.8~1.5)` 로 쉰다. 앞 장의 물체를 지우고 새로 그리지 말고 옮겨서 이어 쓴다.
