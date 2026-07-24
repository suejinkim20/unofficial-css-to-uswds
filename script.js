/* ---------- embedded fallback defaults ----------
   Used only if mappings.json can't be fetched (e.g. opened directly via
   file:// where some browsers block fetch of local files). Keep in sync
   with mappings.json manually if you edit that file's *shape*. */
const DEFAULT_SPACING = [
  {t:'0', px:0}, {t:'1px', px:1}, {t:'2px', px:2}, {t:'05', px:4}, {t:'1', px:8},
  {t:'105', px:12}, {t:'2', px:16}, {t:'205', px:20}, {t:'3', px:24}, {t:'4', px:32},
  {t:'5', px:40}, {t:'6', px:48}, {t:'7', px:56}, {t:'8', px:64}, {t:'9', px:72},
  {t:'10', px:80}, {t:'15', px:120}
];
const DEFAULT_SIZE_KEYWORDS = [
  {t:'card', px:160}, {t:'card-lg', px:240}, {t:'mobile', px:320}, {t:'mobile-lg', px:480},
  {t:'tablet', px:640}, {t:'tablet-lg', px:880}, {t:'desktop', px:1024},
  {t:'desktop-lg', px:1200}, {t:'widescreen', px:1400}
];
const DEFAULT_RADIUS = [
  {t:'0', px:0}, {t:'sm', px:2}, {t:'md', px:4}, {t:'lg', px:8}, {t:'pill', px:'pill'}
];
const DEFAULT_DISPLAY = [
  {v:'block', c:'display-block'}, {v:'inline', c:'display-inline'},
  {v:'inline-block', c:'display-inline-block'}, {v:'flex', c:'display-flex'},
  {v:'inline-flex', c:'display-inline-flex'}, {v:'grid', c:'display-grid'},
  {v:'inline-grid', c:'display-inline-grid'}, {v:'table', c:'display-table'},
  {v:'none', c:'display-none'}
];
const DEFAULT_GRID_GAP = [
  {t:'0', px:0}, {t:'2px', px:2}, {t:'05', px:4}, {t:'1', px:8}, {t:'2', px:16},
  {t:'3', px:24}, {t:'4', px:32}, {t:'5', px:40}, {t:'6', px:48}
];
const DEFAULT_DOCS = {
  spacing: 'https://designsystem.digital.gov/design-tokens/spacing-units/',
  sizeKeywords: 'https://designsystem.digital.gov/utilities/height-and-width/',
  radius: 'https://designsystem.digital.gov/utilities/border/',
  display: 'https://designsystem.digital.gov/utilities/display/',
  gridGap: 'https://designsystem.digital.gov/utilities/layout-grid/#gutters'
};
const DEFAULT_UNSUPPORTED_DOCS = { default: 'https://designsystem.digital.gov/utilities/' };

let docs = Object.assign({}, DEFAULT_DOCS);
let unsupportedDocs = Object.assign({}, DEFAULT_UNSUPPORTED_DOCS);

let state = {
  spacing: clone(DEFAULT_SPACING),
  sizeKeywords: clone(DEFAULT_SIZE_KEYWORDS),
  radius: clone(DEFAULT_RADIUS),
  display: clone(DEFAULT_DISPLAY),
  gridGap: clone(DEFAULT_GRID_GAP)
};

function clone(a){ return JSON.parse(JSON.stringify(a)); }

function docLink(url, label){
  return url ? ` <a class="doc-link" href="${url}" target="_blank" rel="noopener">${label || 'USWDS docs'}</a>` : '';
}

/* ---------- persistence ---------- */
async function loadMappingsFile(){
  try{
    const res = await fetch('mappings.json');
    if(!res.ok) throw new Error('not ok');
    const data = await res.json();
    if(data.spacing){ state.spacing = data.spacing.tokens; docs.spacing = data.spacing.docsUrl; }
    if(data.sizeKeywords){ state.sizeKeywords = data.sizeKeywords.tokens; docs.sizeKeywords = data.sizeKeywords.docsUrl; }
    if(data.radius){ state.radius = data.radius.tokens; docs.radius = data.radius.docsUrl; }
    if(data.display){ state.display = data.display.tokens; docs.display = data.display.docsUrl; }
    if(data.gridGap){ state.gridGap = data.gridGap.tokens; docs.gridGap = data.gridGap.docsUrl; }
    if(data.unsupportedPropertyDocs) unsupportedDocs = data.unsupportedPropertyDocs;
    return true;
  } catch(e){
    return false; // fall back to embedded defaults already in `state`
  }
}

