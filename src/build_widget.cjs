'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ORIG_PATH = path.join(ROOT, 'app', 'lib', 'xiaoke-widget.orig.js');
const OUT_PATH = path.join(ROOT, 'app', 'lib', 'xiaoke-widget.js');
const { DIALOGUE_POOLS } = require(path.join(ROOT, 'src', 'dialogues.cjs'));

let code = fs.readFileSync(ORIG_PATH, 'utf8');

function replaceOnce(target, replacement, label) {
  const idx = code.indexOf(target);
  if (idx < 0) {
    throw new Error(`[build_widget] Anchor not found: ${label}`);
  }
  code = code.slice(0, idx) + replacement + code.slice(idx + target.length);
  console.log(`[build_widget] Patched: ${label}`);
}

// 1. Inject role-aware palette & dialogue helper right after the opening IIFE
const helperBlock = `
  // ===== AGY_4IN1_PET_HELPERS =====
  var __XK_ROLE_QUOTES = (typeof window !== 'undefined' && window.__XIAOKE_INIT_DIALOGUES__)
    ? window.__XIAOKE_INIT_DIALOGUES__
    : ${JSON.stringify(DIALOGUE_POOLS)};
  var __XK_ROLE_PALETTES = {
    xiaoke:   { stroke: '#d97757', fill: '#faf9f5', text: '#8a5a44', line1: '#8a5a44', line3: '#755743', sub: '#a09d96', font: 'inherit' },
    whale:    { stroke: '#203170', fill: '#ffffff', text: '#203170', line1: '#203170', line3: '#2f4488', sub: '#536ba9', font: '"Microsoft YaHei UI", "PingFang SC", sans-serif' },
    hajimi:   { stroke: '#6d4aff', fill: '#faf8ff', text: '#312e81', line1: '#4c1d95', line3: '#4338ca', sub: '#6d6a8a', font: '"Microsoft YaHei UI", "PingFang SC", sans-serif' },
    gptniang: { stroke: '#6f61a0', fill: '#faf8fe', text: '#443a63', line1: '#443a63', line3: '#6f61a0', sub: '#8a80a8', font: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }
  };
  function __xkRoleFamily(roleId) {
    var id = String(roleId || '');
    if (id.indexOf('builtin-hajimi') === 0) return 'hajimi';
    if (id.indexOf('builtin-gptniang') === 0) return 'gptniang';
    if (id.indexOf('builtin-whale') === 0) return 'whale';
    return 'xiaoke';
  }
  function __xkCurrentRoleId() {
    try {
      if (typeof currentRole !== 'undefined' && currentRole && currentRole.id) return currentRole.id;
    } catch (e) {}
    try { return localStorage.getItem('dshxk-role') || 'default'; } catch (e) { return 'default'; }
  }
  function __xkApplyRolePalette(roleId) {
    try {
      var fam = __xkRoleFamily(roleId);
      var p = __XK_ROLE_PALETTES[fam] || __XK_ROLE_PALETTES.xiaoke;
      var sid = 'dshxkv-agy-role-palette';
      var el = document.getElementById(sid);
      if (!el) {
        el = document.createElement('style');
        el.id = sid;
        (document.head || document.documentElement).appendChild(el);
      }
      var baseStyle = '.dshxkv-text .dshxkv-trow { text-align: center !important; text-wrap: balance; }';
      if (fam === 'xiaoke') {
        el.textContent = baseStyle;
      } else {
        var extraPop = '';
        if (fam === 'whale' || fam === 'gptniang') {
          extraPop = '.dshxkv-pop { left: -10% !important; top: -4% !important; }';
        } else if (fam === 'hajimi') {
          extraPop = '.dshxkv-pop { left: -11% !important; top: -4% !important; }';
        }
        el.textContent = [
          baseStyle,
          extraPop,
          '.dshxkv-pop .dshxkv-bshape, .dshxkv-pop .dshxkv-b1, .dshxkv-pop .dshxkv-b2, .dshxkv-minipop .dshxkv-bshape { fill: ' + p.fill + ' !important; stroke: ' + p.stroke + ' !important; }',
          '.dshxkv-text { color: ' + p.text + '; font-family: ' + p.font + ' !important; }'
        ].join('\\n');
      }
      var rows = document.querySelectorAll('.dshxkv-trow[data-xk-orig-col]');
      for (var ri = 0; ri < rows.length; ri++) {
        rows[ri].style.color = __xkRemapFactoryColor(rows[ri].getAttribute('data-xk-orig-col'), roleId);
      }
    } catch (e) {}
  }
  function __xkEffectiveRandomLines(lines) {
    try {
      var fam = __xkRoleFamily(__xkCurrentRoleId());
      // Check if this random module contains factory Xiaoke quotes; if so, swap to current character's roast pool (including updated xiaoke pool)
      var isFactory = Array.isArray(lines) && lines.some(function (x) {
        return x && typeof x.t === 'string' && (x.t.indexOf('好模型...↓') >= 0 || x.t.indexOf('CLAUDE.MD') >= 0 || x.t.indexOf('Dario') >= 0);
      });
      if (!isFactory) return lines;
      var pool = __XK_ROLE_QUOTES[fam];
      return Array.isArray(pool) && pool.length ? pool : lines;
    } catch (e) {
      return lines;
    }
  }
  function __xkRemapFactoryColor(col, explicitRoleId) {
    try {
      if (!col) return col;
      var fam = __xkRoleFamily(explicitRoleId || __xkCurrentRoleId());
      if (fam === 'xiaoke') return col;
      var p = __XK_ROLE_PALETTES[fam];
      if (!p) return col;
      var low = String(col).trim().toLowerCase();
      if (low === '#8a5a44') return p.line1 || p.text;
      if (low === '#755743') return p.line3 || p.text;
      if (low === '#a09d96') return p.sub || p.text;
      return col;
    } catch (e) {
      return col;
    }
  }
  // Provide host refresh hook so clicking "刷新" forces live AGY quota query
  if (!window.__XIAOKE_HOST__) {
    window.__XIAOKE_HOST__ = {
      refreshAntigravity: function () {
        try { fetch('/dsh-xiaoke/antigravity-quota.json?force=1', { cache: 'no-store' }).catch(function () {}); } catch (e) {}
      }
    };
  }
  // ===== Visual Dialogue Manager Modal (add / delete / reset per-character roasts) =====
  var __xkDlgMask = null;
  function __xkEnsureDlgStyle() {
    if (document.getElementById('dshxkv-agy-dlg-style')) return;
    var st = document.createElement('style');
    st.id = 'dshxkv-agy-dlg-style';
    st.textContent = [
      '.xk-dlg-mask{position:fixed;inset:0;z-index:20500;background:rgba(43,41,37,.42);display:flex;align-items:center;justify-content:center;font-family:"Microsoft YaHei UI","PingFang SC",sans-serif;pointer-events:auto}',
      '.xk-dlg-card{width:min(540px,92vw);max-height:82vh;background:#faf9f5;color:#2b2925;border:1px solid rgba(138,90,68,.28);border-radius:14px;box-shadow:0 16px 44px rgba(0,0,0,.22);display:flex;flex-direction:column;overflow:hidden}',
      '.xk-dlg-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid rgba(138,90,68,.16);background:#f4f1ea}',
      '.xk-dlg-title{font-size:15px;font-weight:700;color:#5c3d2e}',
      '.xk-dlg-close{border:0;background:transparent;font-size:16px;cursor:pointer;color:#7a6a5e;padding:2px 6px;border-radius:6px}',
      '.xk-dlg-close:hover{background:rgba(138,90,68,.12);color:#2b2925}',
      '.xk-dlg-tabs{display:flex;gap:6px;padding:10px 14px 6px;flex-wrap:wrap}',
      '.xk-dlg-tab{border:1px solid rgba(138,90,68,.26);background:#fff;color:#5c4a3e;border-radius:999px;padding:4px 12px;font-size:12px;cursor:pointer;transition:all .15s}',
      '.xk-dlg-tab:hover{border-color:#d97757;color:#d97757}',
      '.xk-dlg-tab.active{background:#d97757;border-color:#d97757;color:#fff;font-weight:600}',
      '.xk-dlg-add{display:flex;gap:6px;padding:6px 14px 8px;align-items:center}',
      '.xk-dlg-input{flex:1;min-width:0;border:1px solid rgba(138,90,68,.3);border-radius:8px;padding:6px 10px;font-size:13px;background:#fff;color:#2b2925;outline:none}',
      '.xk-dlg-input:focus{border-color:#d97757}',
      '.xk-dlg-sel{border:1px solid rgba(138,90,68,.3);border-radius:8px;padding:6px 6px;font-size:12px;background:#fff;color:#2b2925;outline:none}',
      '.xk-dlg-btn{border:0;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;background:#d97757;color:#fff;white-space:nowrap}',
      '.xk-dlg-btn:hover{filter:brightness(1.06)}',
      '.xk-dlg-btn.sec{background:#ede8df;color:#5c4a3e;font-weight:500}',
      '.xk-dlg-btn.sec:hover{background:#e2dad0}',
      '.xk-dlg-bar{display:flex;gap:8px;padding:0 14px 8px;align-items:center;border-bottom:1px solid rgba(138,90,68,.12)}',
      '.xk-dlg-search{flex:1;min-width:0;border:1px solid rgba(138,90,68,.22);border-radius:8px;padding:4px 9px;font-size:12px;background:#fff;color:#2b2925;outline:none}',
      '.xk-dlg-list{flex:1;overflow-y:auto;padding:8px 14px 12px;display:flex;flex-direction:column;gap:6px}',
      '.xk-dlg-row{display:flex;align-items:center;gap:8px;padding:7px 10px;background:#fff;border:1px solid rgba(138,90,68,.14);border-radius:9px;font-size:13px;line-height:1.4}',
      '.xk-dlg-idx{font-size:11px;color:#9a8c80;min-width:26px;text-align:right;flex:0 0 auto}',
      '.xk-dlg-txt{flex:1;min-width:0;word-break:break-word;color:#2b2925;user-select:text}',
      '.xk-dlg-badge{font-size:10px;padding:1px 6px;border-radius:999px;background:#f3ece4;color:#8a5a44;flex:0 0 auto}',
      '.xk-dlg-del{border:1px solid rgba(200,70,60,.3);background:#fff5f4;color:#c0392b;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer;flex:0 0 auto}',
      '.xk-dlg-del:hover{background:#e74c3c;color:#fff;border-color:#e74c3c}',
      '.xk-dlg-empty{text-align:center;color:#9a8c80;padding:24px 0;font-size:13px}'
    ].join('\\n');
    (document.head || document.documentElement).appendChild(st);
  }
  function __xkOpenDialogueManager() {
    try {
      __xkEnsureDlgStyle();
      if (__xkDlgMask) { try { __xkDlgMask.remove(); } catch (e) {} __xkDlgMask = null; }
      var FAM_META = [
        { id: 'xiaoke', label: '小克' },
        { id: 'hajimi', label: '哈基米' },
        { id: 'gptniang', label: 'GPT龙娘' },
        { id: 'whale', label: '大肥鱼' }
      ];
      var activeFam = __xkRoleFamily(__xkCurrentRoleId());
      var filterQ = '';

      var mask = document.createElement('div');
      mask.className = 'xk-dlg-mask';
      __xkDlgMask = mask;
      function closeDlg() {
        try { document.removeEventListener('keydown', onEsc, true); } catch (e) {}
        try { mask.remove(); } catch (e) {}
        if (__xkDlgMask === mask) __xkDlgMask = null;
      }
      function onEsc(ev) { if (ev.key === 'Escape') closeDlg(); }
      document.addEventListener('keydown', onEsc, true);
      mask.addEventListener('click', function (ev) { if (ev.target === mask) closeDlg(); });

      var card = document.createElement('div');
      card.className = 'xk-dlg-card';
      card.addEventListener('click', function (ev) { ev.stopPropagation(); });
      mask.appendChild(card);

      var head = document.createElement('div');
      head.className = 'xk-dlg-head';
      var title = document.createElement('span');
      title.className = 'xk-dlg-title';
      title.textContent = '吐槽台词管理（新增 / 删除）';
      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'xk-dlg-close';
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', closeDlg);
      head.appendChild(title);
      head.appendChild(closeBtn);
      card.appendChild(head);

      var tabsEl = document.createElement('div');
      tabsEl.className = 'xk-dlg-tabs';
      card.appendChild(tabsEl);

      var addBar = document.createElement('div');
      addBar.className = 'xk-dlg-add';
      var addInput = document.createElement('input');
      addInput.type = 'text';
      addInput.className = 'xk-dlg-input';
      addInput.placeholder = '输入新的吐槽语句，回车或点「+ 新增」…';
      var weightSel = document.createElement('select');
      weightSel.className = 'xk-dlg-sel';
      weightSel.innerHTML = '<option value="4">普通权重</option><option value="8">高频出现</option><option value="1">稀有彩蛋</option>';
      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'xk-dlg-btn';
      addBtn.textContent = '+ 新增';
      addBar.appendChild(addInput);
      addBar.appendChild(weightSel);
      addBar.appendChild(addBtn);
      card.appendChild(addBar);

      var subBar = document.createElement('div');
      subBar.className = 'xk-dlg-bar';
      var searchInput = document.createElement('input');
      searchInput.type = 'text';
      searchInput.className = 'xk-dlg-search';
      searchInput.placeholder = '搜索当前角色的吐槽…';
      var resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'xk-dlg-btn sec';
      resetBtn.textContent = '恢复该角色默认';
      subBar.appendChild(searchInput);
      subBar.appendChild(resetBtn);
      card.appendChild(subBar);

      var listEl = document.createElement('div');
      listEl.className = 'xk-dlg-list';
      card.appendChild(listEl);

      function postAction(payload, cb) {
        fetch('/dsh-xiaoke/dialogues.json', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (d && d.ok && d.pools) {
              __XK_ROLE_QUOTES = d.pools;
              try { window.__XIAOKE_INIT_DIALOGUES__ = d.pools; } catch (e) {}
              renderAll();
              if (cb) cb(true);
            } else if (cb) cb(false);
          })
          .catch(function () { if (cb) cb(false); });
      }

      function doAdd() {
        var text = String(addInput.value || '').trim();
        if (!text) return;
        addBtn.disabled = true;
        postAction({ action: 'add', family: activeFam, text: text, weight: Number(weightSel.value) || 4 }, function (ok) {
          addBtn.disabled = false;
          if (ok) {
            addInput.value = '';
            listEl.scrollTop = listEl.scrollHeight;
          }
        });
      }
      addBtn.addEventListener('click', doAdd);
      addInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); doAdd(); } });
      searchInput.addEventListener('input', function () { filterQ = String(searchInput.value || '').trim().toLowerCase(); renderList(); });
      resetBtn.addEventListener('click', function () {
        var famObj = FAM_META.filter(function (x) { return x.id === activeFam; })[0];
        var label = famObj ? famObj.label : activeFam;
        var doReset = function () { postAction({ action: 'reset', family: activeFam }); };
        if (typeof showConfirm === 'function') {
          showConfirm('确定将「' + label + '」的吐槽台词恢复为默认列表吗？', doReset);
        } else if (window.confirm('确定将「' + label + '」的吐槽台词恢复为默认列表吗？')) {
          doReset();
        }
      });

      function renderTabs() {
        tabsEl.innerHTML = '';
        FAM_META.forEach(function (fm) {
          var arr = (__XK_ROLE_QUOTES && Array.isArray(__XK_ROLE_QUOTES[fm.id])) ? __XK_ROLE_QUOTES[fm.id] : [];
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'xk-dlg-tab' + (fm.id === activeFam ? ' active' : '');
          b.textContent = fm.label + ' (' + arr.length + ')';
          b.addEventListener('click', function () {
            activeFam = fm.id;
            renderAll();
          });
          tabsEl.appendChild(b);
        });
      }

      function renderList() {
        listEl.innerHTML = '';
        var arr = (__XK_ROLE_QUOTES && Array.isArray(__XK_ROLE_QUOTES[activeFam])) ? __XK_ROLE_QUOTES[activeFam] : [];
        var shownCount = 0;
        arr.forEach(function (item, idx) {
          var txt = String((item && item.t) || '');
          if (filterQ && txt.toLowerCase().indexOf(filterQ) < 0) return;
          shownCount++;
          var row = document.createElement('div');
          row.className = 'xk-dlg-row';
          var idxEl = document.createElement('span');
          idxEl.className = 'xk-dlg-idx';
          idxEl.textContent = '#' + (idx + 1);
          var txtEl = document.createElement('span');
          txtEl.className = 'xk-dlg-txt';
          txtEl.textContent = txt;
          row.appendChild(idxEl);
          row.appendChild(txtEl);
          if (item && Number(item.w) >= 8) {
            var b1 = document.createElement('span');
            b1.className = 'xk-dlg-badge';
            b1.textContent = '高频';
            row.appendChild(b1);
          } else if (item && Number(item.w) <= 1) {
            var b2 = document.createElement('span');
            b2.className = 'xk-dlg-badge';
            b2.textContent = '稀有';
            row.appendChild(b2);
          }
          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'xk-dlg-del';
          delBtn.textContent = '删除';
          delBtn.addEventListener('click', function () {
            postAction({ action: 'delete', family: activeFam, index: idx });
          });
          row.appendChild(delBtn);
          listEl.appendChild(row);
        });
        if (shownCount === 0) {
          var emp = document.createElement('div');
          emp.className = 'xk-dlg-empty';
          emp.textContent = filterQ ? '没有匹配的吐槽台词' : '当前角色暂无吐槽，在上方输入框添加一条吧～';
          listEl.appendChild(emp);
        }
      }

      function renderAll() { renderTabs(); renderList(); }
      renderAll();
      document.body.appendChild(mask);
      // Sync latest from backend in case edited in another window
      fetch('/dsh-xiaoke/dialogues.json', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.ok && d.pools) {
            __XK_ROLE_QUOTES = d.pools;
            renderAll();
          }
        })
        .catch(function () {});
    } catch (e) {}
  }
  // ===== END AGY_4IN1_PET_HELPERS =====
`;

