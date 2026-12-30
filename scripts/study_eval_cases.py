"""Seven synthetic problems for study_eval.py, one per subject, with the harness's own answers.

The model sees `text`, `choices` and `request`. It never sees `truth`, `answer`, `points` or
`script`: the problem says the book has no answer, and `truth` is computed here, away from
anything the model writes. `script` is only for the fixture run (a stand-in, not a model).
"""
from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field

READOUT = "관찰값"  # The word an experiment shows in front of its number


@dataclass(frozen=True)
class Input:
    id: str
    label: str
    default: float
    low: float
    high: float
    step: float


@dataclass(frozen=True)
class Case:
    id: str
    subject: str
    topic: str
    text: str
    choices: tuple[str, ...]
    answer: int                       # 1-based choice
    surface: str                      # "experiment" or "board": what the request calls for
    truth: Callable[..., float]
    unit: str = ""
    wish: str = ""                    # what the learner asks to try
    inputs: tuple[Input, ...] = ()
    points: tuple[dict, ...] = field(default=())  # inputs changed from the default, checked after publishing
    script: str = ""                  # JavaScript for the fixture run; v holds the input values

    @property
    def defaults(self) -> dict:
        return {x.id: x.default for x in self.inputs}

    @property
    def request(self) -> str:
        """What the learner asks for. The ids and the readout are what makes a replay possible."""
        if self.surface == "board":
            return self.wish
        rows = "\n".join(f"- id=\"{x.id}\": {x.label}, 처음 값 {x.default:g}, {x.low:g}부터 {x.high:g}까지 {x.step:g} 간격" for x in self.inputs)
        return (f"{self.wish} workspace 도구로 만든 대화형 실험 하나를 해설 안에 넣어 주세요.\n"
                f"실험에는 아래 id를 가진 input(range나 number)을 둡니다.\n{rows}\n"
                f"화면에는 지금 조건의 결과를 \"{READOUT}: 숫자 {self.unit}\" 모양의 글자로 한 군데에만 보여 주고, "
                "소수 셋째 자리까지 적습니다. 값을 바꾸면 바로 바뀌어야 합니다.")

    def expected(self, point: dict) -> float:
        return self.truth(**{**self.defaults, **point})


def _rl_current(frequency, resistance):
    return 100 / math.hypot(resistance, 2 * math.pi * frequency * 0.1)


def _rc_voltage(time, resistance):
    return 5 * -math.expm1(-time / (resistance * 1e3 * 100e-6))


def _projectile_range(speed, angle):
    return speed ** 2 * math.sin(math.radians(2 * angle)) / 9.8


def _slope():
    return 3 * 2 ** 2 - 3


def _beam_deflection(load, length):
    inertia = 0.05 * 0.1 ** 3 / 12
    return load * length ** 3 / (3 * 200e9 * inertia) * 1000


def _peak_time(damping, frequency):
    return math.pi / (frequency * math.sqrt(1 - damping ** 2))


def _binary_search(size):
    left, looks = int(size), 0
    while left:
        left, looks = left // 2, looks + 1
    return looks


