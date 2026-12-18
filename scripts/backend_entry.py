import sys

from easyread.app.cli import main


if __name__ == "__main__":
    if sys.argv[1:2] == ["--manim-render"]:  # 얼린 앱에는 python 이 없다: 렌더 프로세스도 이 실행 파일이다
        from easyread.study.visuals import manim_run

        sys.exit(manim_run.main(sys.argv[2:]))
    main()