// Inject right after `(function () {`
replaceOnce('(function () {', '(function () {\n' + helperBlock, 'Inject role palette & quote helpers');

// Add "吐槽台词" menu row right below "气泡全局开关 / 按压泡泡设置"
replaceOnce(
  "menuBox.appendChild(row6)",
  `menuBox.appendChild(row6)
var rowDlg = menuRow()
rowDlg.appendChild(menuLabel('吐槽台词'))
var dlgMgrBtn = document.createElement('button')
dlgMgrBtn.type = 'button'
dlgMgrBtn.className = 'dshxkv-roleimport'
dlgMgrBtn.style.flex = '1'
dlgMgrBtn.textContent = '管理各角色吐槽'
dlgMgrBtn.title = '新增、删除或恢复小克 / 哈基米 / GPT龙娘 / 大肥鱼的吐槽台词'
dlgMgrBtn.addEventListener('click', function (e) { e.stopPropagation(); try { closeMenu() } catch (err) {} __xkOpenDialogueManager() })
rowDlg.appendChild(dlgMgrBtn)
menuBox.appendChild(rowDlg)`,
  'Add Dialogue Manager button to main menu'
);

// 2. Hide accounting button (`- = 小克记账 = -`), but still show `‹ 返回` when `aboutPanelOpen` is true
replaceOnce(
  "usageRecBtn.textContent = '- = 小克记账 = -'\nusageRecBtn.title = '查看今日/近7天/全部消费记录'",
  "usageRecBtn.textContent = '- = 小克记账 = -'\nusageRecBtn.title = '查看今日/近7天/全部消费记录'\nusageRecBtn.style.display = 'none'",
  'Hide accounting button by default'
);
replaceOnce(
  "function setUsageNavBtn(inUsage) {\n  try {\n    usageRecBtn.textContent = inUsage ? '‹ 返回' : '- = 小克记账 = -'\n    usageRecBtn.title = inUsage ? '返回主菜单' : '查看今日/近7天/全部消费记录'\n  } catch (err) {}\n}",
  "function setUsageNavBtn(inUsage) {\n  try {\n    var showBack = !!(inUsage && aboutPanelOpen)\n    usageRecBtn.style.display = showBack ? '' : 'none'\n    usageRecBtn.textContent = showBack ? '‹ 返回' : '- = 小克记账 = -'\n    usageRecBtn.title = showBack ? '返回主菜单' : '查看今日/近7天/全部消费记录'\n  } catch (err) {}\n}",
  'Show back button in About panel while keeping accounting hidden'
);
replaceOnce(
  "img.alt = 'DeepSeek 余额'",
  "img.alt = ''",
  'Clear legacy DeepSeek alt text on pet image'
);