async function loadState(){
  const fetched = await loadMappingsFile();
  try{
    const r = await window.storage.get('uswds-mappings');
    if(r && r.value){
      const saved = JSON.parse(r.value);
      state.spacing = saved.spacing || state.spacing;
      state.sizeKeywords = saved.sizeKeywords || state.sizeKeywords;
      state.radius = saved.radius || state.radius;
      state.display = saved.display || state.display;
      state.gridGap = saved.gridGap || state.gridGap;
      setSaveNote('Loaded your saved mappings (overrides mappings.json where edited).', true);
    } else {
      setSaveNote(fetched ? 'Loaded defaults from mappings.json — edits save separately.' : 'mappings.json unavailable — using built-in defaults.', fetched);
    }
  } catch(e){
    setSaveNote(fetched ? 'Loaded defaults from mappings.json — edits save separately.' : 'mappings.json unavailable — using built-in defaults.', fetched);
  }
  renderAllTables();
  convert();
  renderReference();
}

let saveTimer = null;
function persistState(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try{
      await window.storage.set('uswds-mappings', JSON.stringify(state));
      setSaveNote('Saved.', true);
    } catch(e){
      setSaveNote('Could not save — edits will apply for this session only.', false);
    }
  }, 400);
}
function setSaveNote(text, saved){
  const el = document.getElementById('saveNote');
  el.textContent = text;
  el.className = 'save-note' + (saved ? ' saved' : '');
}

/* ---------- value parsing ---------- */
function pxFromValue(raw){
  const v = raw.trim();
  if(v === '0') return 0;
  if(v === 'auto') return 'auto';
  const m = v.match(/^(-?[\d.]+)(px|rem|em)?$/);
  if(!m) return null;
  const num = parseFloat(m[1]);
  const unit = m[2] || 'px';
  if(unit === 'px') return num;
  if(unit === 'rem' || unit === 'em') return num * 16;
  return null;
}

function matchAgainst(tokens, px, negatable){
  if(px === 'auto') return {exact:true, token:'auto', px:'auto'};
  const neg = negatable && px < 0;
  const abs = Math.abs(px);
  const numeric = tokens.filter(t => typeof t.px === 'number');
  for(const s of numeric){
    if(s.px === abs){
      const tok = neg ? (s.t === '0' ? '0' : 'neg-'+s.t) : s.t;
      return {exact:true, token:tok, px};
    }
  }
  let lower = null, upper = null;
  for(const s of numeric){
    if(s.px < abs) if(!lower || s.px > lower.px) lower = s;
    if(s.px > abs) if(!upper || s.px < upper.px) upper = s;
  }
  const lowTok = lower ? (neg ? (lower.t==='0'?'0':'neg-'+lower.t) : lower.t) : null;
  const upTok = upper ? (neg ? 'neg-'+upper.t : upper.t) : null;
  return {
    exact:false,
    lower: lower ? {token:lowTok, px: neg ? -lower.px : lower.px} : null,
    upper: upper ? {token:upTok, px: neg ? -upper.px : upper.px} : null
  };
}

// radius: treat very large values (or values >= largest defined non-pill token * 6, a common
// heuristic for "fully rounded") as the pill token
function matchRadius(px){
  const numeric = state.radius.filter(t => typeof t.px === 'number');
  const pillTok = state.radius.find(t => t.px === 'pill');
  const maxDefined = Math.max(...numeric.map(t => t.px), 0);
  if(pillTok && px >= Math.max(maxDefined * 4, 40)){
    return {exact:true, token: pillTok.t, px:'pill'};
  }
  return matchAgainst(state.radius, px, false);
}

function fmtClass(prefix, m){
  if(m.exact) return { html: `<span class="tok">.${prefix}${m.token==='0'?'-0':'-'+m.token}</span>`, warn:false, classes:[`${prefix}-${m.token==='0'?'0':m.token}`] };
  const parts = [];
  let html = '';
  if(m.lower) { html += `<span class="tok">.${prefix}-${m.lower.token} (${m.lower.px}px)</span>`; parts.push(`${prefix}-${m.lower.token}`); }
  if(m.upper) { html += `<span class="tok">.${prefix}-${m.upper.token} (${m.upper.px}px)</span>`; parts.push(`${prefix}-${m.upper.token}`); }
  return { html, warn:true, classes:parts };
}

