// 그림의 글자 검사（js/study/board-fit.js）를 진짜 브라우저에서 잰다: 겹침·잘림은 잡고, 멀쩡하거나 일부러 그린 것은 건드리지 않는다.
// 내 컴퓨터의 Chrome 으로 돌리려면 BROWSER_CHANNEL=chrome.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const root = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const board = (svg, head = '') => `title 시험\n${head}\n=== one 하나\nsvg 600 300\n${svg.map((x) => '  ' + x).join('\n')}\n`;

const CASES = [
  ['떨어진 글자', board(['<text x="40" y="60">저항</text>', '<text x="40" y="84">전류</text>', '<text x="100" y="60">전압</text>']), []],
  ['겹친 글자', board(['<text x="40" y="60">저항 R</text>', '<text x="60" y="64">전류</text>']), [[6, /"전류" overlaps "저항 R" \(line 5\)/]]],
  ['글자와 수식', board(['<text x="100" y="100">전체 저항</text>', '<tex x="110" y="100">R_1+R_2</tex>']), [[6, /"\$R_1\+R_2\$" overlaps "전체 저항"/]]],
  ['오른쪽이 잘림', board(['<text x="560" y="100">바깥으로 나간 글</text>']), [[5, /cut off at the right edge/]]],
  ['위가 잘림', board(['<text x="100" y="6">위</text>']), [[5, /cut off at the top edge/]]],
  ['숨긴 글자', board(['<text x="40" y="60" opacity="0">앞</text>', '<g opacity="0"><text x="40" y="60">가운데</text></g>', '<text x="40" y="60">뒤</text>']), []],
  ['번갈아 나오는 글자', board(['<text x="40" y="60" opacity="{{1 - a}}">꺼짐</text>', '<text x="40" y="60" opacity="{{a}}">켜짐</text>'], 'a = 0 in [0, 1] step 1'), [[6, /overlaps .* when a = 0\.5/]]],
  ['테두리 글자', board(['<text x="40" y="60" stroke="paper" stroke-width="5">힘</text>', '<text x="40" y="60">힘</text>']), []],
  ['한 줄 안의 tspan', board(['<text x="40" y="60">물 <tspan fill="blue">높이</tspan>가 <tspan dy="-6" font-size="12">2</tspan></text>']), []],
  ['기운 글자', board(['<text x="100" y="100" transform="rotate(-40 100 100)">비스듬한 글자</text>', '<text x="130" y="100">옆</text>']), []],
  ['옮기면 겹침', board(['<text x="{{a}}" y="60">공</text>', '<text x="300" y="60">벽</text>'], 'a = 20 in [20, 300] step 1'), [[6, /"벽" overlaps "공" .*when a = 300/]]],
];

async function main() {
  const server = http.createServer((req, res) => {
    const name = req.url.split('?')[0], file = path.join(root, 'easyread', name === '/board-room' ? 'web/board-room.html' : path.normalize(name));
    fs.readFile(file, (err, data) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : data); });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 860, height: 900 } });
    page.on('pageerror', (e) => { throw e; });
    await page.goto(`http://127.0.0.1:${server.address().port}/board-room`);
    const check = (source) => page.evaluate((s) => window.BoardRoom.check({ source: s }), source);
    for (const [name, source, want] of CASES) {
      const { problems, crowded } = await check(source), told = name + ': ' + JSON.stringify({ problems, crowded });
      assert.deepEqual(problems, [], told);
      assert.equal(crowded.length, want.length, told);
      want.forEach(([line, text], i) => { assert.equal(crowded[i].line, line, told); assert.match(crowded[i].message, text, told); });
    }
    /* look 은 지금 값의 모습만 말한다 */
    const last = CASES.at(-1)[1], show = (a) => page.evaluate(([source, values]) => window.BoardRoom.show({ source }, { step: 'one', values }), [last, { a }]);
    assert.equal((await show(20)).crowded.length, 0);
    assert.equal((await show(300)).crowded.length, 1);
    /* 사용자가 좋다고 한 해설에서 나오는 것을 보여 준다: 많으면 검사가 너무 까다로운 것이다 */
    const dir = path.join(root, 'tests/study/fixtures');
    for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.board'))) {
      const { crowded } = await check(fs.readFileSync(path.join(dir, name), 'utf8'));
      console.log(name, JSON.stringify(crowded, null, 1));
    }
    console.log('board fit: ' + CASES.length + ' cases passed');
  } finally { await browser.close(); server.close(); }
}
main().catch((e) => { console.error(e); process.exit(1); });