// 3. Lock quota source to Antigravity only & hide redundant quota row in main menu
replaceOnce(
  "rowAg.appendChild(menuLabel('额度显示'))\nrowAg.appendChild(quotaSrcWrap)\nrowAg.appendChild(agBtn)",
  "activeQuotaSource = 'antigravity'\nrowAg.style.display = 'none'",
  'Hide redundant AGY quota row & keep AGY-only quota locked'
);

// Also force activeQuotaSource to 'antigravity' when reading all-quotas.json
replaceOnce(
  "if (d.source === 'antigravity' || d.source === 'claude' || d.source === 'codex') {\n            activeQuotaSource = d.source",
  "if (true) {\n            activeQuotaSource = 'antigravity'",
  'Lock activeQuotaSource to antigravity'
);

// 4. Protect builtin roles (builtin-*) from showing delete button in renderRolePanel & Resource Manager
replaceOnce(
  "if (r.id !== 'default' && !xkIsAnim(r.id)) {",
  "if (r.id !== 'default' && !xkIsAnim(r.id) && String(r.id || '').indexOf('builtin-') !== 0) {",
  'Protect builtin roles from deletion in role dropdown'
);
replaceOnce(
  "      var isDefault = r.id === 'default' || xkIsAnim(r.id)\n      var tag = resMkTag(isDefault ? '默认角色' : '自定义角色', isDefault)",
  "      var isBuiltinRole = String(r.id || '').indexOf('builtin-') === 0\n      var isDefault = r.id === 'default' || xkIsAnim(r.id) || isBuiltinRole\n      var tag = resMkTag((r.id === 'default' || xkIsAnim(r.id)) ? '默认角色' : (isBuiltinRole ? '内置角色' : '自定义角色'), isDefault)",
  'Protect builtin roles from deletion in Resource Manager'
);

