// アイコンPNGを作る（キャラクターの形をブラウザで描いて保存）
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) {
    await p.setViewportSize({ width: size, height: size });
    const u = size / 10;
    await p.setContent(`<html><body style="margin:0"><div style="width:${size}px;height:${size}px;background:radial-gradient(circle at 30% 20%,#fffaf0,#ffd98a);position:relative;overflow:hidden">
      <div style="position:absolute;left:50%;top:56%;width:${6*u}px;height:${5.3*u}px;transform:translate(-50%,-50%);border-radius:50% 50% 46% 46%/58% 58% 42% 42%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.75) 0 12%,transparent 13%),#93df78;box-shadow:inset ${-.35*u}px ${-.45*u}px 0 rgba(0,0,0,.08)">
        <div style="position:absolute;top:42%;left:30%;width:12%;height:16%;background:#3a2a22;border-radius:50%"></div>
        <div style="position:absolute;top:42%;right:30%;width:12%;height:16%;background:#3a2a22;border-radius:50%"></div>
        <div style="position:absolute;top:60%;left:15%;width:14%;height:9%;background:#ff9aa8;border-radius:50%;opacity:.7"></div>
        <div style="position:absolute;top:60%;right:15%;width:14%;height:9%;background:#ff9aa8;border-radius:50%;opacity:.7"></div>
        <div style="position:absolute;left:43%;top:60%;width:14%;height:9%;border-bottom:${.12*u*1.6}px solid #3a2a22;border-radius:0 0 50% 50%"></div>
      </div>
      <div style="position:absolute;left:50%;top:${0.4*u}px;transform:translateX(-50%);font-size:${2.4*u}px;line-height:1">🌱</div>
    </div></body></html>`);
    await p.waitForTimeout(100);
    await p.screenshot({ path: path.join(__dirname, '..', 'icons', name + '.png') });
  }
  await b.close();
})();