function splitShorthand(val){ return val.trim().split(/\s+/).filter(Boolean); }

function convertSpacingShorthand(prop, value){
  const parts = splitShorthand(value);
  const pxParts = parts.map(pxFromValue);
  if(pxParts.some(p => p === null)) return null;
  const results = [];
  if(parts.length === 1) results.push({label: prop, m: matchAgainst(state.spacing, pxParts[0], true)});
  else if(parts.length === 2){
    results.push({label: `${prop}-y (top/bottom)`, m: matchAgainst(state.spacing, pxParts[0], true)});
    results.push({label: `${prop}-x (left/right)`, m: matchAgainst(state.spacing, pxParts[1], true)});
  } else if(parts.length === 3){
    results.push({label: `${prop}-top`, m: matchAgainst(state.spacing, pxParts[0], true)});
    results.push({label: `${prop}-x (left/right)`, m: matchAgainst(state.spacing, pxParts[1], true)});
    results.push({label: `${prop}-bottom`, m: matchAgainst(state.spacing, pxParts[2], true)});
  } else if(parts.length === 4){
    results.push({label: `${prop}-top`, m: matchAgainst(state.spacing, pxParts[0], true)});
    results.push({label: `${prop}-right`, m: matchAgainst(state.spacing, pxParts[1], true)});
    results.push({label: `${prop}-bottom`, m: matchAgainst(state.spacing, pxParts[2], true)});
    results.push({label: `${prop}-left`, m: matchAgainst(state.spacing, pxParts[3], true)});
  } else return null;
  return results;
}

function prefixFor(base, label){
  if(label === base) return base;
  for(const suf of ['-y','-x','-top','-right','-bottom','-left']){
    if(label.startsWith(base+suf)) return base+suf;
  }
  return base;
}