// Remap factory Xiaoke colors (#8a5a44 / #755743 / #a09d96) to active character palette without clobbering user custom colors
replaceOnce(
  "    } else if (fColor) {\n      row.style.color = fColor\n    }",
  "    } else if (fColor) {\n      row.setAttribute('data-xk-orig-col', fColor)\n      row.style.color = __xkRemapFactoryColor(fColor)\n    }",
  'Remap factory bubble line colors per character'
);

// 5. Hook applyRole() to update dialogue & font/bubble colors when switching character
replaceOnce(
  "  renderRolePanel()\n  xkReapplyMood()\n}",
  "  renderRolePanel()\n  xkReapplyMood()\n  __xkApplyRolePalette(id)\n}",
  'Hook applyRole for palette adaptation'
);

// Apply initial palette & persist active role to local file whenever role is switched
replaceOnce(
  "setRoleBtnText(name)\n  try { localStorage.setItem('dshxk-role', id) } catch (err) {}",
  "setRoleBtnText(name)\n  __xkApplyRolePalette(id)\n  try { window.__XIAOKE_INIT_ROLE__ = id } catch (err) {}\n  try { localStorage.setItem('dshxk-role', id) } catch (err) {}\n  try { fetch('/dsh-xiaoke/active-role.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) }).catch(function () {}) } catch (err) {}",
  'Persist active role to backend file & apply palette on switch'
);

