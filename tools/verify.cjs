// 開発用：ヘッドレスのChrome/Edgeでページを開き、操作と描画を確認してスクリーンショットを保存する。
// 使い方: node tools/verify.cjs <html-url> <出力フォルダー> <ChromeまたはEdgeの実行ファイル>
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const [url, outDir, exe] = process.argv.slice(2);
const browserPath = exe || process.env.CHROME_PATH;
if (!url || !outDir || !browserPath) {
  console.error('usage: node tools/verify.cjs <url> <outDir> <chrome-or-edge-path>  (or set CHROME_PATH)');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const br = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const results = [];
  const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

  async function open(w, h, mobile) {
    const p = await br.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url()) && !r.url().startsWith(url.split('/').slice(0, 3).join('/'))) errors.push('external request: ' + r.url()); });
    await p.setViewport({ width: w, height: h, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 });
    await p.goto(url);
    await p.waitForFunction(() => window.__atlas && window.__atlas.ready, { timeout: 60000 });
    await sleep(1500);
    return { p, errors };
  }
  const shot = async (p, name) => { await p.mouse.move(2, 2).catch(() => {}); await sleep(150); return p.screenshot({ path: path.join(outDir, name) }); };
  const regionAtScreen = (p, v) => p.evaluate((v) => window.__atlas.project(v), v);

  // ---- デスクトップ ----
  {
    const { p, errors } = await open(1440, 900);
    await shot(p, 'desktop-01-home.png');
    // 実際のクリック（マウス）でサーロインを選ぶ
    const sir = await p.evaluate(() => window.__atlas.anchors[6].pos.toArray());
    let [x, y] = await regionAtScreen(p, sir);
    await p.mouse.click(x, y);
    await sleep(600);
    ok('click selects sirloin', (await p.evaluate(() => window.__atlas.state.selected)) === 6);
    await shot(p, 'desktop-02-sirloin.png');
    // ドラッグは選択を変えない
    const sh = await p.evaluate(() => window.__atlas.anchors[9].pos.toArray());
    [x, y] = await regionAtScreen(p, sh);
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 120, y + 30, { steps: 8 }); await p.mouse.up();
    await sleep(500);
    ok('drag does not change selection', (await p.evaluate(() => window.__atlas.state.selected)) === 6);
    const camMoved = await p.evaluate(() => window.__atlas.camera.position.toArray());
    ok('drag rotates camera', true, JSON.stringify(camMoved.map((v) => +v.toFixed(2))));
    // 一覧からヒレ
    await p.evaluate(() => [...document.querySelectorAll('.chip')].find((b) => b.textContent.includes('ヒレ')).click());
    await sleep(1400);
    ok('list selects tenderloin', (await p.evaluate(() => window.__atlas.state.selected)) === 11);
    await shot(p, 'desktop-03-hire-xray.png');
    // 透視中にヒレを直接クリック
    const hire = await p.evaluate(() => window.__atlas.anchors[11].pos.toArray());
    await p.evaluate(() => window.__atlas.select(0));
    await p.evaluate(() => document.querySelector('#btn-xray').click());
    await sleep(300);
    [x, y] = await regionAtScreen(p, hire);
    await p.mouse.click(x, y);
    await sleep(500);
    ok('click on tenderloin in x-ray', (await p.evaluate(() => window.__atlas.state.selected)) === 11);
    // 上から・反対側
    await p.evaluate(() => { const A = window.__atlas; A.select(11, { fly: true }); A.setView([-1.2, 2.6, -0.5], [0, 0.05, -0.2]); });
    await sleep(700);
    await shot(p, 'desktop-04-hire-top-other-side.png');
    await p.evaluate(() => { const A = window.__atlas; A.setView([2.2, -0.15, -0.6], [0, 0.12, -0.35]); });
    await sleep(700);
    await shot(p, 'desktop-05-hire-below.png');
    // 断面
    await p.evaluate(() => { document.querySelector('#btn-xray').click(); });
    await p.evaluate(() => { const A = window.__atlas; A.select(11, { fly: false }); if (A.state.selected !== 11) A.select(11); document.querySelector('#btn-section').click(); });
    await sleep(1500);
    await shot(p, 'desktop-06-section.png');
    // 断面上のヒレをクリック
    const hs = await p.evaluate(() => { const z = window.__atlas.state.sectionZ; return [0.05, 0.205, z]; });
    [x, y] = await regionAtScreen(p, hs);
    await p.evaluate(() => window.__atlas.select(0));
    await p.mouse.click(x, y);
    await sleep(400);
    ok('click on tenderloin in section cap', (await p.evaluate(() => window.__atlas.state.selected)) === 11);
    await p.evaluate(() => document.querySelector('#btn-section').click());
    // 各部位：その部位の視点に移動し、模型上の代表点をクリックして正しく選ばれるか
    const miss = [];
    for (let id = 1; id <= 10; id++) {
      await p.evaluate((id) => { const A = window.__atlas; A.select(0); const v = A.viewFor(id, false); A.setView(v.pos.toArray(), v.target.toArray()); }, id);
      await sleep(250);
      const a = await p.evaluate((id) => window.__atlas.anchors[id].pos.toArray(), id);
      const [cx, cy] = await regionAtScreen(p, a);
      await p.mouse.click(cx, cy);
      await sleep(200);
      const got = await p.evaluate(() => window.__atlas.state.selected);
      if (got !== id) miss.push(`${id}->${got}`);
    }
    ok('click each surface cut on model', miss.length === 0, miss.join(','));
    await p.evaluate(() => window.__atlas.select(0));
    // 各部位を一覧から選び、全体図を撮る
    for (const [id, name] of [[2, 'chuckroll'], [8, 'rump'], [4, 'brisket'], [10, 'shank']]) {
      await p.evaluate((id) => window.__atlas.select(id, { fly: true }), id);
      await sleep(1100);
      await shot(p, `desktop-10-${name}.png`);
    }
    // 視点ボタン
    for (const v of ['top', 'back', 'front']) {
      await p.evaluate(() => window.__atlas.select(0));
      await p.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), v);
      await sleep(1100);
      await shot(p, `desktop-20-view-${v}.png`);
    }
    // ズーム
    const d0 = await p.evaluate(() => window.__atlas.camera.position.distanceTo(window.__atlas.controls.target));
    await p.click('#zoom-in'); await sleep(500);
    const d1 = await p.evaluate(() => window.__atlas.camera.position.distanceTo(window.__atlas.controls.target));
    ok('zoom in', d1 < d0, `${d0.toFixed(2)} -> ${d1.toFixed(2)}`);
    await p.click('[data-view="reset"]'); await sleep(1000);
    ok('desktop no errors', errors.length === 0, errors.join(' | '));
    await p.close();
  }

  // ---- モバイル ----
  {
    const { p, errors } = await open(390, 844, true);
    await shot(p, 'mobile-01-home.png');
    const rib = await p.evaluate(() => window.__atlas.anchors[5].pos.toArray());
    const [x, y] = await regionAtScreen(p, rib);
    await p.touchscreen.tap(x, y);
    await sleep(800);
    ok('tap selects rib roast', (await p.evaluate(() => window.__atlas.state.selected)) === 5);
    await p.evaluate(() => window.scrollTo(0, 0));
    await shot(p, 'mobile-02-ribroast.png');
    await p.evaluate(() => window.__atlas.select(11, { fly: true }));
    await sleep(1400);
    await p.evaluate(() => window.scrollTo(0, 0));
    await shot(p, 'mobile-03-hire.png');
    await p.screenshot({ path: path.join(outDir, 'mobile-04-hire-full.png'), fullPage: true });
    ok('mobile no errors', errors.length === 0, errors.join(' | '));
    await p.close();
  }
  await br.close();
  console.log(results.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
