import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const htmlPath = new URL('../../prototype/syncManagement/sync-management-v2.html', import.meta.url);
const html = readFileSync(fileURLToPath(htmlPath), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'prototype inline script exists');
new Function(script);

/** 创建可直接执行原型脚本的 jsdom 运行环境。
 * @returns {JSDOM} 已挂载完整原型 DOM 与脚本的 jsdom 实例。
 */
function createPrototypeDom() {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://127.0.0.1/sync-management-v2.html',
    pretendToBeVisual: true,
    beforeParse(window) {
      if (!window.matchMedia) {
        window.matchMedia = () => ({
          matches: false,
          media: '',
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false
        });
      }
    }
  });
  const { window } = dom;
  const { document } = window;
  document.querySelectorAll('dialog').forEach((dialog) => {
    if (!dialog.showModal) {
      dialog.showModal = () => dialog.setAttribute('open', '');
    }
    if (!dialog.close) {
      dialog.close = () => dialog.removeAttribute('open');
    }
  });
  return dom;
}

/** 校验某绑定在数据库统计与 Git 统计下的守恒不变式（兼容缺失语言文件场景）。
 * @param {Object<string, any>} dbStats 数据库统计对象。
 * @param {Object<string, any>} gitStats Git 远端统计对象。
 * @param {string} bindingId 绑定标识。
 * @returns {void} 任一守恒约束不满足时抛出断言错误。
 */
function assertGitStatisticsConservation(dbStats, gitStats, bindingId) {
  const sourceTotal = gitStats.sources.reduce((sum, source) => sum + source.entryCount, 0);
  assert.equal(sourceTotal, gitStats.totalEntries, `${bindingId}: sum of source entryCount equals git totalEntries`);

  gitStats.languages.forEach((lang) => {
    assert.equal(lang.translated + lang.untranslated, lang.totalEntries, `${bindingId}.${lang.code}: translated + untranslated equals totalEntries`);
    const langTotalFromSources = gitStats.sources.reduce((sum, source) => {
      const metric = source.languages[lang.code];
      return sum + (metric.hasFile ? source.entryCount : 0);
    }, 0);
    const langTranslatedFromSources = gitStats.sources.reduce((sum, source) => {
      const metric = source.languages[lang.code];
      return sum + (metric.hasFile ? metric.translated : 0);
    }, 0);
    const langUntranslatedFromSources = gitStats.sources.reduce((sum, source) => {
      const metric = source.languages[lang.code];
      return sum + (metric.hasFile ? metric.untranslated : 0);
    }, 0);
    assert.equal(langTotalFromSources, lang.totalEntries, `${bindingId}.${lang.code}: available source entry sum matches language totalEntries`);
    assert.equal(langTranslatedFromSources, lang.translated, `${bindingId}.${lang.code}: source translated sum matches language translated`);
    assert.equal(langUntranslatedFromSources, lang.untranslated, `${bindingId}.${lang.code}: source untranslated sum matches language untranslated`);
  });

  gitStats.sources.forEach((source) => {
    Object.entries(source.languages).forEach(([langCode, metric]) => {
      assert.ok(metric.translated >= 0 && metric.untranslated >= 0, `${bindingId}.${source.title}.${langCode}: non-negative counts`);
      if (!metric.hasFile) {
        assert.equal(metric.percent, null, `${bindingId}.${source.title}.${langCode}: missing file has null percent`);
        assert.equal(metric.translated, 0);
        assert.equal(metric.untranslated, 0);
      } else {
        assert.equal(metric.translated + metric.untranslated, source.entryCount, `${bindingId}.${source.title}.${langCode}: sum equals source entryCount`);
      }
    });
  });

  const expectedOverallTotal = gitStats.languages.reduce((sum, lang) => sum + lang.totalEntries, 0);
  assert.equal(gitStats.overall.totalEntries, expectedOverallTotal, `${bindingId}: overall totalEntries equals sum of language totals`);
  assert.equal(gitStats.overall.translated + gitStats.overall.untranslated, expectedOverallTotal, `${bindingId}: overall translated + untranslated equals total`);

  if (gitStats.isSynced) {
    assert.equal(gitStats.totalEntries, dbStats.languages[0].totalEntries, `${bindingId}: synced git totalEntries matches db`);
    gitStats.languages.forEach((gitLang, index) => {
      const dbLang = dbStats.languages[index];
      assert.equal(gitLang.totalEntries, dbLang.totalEntries, `${bindingId}.${gitLang.code}: synced totalEntries matches db`);
      assert.equal(gitLang.translated, dbLang.translated, `${bindingId}.${gitLang.code}: synced translated matches db`);
      assert.equal(gitLang.untranslated, dbLang.untranslated, `${bindingId}.${gitLang.code}: synced untranslated matches db`);
    });
  }
}

