// index.html の DATA から、レシピ表（docs/recipes_all.md）を書き出す
//   使い方： node tests/export_recipes.js
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = html.split('<script>')[1].split('</script>')[0];
const DATA = new Function(js.slice(0, js.indexOf('(function(){')) + ';return DATA;')();
const plain = s => s.replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
const it = id => { const i = DATA.items[id]; return (i.em.startsWith('css:') ? '' : i.em) + plain(i.name); };
const list = x => [].concat(x).map(it).join(' または ');
let md = '# 理科がったいパズル レシピ表（全ステージ）\n\nこのファイルは `node tests/export_recipes.js` で index.html の DATA から自動で作っています。直接は編集しないでください。\n';
for (const g of [3, 4, 5]) {
  md += `\n## ${g}年\n`;
  for (const st of DATA.stages.filter(s => s.grade === g)) {
    md += `\n### ${st.em} ${plain(st.unit)}：「${plain(st.title)}」\n置き場：${st.tray.map(it).join('／')}　ゴール：${st.goals.map(list).join(' と ')}\n\n| 材料A | 材料B | できるもの | 解説 |\n|---|---|---|---|\n`;
    for (const r of st.recipes) md += `| ${list(r.a)} | ${list(r.b)} | ${it(r.out)} | ${plain(r.say)} |\n`;
    if (st.hints.length) { md += `\n| 間違いやすい組み合わせ | ヒント |\n|---|---|\n`; for (const h of st.hints) md += `| ${list(h.a)} ＋ ${list(h.b)} | ${plain(h.say)} |\n`; }
  }
}
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'recipes_all.md'), md);
console.log('docs/recipes_all.md', md.split('\n').length, 'lines');
