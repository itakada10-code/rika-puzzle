// 理科がったいパズルの動作テスト
//   使い方： cd rika-puzzle && node tests/test.js
//   （tests/shots/ にスクリーンショットを保存する）
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ✔', msg); } else { fail++; console.log('  ✘', msg); } };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, r) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, () => res(srv));
  });
}

async function center(page, sel) { await page.locator(sel).first().scrollIntoViewIfNeeded(); const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
async function touchDrag(page, cdp, fromSel, toSel) {
  const a = await center(page, fromSel), b = await center(page, toSel);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(350);
  await settle(page);
}
// 成長や クリアの まどが 出たら とじる（テストを すすめるため）
async function settle(page) {
  for (let i = 0; i < 4; i++) {
    const q = await page.evaluate(() => window.__rika.Q);
    if (!q && !(await page.locator('.ov').count())) return;
    await page.waitForSelector('.ov', { timeout: 2000 }).catch(() => {});
    lastOverlay.push(await page.locator('.ov').innerText().catch(() => ''));
    if (keepOverlay) return;
    await page.locator('.ov .btn').last().click().catch(() => {});
    await page.waitForTimeout(300);
  }
}
let lastOverlay = [], keepOverlay = false;
async function tap(page, sel) { const c = await center(page, sel); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(60); }
const cells = page => page.evaluate(() => window.__rika.P.cells.slice());
const sayText = page => page.locator('#say').innerText();
async function closeOverlays(page) {
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(1000);
    const btn = page.locator('.ov .btn').last();
    if (await btn.count()) await btn.click(); else break;
  }
}
// 盤面上の id のマスの番号
const idx = async (page, id) => (await cells(page)).indexOf(id);

// 「タップで選ぶ → もう1つタップ」で合体
async function tapMerge(page, aSel, bSel) { await tap(page, aSel); await tap(page, bSel); await page.waitForTimeout(80); await settle(page); }
const T = id => `[data-tray="${id}"] .item`;
const C = i => `.cell[data-i="${i}"]`;

async function playStage(page, id, steps) {
  await page.evaluate(() => {}); // noop
  for (const [a, b] of steps) {
    // a：盤面の id（なければ置き場から盤面に出す）、b：置き場の id
    let i = await idx(page, a);
    if (i < 0) { const e = await idx(page, null); await tapMerge(page, T(a), C(e)); i = e; }
    const bi = await idx(page, b);
    await tapMerge(page, T(b), C(i));
  }
}