// Use backend-persisted role on initial frame render (no flash of default role)
replaceOnce(
  "var initRoleId = localStorage.getItem('dshxk-role') || ''",
  "var initRoleId = (typeof window !== 'undefined' && window.__XIAOKE_INIT_ROLE__) || localStorage.getItem('dshxk-role') || ''\n  if (initRoleId) __xkApplyRolePalette(initRoleId)",
  'Use persisted active role on initial frame render'
);

// Restore role from backend d.activeRole first in loadRoles()
replaceOnce(
  "var saved = ''\n        try { saved = localStorage.getItem('dshxk-role') || '' } catch (err) {}",
  "var saved = (d && typeof d.activeRole === 'string' && d.activeRole) ? d.activeRole : ''\n        if (!saved) { try { saved = (typeof window !== 'undefined' && window.__XIAOKE_INIT_ROLE__) || localStorage.getItem('dshxk-role') || '' } catch (err) {} }",
  'Restore persisted active role from backend in loadRoles()'
);

// 6. Intercept random dialogue picker so each character speaks their own roasts (hajimi -> whale)
replaceOnce(
  "function bubbleModuleText(m, avoidIdx) {\n  var t = m.text || ''\n  if (m.type === 'random' && Array.isArray(m.lines)) {\n    var idx = bubblePickLine(m.lines, avoidIdx)\n    var ln = m.lines[idx]\n    if (ln) {\n      m._lastPick = idx\n      return ln.t\n    }\n    return ''\n  }\n  return t\n}",
  "function bubbleModuleText(m, avoidIdx) {\n  var t = m.text || ''\n  if (m.type === 'random' && Array.isArray(m.lines)) {\n    var eff = __xkEffectiveRandomLines(m.lines)\n    var idx = bubblePickLine(eff, avoidIdx)\n    var ln = eff[idx]\n    if (ln) {\n      m._lastPick = idx\n      m._lastPickLine = ln\n      return ln.t\n    }\n    return ''\n  }\n  return t\n}",
  'Hook bubbleModuleText for role-specific dialogues'
);

