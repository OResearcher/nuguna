import sys

if __name__ == "__main__":
    if sys.argv[1:2] == ["--study-job"] and sys.platform == "win32":
        from easyread.study.board import windows_job

        sys.exit(windows_job.main(sys.argv[2:]))
    from easyread.app.cli import main

    if sys.argv[1:2] == ["--study-calc"]:  # 얼린 앱에는 python 이 없다: 검산 프로세스도 이 실행 파일이다（easyread/study/board/calc.py）
        from easyread.study.board import calc_run

        sys.exit(calc_run.main(sys.argv[2:]))
    if sys.argv[1:2] == ["--study-mcp"]:  # 채팅 엔진이 띄우는 문제집 MCP 서버（easyread/study/mcp_server.py）
        from easyread.study import mcp_server

        sys.exit(mcp_server.main(sys.argv[2:]))
    main()
