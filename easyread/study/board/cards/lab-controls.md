# 대화형 실험 4 — 조작: 슬라이더, 버튼, 재생과 `preview` 의 `actions`
- 바꿀 값은 한두 개로 시작합니다. 이름, 지금 값, 단위를 조작 칸 바로 옆에 보여 줍니다. 범위의 양 끝에서도 장면이 화면을 벗어나지 않아야 합니다.
- 이어지는 값은 `input type="range"`, 몇 가지 가운데 고르기는 `select`, 한 번 하는 일은 `button type="button"` 을 씁니다. `label for` 로 이름을 잇고, 켜고 끄는 버튼은 `aria-pressed` 를 바꿉니다. 이렇게 하면 키보드로도 움직입니다. `div` 로 버튼을 흉내 내지 않습니다.
- 모든 조작은 상태를 바꾸고 `draw()` 를 부르는 같은 길로 갑니다. 화면 글자를 다시 읽어 계산하지 않습니다.
- 끌기는 덤입니다. 끌어서 되는 일은 슬라이더나 화살표 키로도 되게 하고, 포커스 테두리를 지우지 않습니다.

## 재생
- 처음에는 멈춰 있고 "움직이기"를 눌러야 움직입니다. 움직임을 줄여 달라고 한 사람에게도, 늘 같은 대표 화면에도 이것이 맞습니다.
- "한 칸 넘기기" 버튼을 함께 둡니다. 정해진 만큼만 가므로 관찰하기 쉽고 `actions` 로도 확인할 수 있습니다.
- 지난 시간으로 움직이고 한 번에 넘기는 시간을 0.1초쯤으로 막습니다. 프레임 수로 움직이면 컴퓨터마다 빠르기가 다릅니다.
- 실제보다 느리거나 빠르면 몇 배인지 화면에 적습니다. 주파수를 바꿀 때 장면이 튀지 않게 시각 대신 지나간 주기를 쌓습니다.
```js
function tick(now) {
  if (!state.playing) return;
  const seconds = Math.min(0.1, (now - before) / 1000);
  before = now;
  state.cycles += state.frequency * seconds / SLOW;
  draw();
  requestAnimationFrame(tick);
}
```

## `actions` 로 눌러 보기
`preview` 마다 새 창에서 처음부터 시작해 `actions` 를 차례로 합니다. 최대 6개이고, 확인할 조작 칸마다 `id` 가 있어야 합니다. `id` 는 영어 글자로 시작합니다.
```json
{"action": "preview", "libraries": ["three"], "actions": [{"type": "input", "id": "poles", "value": "6"}, {"type": "input", "id": "frequency", "value": "50"}, {"type": "click", "id": "swap"}]}
```
- `input` 은 `input` 과 `change` 를 모두 보냅니다. 한 칸에서 둘 다 듣고 같은 일을 두 번 쌓지 않게 합니다. `value` 는 숫자도 글로 적습니다.
- `value` 는 슬라이더의 `min`, `max`, `step` 이나 `select` 의 보기에 있는 값이어야 합니다. 없는 값은 브라우저가 다른 값으로 바꿉니다.
- 체크 상자와 버튼은 `click` 을 씁니다. 끌기와 키보드는 `actions` 로 확인할 수 없으니 같은 일을 하는 칸으로 확인합니다.
- 조작한 화면은 확인용입니다. 해설에 들어가는 것은 늘 처음 화면이므로, 배울 것이 보이는 상태를 처음 값으로 정합니다.
