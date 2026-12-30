"use strict";
// What working material teaches, in words that also fit another subject. The files
// of an experiment only choose among the fixed sentences below. None of their text,
// names or numbers is ever copied.

const fields = ["title", "purpose", "steps", "caution", "check"];
const maxTitle = 80, maxLine = 240, maxSteps = 5, maxCopied = 40;
// Control characters, halves of a character, and marks that reorder the text around them.
const hidden = /[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u;
const meaningful = /[\p{L}\p{N}]/u;

function checkedLine(value, name, max = maxLine) {
  const text = typeof value === "string" && !hidden.test(value) ? value.trim() : "";
  if (text.length > max || !meaningful.test(text))
    throw new Error(`Invalid technique: ${name} must be one line of text with at most ${max} characters`);
  return text;
}

function checkedTechnique(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== fields.length ||
      !fields.every(name => Object.hasOwn(value, name)))
    throw new Error(`Invalid technique: it needs exactly ${fields.join(", ")}`);
  const { title, purpose, steps, caution, check } = value;
  if (!Array.isArray(steps) || !steps.length || steps.length > maxSteps)
    throw new Error(`Invalid technique: steps must be a list of 1 to ${maxSteps} lines`);
  return {
    title: checkedLine(title, "title", maxTitle),
    purpose: checkedLine(purpose, "purpose"),
    steps: Array.from(steps, step => checkedLine(step, "each step")),
    caution: checkedLine(caution, "caution"),
    check: checkedLine(check, "check")
  };
}

// An AI describes the method in its own words. A long passage from the project, or the
// name of its workbook or session, belongs to that project and not to the method.
function isCopied({ title, purpose, steps, caution, check }, files, names) {
  const flat = text => text.replace(/\s+/g, " ");
  const sources = [...files.values()].map(flat);
  return [title, purpose, ...steps, caution, check].map(flat).some(line => {
    if (names.some(name => name.length >= 8 && line.includes(name))) return true;
    for (let at = 0; at + maxCopied <= line.length; at++) {
      const part = line.slice(at, at + maxCopied);
      if (sources.some(source => source.includes(part))) return true;
    }
    return false;
  });
}

