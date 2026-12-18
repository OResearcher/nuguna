"""설명 영상의 그리기 도구. AI 가 쓰는 장면 코드에서는 `from nuguna_manim import *` 로 보인다.

여기서는 manim 을 부르지 않는다（manim 이 없는 컴퓨터도 easyread 를 읽는다）. 모으는 곳은 api.py.
  theme.py    어두운 무대의 색·글꼴과 manim 기본값
  stage.py    Film·Film3D: 장（beat）과 자막（say）을 기록하는 무대
  formula.py  Formula·T·Tag·Morph    rotor.py  도는 화살표와 파형    plot.py  그래프·넓이·쌓기    space.py  입체
  circuit.py  회로와 흐름            tape.py   길이 막대             field.py  자기장·코일
새 도구는 자기 파일의 __all__ 에 넣고, 쓰는 법을 같은 폴더의 GUIDE*.md 에 적는다. AI 는 그 글만 본다.
"""
