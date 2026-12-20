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
  const chooseSpecies = async (p, key) => {
    await p.click(`.sp-tab[data-species="${key}"]`);
    await p.waitForFunction(k => window.__atlas.ready && window.__atlas.state.species === k, {}, key);
  };
  const checkList = async (p) => {
    const { species, width, missing, clipped, overflow } = await p.evaluate(() => {
      const A = window.__atlas;
      const chips = [...document.querySelectorAll('.chip')];
      const missing = A.items.filter(it => chips.filter(b => +b.dataset.id === it.id).length !== 1);
      const clipped = chips.filter(b => {
        const r = b.getBoundingClientRect();
        return r.right > innerWidth || r.bottom > innerHeight || r.left < 0 || b.scrollWidth > b.clientWidth + 1;
      });
      return { species: A.state.species, width: innerWidth, missing: missing.map(i => i.name),
        clipped: clipped.map(b => b.textContent), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    ok(`${species} ${width}px all cuts visible without scrolling`, !overflow && !missing.length && !clipped.length, [...missing, ...clipped].join(','));
  };
  const checkCuts = async (p, species) => {
    // 一覧を通して全項目を選び、画面・リンク・3Dの選択と透視が揃うことを確認。
    const failures = await p.evaluate(() => {
      const A = window.__atlas, failures = [];
      const drawer = document.querySelector('#detail');
      for (const c of A.items) {
        const chip = document.querySelector(`.chip[data-id="${c.id}"]`);
        chip.click();
        const a = A.anchors[c.id]?.pos;
        if (!a || !a.toArray().every(Number.isFinite) || drawer.querySelector('h2')?.textContent !== c.name ||
          A.state.selected !== c.id || location.hash !== `#${A.state.species}/${c.key}` ||
          A.internal.group.visible !== !!c.internal || !drawer.querySelector('.dishes li')) failures.push(c.name);
        if (!c.whole && a) {
          for (const side of [1, -1]) {
            A.setView([3 * side, 0, 0], [0, 0, 0]);
            const v = A.viewFor(c.id, false);
            A.setView(v.pos.toArray(), v.target.toArray());
            A.camera.updateMatrixWorld();
            const anchor = A.anchors[c.id][v.pos.x > v.target.x ? 'pos' : 'neg'];
            const id = A.pick(...A.project(anchor.toArray()));
            if (id !== c.id) failures.push(`${c.name}→${id}`);
          }
        }
        if (c.internal) {
          const part = A.internal.parts.get(c.id);
          if (!part || !part.meshes.every(m => m.visible && m.material.opacity > 0.9 && m.geometry.boundingBox.min.toArray().every(Number.isFinite))) failures.push(c.name);
        }
      }
      A.select(0);
      return failures;
    });
    ok(`${species} all list selections and 3D picking from both sides`, !failures.length, failures.join(','));
  };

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
    await checkList(p);
    await shot(p, 'desktop-01-home.png');
    // 実際のクリック（マウス）でサーロインを選ぶ
    const sir = await p.evaluate(() => window.__atlas.anchors[6].pos.toArray());
    let [x, y] = await regionAtScreen(p, sir);
    await p.mouse.click(x, y);
    await sleep(600);
    ok('click selects sirloin', (await p.evaluate(() => window.__atlas.state.selected)) === 6);
    await shot(p, 'desktop-02-sirloin.png');
    // ドラッグは選択を変えない
    const camBefore = await p.evaluate(() => window.__atlas.camera.position.toArray());
    const sh = await p.evaluate(() => window.__atlas.anchors[9].pos.toArray());
    [x, y] = await regionAtScreen(p, sh);
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 120, y + 30, { steps: 8 }); await p.mouse.up();
    await sleep(500);
    ok('drag does not change selection', (await p.evaluate(() => window.__atlas.state.selected)) === 6);
    const camMoved = await p.evaluate(() => window.__atlas.camera.position.toArray());
    ok('drag rotates camera', camMoved.some((v, i) => Math.abs(v - camBefore[i]) > 0.1), JSON.stringify(camMoved.map((v) => +v.toFixed(2))));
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
    await p.evaluate(() => document.querySelector('#btn-section').click());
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
    await checkCuts(p, 'beef');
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
    for (const [key, organ] of [['beef', 'reticulum'], ['pork', 'stomach'], ['chicken', 'gizzard']]) {
      if (key !== 'beef') {
        await chooseSpecies(p, key);
        await checkList(p);
        await shot(p, `${key}-home.png`);
        await checkCuts(p, key);
      }
      await p.evaluate(k => {
        const id = window.__atlas.items.find(c => c.key === k).id;
        document.querySelector(`.chip[data-id="${id}"]`).click();
      }, organ);
      await sleep(1100);
      await shot(p, `${key}-internal.png`);
      await p.click('#btn-section');
      await sleep(1100);
      await shot(p, `${key}-section.png`);
      const valid = await p.evaluate(() => {
        const A = window.__atlas;
        const input = document.querySelector('#section-z');
        if (A.state.selected || A.internal.group.visible || !A.state.section) return false;
        for (const value of [input.min, input.max]) {
          input.value = value;
          input.dispatchEvent(new Event('input'));
          const cap = A.internal.section.mesh;
          const p = cap.geometry.attributes.position;
          if (!cap.visible || p.count < 10 || Math.abs(p.getZ(0) + Number(value)) > 0.0001) return false;
        }
        return true;
      });
      ok(`${key} section at both ends; clears unrelated organ`, valid);
      await p.click('.chip[data-id="20"]');
      ok(`${key} picking organ exits section`, await p.evaluate(() => !window.__atlas.state.section && window.__atlas.internal.group.visible));
    }
    await p.evaluate(() => { location.hash = 'tenderloin'; });
    await p.waitForFunction(() => window.__atlas.state.species === 'beef' && window.__atlas.state.selected === 11);
    ok('legacy beef link opens tenderloin', await p.evaluate(() => location.hash === '#beef/tenderloin'));
    await p.evaluate(() => { location.hash = 'pork/heart'; });
    await p.waitForFunction(() => window.__atlas.state.species === 'pork' && window.__atlas.state.selected === 21);
    ok('pork heart deep link', await p.evaluate(() => window.__atlas.internal.group.visible));
    ok('desktop no errors', errors.length === 0, errors.join(' | '));
    await p.close();
  }

  // ---- モバイル ----
  {
    const { p, errors } = await open(390, 844, true);
    await checkList(p);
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
    await p.tap('.chip[data-id="21"]');
    await sleep(1100);
    ok('tap heart keeps model and list in view', await p.evaluate(() => !scrollY && window.__atlas.state.selected === 21 && window.__atlas.internal.group.visible));
    await shot(p, 'mobile-heart.png');
    await p.tap('#to-detail');
    ok('detail shortcut', await p.evaluate(() => document.querySelector('#detail h2').getBoundingClientRect().bottom < innerHeight));
    await p.tap('#to-list');
    ok('return to model', await p.evaluate(() => !scrollY));
    await p.tap('[data-view="reset"]');
    await sleep(1000);
    const distance = () => p.evaluate(() => window.__atlas.controls.getDistance());
    const before = await distance();
    const left = await p.touchscreen.touchStart(140, 230);
    const right = await p.touchscreen.touchStart(250, 230);
    await left.move(100, 230);
    await right.move(290, 230);
    await right.end();
    await left.end();
    await sleep(400);
    ok('pinch zoom without accidental selection', await distance() < before && await p.evaluate(() => !window.__atlas.state.selected));
    await p.tap('[data-view="reset"]');
    await sleep(1000);
    await p.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    for (const key of ['beef', 'pork', 'chicken']) {
      await chooseSpecies(p, key);
      await checkList(p);
      await shot(p, `narrow-${key}.png`);
    }
    ok('mobile no errors', errors.length === 0, errors.join(' | '));
    await p.close();
  }
  await br.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
