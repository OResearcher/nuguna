"""설명 영상 만들기 엔진. 그리는 부품은 kit/, 장면을 돌리는 프로세스는 manim_run.py, 이어 붙이는 곳은 visuals/manim.py.

    대본(scripting) → 기계 검증 → 코드(coding) → 시운전(manim_run --dry) → 화면 보고 한 번 고치기 → 렌더 → 좌표 확인

AI 를 부르는 것은 대본, 코드, 화면 보기 세 번이다. 기계 검증에 걸리거나 시운전이 오류로 끝날 때만 더 부른다.

모듈마다 맡은 일 하나:
  model.py      자료의 모양(Script·Node·Symbol·Fact·Issue). 모든 모듈은 이 모양으로만 주고받는다.
  pipeline.py   단계를 차례로 돌리고 시간을 잰다.
  tree.py       역지식트리의 셈: 상한, 순환, 순서. AI 를 부르지 않는다.
  scripting.py  대본을 쓰는 AI 에게 가는 글과 답 읽기.   write(fig, ctx) → Script · mend(script, issues, ctx) → Script
  coding.py     코드를 쓰는 AI 에게 가는 글과 답 읽기.   write(script, ctx) → str · mend(code, error, ctx) → str | None
                                                         · review(code, script, issues, sheet, ctx) → str | None
  checks/       검사 등록부. 검사 하나 = 파일 하나. 새 검사는 파일을 넣고 checks._load 에 이름을 적으면 끝이다.

역지식트리: 물음에 답하려면 먼저 무엇을 알아야 하나를 거꾸로 묻고, 바닥부터 올라와 답한다.
  Node.how  explain 한 장으로 설명한다(여기서만 더 내려간다)
            swap    깊은 수학을 그림이나 숫자로 바꿔치기한다. change 가 있으면 한 장, 없으면 부모 장의 자막으로 끝낸다
            floor   배우는 사람이 이미 안다(prompts.LEARNER)
            film    이미 만든 개념 영상이 있다. 한 문장으로만 짚는다
  모든 가지의 끝은 floor · swap · film 이다. 장 하나에 그림의 변화(change)는 하나다.

ctx = {"cancel": Event, "ask": (prompt, images=()) → 답 글, "see": (path) → (보는 법, 붙일 그림들) | None,
       "about": 장면·개념·문제의 글, "lang": 화면에 나올 언어, "scene": 장면 id, "stage": (name) → None,
       "known": [{"id", "name", "one"}] 영상이 있는 다른 개념, "answer": 문제의 정답 글(개념 영상이면 "")}
"""