const dom = createPrototypeDom();
const { window } = dom;
const { document } = window;

try {
  // 1. 页签顺序、默认选中与 ARIA 切换校验
  const tabs = [...document.querySelectorAll('.detail-tabs .detail-tab')];
  assert.deepEqual(
    tabs.map((tab) => tab.textContent.trim()),
    ['数据库翻译状态', 'Git 翻译状态', '绑定关系', '权限管理'],
    'drawer tabs follow exact order with Git translation status at index 1'
  );
  assert.deepEqual(
    tabs.map((tab) => tab.dataset.tab),
    ['status', 'git-status', 'binding', 'permissions'],
    'drawer tab data-tab keys match contract'
  );

  // 2. 全部 10 条绑定的守恒不变式校验
  const rows = [...document.querySelectorAll('#bindingTable tbody tr')];
  assert.equal(rows.length, 10, 'all 10 demo bindings exist');
  rows.forEach((row) => {
    const profile = window.getBindingProfile(row);
    const dbStats = window.buildBindingStatistics(profile);
    const gitStats = window.buildGitBindingStatistics(profile, dbStats);
    assertGitStatisticsConservation(dbStats, gitStats, profile.bindingId);
  });

  // 3. 打开「待上传」且含未完成/0 词条异常及缺失语言文件的 bind-web-shared
  const webSharedRow = document.querySelector('#bindingTable tbody tr[data-binding-id="bind-web-shared"]');
  window.openDetailDrawer(webSharedRow);
  assert.equal(document.getElementById('detailDrawer').hidden, false, 'detail drawer opens');
  assert.equal(document.getElementById('detailStatusTab').getAttribute('aria-selected'), 'true', 'db status tab is selected by default');
  assert.equal(document.getElementById('detailGitStatusPanel').hidden, true, 'git status panel hidden before switching');

  document.getElementById('detailGitStatusTab').click();
  assert.equal(document.getElementById('detailGitStatusTab').getAttribute('aria-selected'), 'true', 'git status tab becomes selected');
  assert.equal(document.getElementById('detailGitStatusPanel').hidden, false, 'git status panel becomes visible');
  assert.equal(document.getElementById('detailStatusPanel').hidden, true, 'db status panel hides after switching');

  // 不应存在语种联动按钮或芯片
  assert.equal(document.querySelectorAll('#gitLanguageStats [data-action="select-git-language"]').length, 0, 'no language linkage buttons exist');
  assert.equal(document.getElementById('gitActiveLanguageChip'), null, 'no language filter chip exists');

  const gitPanelText = document.getElementById('detailGitStatusPanel').textContent;
  assert.match(gitPanelText, /b21f7d0/, 'snapshot banner shows remote HEAD commit id');
  assert.match(gitPanelText, /待上传/, 'snapshot banner shows current sync state label');
  assert.doesNotMatch(gitPanelText, /审核通过|术语库|公共库/, 'git status panel excludes database-only audit/glossary metrics');

  // 默认排序应把 0 词条异常来源放在第一行，每行应包含操作列“详情”按钮
  const firstSourceRow = document.querySelector('#gitSourceTableWrap tbody tr');
  assert.match(firstSourceRow.textContent, /sys_status_dic/, '0-entry anomaly source sorts first');
  assert.match(firstSourceRow.textContent, /异常 0 词条/, '0-entry anomaly row shows explicit empty marker');
  assert.equal(document.querySelector('#gitSourceTableWrap thead th:last-child').textContent.trim(), '操作', 'source table has action column');
  assert.equal(document.querySelectorAll('#gitSourceTableWrap tbody [data-action="open-git-source-detail"]').length, 7, 'each source row has detail button');

  // 缺失语言文件的来源 gui_integrate_sec_selfcheck 在西文、法文列应显示 "-"
  const missingLangRow = [...document.querySelectorAll('#gitSourceTableWrap tbody tr')].find((tr) => tr.textContent.includes('gui_integrate_sec_selfcheck'));
  assert.ok(missingLangRow, 'gui_integrate_sec_selfcheck row exists');
  const missingCells = [...missingLangRow.querySelectorAll('td')].map((td) => td.textContent.trim());
  // 列顺序: 来源(0), 类型(1), 词条数(2), 整体(3), 英(4), 俄(5), 西(6), 法(7), 中(8), 操作(9)
  assert.equal(missingCells[6], '-', 'missing spanish language file displays -');
  assert.equal(missingCells[7], '-', 'missing french language file displays -');
  assert.equal(missingCells[4], '100.0%', 'available english language file displays 100.0%');

  // 4. 筛选：勾选“仅看未完成 / 异常”、类型筛选与搜索
  const incompleteCheckbox = document.getElementById('gitSourceIncompleteOnly');
  incompleteCheckbox.checked = true;
  incompleteCheckbox.dispatchEvent(new window.Event('change', { bubbles: true }));
  const incompleteTitles = [...document.querySelectorAll('#gitSourceTableWrap tbody .git-source-title')].map((el) => el.textContent.trim());
  assert.equal(incompleteTitles.includes('common_alarm_dic'), false, 'complete source hidden when incompleteOnly is checked');
  assert.equal(incompleteTitles.includes('gui_integrate_sec_selfcheck'), true, 'source with missing language files included in incomplete/anomaly');

  const typeSelect = document.getElementById('gitSourceTypeFilter');
  typeSelect.value = 'dic';
  typeSelect.dispatchEvent(new window.Event('change', { bubbles: true }));
  const dicTitles = [...document.querySelectorAll('#gitSourceTableWrap tbody .git-source-title')].map((el) => el.textContent.trim());
  assert.deepEqual(dicTitles, ['sys_status_dic'], 'type=dic + incompleteOnly filters down to sys_status_dic');

  typeSelect.value = 'all';
  typeSelect.dispatchEvent(new window.Event('change', { bubbles: true }));
  incompleteCheckbox.checked = false;
  incompleteCheckbox.dispatchEvent(new window.Event('change', { bubbles: true }));

  const searchInput = document.getElementById('gitSourceSearch');
  searchInput.value = 'alarmconfig';
  searchInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  const searchedTitles = [...document.querySelectorAll('#gitSourceTableWrap tbody .git-source-title')].map((el) => el.textContent.trim());
  assert.deepEqual(searchedTitles, ['gui_integrate_alarmconfig'], 'search query matches module name');

  // 5. 点击“详情”打开 60% × 60% 词条状态模态框，验证条目数、查询、仅看未翻译
  const detailBtn = document.querySelector('#gitSourceTableWrap tbody [data-action="open-git-source-detail"][data-source-title="gui_integrate_alarmconfig"]');
  assert.ok(detailBtn, 'detail button for gui_integrate_alarmconfig exists');
  detailBtn.click();
  const detailDialog = document.getElementById('gitSourceDetailDialog');
  assert.equal(detailDialog.hasAttribute('open'), true, 'git source detail dialog opens');
  assert.match(html, /#gitSourceDetailDialog\.git-source-detail-dialog\s*\{[^}]*width:60vw;\s*height:60vh;/, 'dialog CSS enforces 60vw x 60vh');
  assert.doesNotMatch(detailDialog.textContent, /审核通过|术语库|公共库/, 'dialog excludes database audit/glossary fields');

  const modalRows = [...document.querySelectorAll('#gitEntryTableWrap tbody tr')];
  assert.equal(modalRows.length, 18, 'modal lists all 18 entries for gui_integrate_alarmconfig');

  // 校对弹窗内俄文未翻译单元格计数恰好等于该来源俄文未翻译数 (8)
  const russianMissingCount = modalRows.filter((tr) => tr.querySelectorAll('td')[4].textContent.trim() === '未翻译').length;
  assert.equal(russianMissingCount, 8, 'modal russian untranslated count matches source metric (8)');

  // 弹窗勾选“仅看未翻译”
  const entryOnlyCheckbox = document.getElementById('gitEntryUntranslatedOnly');
  entryOnlyCheckbox.checked = true;
  entryOnlyCheckbox.dispatchEvent(new window.Event('change', { bubbles: true }));
  const untranslatedModalRows = [...document.querySelectorAll('#gitEntryTableWrap tbody tr')];
  assert.ok(untranslatedModalRows.length > 0 && untranslatedModalRows.length < 18, 'only-untranslated filters down entries');
  assert.ok(untranslatedModalRows.every((tr) => tr.textContent.includes('未翻译')), 'every filtered row has untranslated language');

  // 弹窗搜索过滤
  entryOnlyCheckbox.checked = false;
  entryOnlyCheckbox.dispatchEvent(new window.Event('change', { bubbles: true }));
  const entrySearch = document.getElementById('gitEntrySearch');
  entrySearch.value = '#05';
  entrySearch.dispatchEvent(new window.Event('input', { bubbles: true }));
  const searchedModalRows = [...document.querySelectorAll('#gitEntryTableWrap tbody tr')];
  assert.equal(searchedModalRows.length, 1, 'modal search narrows down to matching entry #05');
  assert.match(searchedModalRows[0].textContent, /#05/);

  document.querySelector('#gitSourceDetailDialog [data-action="close-git-source-detail"]').click();
  assert.equal(detailDialog.hasAttribute('open'), false, 'detail dialog closes via button');

  // 打开缺失语言文件来源的详情，验证西文/法文列全显示 "-"
  searchInput.value = '';
  searchInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  document.querySelector('#gitSourceTableWrap tbody [data-action="open-git-source-detail"][data-source-title="gui_integrate_sec_selfcheck"]').click();
  const secRows = [...document.querySelectorAll('#gitEntryTableWrap tbody tr')];
  assert.equal(secRows.length, 8, 'gui_integrate_sec_selfcheck modal shows 8 entries');
  assert.ok(secRows.every((tr) => tr.querySelectorAll('td')[5].textContent.trim() === '-' && tr.querySelectorAll('td')[6].textContent.trim() === '-'), 'missing spanish & french columns show - in modal');
  document.querySelector('#gitSourceDetailDialog [data-action="close-git-source-detail"]').click();

  // 打开 0 词条异常来源的详情，验证空态提示
  document.querySelector('#gitSourceTableWrap tbody [data-action="open-git-source-detail"][data-source-title="sys_status_dic"]').click();
  assert.match(document.getElementById('gitEntryTableWrap').textContent, /0 词条/, '0-entry source modal shows empty diagnostic message');
  document.querySelector('#gitSourceDetailDialog [data-action="close-git-source-detail"]').click();

  // 6. 非同步发版安全场景 bind-checkout（本地待提交）：Git 远端全部 100.0%，数据库侧仍有缺译
  const checkoutRow = document.querySelector('#bindingTable tbody tr[data-binding-id="bind-checkout"]');
  window.openDetailDrawer(checkoutRow);
  const checkoutDbStats = window.buildBindingStatistics(window.getBindingProfile(checkoutRow));
  assert.ok(checkoutDbStats.overall.untranslated > 0, 'bind-checkout database stats have untranslated entries');
  const checkoutBadges = [...document.querySelectorAll('#gitLanguageStats .git-badge')].map((el) => el.textContent.trim());
  assert.ok(checkoutBadges.every((text) => text === '✓ 全部完成'), 'bind-checkout git remote languages are all 100% complete');

  // 7. 已同步一致场景 bind-portal
  const portalRow = document.querySelector('#bindingTable tbody tr[data-binding-id="bind-portal"]');
  window.openDetailDrawer(portalRow);
  assert.match(document.getElementById('gitStatusBanner').textContent, /已同步.*保持一致/, 'bind-portal banner confirms consistency with database');

  // 8. 键盘左右箭头在 4 个抽屉页签间切换
  document.getElementById('detailStatusTab').focus();
  document.getElementById('detailStatusTab').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(document.getElementById('detailGitStatusTab').getAttribute('aria-selected'), 'true', 'ArrowRight from status moves to git-status');

  // 9. 推送完成后状态变为 synced 且抽屉仍打开时，Git 翻译状态同步重绘并与数据库一致
  window.openDetailDrawer(webSharedRow);
  document.getElementById('detailGitStatusTab').click();
  const demoTask = window.eval("(() => { const t = { id: 'sync-test-1', bindingId: 'bind-web-shared', operation: 'push', state: 'running', hasConflicts: false, advanceCommitTopology: true }; tasks.push(t); return t; })()");
  window.finishPipeline(demoTask, webSharedRow, false);
  assert.equal(webSharedRow.dataset.state, 'synced', 'binding row becomes synced after pipeline finish');
  assert.match(document.getElementById('gitStatusBanner').textContent, /已同步.*保持一致/, 'open git status tab refreshes to synced banner');
  const syncedDb = window.buildBindingStatistics(window.getBindingProfile(webSharedRow));
  const syncedGit = window.buildGitBindingStatistics(window.getBindingProfile(webSharedRow), syncedDb);
  assertGitStatisticsConservation(syncedDb, syncedGit, 'bind-web-shared-after-sync');

  console.log('sync-management-git-status-check: all assertions passed');
} finally {
  window.close();
}
