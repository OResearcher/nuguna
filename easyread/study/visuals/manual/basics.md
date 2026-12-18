# Manim 쓰는 법（Manim Community 공식 문서에서 간추림）

## 놓기
- 자리는 좌표를 눈대중으로 적지 말고 다른 물체에 기대어 정한다: `b.next_to(a, RIGHT, buff=0.3)`, `b.align_to(a, UP)`, `VGroup(a, b, c).arrange(DOWN, buff=0.4, aligned_edge=LEFT)`, `x.to_edge(UP)`, `x.to_corner(UR)`.
- 물체의 자리를 읽는다: `a.get_top()`, `a.get_corner(UR)`, `line.get_start()`, `curve.point_from_proportion(0.4)`(선 위 40% 자리), `a.width`, `a.height`.
- 크기를 맞춘다: `a.scale_to_fit_width(3)`, `a.match_height(b)`. 위에 올 것은 `a.set_z_index(2)`.

## 움직이기
- `물체.animate.메서드()` 는 처음 모양과 끝 모양의 점을 곧게 잇는다. 그래서 `.animate.rotate(PI)` 는 돌지 않고 찌그러진다. 돌릴 때는 `Rotate(물체, PI, about_point=…)`.
- 한 번에: `self.play(A1, A2)`. 조금씩 늦게 차례로: `LaggedStart(*[FadeIn(m) for m in 묶음], lag_ratio=0.2)`. 이어서: `Succession(A1, A2)`.
- 빠르기: `run_time=2`, `rate_func=linear`(일정하게), `smooth`(기본), `there_and_back`(갔다가 돌아오기: 값을 흔들어 볼 때).
- 길을 따라: `MoveAlongPath(점, 길)`.

## 변형
- `Transform(a, b)` 뒤에 화면에 남는 것은 a, `ReplacementTransform(a, b)` 뒤에는 b. 그다음에 움직일 것이 무엇인지 틀리지 않는다. `TransformFromCopy(a, b)` 는 a 를 남긴다.
- 점의 차례대로 잇는다. 점의 수나 도는 방향이 많이 다르면（곡선 아래 넓이 → 네모）가는 동안 꼬인다. 넓이는 얇은 조각으로 잘라 하나씩 옮긴다(`plot.slices`).
- 되돌아올 모양: `a.save_state()` 다음에 `Restore(a)`. 미리 정한 모양으로: `a.generate_target(); a.target.shift(UP); MoveToTarget(a)`.

## 값으로 움직이기
- `t = ValueTracker(0)`; `always_redraw(lambda: …t.get_value()…)`; `self.play(t.animate.set_value(3), run_time=3)`. 값 하나에 여러 그림이 매달리게 하면 관계가 보인다.
- 따라다니기: `label.add_updater(lambda m: m.next_to(dot, UP))`. 멈출 때 `label.clear_updaters()`.
- 지나온 자리: `TracedPath(dot.get_center, stroke_color=GOLD)`.

## 눈길 끌기
- `Indicate(m)` 커졌다 돌아온다. `Circumscribe(m)` 둘레를 그린다. `Flash(점)`. `FocusOn(m)`. `Wiggle(m)`.
- 선을 따라 흐르는 빛: `ShowPassingFlash(선.copy().set_color(GOLD), time_width=0.5)`.
- 다가가기: `self.zoom(물체, width=5)`, 돌아오기 `self.zoom()`. 작은 조각을 따로 크게 다시 그리지 않고 다가가서 본다.

## 도형과 판
- 길이를 묶는 괄호 `Brace(m, DOWN)`, `BraceBetweenPoints(p, q)`. 각 `Angle(선1, 선2, radius=0.6)`, `RightAngle`. 테두리 `SurroundingRectangle(m, buff=0.15)`.
- 겹친 넓이 `Intersection(a, b, color=…, fill_opacity=0.6)`, `Union`, `Difference`.
- 판을 통째로 바꾸기: `grid = NumberPlane()`; 늘이고 돌리기 `grid.animate.apply_matrix([[1, 1], [0, 1]])`; 휘기 `grid.prepare_for_nonlinear_transform(); grid.animate.apply_function(lambda p: p + np.array([np.sin(p[1]), 0, 0]))`.
