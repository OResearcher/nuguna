# Nuguna

누구나 논문을 읽을 수 있도록.

PDF를 넣으면 첫 번역 단락이 나오는 대로 바로 읽기 시작할 수 있습니다. 번역문을 원본 페이지와 대조하고, 밑줄을 긋고, 여백에 메모를 남기거나 질문할 수 있습니다. 영어 원문 그대로 읽을 수도 있습니다.

[English](README.en.md)

## 설치

첫 릴리스를 준비하고 있습니다. 릴리스가 나오면 [다운로드 페이지](https://github.com/OResearcher/nuguna/releases/latest)에서 Windows 설치 파일(`.exe`)을 받을 수 있습니다.

소스에서 바로 실행하려면 Python 3.10 이상을 설치한 뒤 `start.cmd`를 더블클릭합니다.

## 첫 논문 읽기

1. PDF를 끌어다 놓거나, arXiv ID를 입력하거나, 블로그 주소를 붙여 넣습니다. 번역할 언어를 고르거나 원문으로 읽습니다.
2. 번역과 질문에는 로그인해 둔 CLI(Claude Code, Codex 등)를 고르거나, 설정에서 모델 API를 연결합니다. 라이브러리는 내 컴퓨터에 저장되고, 고른 모델에는 요청에 필요한 내용만 전달됩니다.
3. PDF와 내 노트를 나란히 엽니다. 예전에 읽은 내용을 찾을 때는 **라이브러리 전체에 질문**을 고르고, 인용을 따라 해당 단락으로 돌아갑니다.

[사용 설명서(영어)](docs/guide.en.md)

## 출처

Nuguna는 [EasyRead](https://github.com/Edwardxlai/easyread)(MIT)를 바탕으로 만들었습니다.

## 라이선스

MIT. 원저작권 표시와 함께 [LICENSE](LICENSE)에 있습니다.
