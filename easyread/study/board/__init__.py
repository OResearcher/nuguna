"""문제집 해설（보드）을 만드는 엔진.

해설 하나는 보드 원고라는 글 하나다. 원고의 문법과 그리기는 화면 쪽 js/study/board-doc.js, board.js 한 곳에만 있다.
- store.py    보드 읽기·쓰기, 이전 판
- room.py     데스크톱 앱의 숨은 창에 원고를 보내 실제로 그려 본다（오류 줄, 사진）
- calc.py     SymPy 로 계산을 확인한다（다른 프로세스: calc_run.py）
- session.py  AI 가 쓰는 도구 여섯 개: problem help edit look calc finish
- workspace.py, artifact.py  대화형 실험의 작업 파일과 공유 계약（실행은 데스크톱 앱）
- reuse.py, share.py  실험의 출발점 찾기·베끼기, 배우는 사람이 다른 문제에 허용한 실험
- agent.py    문제 하나의 해설을 AI 에게 만들게 한다
- prompt.py, cards/  AI 에게 주는 글
"""