// Also hook the live renderer's mod.lines random picker (actually used by bubbleRowsTo)
replaceOnce(
  "    var pi = bubblePickLine(mod.lines, mod._lastPick)\n    if (pi !== null && pi !== undefined && mod.lines[pi]) {\n      mod._lastPick = pi\n      return { txt: mod.lines[pi].t, line: mod.lines[pi] }\n    }",
  "    var effLines = __xkEffectiveRandomLines(mod.lines)\n    var pi = bubblePickLine(effLines, mod._lastPick)\n    if (pi !== null && pi !== undefined && effLines[pi]) {\n      mod._lastPick = pi\n      return { txt: effLines[pi].t, line: effLines[pi] }\n    }",
  'Hook live bubble renderer mod.lines for role-specific dialogues'
);

// Also make sure bubbleRowsTo uses m._lastPickLine when reading line style (rgb/bold/italic/size)
const lineLookupAnchor = 'var ln = m.lines[m._lastPick]';
if (code.includes(lineLookupAnchor)) {
  code = code.split(lineLookupAnchor).join('var ln = m._lastPickLine || m.lines[m._lastPick]');
  console.log('[build_widget] Patched: m._lastPickLine style lookup');
}

// 7. Ensure crossOrigin = 'anonymous' on Image() used for hit-test canvas so localhost images don't taint canvas
const imgCtorAnchor = 'var probe = new Image()';
if (code.includes(imgCtorAnchor)) {
  code = code.split(imgCtorAnchor).join("var probe = new Image(); probe.crossOrigin = 'anonymous'");
  console.log('[build_widget] Patched: Image crossOrigin for hit-test canvas');
}
const hiCtorAnchor = 'var hi = new Image()';
if (code.includes(hiCtorAnchor)) {
  code = code.split(hiCtorAnchor).join("var hi = new Image(); hi.crossOrigin = 'anonymous'");
  console.log('[build_widget] Patched: hi Image crossOrigin for hit-test canvas');
}

