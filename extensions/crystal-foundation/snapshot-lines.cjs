'use strict';
// Count line edits for one snapshot, never send source to the navigation webview.
// Bound both allocation and LCS work on large, dissimilar saves.
function lines(text) {
  return text?.match(/[^\n]*\n|[^\n]+$/g) || [];
}
function totals(rows) {
  let plus = 0, minus = 0, budget = 2000000;
  for (const row of rows) {
    const a = lines(row.old), b = lines(row.current);
    let i = 0, m = a.length, n = b.length;
    while (i < m && i < n && a[i] === b[i]) i++;
    while (m > i && n > i && a[m - 1] === b[n - 1]) { m--; n--; }
    budget -= (m - i) * (n - i);
    if (budget < 0) return;
    const best = new Uint32Array(n - i + 1);
    for (let x = i; x < m; x++) {
      let diagonal = 0;
      for (let j = 1; j <= n - i; j++) {
        const prev = best[j];
        best[j] = a[x] === b[i + j - 1] ? diagonal + 1 : Math.max(prev, best[j - 1]);
        diagonal = prev;
      }
    }
    plus += n - i - best[n - i];
    minus += m - i - best[n - i];
  }
  return { plus, minus };
}
module.exports = { totals };