function stripComments(text){
  // remove /* ... */ block comments (including multiline)
  let out = text.replace(/\/\*[\s\S]*?\*\//g, '');
  // remove // line comments — safe here since // isn't valid inside plain CSS
  // property/value pairs like the ones this tool parses (no URLs, no attr selectors)
  out = out.split('\n').map(line => line.replace(/\/\/.*$/, '')).join('\n');
  return out;
}

function parseDeclarations(text){
  return stripComments(text).split(';').map(s => s.trim()).filter(Boolean).map(decl => {
    const idx = decl.indexOf(':');
    if(idx === -1) return null;
    return { prop: decl.slice(0, idx).trim().toLowerCase(), value: decl.slice(idx+1).trim() };
  }).filter(Boolean);
}

/* ---------- convert ---------- */
function convert(){
  const text = document.getElementById('cssInput').value;
  const decls = parseDeclarations(text);
  const out = document.getElementById('output');
  out.innerHTML = '';
  if(decls.length === 0){
    out.innerHTML = '<p class="empty">Paste some CSS declarations above and hit Convert.</p>';
    return;
  }
  const allClasses = [];
  const spacingBases = ['margin','padding'];
  const spacingDirect = ['margin-top','margin-right','margin-bottom','margin-left',
                          'padding-top','padding-right','padding-bottom','padding-left'];
  const sizeProps = { 'width':'width','height':'height','max-width':'maxw','min-width':'minw','max-height':'maxh','min-height':'minh' };

  decls.forEach(({prop, value}) => {
    if(spacingBases.includes(prop)){
      const rows = convertSpacingShorthand(prop, value);
      if(!rows){ renderRow(out, `${prop}: ${value}`, null, 'err', 'Could not parse this value.'); return; }
      rows.forEach(r => renderSpacingRow(out, `${prop}: ${value}`, r.label, prefixFor(prop, r.label), r.m, allClasses));
    } else if(spacingDirect.includes(prop)){
      const px = pxFromValue(value);
      if(px === null){ renderRow(out, `${prop}: ${value}`, null, 'err', 'Could not parse this value.'); return; }
      renderSpacingRow(out, `${prop}: ${value}`, prop, prop, matchAgainst(state.spacing, px, true), allClasses);
    } else if(prop === 'gap'){
      const parts = splitShorthand(value);
      if(parts.length > 1){
        renderRow(out, `${prop}: ${value}`, null, 'warn', `USWDS's grid-gap doesn't support separate row/column values — it applies one gap uniformly to a .grid-row. Use a single value.${docLink(docs.gridGap)}`);
        return;
      }
      const px = pxFromValue(value);
      if(px === null){ renderRow(out, `${prop}: ${value}`, null, 'err', 'Could not parse this value.'); return; }
      const m = matchAgainst(state.gridGap, px, false);
      renderSpacingRow(out, `${prop}: ${value}`, 'grid-gap', 'grid-gap', m, allClasses, `Applies to the .grid-row container, not the item — and only this token set is supported (not the full spacing scale).${docLink(docs.gridGap)}`);
    } else if(prop === 'row-gap' || prop === 'column-gap'){
      renderRow(out, `${prop}: ${value}`, null, 'warn', `USWDS has no separate row-gap/column-gap utility — grid-gap-* applies one value to both axes on a .grid-row.${docLink(docs.gridGap)}`);
    } else if(sizeProps[prop]){
      const base = sizeProps[prop];
      if(value.trim() === '100%'){
        renderRow(out, `${prop}: ${value}`, `.${base}-full`, 'ok'); allClasses.push(`${base}-full`); return;
      }
      const px = pxFromValue(value);
      if(px === null){
        renderRow(out, `${prop}: ${value}`, null, 'warn', `Only "100%" and "auto" are mapped for keyword values — for other percentages check the size-keyword table.`);
        return;
      }
      // check size keywords first (exact), then spacing scale
      const kwExact = state.sizeKeywords.find(k => k.px === px);
      if(kwExact){
        renderRow(out, `${prop}: ${value}`, `.${base}-${kwExact.t}`, 'ok'); allClasses.push(`${base}-${kwExact.t}`); return;
      }
      const combined = state.spacing.concat(state.sizeKeywords);
      renderSpacingRow(out, `${prop}: ${value}`, base, base, matchAgainst(combined, px, false), allClasses);
    } else if(prop === 'display'){
      const v = value.trim();
      const entry = state.display.find(d => d.v === v);
      if(entry){ renderRow(out, `${prop}: ${value}`, `.${entry.c}`, 'ok'); allClasses.push(entry.c); }
      else renderRow(out, `${prop}: ${value}`, null, 'err', `No display class mapped for "${v}". Add it in Edit mappings if it should exist.`);
    } else if(prop === 'border-radius'){
      const parts = splitShorthand(value);
      if(parts.length > 1){
        renderRow(out, `${prop}: ${value}`, null, 'warn', `Multi-value border-radius shorthand (per-corner) isn't supported — USWDS radius utilities don't target individual corners. Use a single value.`);
        return;
      }
      const px = pxFromValue(value);
      if(px === null){ renderRow(out, `${prop}: ${value}`, null, 'err', 'Could not parse this value.'); return; }
      const m = matchRadius(px);
      renderSpacingRow(out, `${prop}: ${value}`, 'radius', 'radius', m, allClasses);
    } else {
      const url = unsupportedDocs[prop] || unsupportedDocs['default'];
      renderRow(out, `${prop}: ${value}`, null, 'warn', `"${prop}" isn't in the supported property list yet (margin, padding, gap, width/height, display, border-radius). Check the utility docs directly:${docLink(url)}`);
    }
  });
  renderCopyAll(allClasses);
}

function renderSpacingRow(out, src, label, prefix, m, allClasses, extraNote){
  if(!m){ renderRow(out, src, null, 'err', 'Could not parse this value.'); return; }
  const f = fmtClass(prefix, m);
  const div = document.createElement('div');
  div.className = 'result-line' + (f.warn ? ' warn' : '');
  const mismatchNote = f.warn ? `No exact token match for ${label}. Showing nearest values above and below — round up unless you're within 2px and less than halfway to the smaller token.` : '';
  div.innerHTML = `
    <div class="src">${escapeHtml(src)}</div>
    <div class="arrow">→</div>
    <div>
      <div class="cls">${f.html}</div>
      ${mismatchNote ? `<span class="note">${mismatchNote}</span>` : ''}
      ${extraNote ? `<span class="note">${extraNote}</span>` : ''}
    </div>`;
  out.appendChild(div);
  if(!f.warn) allClasses.push(...f.classes);
}

// note may contain trusted inline HTML (doc links built by docLink()) — not user input
function renderRow(out, src, clsHtml, type, note){
  const div = document.createElement('div');
  div.className = 'result-line' + (type === 'warn' ? ' warn' : type === 'err' ? ' err' : '');
  div.innerHTML = `
    <div class="src">${escapeHtml(src)}</div>
    <div class="arrow">→</div>
    <div>
      ${clsHtml ? `<div class="cls"><span class="tok">${clsHtml}</span></div>` : ''}
      ${note ? `<span class="note">${note}</span>` : ''}
    </div>`;
  out.appendChild(div);
}

function renderCopyAll(classes){
  if(classes.length === 0) return;
  const wrap = document.createElement('div');
  wrap.className = 'panel';
  wrap.innerHTML = `<label>All exact-match classes (space separated)</label>
    <div id="classOut">${classes.join(' ')}</div>
    <button class="ghost" id="copyBtn" style="margin-top:10px;">Copy classes</button>`;
  document.getElementById('output').appendChild(wrap);
  document.getElementById('copyBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(classes.join(' '));
    const b = document.getElementById('copyBtn');
    b.textContent = 'Copied!';
    setTimeout(() => b.textContent = 'Copy classes', 1200);
  });
}