(async () => {
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/index.html`;
  const browser = await chromium.launch();
  const external = [];
  const errors = [];

  // ===== 1. 携帯（縦）で基本操作 =====
  console.log('\n[携帯・縦] iPhone SE 第3世代（375×667）で 通しプレイ');
  const phone = await browser.newContext({ ...devices['iPhone SE (3rd gen)'], serviceWorkers: 'block' });
  const page = await phone.newPage();
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) external.push(r.url()); });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  const cdp = await phone.newCDPSession(page);
  await page.goto(base);
  await page.waitForTimeout(400);
  ok(await page.locator('text=はじめまして').count() === 1, 'ホームに はじめての あいさつが 出る');
  await page.screenshot({ path: `${SHOTS}/01_phone_home.png` });

  await tap(page, '[data-act="select"]');
  await page.screenshot({ path: `${SHOTS}/02_phone_select.png` });
  await tap(page, '[data-stage="plant"]');
  await page.waitForTimeout(300);

  // タッチで ドラッグ：置き場 → 空きマス
  await touchDrag(page, cdp, T('tane'), C(0));
  ok((await cells(page))[0] === 'tane', 'タッチの ドラッグで たねを 盤面に おける');
  // タッチで ドラッグ合体：つち → たね
  await touchDrag(page, cdp, T('tsuchi'), C(0));
  ok((await cells(page))[0] === 'maita', 'タッチの ドラッグで つち＋たね → まいた たね');
  ok((await sayText(page)).includes('つちに まいたよ'), '合体の 解説が 1行 出る');
  // タップ合体
  await tapMerge(page, T('mizu'), C(0));
  ok((await cells(page))[0] === 'me', 'タップ→タップで 水＋まいた たね → め');
  await page.screenshot({ path: `${SHOTS}/03_phone_merge_ok.png` });
  // 失敗：め＋つち → 個別ヒント、盤面は そのまま
  await touchDrag(page, cdp, T('tsuchi'), C(0));
  ok((await cells(page))[0] === 'me', '失敗したら 元のまま（めは きえない）');
  ok((await sayText(page)).includes('もう つちに うわって いるよ'), 'よくある 間違いに 個別ヒントが 出る');
  await page.waitForTimeout(300);
  ok(await page.locator('.ghost').count() === 0, 'ドラッグした アイテムは 置き場に もどる');
  await page.screenshot({ path: `${SHOTS}/04_phone_hint.png` });
  // 盤面どうしの ドラッグ合体 と 一般ヒント
  await tapMerge(page, T('tane'), C(5));
  await touchDrag(page, cdp, C(5), C(0));
  ok((await cells(page))[5] === 'tane' && (await cells(page))[0] === 'me', '盤面どうしで 失敗しても 両方 のこる');
  ok((await sayText(page)).length > 0, '一般の ヒントが 出る');
  // 3回つづけて 失敗 → つぎの 手の ヒント
  await touchDrag(page, cdp, C(5), C(0));
  await touchDrag(page, cdp, C(5), C(0));
  ok((await sayText(page)).includes('かさねて みたら'), '3回 つづけて 失敗すると、つぎに できる 組み合わせを 教える');
  // ゴミばこ
  await touchDrag(page, cdp, C(5), '#trash');
  ok((await cells(page))[5] === null, 'ゴミばこに ドラッグして かたづけられる');
  // のこりを タップで 進めて クリア
  for (const care of ['hikari', 'mizu', 'hikari', 'hikari', 'mizu']) await tapMerge(page, T(care), C(0));
  keepOverlay = true; lastOverlay = [];
  await tapMerge(page, T('hikari'), C(0));
  ok((await cells(page))[0] === 'tane2', '植物：たくさんの たね まで 育つ');
  ok(await page.locator('.ov:has-text("クリア")').count() === 1, '植物ステージ クリアの まどが 出る');
  await page.screenshot({ path: `${SHOTS}/05_phone_clear.png` });
  keepOverlay = false; await page.locator('.ov .btn').last().click(); await settle(page);
  ok(lastOverlay.length > 0, 'キャラの 成長の まどが 出た');

  // ===== 1b. 「指を はなした」合図が とどかなくても かたまらない（iPhoneで おきた 不具合の 再発ぼうし） =====
  await tap(page, '[data-act="select"]'); await tap(page, '[data-stage="insect"]'); await page.waitForTimeout(250);
  await page.evaluate(() => { const el = document.querySelector('[data-tray="tamago"] .item'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 77, pointerType: 'touch', clientX: 10, clientY: 10 })); });
  await tapMerge(page, T('tamago'), C(11));
  ok((await cells(page))[11] === 'tamago', '「はなした」合図が 1回 とどかなくても、つぎの タップで ふつうに うごく');
  await touchDrag(page, cdp, C(11), '#trash');
  await page.evaluate(() => { const el = document.querySelector('[data-tray="tamago"] .item'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 78, pointerType: 'touch', clientX: 10, clientY: 10 })); });
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
  ok((await page.evaluate(() => window.__rika.D)) === null, 'アプリを 切りかえたら、とちゅうの そうさは とりけされる');
  await tap(page, '[data-act="select"]'); await tap(page, '[data-stage="plant"]'); await page.waitForTimeout(250);
  await tap(page, '[data-act="select"]');

  // ===== 2. 再読み込みで つづきから =====
  await page.reload(); await page.waitForTimeout(400);
  const st = await page.evaluate(() => window.__rika.S);
  ok(st.cleared.plant === true && Object.keys(st.seen).length === 8, '再読み込みしても クリアと ずかんが のこる');
  await tap(page, '[data-act="select"]');
  ok(await page.locator('[data-stage="plant"] .done:has-text("✅")').count() === 1, 'クリアした ステージに ✅');
  await tap(page, '[data-stage="plant"]'); await page.waitForTimeout(200);
  ok((await cells(page))[0] === 'tane2', '再読み込みしても 盤面が のこる');
  await tap(page, '[data-act="select"]');

  // ===== 3. のこりの ステージを ぜんぶ クリア =====
  async function enter(id) {
    await settle(page);
    if (!(await page.locator(`[data-stage="${id}"]`).count())) { await tap(page, '[data-act="select"]'); await settle(page); }
    await tap(page, `[data-stage="${id}"]`); await page.waitForTimeout(250);
    if (!(await page.locator('#board').count())) console.log('    (enter failed)', await page.locator('.ov').innerText().catch(()=>'no overlay'));
  }
  async function put(id) { const e = await idx(page, null); await tapMerge(page, T(id), C(e)); return e; }
  async function mergeTo(trayId, boardId) { const i = await idx(page, boardId); await tapMerge(page, T(trayId), C(i)); }

  await enter('insect');
  await put('tamago'); await mergeTo('jikan', 'tamago'); await mergeTo('kyabetsu', 'youchu'); await mergeTo('jikan', 'youchu2');
  // さなぎに 葉 → ヒント
  await mergeTo('kyabetsu', 'sanagi');
  ok((await sayText(page)).includes('なにも 食べないよ'), 'こん虫：さなぎ＋葉 で「さなぎは なにも 食べないよ」');
  await mergeTo('jikan', 'sanagi');
  ok((await idx(page, 'chou')) >= 0, 'こん虫：たまご → よう虫 → さなぎ → チョウ');
  await put('hara'); await mergeTo('ashi', 'hara');
  ok((await sayText(page)).includes('あしは むねに ついているよ'), 'こん虫：あし＋はら で「あしは むねに ついているよ」');
  await put('mune'); await mergeTo('ashi', 'mune'); await mergeTo('atama', 'muneashi');
  // 盤面どうし：あたまとむね ← はら（盤面）
  await touchDrag(page, cdp, C(await idx(page, 'hara')), C(await idx(page, 'atamamune')));
  ok((await idx(page, 'karada')) >= 0, 'こん虫：あたま・むね・はら → こん虫の 体（盤面どうしの ドラッグ）');
  // もう1つの じゅんばん：むね＋あし → ＋はら → ＋あたま
  await put('mune'); await mergeTo('ashi', 'mune'); await mergeTo('hara', 'muneashi');
  ok((await idx(page, 'munehara')) >= 0, 'こん虫：むね＋はら の じゅんばんでも 作れる');
  await mergeTo('atama', 'munehara');
  await page.screenshot({ path: `${SHOTS}/06_phone_insect.png` });
  await closeOverlays(page);
  ok((await page.evaluate(() => window.__rika.S.cleared.insect)) === true, 'こん虫ステージ クリア');
  await tap(page, '[data-act="select"]');

  await enter('denki');
  await put('denchi'); await mergeTo('dousen', 'denchi');
  await mergeTo('dousen', 'dd');
  ok((await sayText(page)).includes('あぶないよ'), '電気：ショートの 危険を 伝える ヒント');
  await mergeTo('mame', 'dd');
  await mergeTo('gomu', 'kairo');
  ok((await sayText(page)).includes('ゴムは 電気を 通さないよ'), '電気：回路＋わゴム で ヒント');
  await mergeTo('kugi', 'kairo');
  await closeOverlays(page);
  ok((await page.evaluate(() => window.__rika.S.cleared.denki)) === true, '電気：鉄くぎでも 明かりが ついて クリア');
  for (const m of ['alumi', 'juuen', 'dousen']) { await put('denchi'); await mergeTo('dousen', 'denchi'); await mergeTo('mame', 'dd'); await mergeTo(m, 'kairo'); }
  await page.screenshot({ path: `${SHOTS}/07_phone_denki.png` });
  await closeOverlays(page);
  await tap(page, '[data-act="select"]');

  await enter('water');
  await put('mizu'); await mergeTo('hiyasu', 'mizu');
  ok((await idx(page, 'koori')) >= 0, '水：水＋冷やす → 氷');
  await mergeTo('hiyasu', 'koori');
  ok((await sayText(page)).includes('氷の ままだよ') || (await sayText(page)).includes('の ままだよ'), '水：氷＋冷やす で ヒント');
  await mergeTo('netsu', 'koori'); await mergeTo('netsu', 'mizu'); await mergeTo('netsu', 'futtou');
  await mergeTo('hiyasu', 'jouki');
  ok((await page.locator('#say').innerText()).includes('小さな 水の つぶ'), '水：ゆげは「小さな 水の つぶ」と 説明する');
  await mergeTo('netsu', 'yuge'); await mergeTo('hiyasu', 'jouki'); await mergeTo('hiyasu', 'yuge');
  await put('mizu'); await mergeTo('netsu', 'mizu'); await mergeTo('hiyasu', 'futtou');
  await page.screenshot({ path: `${SHOTS}/08_phone_water.png` });
  await closeOverlays(page);
  ok((await page.evaluate(() => window.__rika.S.cleared.water)) === true, '水の すがたステージ クリア');

  // ===== 3b. のこりの ステージ（4年・5年）を 自動で ぜんぶ 遊ぶ（レシピどおりに 作れるか） =====
  const restIds = await page.evaluate(() => DATA.stages.map(s => s.id).filter(id => !['plant','insect','denki','water'].includes(id)));
  for (const sid of restIds) {
    await enter(sid);
    let fails = 0, steps = 0;
    for (; steps < 80; steps++) {
      const act = await page.evaluate(() => {
        const R = window.__rika, st = R.ST, P = R.P, board = P.cells;
        const count = id => board.filter(x => x === id).length;
        const avail = (id, two) => st.tray.includes(id) || count(id) >= (two ? 2 : 1);
        function next(id, depth, seen) {
          if (depth > 10 || seen.has(id)) return null;
          seen = new Set(seen); seen.add(id);
          for (const r of st.recipes.filter(r => r.out === id)) for (const a of [].concat(r.a)) for (const b of [].concat(r.b)) {
            const aa = avail(a), bb = avail(b, a === b);
            if (aa && bb) return { a, b, out: r.out };
            if (!aa) { const x = next(a, depth + 1, seen); if (x) return x; }
            if (!bb) { const x = next(b, depth + 1, seen); if (x) return x; }
          }
          return null;
        }
        for (const r of st.recipes) { if (P.made.includes(r.out)) continue; const x = next(r.out, 0, new Set()); if (x) return x; }
        return null;
      });
      if (!act) break;
      let c = await cells(page);
      // 盤面が いっぱいなら、いま つかわない ものを かたづける
      if (c.filter(x => !x).length < 2) {
        const keep = new Set([act.a, act.b]);
        for (let i = 0; i < c.length && c.filter(x => !x).length < 3; i++) if (c[i] && !keep.has(c[i])) { await tapMerge(page, C(i), '#trash'); c = await cells(page); }
      }
      let ai = c.indexOf(act.a), bi = act.a === act.b ? c.indexOf(act.b, ai + 1) : c.indexOf(act.b);
      if (ai >= 0 && bi >= 0) await tapMerge(page, C(bi), C(ai));
      else if (ai >= 0) await tapMerge(page, T(act.b), C(ai));
      else if (bi >= 0) await tapMerge(page, T(act.a), C(bi));
      else { const e = c.indexOf(null); await tapMerge(page, T(act.a), C(e)); await tapMerge(page, T(act.b), C(e)); }
      const made = await page.evaluate(o => window.__rika.P.made.includes(o), act.out);
      if (!made) { fails++; console.log('    ?', sid, JSON.stringify(act), await sayText(page)); if (fails > 3) break; }
    }
    await settle(page);
    const res = await page.evaluate(id => { const st = DATA.stages.find(s => s.id === id), P = window.__rika.P; const outs = [...new Set(st.recipes.map(r => r.out))].filter(o => !st.tray.includes(o)); return { cleared: !!window.__rika.S.cleared[id], missing: outs.filter(o => !window.__rika.S.seen[o]) }; }, sid);
    ok(res.cleared && res.missing.length === 0 && fails === 0, `${sid}：クリアでき、ずかんが ぜんぶ うまる（${steps}手${res.missing.length ? '、のこり ' + res.missing.join(',') : ''}）`);
    await tap(page, '[data-act="select"]');
  }

  const s2 = await page.evaluate(() => window.__rika.S);
  const total = await page.evaluate(() => { let n = new Set(); for (const st of DATA.stages) for (const r of st.recipes) if (!st.tray.includes(r.out)) n.add(r.out); return n.size; });
  ok(Object.keys(s2.seen).length === total, `ずかんが ぜんぶ うまる（${Object.keys(s2.seen).length}/${total}）`);
  ok(s2.exp >= 80, `キャラが はかせまで 育つ（けいけんち ${s2.exp}）`);
  await tap(page, '[data-act="home"]');
  await page.waitForTimeout(300);
  ok(await page.locator('.lv:has-text("はかせ")').count() === 1, 'ホームで はかせに なっている');
  await page.screenshot({ path: `${SHOTS}/09_phone_home_hakase.png` });
  await tap(page, '[data-act="zukan"]');
  ok(await page.locator('.zk-card.unk').count() === 0, 'ずかんに「？」が のこっていない');
  await page.screenshot({ path: `${SHOTS}/10_phone_zukan.png` });

  // おうちの人メニュー（長おし）
  await tap(page, '[data-act="home"]');
  const g = await center(page, '#gear');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: g.x, y: g.y }] });
  await page.waitForTimeout(700);
  ok(await page.locator('.ov:has-text("おうちの人")').count() === 0, 'おうちの人メニューは 短い おしでは 開かない');
  await page.waitForTimeout(1500);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok(await page.locator('.ov:has-text("おうちの人")').count() === 1, '2びょう 長おしで おうちの人メニューが 開く');
  await page.screenshot({ path: `${SHOTS}/11_phone_parent.png` });
  await page.locator('[data-g="4"]').click();
  await page.locator('.ov .btn:has-text("とじる")').click();
  await tap(page, '[data-act="select"]');
  ok(await page.locator('.grade-h').count() === 1 && (await page.locator('.grade-h').innerText()).includes('4'), '「4年のみ」に すると 4年だけ 表示');

  // 次の日：おはよう ボーナス
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('rikaPuzzle.v1')); s.lastDay = '2000-01-01'; localStorage.setItem('rikaPuzzle.v1', JSON.stringify(s)); });
  await page.reload(); await page.waitForTimeout(300);
  ok(await page.locator('text=あいたかったよ').count() === 1, '何日か あいても「あいたかったよ」だけ（罰なし）');

  // localStorage が つかえなくても 動く
  const ctxNoLS = await browser.newContext({ ...devices['iPhone SE (3rd gen)'], serviceWorkers: 'block' });
  const pNoLS = await ctxNoLS.newPage();
  await pNoLS.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  const errNoLS = []; pNoLS.on('pageerror', e => errNoLS.push(e.message));
  await pNoLS.goto(base); await pNoLS.waitForTimeout(300);
  ok(errNoLS.length === 0 && await pNoLS.locator('[data-act="select"]').count() === 1, 'localStorage が つかえなくても エラーなく 遊べる');
  await ctxNoLS.close();

  // ===== 4. いろいろな 画面サイズで 崩れないか =====
  const sizes = [
    ['iPhone SE3 縦', devices['iPhone SE (3rd gen)']],
    ['iPhone SE3 横', devices['iPhone SE (3rd gen) landscape']],
    ['iPhone 15 縦', devices['iPhone 15']],
    ['iPhone 15 横', devices['iPhone 15 landscape']],
    ['Galaxy S24 縦', devices['Galaxy S24']],
    ['Galaxy S24 横', devices['Galaxy S24 landscape']],
    ['iPad 縦', devices['iPad (gen 7)']],
    ['iPad 横', devices['iPad (gen 7) landscape']],
    ['Galaxy Tab S9 縦', devices['Galaxy Tab S9']],
    ['Galaxy Tab S9 横', devices['Galaxy Tab S9 landscape']],
  ];
  for (const [name, dev] of sizes) {
    console.log(`\n[表示] ${name}（${dev.viewport.width}×${dev.viewport.height}）`);
    const ctx = await browser.newContext({ ...dev, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    p.on('request', r => { if (!r.url().startsWith('http://127.0.0.1')) external.push(r.url()); });
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(base); await p.waitForTimeout(300);
    const slug = name.replace(/\s/g, '_');
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.screenshot({ path: `${SHOTS}/size_${slug}_home.png` });
    await p.locator('[data-act="select"]').click();
    await p.locator('[data-stage="denki"]').click();   // いちばん 置き場が 多い ステージ
    await p.waitForTimeout(400);
    for (const id of ['denchi', 'dousen']) { const e = await p.evaluate(() => window.__rika.P.cells.indexOf(null)); await p.locator(T(id)).click(); await p.locator(C(e)).click(); }
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => {
      const vw = innerWidth, vh = innerHeight, out = [];
      const all = [...document.querySelectorAll('.cell, .tray .titem, .trash, .topbar .btn, .msg .bubble')];
      for (const el of all) { const r = el.getBoundingClientRect(); if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.push(el.className); }
      const tile = document.querySelector('.cell').getBoundingClientRect();
      const tt = document.querySelector('.tray .titem').getBoundingClientRect();
      const btn = document.querySelector('.topbar .btn').getBoundingClientRect();
      // 重なり：盤面と置き場
      const b = document.querySelector('.board').getBoundingClientRect(), t = document.querySelector('.tray').getBoundingClientRect(), s = document.querySelector('.msg').getBoundingClientRect();
      const inter = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top);
      return { out, tile: Math.round(tile.width), tt: Math.round(tt.width), btn: Math.round(Math.min(btn.width, btn.height)), overlap: inter(b, t) || inter(b, s) || inter(s, t) };
    });
    ok(m.out.length === 0, `画面の 外に はみ出す 部分が ない${m.out.length ? '：' + m.out.join(',') : ''}`);
    ok(m.tile >= 64 && m.tt >= 64 && m.btn >= 64, `タッチ部分が 64px 以上（盤面 ${m.tile}px／置き場 ${m.tt}px／ボタン ${m.btn}px）`);
    ok(!m.overlap, 'お題・盤面・置き場が 重ならない');
    await p.screenshot({ path: `${SHOTS}/size_${slug}_puzzle.png` });
    await ctx.close();
  }

  console.log('\n[そのほか]');
  ok(external.length === 0, `外部への 通信が 0件${external.length ? '：' + external.join(' ') : ''}`);
  const realErr = errors.filter(e => !/manifest|favicon|Service Worker registration blocked/i.test(e));
  ok(realErr.length === 0, `エラーが ない${realErr.length ? '：' + realErr.join(' / ') : ''}`);

  // オフライン：ホーム画面アプリとして 一度 開いたあと、電波が なくても 開ける
  const ctxSW = await browser.newContext({ ...devices['iPhone 15'] });
  const pSW = await ctxSW.newPage();
  await pSW.goto(base);
  await pSW.evaluate(() => navigator.serviceWorker.ready);
  await pSW.reload(); await pSW.waitForTimeout(500);
  await ctxSW.setOffline(true);
  await pSW.reload(); await pSW.waitForTimeout(500);
  ok(await pSW.locator('[data-act="select"]').count() === 1, '一度 開いたあとは、電波が なくても 開ける（Service Worker）');
  await ctxSW.close();

  await browser.close(); srv.close();
  console.log(`\n結果：${pass} 件 OK、${fail} 件 NG`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
