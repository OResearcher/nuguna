## 전기·길이 도구

화면은 가로 -7~7, 세로 -4~4. 점은 [x, y, 0]. 색 A B C G 는 뜻(값)에, GOLD 는 지금 볼 곳에 씁니다.
이름표 말고 긴 설명은 화면이 아니라 self.say 자막에 씁니다.

### 길이 막대: 더하기·빼기를 길이로
- 만들기. at 은 왼쪽 끝, 값×unit 이 길이, .parts[i] 는 VGroup(막대, 이름표).
  `tape = Tape([(20, A, "20"), (20, B, "20"), (0, C, "18")], unit=0.13, at=[-5, -2.6, 0])`
- 조각 값 바꾸기(뒤 조각이 따라 움직임, 0 이면 안 보임): `self.play(tape.grow(2, 18))`
- 전체 길이 괄호. 막대가 바뀌면 새로 만듭니다: `total = tape.brace("76 mH", side=UP); self.play(FadeIn(total))`
- 비교할 점선 자리: `self.play(FadeIn(tape.ghost(40)))`
- 마지막 조각의 오른쪽 끝(다른 조각을 날려 붙일 때): `self.play(piece.animate.shift(tape.end() - piece.parts[0][0].get_left()))`

### 회로: 두 점을 주면 그려집니다. 이름표는 label=, 위치는 side=LEFT/RIGHT/UP/DOWN
- 꺾인 전선: `w = Wire([-4, -2, 0], [4, -2, 0], [4, 2, 0])`
- 저항: `r = Resistor([-2, 2, 0], [2, 2, 0], label="R")`
- 코일: `l = Coil([4, 2, 0], [4, -2, 0], label="L", color=A, side=RIGHT)`
- 콘덴서: `c = Capacitor([0, 2, 0], [0, -2, 0], label="C")`
- 전원(첫 점이 −, 둘째 점이 +): `v = Source([-4, -2, 0], [-4, 2, 0], label="V")`
- 부하: `z = Load([2, 2, 0], [2, -2, 0], label="Z")`
- 스위치(열린 채): `sw = Switch([-4, 2, 0], [-2, 2, 0]); self.play(FadeIn(sw)); self.play(sw.close_it())`
- 흐르는 전류. 길은 점 목록이나 Wire. speed 는 수, ValueTracker, 함수이고 빠를수록 밝습니다. self.add 로 넣고 self.wait/play 동안 흐릅니다.
  `flow = ValueTracker(0); dots = Current([[-4, 2, 0], [4, 2, 0]], color=GOLD, count=14, speed=flow); self.add(dots); self.play(flow.animate.set_value(1.5), run_time=3)`
- 교류(제자리에서 왔다 갔다): `self.add(Swing(Wire([-4, 0, 0], [4, 0, 0]), color=A)); self.wait(3)`

### 코일과 자속
- 옆에서 본 코일. flip=True 면 반대로 감긴 모양: `c1 = CoilPic([-2, 1, 0], turns=6, color=A)`
- 코일을 지나 도는 고리. strength 0~1 이 고리 수와 밝기, direction=-1 이면 거꾸로:
  `f1 = Flux(c1, 0.67); self.play(Create(f1))`
- 일부(share)가 옆 코일까지 지나는 고리: `c2 = CoilPic([2, 1, 0], color=B); self.play(Create(Flux(c1, 0.67).through(c2, 0.9)))`
- 코일을 옮긴 뒤에는 고리를 새로 만듭니다. 고리는 코일 위아래 2 칸까지 퍼지니 이름표는 코일에서 1.5 이상 띄웁니다.

### 그래프
manim 의 Axes 를 쓰되 include_numbers 는 쓰지 않습니다(LaTeX 가 없습니다). 눈금 글자는 T("τ") 로 붙입니다.
`ax = Axes(x_range=[0, 5, 1], y_range=[0, 1, 0.5], x_length=6, y_length=4); g = ax.plot(lambda x: 1 - np.exp(-x), color=A)`