function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

/* ---------- mapping tables UI ---------- */
function renderAllTables(){
  renderTokenTable('spacingTable', state.spacing, 'margin', true);
  renderTokenTable('sizeKeywordTable', state.sizeKeywords, 'width', false);
  renderTokenTable('radiusTable', state.radius, 'radius', false);
  renderTokenTable('gridGapTable', state.gridGap, 'grid-gap', false);
  renderDisplayTable();
}

function renderTokenTable(tableId, arr, exampleBase, showNeg){
  const tbody = document.querySelector(`#${tableId} tbody`);
  tbody.innerHTML = '';
  arr.forEach((row, i) => {
    const tr = document.createElement('tr');
    const exVal = row.px === 'pill' ? 'pill' : row.px;
    tr.innerHTML = `
      <td><input class="token-input" data-idx="${i}" data-field="t" value="${escapeAttr(row.t)}"></td>
      <td><input class="px-input" data-idx="${i}" data-field="px" value="${escapeAttr(String(row.px))}"></td>
      <td><span class="ref-row"><span class="rc" style="font-size:0.82rem;">.${exampleBase}-${row.t}</span></span></td>
      <td><button class="danger tiny" data-idx="${i}">✕</button></td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('change', () => {
      const i = +inp.dataset.idx, field = inp.dataset.field;
      let val = inp.value.trim();
      if(field === 'px' && val !== 'pill'){ val = parseFloat(val); if(isNaN(val)) val = 0; }
      arr[i][field] = val;
      renderAllTables(); convert(); renderReference(); persistState();
    });
  });
  tbody.querySelectorAll('button.danger').forEach(btn => {
    btn.addEventListener('click', () => {
      arr.splice(+btn.dataset.idx, 1);
      renderAllTables(); convert(); renderReference(); persistState();
    });
  });
}

function renderDisplayTable(){
  const tbody = document.querySelector('#displayTable tbody');
  tbody.innerHTML = '';
  state.display.forEach((row, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input class="token-input" data-idx="${i}" data-field="v" value="${escapeAttr(row.v)}"></td>
      <td><input class="token-input" data-idx="${i}" data-field="c" value="${escapeAttr(row.c)}" style="width:220px;"></td>
      <td><button class="danger tiny" data-idx="${i}">✕</button></td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('change', () => {
      const i = +inp.dataset.idx, field = inp.dataset.field;
      state.display[i][field] = inp.value.trim();
      renderAllTables(); convert(); renderReference(); persistState();
    });
  });
  tbody.querySelectorAll('button.danger').forEach(btn => {
    btn.addEventListener('click', () => {
      state.display.splice(+btn.dataset.idx, 1);
      renderAllTables(); convert(); renderReference(); persistState();
    });
  });
}

function escapeAttr(s){ return String(s).replace(/"/g,'&quot;'); }

document.getElementById('addSpacingRow').addEventListener('click', () => {
  state.spacing.push({t:'new', px:0}); renderAllTables(); persistState();
});
document.getElementById('addSizeRow').addEventListener('click', () => {
  state.sizeKeywords.push({t:'new', px:0}); renderAllTables(); persistState();
});
document.getElementById('addRadiusRow').addEventListener('click', () => {
  state.radius.push({t:'new', px:0}); renderAllTables(); persistState();
});
document.getElementById('addDisplayRow').addEventListener('click', () => {
  state.display.push({v:'new-value', c:'new-class'}); renderAllTables(); persistState();
});
document.getElementById('addGridGapRow').addEventListener('click', () => {
  state.gridGap.push({t:'new', px:0}); renderAllTables(); persistState();
});
document.getElementById('resetGridGap').addEventListener('click', () => {
  state.gridGap = clone(DEFAULT_GRID_GAP); renderAllTables(); convert(); renderReference(); persistState();
});
document.getElementById('resetSpacing').addEventListener('click', () => {
  state.spacing = clone(DEFAULT_SPACING); renderAllTables(); convert(); renderReference(); persistState();
});
document.getElementById('resetSize').addEventListener('click', () => {
  state.sizeKeywords = clone(DEFAULT_SIZE_KEYWORDS); renderAllTables(); convert(); renderReference(); persistState();
});
document.getElementById('resetRadius').addEventListener('click', () => {
  state.radius = clone(DEFAULT_RADIUS); renderAllTables(); convert(); renderReference(); persistState();
});
document.getElementById('resetDisplay').addEventListener('click', () => {
  state.display = clone(DEFAULT_DISPLAY); renderAllTables(); convert(); renderReference(); persistState();
});

/* ---------- reference / lookup ---------- */
function buildReferenceList(){
  const list = [];
  const spacingFamilies = [
    {base:'margin', neg:true}, {base:'margin-top', neg:true}, {base:'margin-right', neg:true},
    {base:'margin-bottom', neg:true}, {base:'margin-left', neg:true}, {base:'margin-x', neg:true}, {base:'margin-y', neg:true},
    {base:'padding', neg:false}, {base:'padding-top', neg:false}, {base:'padding-right', neg:false},
    {base:'padding-bottom', neg:false}, {base:'padding-left', neg:false}, {base:'padding-x', neg:false}, {base:'padding-y', neg:false}
  ];
  spacingFamilies.forEach(fam => {
    state.spacing.forEach(s => {
      list.push({cls:`${fam.base}-${s.t==='0'?'0':s.t}`, val:`${s.px}px`});
      if(fam.neg && s.px !== 0){
        list.push({cls:`${fam.base}-neg-${s.t}`, val:`-${s.px}px`});
      }
    });
  });
  ['width','height','maxw','minw','maxh','minh'].forEach(base => {
    state.spacing.forEach(s => list.push({cls:`${base}-${s.t==='0'?'0':s.t}`, val:`${s.px}px`}));
    state.sizeKeywords.forEach(s => list.push({cls:`${base}-${s.t}`, val:`${s.px}px`}));
    list.push({cls:`${base}-full`, val:'100%'});
  });
  ['radius','radius-top','radius-bottom','radius-left','radius-right'].forEach(base => {
    state.radius.forEach(r => list.push({cls:`${base}-${r.t}`, val: r.px === 'pill' ? '99rem (pill)' : `${r.px}px`}));
  });
  state.gridGap.forEach(g => list.push({cls:`grid-gap-${g.t}`, val:`${g.px}px (on .grid-row)`}));
  state.display.forEach(d => list.push({cls:d.c, val:`display: ${d.v}`}));
  return list;
}

function renderReference(){
  const q = document.getElementById('refSearch').value.trim().toLowerCase();
  const list = buildReferenceList();
  const filtered = q ? list.filter(r => r.cls.toLowerCase().includes(q) || r.val.toLowerCase().includes(q)) : list;
  const box = document.getElementById('refResults');
  const count = document.getElementById('refCount');
  const shown = filtered.slice(0, 200);
  box.innerHTML = shown.map(r => `<div class="ref-row"><span class="rc">.${r.cls}</span><span class="rv">${r.val}</span></div>`).join('');
  count.textContent = q
    ? `${filtered.length} match${filtered.length===1?'':'es'}${filtered.length>200?' (showing first 200)':''}`
    : `${list.length} classes defined from your current mappings — type to filter`;
}
document.getElementById('refSearch').addEventListener('input', renderReference);

/* ---------- tabs ---------- */
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tabpanel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
  });
});

/* ---------- wire up convert controls ---------- */
document.getElementById('convertBtn').addEventListener('click', convert);
document.getElementById('clearBtn').addEventListener('click', () => {
  document.getElementById('cssInput').value = '';
  document.getElementById('output').innerHTML = '';
});
document.querySelectorAll('.examples button.link').forEach(b => {
  b.addEventListener('click', () => { document.getElementById('cssInput').value = b.dataset.ex; convert(); });
});
document.getElementById('cssInput').addEventListener('keydown', (e) => {
  if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)) convert();
});

loadState();