CASES = (
    Case("electrical", "전기", "RL 직렬 회로의 전류",
         "저항 30 Ω과 인덕턴스 0.1 H인 코일을 직렬로 잇고 실효값 100 V, 50 Hz의 교류 전압을 걸었다. 전류의 실효값[A]은 약 얼마인가?",
         ("1.63", "2.30", "3.18", "3.33"), 2, "experiment", _rl_current, "A",
         "주파수와 저항을 바꾸면 전류가 어떻게 달라지는지 직접 해 보고 싶어요. 전압과 인덕턴스는 그대로 둡니다.",
         (Input("frequency", "주파수[Hz]", 50, 0, 200, 1), Input("resistance", "저항[Ω]", 30, 1, 100, 1)),
         ({"frequency": 0}, {"resistance": 60}, {"frequency": 120, "resistance": 45}),
         "100 / Math.hypot(v.resistance, 0.2 * Math.PI * v.frequency)"),
    Case("electronics", "전자", "RC 충전",
         "5 V 직류 전원에 저항 10 kΩ과 비어 있는 콘덴서 100 μF을 직렬로 연결했다. 연결하고 1초 뒤 콘덴서의 전압[V]은 약 얼마인가?",
         ("1.84", "2.50", "3.16", "4.32"), 3, "experiment", _rc_voltage, "V",
         "시간과 저항을 바꾸면 콘덴서의 전압이 어떻게 달라지는지 직접 해 보고 싶어요. 전원과 콘덴서는 그대로 둡니다.",
         (Input("time", "지난 시간[s]", 1, 0, 10, 0.1), Input("resistance", "저항[kΩ]", 10, 1, 50, 1)),
         ({"time": 0}, {"resistance": 20}, {"time": 3, "resistance": 15}),
         "5 * (1 - Math.exp(-v.time / (0.1 * v.resistance)))"),
    Case("physics", "물리", "비스듬히 던진 물체",
         "평평한 땅에서 공을 속력 20 m/s, 수평과 이루는 각 30°로 던졌다. 공기 저항이 없고 중력가속도가 9.8 m/s²일 때 공이 떨어지는 곳까지의 수평 거리[m]는 약 얼마인가?",
         ("17.7", "20.4", "35.3", "40.8"), 3, "experiment", _projectile_range, "m",
         "속력과 각도를 바꾸면 떨어지는 곳이 어떻게 달라지는지 직접 해 보고 싶어요.",
         (Input("speed", "속력[m/s]", 20, 0, 50, 1), Input("angle", "각도[°]", 30, 0, 90, 1)),
         ({"angle": 75}, {"speed": 40}, {"speed": 35, "angle": 45}),
         "v.speed ** 2 * Math.sin(2 * v.angle * Math.PI / 180) / 9.8"),
    Case("mathematics", "수학", "접선의 기울기",
         "곡선 y = x³ − 3x 위의 x = 2인 점에서 그은 접선의 기울기는?",
         ("2", "6", "9", "12"), 3, "board", _slope,
         wish="접선이 곡선에 닿는 모습을 그래프로 보면서 이해하고 싶어요."),
    Case("mechanical", "기계", "외팔보의 처짐",
         "길이 2 m인 강철 외팔보의 끝에 600 N의 힘이 아래로 작용한다. 단면은 폭 50 mm, 높이 100 mm인 직사각형이고 탄성계수는 200 GPa이다. 끝의 처짐[mm]은 약 얼마인가?",
         ("0.24", "0.96", "1.92", "7.68"), 3, "experiment", _beam_deflection, "mm",
         "힘과 보의 길이를 바꾸면 끝이 얼마나 처지는지 직접 해 보고 싶어요. 단면과 재료는 그대로 둡니다.",
         (Input("load", "힘[N]", 600, 0, 2000, 10), Input("length", "보의 길이[m]", 2, 0.5, 4, 0.1)),
         ({"load": 1200}, {"length": 4}, {"load": 300, "length": 3}),
         "v.load * v.length ** 3 / 2500"),
    Case("control", "제어", "2차 제어계의 최대값 시간",
         "감쇠비가 0.6이고 고유 각주파수가 5 rad/s인 표준 2차 제어계에 단위 계단 입력을 넣었다. 출력이 처음으로 최대가 되는 시간[s]은 약 얼마인가?",
         ("0.628", "0.785", "1.047", "1.309"), 2, "experiment", _peak_time, "s",
         "감쇠비와 고유 각주파수를 바꾸면 최대가 되는 시간이 어떻게 달라지는지 직접 해 보고 싶어요.",
         (Input("damping", "감쇠비", 0.6, 0.05, 0.95, 0.05), Input("frequency", "고유 각주파수[rad/s]", 5, 1, 20, 0.5)),
         ({"damping": 0.8}, {"frequency": 10}, {"damping": 0.3, "frequency": 2}),
         "Math.PI / (v.frequency * Math.sqrt(1 - v.damping ** 2))"),
    Case("computing", "컴퓨터", "이진 탐색의 비교 횟수",
         "크기 순서로 놓인 자료 1000개에서 이진 탐색으로 값을 찾는다. 가운데 값을 한 번 보는 것을 비교 한 번으로 셀 때, 가장 오래 걸리는 경우의 비교 횟수는?",
         ("9", "10", "500", "1000"), 2, "experiment", _binary_search, "번",
         "자료의 수를 바꾸면 가장 오래 걸리는 경우의 비교 횟수가 어떻게 달라지는지 직접 해 보고 싶어요.",
         (Input("size", "자료의 수", 1000, 1, 5000, 1),),
         ({"size": 1}, {"size": 64}, {"size": 5000}),
         "Math.floor(Math.log2(v.size)) + 1"),
)
BY_ID = {case.id: case for case in CASES}


def pid(case: Case) -> str:
    """Each problem has a page of its own."""
    return f"p{CASES.index(case) + 1:03d}-01"
