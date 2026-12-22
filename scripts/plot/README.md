# 문제집 보드의 그래프 엔진

2D·3D 그래프를 글 몇 줄로 그린다. [nichochar/ari](https://github.com/nichochar/ari) 의 `packages/plot`
(커밋 `67afa0eaff511150b25faca5e9260e3856ec46ad`, MIT, `LICENSE`)을 가져와 고쳤다.

고친 것
- 식: `sum` `prod` `integral` `diff` 와 `heaviside`.
- 그리기: `area` `bars` `stems` `points`, `view … equal|free turn tilt`. 함수 그래프는 칸을 채우고 원·다각형은 비율을 지킨다.
- 값: 그래프마다 있던 슬라이더와 식 목록을 뺐다. 값은 보드가 갖고 `setValues` 로 넣는다. 슬라이더에 걸린 점은 손으로 끌 수 있다.
- 이름표: `$TeX$` 와 `{{식}}`.

`npm run build:plot` 이 `easyread/web/vendor/study-plot.js` 를 만들고, `npm run test:plot` 이 `test/` 를 돌린다.
