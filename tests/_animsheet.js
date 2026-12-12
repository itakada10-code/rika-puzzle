const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{ width:1400, height:900 }, deviceScaleFactor:1 });
  await p.goto('file://' + process.cwd() + '/index.html'); await p.waitForTimeout(400);
  const ids = process.argv[2].split(','), frac = +(process.argv[3]||0.7);
  await p.evaluate(([ids, frac]) => {
    document.body.innerHTML = '<div id="sheet" style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;background:#fff"></div>';
    const A = window.__rika.ANIM, sheet = document.getElementById('sheet');
    for (const id of ids) A[id].forEach((sc, k) => {
      const wrap = document.createElement('div'); wrap.style.cssText = 'width:336px;font:12px sans-serif';
      const svg = document.createElementNS("http://www.w3.org/2000/svg","svg"); svg.setAttribute("viewBox","0 0 320 200"); svg.setAttribute("width","336"); svg.setAttribute("height","210"); svg.style.border='1px solid #ccc';
      wrap.appendChild(svg); const c = document.createElement('div'); c.textContent = id + k + ': ' + sc.cap.replace(/\{([^|]+)\|[^}]+\}/g,'$1'); wrap.appendChild(c); sheet.appendChild(wrap);
      const g = document.createElementNS("http://www.w3.org/2000/svg","g"); svg.appendChild(g);
      const u = sc.build(g, { ctl:document.createElement("div") }); const D = isFinite(sc.dur) ? sc.dur : 6;
      for (let t = 0; t <= D*frac; t += 0.05) u(t);
    });
  }, [ids, frac]);
  await p.locator('#sheet').screenshot({ path: process.argv[4] });
  await b.close();
})();