// 8. Visual vertical centering for classic bubble (exclude bottom tail bump from getBBox height)
replaceOnce(
  "    var cx = (bb.x + bb.width / 2) / 1026 * 100\n    var cy = (bb.y + bb.height / 2) / 700 * 100",
  "    var cx = (bb.x + bb.width / 2) / 1026 * 100\n    var isClassicOval = (shape.getAttribute && shape.getAttribute('d') === FRAME_CLASSIC_BIG_D)\n    var effH = isClassicOval ? Math.min(bb.height, 464) : bb.height\n    var cy = (bb.y + effH / 2) / 700 * 100",
  'Fix classic bubble visual vertical center'
);

// 9. Auto-shrink font size & tighten safe wrap width for multi-line bubble text so it never crowds the oval edge
replaceOnce(
  `      var capPx = (compFs && multNow) ? 560 * compFs / multNow : 0
      if (capPx > 0 && blk.el.scrollWidth > capPx + 2) {
        blk.el.style.maxWidth = capPx + 'px'
        blk.el.style.whiteSpace = 'normal'
        blk.el.style.overflowWrap = 'anywhere'
        blk.el.style.wordBreak = 'break-word'
      } else {
        blk.el.style.whiteSpace = 'nowrap'
      }`,
  `      var unitPx = (compFs && multNow) ? (compFs / multNow) : 0
      var capPx = unitPx ? 565 * unitPx : 0
      if (capPx > 0 && blk.el.scrollWidth > capPx + 2) {
        blk.el.style.maxWidth = capPx + 'px'
        blk.el.style.whiteSpace = 'normal'
        blk.el.style.overflowWrap = 'anywhere'
        blk.el.style.wordBreak = 'break-word'
        blk.el.style.textAlign = 'center'
        blk.el.style.textWrap = 'balance'
        var fitSteps = [0.94, 0.90, 0.85]
        for (var fi = 0; fi < fitSteps.length; fi++) {
          var wU = (blk.el.offsetWidth || 0) / unitPx
          var hU = (blk.el.offsetHeight || 0) / unitPx
          var cornerR = Math.pow(wU / 720, 2) + Math.pow(hU / 438, 2)
          if (cornerR <= 0.91 && hU <= 285) break
          var nextU = Math.max(42, Math.round(multNow * fitSteps[fi]))
          blk.el.style.fontSize = 'calc(var(--dshxk-u) * ' + nextU + ')'
        }
        // Prefer breaking after punctuation near the midpoint when it does not add extra lines
        try {
          var rawTxt = blk.tx ? String(blk.tx.textContent || '') : ''
          if (rawTxt && rawTxt.indexOf('\\n') < 0 && rawTxt.length >= 7) {
            var hBefore = blk.el.offsetHeight || 0
            var totalW = 0
            var charW = []
            for (var ci = 0; ci < rawTxt.length; ci++) {
              var cw = rawTxt.charCodeAt(ci) > 127 ? 1 : 0.55
              charW.push(cw)
              totalW += cw
            }
            var bestPos = -1
            var bestDist = 999
            var acc = 0
            for (var ci2 = 0; ci2 < rawTxt.length - 2; ci2++) {
              acc += charW[ci2]
              var ch = rawTxt.charAt(ci2)
              var nextCh = rawTxt.charAt(ci2 + 1)
              var isBreakAfter = /[，。！？；：…—,.!?;:]/.test(ch) && !/[，。！？；：…—”’）】」,.!?;:]/.test(nextCh)
              if (isBreakAfter) {
                var ratio = totalW > 0 ? acc / totalW : 0
                if (ratio >= 0.28 && ratio <= 0.72) {
                  var dist = Math.abs(ratio - 0.5)
                  if (dist < bestDist) { bestDist = dist; bestPos = ci2 + 1 }
                }
              }
            }
            if (bestPos > 0) {
              var candTxt = rawTxt.slice(0, bestPos) + '\\n' + rawTxt.slice(bestPos).replace(/^\\s+/, '')
              blk.tx.textContent = candTxt
              blk.el.style.whiteSpace = 'pre-wrap'
              var hAfter = blk.el.offsetHeight || 0
              var wAfterU = (blk.el.offsetWidth || 0) / unitPx
              var hAfterU = hAfter / unitPx
              var rAfter = Math.pow(wAfterU / 720, 2) + Math.pow(hAfterU / 438, 2)
              if (hAfter > hBefore + 4 || rAfter > 0.92 || hAfterU > 288) {
                blk.tx.textContent = rawTxt
                blk.el.style.whiteSpace = 'normal'
              }
            }
          }
        } catch (err) {}
      } else {
        blk.el.style.whiteSpace = 'nowrap'
        // Boost font size for short single-line random quotes (e.g. "没吃饱喵")
        try {
          if (unitPx > 0 && blk.mod && blk.mod.type === 'random') {
            var swU = (blk.el.scrollWidth || 0) / unitPx
            if (swU > 0 && swU < 400 && multNow < 88) {
              var boost = Math.min(1.42, Math.max(1.08, 430 / Math.max(180, swU)))
              var boostedU = Math.min(94, Math.round(multNow * boost))
              if (boostedU > multNow) {
                blk.el.style.fontSize = 'calc(var(--dshxk-u) * ' + boostedU + ')'
                if (blk.el.scrollWidth > capPx) {
                  blk.el.style.fontSize = 'calc(var(--dshxk-u) * ' + multNow + ')'
                }
              }
            }
          }
        } catch (err) {}
      }`,
  'Auto-shrink & balance multi-line bubble text to avoid touching oval edge'
);