// Comments and strings. Each one also matches without its end, so a single pass is enough.
const quiet = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?|`(?:[^`\\]|\\[\s\S])*`?/g;

// Only what the project really uses. A word in a comment or a label is not a feature.
function observe({ files, libraries }) {
  const scripts = [...files].filter(([name]) => name.endsWith(".js")).map(([, text]) => text);
  const code = scripts.map(text => text.replace(quiet, part => part[0] === "/" ? " " : '""')).join("\n");
  const spoken = scripts.map(text => text.replace(quiet, part => part[0] === "/" ? " " : part)).join("\n");
  const page = (files.get("index.html") ?? "").replace(/<!--[\s\S]*?(?:-->|$)/g, " ");
  const three = libraries.includes("three");
  return {
    three,
    solid: three && /\bExtrudeGeometry\b/.test(code),
    arrows: three && /\b(?:setFromUnitVectors|ArrowHelper)\b/.test(code),
    copies: three && /\bInstancedMesh\b/.test(code),
    canvas: /\bgetContext\(\s*["'`]2d["'`]/.test(spoken),
    // An icon in the page is not a drawing, so only shapes made by a script count.
    svg: /\bcreateElementNS\b/.test(code),
    // Asking for a frame can also just delay a redraw. Playing measures the time that passed.
    playback: /\b(?:requestAnimationFrame|setInterval)\b/.test(code) &&
      /\b(?:now|elapsed|delta|dt|seconds|timestamp)\b/i.test(code),
    range: /<input\b[^>]{0,400}\btype\s*=\s*["']?range\b/i.test(page),
    choice: /<(?:button|select)\b/i.test(page) || /\bcreateElement\(\s*["'`](?:button|select)["'`]/.test(spoken),
    drag: /["'`]pointermove["'`]/.test(spoken),
    split: scripts.length > 1,
    output: /<output\b/i.test(page),
    fallback: three && /\bWebGLRenderer\b/.test(code) && /\bcatch\b/.test(code),
    sharp: /\bdevicePixelRatio\b/.test(code)
  };
}

// In both lists the first entry whose feature is present wins. The last one always fits.
const scenes = [
  { needs: "solid", object: "단면으로 만든 3D 입체를",
    use: "두께나 단면이 뜻을 가지는 물체를 여러 방향에서 보여 줄 때 써요.",
    step: "단면을 THREE.Shape로 그리고 ExtrudeGeometry로 두께를 준 뒤, 카메라와 빛을 놓고 첫 화면을 바로 그려요." },
  { needs: "arrows", object: "3D 화살표를",
    use: "크기와 방향을 함께 가지는 양을 입체로 견줄 때 써요.",
    step: "화살표의 방향과 길이는 계산한 값에서 얻고, 어느 쪽이 어느 축인지 이름으로 알려 줘요." },
  { needs: "copies", object: "물체가 많은 3D 장면을",
    use: "같은 물체가 많이 모여 만드는 배치나 흐름을 보여 줄 때 써요.",
    step: "같은 모양은 InstancedMesh 하나로 만들고, 물체마다 위치와 색만 바꿔요." },
  { needs: "three", object: "3D 장면을",
    use: "앞뒤와 방향이 뜻을 가지는 관계를 입체로 보여 줄 때 써요.",
    step: "THREE 본체로 물체, 카메라, 빛을 놓고 첫 화면을 바로 그려요." },
  { needs: "canvas", object: "캔버스 그림을",
    use: "식이나 자료가 만드는 모양을 그림으로 보여 줄 때 써요.",
    step: "상태 하나로 캔버스 전체를 다시 그리는 함수를 두고, 처음에 한 번 바로 불러요." },
  { needs: "svg", object: "SVG 그림을",
    use: "선과 도형으로 된 구조를 또렷하게 보여 줄 때 써요.",
    step: "도형을 한 번 만들어 두고, 값이 바뀌면 위치와 모양만 고쳐요." },
  { object: "화면 글과 수치를",
    use: "글과 수치로 결과를 견주며 익힐 때 써요.",
    step: "처음 상태를 정하고, 상태가 바뀔 때마다 화면 글과 수치를 한곳에서 다시 써요." }
];
const controls = [
  { needs: "playback", lead: "시간에 따라", act: "움직이기",
    use: "변하는 과정을 멈추고 넘기며 살펴볼 수 있어요.",
    step: "처음에는 멈춰 두고, 재생하면 지난 시간만큼만 상태를 옮긴 뒤 다시 그려요.",
    filmed: "움직이는 장면", film: "처음 화면을 잠깐 보여 준 뒤 재생하고, 중요한 순간에는 멈춰서 보여 줘요." },
  { needs: "range", lead: "슬라이더로", act: "바꿔 보기",
    use: "조건을 조금씩 바꾸며 차이를 볼 수 있어요.",
    step: "슬라이더마다 최솟값, 최댓값, 간격을 정하고 지금 값과 단위를 옆에 적어요.",
    filmed: "바꾸는 장면", film: "슬라이더를 한쪽 끝에서 다른 쪽 끝까지 천천히 옮기고, 중요한 값에서 잠깐 멈춰요." },
  { needs: "choice", lead: "조건을 골라", act: "바꿔 보기",
    use: "몇 가지 조건을 골라 견줄 수 있어요.",
    step: "버튼과 선택 칸은 상태만 바꾸고, 화면은 늘 같은 함수가 다시 그리게 해요.",
    filmed: "바꾸는 장면", film: "조건을 하나씩 고르고, 바뀐 화면을 잠깐씩 보여 줘요." },
  { needs: "drag", lead: "끌어서", act: "살펴보기",
    use: "위치나 보는 방향을 직접 옮길 수 있어요.",
    step: "끌어서 하는 일은 슬라이더나 방향키로도 할 수 있게 해요.",
    filmed: "살펴보는 장면", film: "천천히 끌고, 중요한 위치에서 잠깐 멈춰요." },
  { lead: "직접", act: "바꿔 보기",
    use: "조건을 바꾸며 결과를 확인할 수 있어요.",
    step: "바꿀 값은 한두 개로 시작하고, 이름과 단위를 조작 칸 옆에 적어요.",
    filmed: "살펴보는 장면", film: "보여 줄 부분을 정하고, 화면이 바뀔 때마다 잠깐 멈춰요." }
];
const cautions = [
  { needs: "three", text: "OrbitControls 같은 추가 모듈은 없을 수 있으니 THREE 본체만 써요. 도형을 새로 만들면 옛 도형은 dispose로 정리해요." },
  { needs: "playback", text: "프레임 수로 움직이면 컴퓨터마다 빠르기가 달라져요. 첫 화면은 멈춘 채로도 뜻이 통해야 해요." },
  { needs: "canvas", text: "캔버스 속 글자는 확대하거나 소리로 읽기 어려워요. 꼭 알아야 할 값은 글로도 적어요." },
  { text: "값을 양 끝까지 바꿔도 글자와 그림이 화면을 벗어나지 않아야 해요." }
];

const pick = (list, seen) => list.find(({ needs }) => !needs || seen[needs]);

function experimentTechnique(project) {
  const seen = observe(project), scene = pick(scenes, seen), control = pick(controls, seen);
  const slider = controls.find(({ needs }) => needs === "range");
  return checkedTechnique({
    title: `${control.lead} ${scene.object} ${control.act}`,
    purpose: `${scene.use} ${control.use}`,
    steps: [
      seen.split && "계산은 화면을 모르는 함수로 나누고, 그리기는 그 결과만 읽게 해요.",
      scene.step,
      control.step,
      seen.range && control !== slider && slider.step,
      seen.fallback && "WebGL을 열 수 없으면 안내 글을 보여 주고, 수치와 조작은 그대로 쓰게 해요.",
      seen.output && "핵심 수치는 그림 밖의 output 요소에 단위와 함께 적어요.",
      seen.sharp && "캔버스는 보이는 크기에 화면 배율을 곱해 그리되, 배율은 2까지만 써요."
    ].filter(Boolean).slice(0, maxSteps),
    caution: pick(cautions, seen).text,
    check: "예상 값을 따로 계산해 둬요. 처음 화면을 오류 없이 연 뒤, 조작한 화면의 그림과 수치가 예상대로 바뀌는지 견줘요."
  });
}

function videoTechnique(project) {
  const seen = observe(project), scene = pick(scenes, seen), control = pick(controls, seen);
  const subject = `${control.lead} ${scene.object} ${control.filmed}`;
  return checkedTechnique({
    title: `${subject}을 영상으로 담기`,
    purpose: `${subject}을 짧은 영상으로 남겨, 실험을 열지 않고도 보여 줄 때 써요.`,
    steps: [
      "영상에서 보여 줄 변화 하나와 처음 상태를 정해요.",
      control.film,
      seen.three && seen.drag && "보는 방향을 천천히 돌려 앞뒤 관계를 보여 줘요.",
      seen.output && "바뀌는 수치가 장면과 함께 보이게 해요.",
      "마지막 상태를 잠깐 보여 준 뒤 30초 안에 녹화를 마쳐요."
    ].filter(Boolean),
    caution: "소리는 담기지 않아요. 설명이 필요하면 화면 글로 보여 줘요.",
    check: "저장한 영상을 끝까지 재생해 처음 상태, 변화, 결과가 모두 보이는지 확인해요."
  });
}

// A learned tool already carries checked words about its use, written to fit other cases.
function toolTechnique(name, { purpose, method, caution }) {
  return checkedTechnique({
    title: name,
    purpose,
    steps: ["바뀌는 값은 코드에 적지 않고 입력으로 받아요.", method],
    caution,
    check: "답을 아는 서로 다른 입력 두 개 이상에서 결과가 맞는지 확인해요."
  });
}

module.exports = { checkedTechnique, isCopied, experimentTechnique, videoTechnique, toolTechnique };