// 10. Eliminate duck sound wake-up latency after idle:
//     (a) Extend AudioContext idle suspend from 1 min (macOS workaround) to 10 min
//     (b) Pre-resume AudioContext on pointerenter over the pet so WASAPI is already warm before mousedown
//     (c) When starting from a suspended context, await resume() before setting _playingSince so press/release timing stays crisp
replaceOnce(
  'var DSHW_AUDIO_IDLE_MS = 60000',
  'var DSHW_AUDIO_IDLE_MS = 600000',
  'Extend AudioContext idle suspend timeout to 10 minutes'
);
replaceOnce(
  "var cached = dshxkvAudioDecoded[el._url]\n    if (cached) { beginWithBuffer(c, cached, delay); return Promise.resolve() }",
  `var cached = dshxkvAudioDecoded[el._url]
    if (cached) {
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        return c.resume().then(function () {
          if (token !== el._token) return
          beginWithBuffer(c, cached, delay)
        }).catch(function () {
          if (token === el._token) beginWithBuffer(c, cached, delay)
        })
      }
      beginWithBuffer(c, cached, delay)
      return Promise.resolve()
    }`,
  'Await AudioContext resume before starting cached buffer to keep press/release timing crisp'
);
replaceOnce(
  "root.className = 'dshxkv-root'",
  `root.className = 'dshxkv-root'
root.addEventListener('pointerenter', function () {
  try {
    if (!dshxkvSoundOff() && dshxkvAudioCtx && dshxkvAudioCtx.state === 'suspended') {
      dshxkvAudio()
    }
  } catch (err) {}
})`,
  'Pre-warm AudioContext on pet hover to eliminate click sound latency'
);

// 18) Update About panel display title & diagnostics header to match 4-in-1 pet widget branding
replaceOnce(
  "L.push('小克挂件诊断信息')",
  "L.push('Antigravity 四合一桌宠挂件诊断信息')",
  'Update diagnostics report title'
);
replaceOnce(
  "h.appendChild(aboutEl('span', 'dshxkv-about-name', '小克挂件'))",
  "h.appendChild(aboutEl('span', 'dshxkv-about-name', '四合一桌宠挂件'))",
  'Update About panel title'
);

fs.writeFileSync(OUT_PATH, code, 'utf8');
console.log('[build_widget] Written:', OUT_PATH, 'bytes:', Buffer.byteLength(code, 'utf8'));
