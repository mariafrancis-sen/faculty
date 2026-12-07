/* ==========================================================
   js/app.js - Faculty Curriculum Management System
   Vanilla JavaScript, no dependencies.
   All content comes from js/config.js and materials/*.json.
   All text is inserted with textContent / createTextNode,
   so file names and JSON values can never inject HTML.
   Uploaded source files are only DISPLAYED as text, never run.
   ========================================================== */
(function () {
  'use strict';

  const CFG = window.FACULTY_CONFIG || {};
  const FAC = CFG.faculty || {};
  const COL = CFG.college || {};
  const $ = (sel, root) => (root || document).querySelector(sel);

  /* ---------------------------------------------------------
     Small helpers
     --------------------------------------------------------- */
  /** Create an element. attrs: {class, text, href, ...}; children: nodes or strings. */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else node.setAttribute(k, v === true ? '' : v);
    });
    children.flat(Infinity).forEach(c => {
      if (c === null || c === undefined || c === false) return;
      node.append(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return node;
  }

  const unique = arr => [...new Set(arr)];
  const lower = s => String(s || '').toLowerCase();

  /** Natural sort so S2 comes before S10. */
  function natural(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }
  const startYear = y => parseInt(String(y), 10);

  /** A year is archived when it starts before the current academic year. */
  function isArchived(year) {
    const a = startYear(year), c = startYear(CFG.currentAcademicYear);
    return !isNaN(a) && !isNaN(c) && a < c;
  }

  /** Validate a relative path: no protocols, no absolute paths, no "..", no backslashes. */
  function safeRel(p) {
    if (typeof p !== 'string' || !p.trim()) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('/') || p.includes('\\') ||
        p.includes('\0') || p.split('/').some(seg => seg === '..')) return null;
    return p;
  }
  /** Encode each path segment so spaces and special characters work in URLs. */
  const encPath = p => p.split('/').map(encodeURIComponent).join('/');

  async function fetchJSON(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Could not load ' + decodeURIComponent(url) + ' (HTTP ' + res.status + ')');
    return res.json();
  }

  /* ---------- States ---------- */
  const loadingBox = msg => el('div', { class: 'state', role: 'status' }, el('div', { class: 'spinner' }), msg || 'Loading…');
  const emptyBox = (msg, extra) => el('div', { class: 'state' }, msg, extra || null);
  function errorBox(err) {
    let msg = err && err.message ? err.message : String(err);
    const box = el('div', { class: 'state error', role: 'alert' }, el('p', { text: msg }));
    if (location.protocol === 'file:') {
      box.append(el('p', { text: 'This site must be served over HTTP (for example with VS Code Live Server). Opening the HTML file directly cannot load the JSON files.' }));
    }
    return box;
  }

  /* ---------------------------------------------------------
     Academic data access
     --------------------------------------------------------- */
  let indexCache = null;
  async function loadIndex() {
    if (indexCache) return indexCache;
    const data = await fetchJSON('materials/academic-index.json');
    if (!data || !Array.isArray(data.subjects)) throw new Error('academic-index.json must contain a "subjects" list.');
    indexCache = data.subjects.filter(s => {
      if (!s || typeof s !== 'object') return false;
      if (!/^[A-Za-z0-9._-]+$/.test(String(s.id || ''))) return false;      // validate identifier
      const p = safeRel(s.path);
      return p && p.startsWith('materials/');                                 // stay inside materials/
    }).map(s => Object.assign({}, s, { path: s.path.endsWith('/') ? s.path : s.path + '/' }));
    return indexCache;
  }

  const detailCache = {};
  function loadDetails(entry) {
    if (!detailCache[entry.id]) {
      const base = encPath(entry.path);
      detailCache[entry.id] = Promise.all([
        fetchJSON(base + 'subject.json'),
        fetchJSON(base + 'materials.json')
      ]).then(([meta, mats]) => ({
        meta: meta || {},
        materials: Array.isArray(mats && mats.materials) ? mats.materials.filter(m => m && typeof m === 'object') : []
      }));
    }
    return detailCache[entry.id];
  }

  /* ---------------------------------------------------------
     File types, icons and preview support
     --------------------------------------------------------- */
  const PREVIEW = {
    pdf: 'pdf', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image',
    txt: 'text', csv: 'text', md: 'markdown',
    py: 'code', c: 'code', cpp: 'code', java: 'code', js: 'code', sql: 'code'
  };
  const extOf = file => { const m = /\.([A-Za-z0-9]+)$/.exec(file || ''); return m ? m[1].toLowerCase() : ''; };

  function fileIcon(ext) {
    const box = el('span', { class: 'file-icon', 'aria-hidden': 'true' });
    box.innerHTML = '<svg viewBox="0 0 44 52" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h22l10 10v36H6z"/><path d="M28 3v10h10"/></svg>';
    box.append(el('b', { text: (ext || 'file').slice(0, 4).toUpperCase() }));
    return box;
  }

  const CATEGORY_LABELS = {
    syllabus: 'Syllabus', modules: 'Module materials', presentations: 'Presentations',
    assignments: 'Assignments', 'lab-materials': 'Lab manuals', 'sample-programs': 'Sample programs',
    'question-papers': 'Question papers', references: 'Reference materials',
    'additional-resources': 'Additional resources'
  };
  const CATEGORY_ORDER = ['syllabus', 'presentations', 'assignments', 'lab-materials', 'sample-programs',
    'question-papers', 'references', 'additional-resources'];
  function categoryLabel(c) {
    if (CATEGORY_LABELS[c]) return CATEGORY_LABELS[c];
    const t = String(c || 'Other').replace(/[-_]+/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  /* ---------- Safe, minimal Markdown renderer (DOM based) ---------- */
  function mdInline(text, parent) {
    text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/).forEach(part => {
      if (!part) return;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) parent.append(el('strong', { text: part.slice(2, -2) }));
      else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) parent.append(el('code', { text: part.slice(1, -1) }));
      else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) parent.append(el('em', { text: part.slice(1, -1) }));
      else parent.append(document.createTextNode(part));
    });
  }
  function renderMarkdown(src) {
    const root = el('div', { class: 'md' });
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    let para = [], list = null, code = null;
    const flushPara = () => { if (para.length) { const p = el('p'); mdInline(para.join(' '), p); root.append(p); para = []; } };
    const flushList = () => { list = null; };
    lines.forEach(line => {
      if (code) {                                         // inside fenced code block
        if (line.trim().startsWith('```')) { root.append(el('pre', { class: 'code', text: code.join('\n') })); code = null; }
        else code.push(line);
        return;
      }
      if (line.trim().startsWith('```')) { flushPara(); flushList(); code = []; return; }
      const h = /^(#{1,3})\s+(.*)$/.exec(line);
      const li = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
      if (h) { flushPara(); flushList(); const n = el('h' + h[1].length); mdInline(h[2], n); root.append(n); }
      else if (li) {
        flushPara();
        if (!list) { list = el(/^\s*\d+\./.test(line) ? 'ol' : 'ul'); root.append(list); }
        const item = el('li'); mdInline(li[1], item); list.append(item);
      } else if (!line.trim()) { flushPara(); flushList(); }
      else { flushList(); para.push(line.trim()); }
    });
    if (code) root.append(el('pre', { class: 'code', text: code.join('\n') }));
    flushPara();
    return root;
  }

  /* ---------- Preview dialog ---------- */
  let dialog = null;
  function openPreview(title, url, kind, ext) {
    if (!dialog) {
      dialog = el('dialog', { 'aria-labelledby': 'pv-title' });
      document.body.append(dialog);
      dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => dialog.replaceChildren());   // stops PDFs, frees memory
    }
    const body = el('div', { class: 'db' }, loadingBox('Loading preview…'));
    dialog.replaceChildren(
      el('div', { class: 'dh' },
        el('h3', { id: 'pv-title', text: title }),
        el('div', { class: 'row' },
          el('a', { class: 'btn sm ghost', href: url, download: '' }, 'Download'),
          el('button', { class: 'btn sm', type: 'button', 'data-close': '1' }, 'Close'))),
      body);
    $('[data-close]', dialog).addEventListener('click', () => dialog.close());
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');

    if (kind === 'pdf') body.replaceChildren(el('iframe', { src: url, title: title }));
    else if (kind === 'image') body.replaceChildren(el('img', { src: url, alt: title }));
    else {
      fetch(url, { cache: 'no-cache' }).then(r => {
        if (!r.ok) throw new Error('File not found (HTTP ' + r.status + '). Check the path in materials.json.');
        return r.text();
      }).then(text => {
        const LIMIT = 300000;
        const note = text.length > LIMIT ? el('p', { class: 'count', text: 'Preview truncated. Download the file to see everything.' }) : null;
        if (text.length > LIMIT) text = text.slice(0, LIMIT);
        const view = kind === 'markdown' ? renderMarkdown(text) : el('pre', { class: 'code', text: text });
        body.replaceChildren(note, view);
      }).catch(err => body.replaceChildren(errorBox(err)));
    }
  }

  /* ---------------------------------------------------------
     Page chrome: header, footer, theme
     --------------------------------------------------------- */
  function applyTheme() {
    const t = CFG.theme || {};
    const ok = c => typeof c === 'string' && /^(#[0-9a-f]{3,8}|[a-z]+)$/i.test(c);
    if (ok(t.primary)) document.documentElement.style.setProperty('--primary', t.primary);
    if (ok(t.accent)) document.documentElement.style.setProperty('--accent', t.accent);
    let mode = null;
    try { mode = localStorage.getItem('fcms-theme'); } catch (e) { /* ignore */ }
    if (!mode) mode = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
  }
  function toggleTheme(btn) {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('fcms-theme', next); } catch (e) { /* ignore */ }
    btn.textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
  }

  function renderChrome(page, pageTitle) {
    document.title = (pageTitle ? pageTitle + ' | ' : '') + (CFG.websiteTitle || FAC.name || 'Faculty Portal');
    const links = [
      ['index.html', 'Home', 'home'], ['subjects.html', 'Subjects', 'subjects'],
      ['archive.html', 'Academic Archive', 'archive'], ['profile.html', 'Faculty Profile', 'profile'],
      ['profile.html#contact', 'Contact', 'contact']
    ];
    const nav = el('nav', { class: 'nav', id: 'main-nav', 'aria-label': 'Main' },
      links.map(([href, label, key]) => el('a', { href, 'aria-current': key === page ? 'page' : false, text: label })));
    const themeBtn = el('button', { class: 'icon-btn', type: 'button' },
      document.documentElement.getAttribute('data-theme') === 'dark' ? 'Light mode' : 'Dark mode');
    themeBtn.addEventListener('click', () => toggleTheme(themeBtn));
    const menuBtn = el('button', { class: 'icon-btn menu-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'main-nav' }, 'Menu');
    menuBtn.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    const logo = el('img', { src: COL.logo || '', alt: (COL.shortName || 'College') + ' logo' });
    logo.addEventListener('error', () => logo.remove());

    $('#site-header').append(el('div', { class: 'container bar' },
      el('a', { class: 'brand', href: 'index.html' }, logo,
        el('div', {}, el('span', { text: FAC.name || 'Faculty Portal' }),
          el('small', { text: [COL.shortName, 'Faculty Resource Portal'].filter(Boolean).join(' - ') }))),
      nav, el('div', { class: 'row' }, themeBtn, menuBtn)));

    const c = FAC.contact || {};
    $('#site-footer').append(el('div', { class: 'container cols' },
      el('div', {}, el('strong', { text: COL.name || '' }), el('br'),
        'Individual faculty resource portal of ' + (FAC.name || 'the faculty member') + '.', el('br'),
        COL.website ? el('a', { href: COL.website, target: '_blank', rel: 'noopener noreferrer' }, 'Official college website') : null),
      el('div', {},
        c.email ? el('div', {}, 'Email: ', el('a', { href: 'mailto:' + c.email, text: c.email })) : null,
        c.phone ? el('div', {}, 'Phone: ', el('a', { href: 'tel:' + c.phone, text: c.phone })) : null,
        el('div', { text: '© ' + new Date().getFullYear() + ' ' + (FAC.name || '') }))));
  }

  /* ---------------------------------------------------------
     Shared components
     --------------------------------------------------------- */
  function photo(cls) {
    const wrap = el('div');
    const initials = (FAC.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const fallback = () => wrap.replaceChildren(el('div', { class: 'photo-fallback', 'aria-label': FAC.name || 'Faculty' }, initials));
    if (!FAC.photo) { fallback(); return wrap; }
    const img = el('img', { class: 'photo ' + (cls || ''), src: FAC.photo, alt: 'Photograph of ' + (FAC.name || 'faculty member') });
    img.addEventListener('error', fallback);
    wrap.append(img);
    return wrap;
  }

  function subjectCard(entry) {
    const mods = el('li', { text: 'Modules: …' });
    const res = el('li', { text: 'Resources: …' });
    const card = el('article', { class: 'card' },
      el('h3', { text: entry.subjectName || entry.id }),
      el('div', { class: 'count', text: entry.subjectCode || '' }),
      el('ul', { class: 'meta' },
        el('li', { text: entry.academicYear || '' }), el('li', { text: entry.branch || '' }),
        el('li', { text: entry.semester || '' }), mods, res),
      el('a', { class: 'btn', href: 'subject.html?id=' + encodeURIComponent(entry.id) }, 'View Subject'));
    loadDetails(entry).then(d => {
      mods.textContent = 'Modules: ' + (Array.isArray(d.meta.modules) ? d.meta.modules.length : 0);
      res.textContent = 'Resources: ' + d.materials.length;
    }).catch(() => { mods.textContent = 'Modules: -'; res.textContent = 'Resources: -'; });
    return card;
  }

  /* ---------------------------------------------------------
     Page: Home
     --------------------------------------------------------- */
  async function pageHome() {
    renderChrome('home');
    const hero = $('#hero');
    hero.append(el('div', { class: 'container inner' },
      el('div', {},
        CFG.currentAcademicYear ? el('span', { class: 'chip', text: 'Academic year ' + CFG.currentAcademicYear }) : null,
        el('h1', { text: FAC.name || '' }),
        el('p', { class: 'role', text: [FAC.designation, FAC.department].filter(Boolean).join(', ') }),
        el('p', { class: 'welcome', text: CFG.welcomeMessage || '' }),
        el('div', { class: 'row' },
          el('a', { class: 'btn', href: 'subjects.html' }, 'Browse subjects'),
          el('a', { class: 'btn ghost', href: 'archive.html' }, 'Academic archive'),
          el('a', { class: 'btn ghost', href: 'profile.html' }, 'Faculty profile'),
          COL.website ? el('a', { class: 'btn ghost', href: COL.website, target: '_blank', rel: 'noopener noreferrer' }, 'College website') : null)),
      photo()));

    const about = $('#about');
    const facts = [['Designation', FAC.designation], ['Department', FAC.department], ['Qualification', FAC.qualifications],
      ['Teaching experience', FAC.experience], ['Institution', COL.name]].filter(f => f[1]);
    const intro = [FAC.designation, FAC.department && 'in the Department of ' + FAC.department, COL.name && 'at ' + COL.name]
      .filter(Boolean).join(' ');
    about.append(el('h2', { text: 'About' }),
      el('div', { class: 'card' },
        el('p', { text: intro + (FAC.experience ? ', with ' + FAC.experience + ' of teaching experience.' : '.') }),
        el('dl', { class: 'kv' }, facts.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]))));

    const exp = $('#expertise');
    if (Array.isArray(FAC.expertise) && FAC.expertise.length) {
      exp.append(el('h2', { text: 'Areas of expertise' }),
        el('ul', { class: 'tags' }, FAC.expertise.map(t => el('li', { class: 'tag', text: t }))));
    } else exp.remove();

    const cur = $('#current');
    cur.append(el('h2', { text: 'Currently handled subjects' }));
    const box = el('div', {}, loadingBox());
    cur.append(box);
    try {
      const list = (await loadIndex()).filter(s => s.academicYear === CFG.currentAcademicYear);
      box.replaceChildren(list.length ? el('div', { class: 'grid' }, list.map(subjectCard))
        : emptyBox('No subjects are registered for ' + (CFG.currentAcademicYear || 'the current year') + ' yet.'));
    } catch (e) { box.replaceChildren(errorBox(e)); }

    const q = $('#quick');
    q.append(el('h2', { text: 'Quick access' }), el('div', { class: 'grid' },
      [['subjects.html', 'Learning materials', 'Browse notes, assignments and more by subject.'],
       ['archive.html', 'Academic archive', 'Find materials from previous academic years.'],
       ['profile.html', 'Faculty profile', 'Qualifications, experience and contact details.']]
        .map(([h, t, d]) => el('a', { class: 'card', href: h, style: 'text-decoration:none;color:inherit' }, el('h3', { text: t }), el('p', { class: 'count', text: d })))));
  }

  /* ---------------------------------------------------------
     Pages: Subjects and Academic Archive (shared catalog)
     --------------------------------------------------------- */
  async function pageCatalog(archive) {
    renderChrome(archive ? 'archive' : 'subjects', archive ? 'Academic Archive' : 'Subjects');
    const root = $('#catalog');
    root.replaceChildren(loadingBox());
    let subjects;
    try { subjects = (await loadIndex()).filter(s => !archive || isArchived(s.academicYear)); }
    catch (e) { root.replaceChildren(errorBox(e)); return; }
    if (!subjects.length) {
      root.replaceChildren(emptyBox(archive ? 'No archived subjects yet. Subjects from academic years before ' + (CFG.currentAcademicYear || 'the current year') + ' will appear here.'
        : 'No subjects found in academic-index.json.'));
      return;
    }

    const p = new URLSearchParams(location.search);
    const f = { year: p.get('year') || '', branch: p.get('branch') || '', semester: p.get('semester') || '', q: p.get('q') || '' };
    if (!archive && !p.has('year') && subjects.some(s => s.academicYear === CFG.currentAcademicYear)) f.year = CFG.currentAcademicYear;

    const mkSelect = (id, label) => { const s = el('select', { id }); return [s, el('label', { class: 'field', for: id }, label, s)]; };
    const [yearSel, yearField] = mkSelect('f-year', archive ? 'Previous academic year' : 'Academic year');
    const [branchSel, branchField] = mkSelect('f-branch', 'Branch');
    const [semSel, semField] = mkSelect('f-sem', 'Semester');
    const search = el('input', { type: 'search', id: 'f-q', placeholder: 'Search by subject name or code', value: f.q, 'aria-label': 'Search subjects' });
    const count = el('p', { class: 'count', 'aria-live': 'polite' });
    const grid = el('div', { class: 'grid' });
    root.replaceChildren(
      el('div', { class: 'filters' }, yearField, branchField, semField, el('label', { class: 'field' }, 'Search', search)),
      count, grid);

    const fill = (sel, values, current, allLabel) => {
      sel.replaceChildren(el('option', { value: '', text: allLabel }), ...values.map(v => el('option', { value: v, text: v })));
      sel.value = current;
    };
    function update() {
      const years = unique(subjects.map(s => s.academicYear)).sort((a, b) => startYear(b) - startYear(a));
      if (!years.includes(f.year)) f.year = '';
      const inYear = subjects.filter(s => !f.year || s.academicYear === f.year);
      const branches = unique(inYear.map(s => s.branch)).sort(natural);
      if (!branches.includes(f.branch)) f.branch = '';
      const inBranch = inYear.filter(s => !f.branch || s.branch === f.branch);
      const sems = unique(inBranch.map(s => s.semester)).sort(natural);
      if (!sems.includes(f.semester)) f.semester = '';
      fill(yearSel, years, f.year, archive ? 'All archived years' : 'All years');
      fill(branchSel, branches, f.branch, 'All branches');
      fill(semSel, sems, f.semester, 'All semesters');

      const q = lower(f.q.trim());
      const list = inBranch.filter(s => (!f.semester || s.semester === f.semester) &&
        (!q || lower(s.subjectName).includes(q) || lower(s.subjectCode).includes(q)))
        .sort((a, b) => startYear(b.academicYear) - startYear(a.academicYear) || natural(a.branch, b.branch) || natural(a.semester, b.semester) || natural(a.subjectName, b.subjectName));
      count.textContent = list.length + (list.length === 1 ? ' subject' : ' subjects');
      grid.replaceChildren(...(list.length ? list.map(subjectCard) : [emptyBox('No subjects match these filters. Try clearing the search or choosing "All".')]));

      const np = new URLSearchParams();                       // keep the URL shareable
      Object.entries(f).forEach(([k, v]) => { if (v) np.set(k, v); });
      history.replaceState(null, '', location.pathname + (np.toString() ? '?' + np : ''));
    }
    yearSel.addEventListener('change', () => { f.year = yearSel.value; update(); });
    branchSel.addEventListener('change', () => { f.branch = branchSel.value; update(); });
    semSel.addEventListener('change', () => { f.semester = semSel.value; update(); });
    search.addEventListener('input', () => { f.q = search.value; update(); });
    update();
  }

  /* ---------------------------------------------------------
     Page: Subject details
     --------------------------------------------------------- */
  function materialItem(m, entry) {
    const file = safeRel(m.file);
    const ext = extOf(m.file);
    const title = String(m.title || (m.file ? m.file.split('/').pop() : 'Untitled'));
    const url = file ? encPath(entry.path) + encPath(file) : null;
    const kind = PREVIEW[ext];
    const actions = el('div', { class: 'row' });
    if (url && kind) {
      const b = el('button', { class: 'btn sm ghost', type: 'button' }, 'Preview');
      b.addEventListener('click', () => openPreview(title, url, kind, ext));
      actions.append(b);
    }
    if (url) actions.append(el('a', { class: 'btn sm', href: url, download: '' }, 'Download'));
    else actions.append(el('span', { class: 'tag', text: 'Invalid file path' }));

    const item = el('div', { class: 'material' }, fileIcon(ext),
      el('div', { class: 'info' },
        el('h4', { text: title }),
        m.description ? el('p', { text: m.description }) : null,
        el('ul', { class: 'meta' },
          ext ? el('li', { text: '.' + ext }) : null,
          el('li', { text: categoryLabel(m.category) }),
          m.type ? el('li', { text: m.type }) : null)),
      actions);
    item.dataset.s = lower([title, m.description, m.type, m.category, ext, m.file].join(' '));
    return item;
  }

  function section(title, items, open, emptyMsg) {
    const d = el('details', { class: 'module' },
      el('summary', {}, el('span', { text: title }), el('span', { class: 'count', text: items.length + (items.length === 1 ? ' item' : ' items') })),
      el('div', { class: 'body' }, items.length ? items : el('p', { class: 'count', text: emptyMsg || 'No materials added yet.' })));
    if (open) d.open = true;
    return d;
  }

  async function pageSubject() {
    const root = $('#subject');
    root.replaceChildren(loadingBox());
    renderChrome('subjects', 'Subject');
    const id = new URLSearchParams(location.search).get('id') || '';
    try {
      const index = await loadIndex();
      const entry = /^[A-Za-z0-9._-]+$/.test(id) ? index.find(s => s.id === id) : null;
      if (!entry) throw new Error('Subject not found. Check the link or choose a subject from the Subjects page.');
      const { meta, materials } = await loadDetails(entry);
      const name = meta.subjectName || entry.subjectName;
      document.title = name + ' | ' + (CFG.websiteTitle || '');

      const year = meta.academicYear || entry.academicYear, branch = meta.branch || entry.branch, sem = meta.semester || entry.semester;
      const listPage = isArchived(year) ? 'archive.html' : 'subjects.html';
      const q = (o) => listPage + '?' + new URLSearchParams(o);
      const crumbs = el('ol', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' },
        el('li', {}, el('a', { href: q({ year }), text: year })),
        el('li', {}, el('a', { href: q({ year, branch }), text: branch })),
        el('li', {}, el('a', { href: q({ year, branch, semester: sem }), text: sem })),
        el('li', { 'aria-current': 'page', text: name }));

      // ---- group the materials ----
      const modulesMeta = Array.isArray(meta.modules) ? meta.modules.filter(m => m && m.id) : [];
      const byModule = {}, byCat = {};
      materials.forEach(m => {
        if (m.module) (byModule[m.module] = byModule[m.module] || []).push(m);
        else (byCat[m.category || 'additional-resources'] = byCat[m.category || 'additional-resources'] || []).push(m);
      });
      const moduleIds = modulesMeta.map(m => m.id).concat(Object.keys(byModule).filter(k => !modulesMeta.some(m => m.id === k)));
      const sections = [];
      const modSecs = moduleIds.map((mid, i) => {
        const mm = modulesMeta.find(m => m.id === mid);
        return section('Module ' + (i + 1) + ': ' + (mm && mm.name ? mm.name : mid), (byModule[mid] || []).map(m => materialItem(m, entry)), i === 0);
      });
      sections.push(...modSecs);
      const cats = unique(CATEGORY_ORDER.concat(Object.keys(byCat)));
      const catSecs = [];
      cats.forEach(c => {
        const list = byCat[c] || [];
        if (!list.length && c !== 'syllabus') return;
        const emptyMsg = c === 'syllabus' ? 'The official syllabus has not been uploaded yet.' : '';
        catSecs.push(section(categoryLabel(c), list.map(m => materialItem(m, entry)), false, emptyMsg));
      });
      sections.push(...catSecs);

      // ---- search + expand/collapse ----
      const search = el('input', { type: 'search', placeholder: 'Search learning materials in this subject', 'aria-label': 'Search learning materials' });
      const none = el('div', { class: 'state', hidden: true }, 'No materials match your search.');
      search.addEventListener('input', () => {
        const term = lower(search.value.trim());
        let shown = 0;
        sections.forEach(sec => {
          let visible = 0;
          sec.querySelectorAll('.material').forEach(it => {
            const hit = !term || it.dataset.s.includes(term);
            it.hidden = !hit; if (hit) visible++;
          });
          sec.hidden = !!term && visible === 0;
          if (term && visible) sec.open = true;
          shown += visible;
        });
        none.hidden = !term || shown > 0;
      });
      const setAll = open => sections.forEach(s => { s.open = open; });

      root.replaceChildren(
        crumbs,
        el('div', { class: 'section' },
          el('h1', { class: 'page-title', text: name }),
          el('p', { class: 'count', text: meta.subjectCode || entry.subjectCode || '' }),
          el('ul', { class: 'meta' },
            el('li', { text: 'Academic year: ' + year }), el('li', { text: 'Branch: ' + branch }),
            el('li', { text: 'Semester: ' + sem }), meta.scheme ? el('li', { text: 'Scheme: ' + meta.scheme }) : null),
          meta.description ? el('p', { class: 'lead', text: meta.description }) : null,
          meta.demo ? el('div', { class: 'demo-note', role: 'note', text: 'Demonstration materials: the content here is sample material generated for this portal. It is not official college or university content.' }) : null),
        el('div', { class: 'filters' },
          el('label', { class: 'field' }, 'Search materials', search),
          el('div', { class: 'row', style: 'align-items:end' },
            el('button', { class: 'btn sm ghost', type: 'button', 'data-act': 'open' }, 'Expand all'),
            el('button', { class: 'btn sm ghost', type: 'button', 'data-act': 'close' }, 'Collapse all'))),
        modSecs.length ? el('h2', { class: 'cat-title', text: 'Modules' }) : null, ...modSecs,
        el('h2', { class: 'cat-title', text: 'Resources by category' }), ...catSecs, none);
      $('[data-act="open"]', root).addEventListener('click', () => setAll(true));
      $('[data-act="close"]', root).addEventListener('click', () => setAll(false));
    } catch (e) {
      root.replaceChildren(errorBox(e), el('p', {}, el('a', { class: 'btn', href: 'subjects.html' }, 'Back to subjects')));
    }
  }

  /* ---------------------------------------------------------
     Page: Faculty profile (hides anything left blank)
     --------------------------------------------------------- */
  function pageProfile() {
    renderChrome('profile', 'Faculty Profile');
    const root = $('#profile');
    const list = arr => Array.isArray(arr) && arr.length ? arr : null;
    const block = (title, node) => el('section', { class: 'section' }, el('h2', { text: title }), node);
    const c = FAC.contact || {};

    const facts = [['Department', FAC.department], ['Educational qualifications', FAC.qualifications],
      ['Teaching experience', FAC.experience], ['Institution', COL.name]].filter(f => f[1]);

    root.append(el('div', { class: 'section' }, el('div', { class: 'profile-head' }, photo(),
      el('div', {}, el('h1', { class: 'page-title', text: FAC.name || '' }),
        el('p', { class: 'lead', text: FAC.designation || '' }),
        el('dl', { class: 'kv' }, facts.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]))))));

    if (FAC.biography) root.append(block('Professional biography', el('p', { class: 'lead', text: FAC.biography })));
    if (list(FAC.expertise)) root.append(block('Areas of expertise', el('ul', { class: 'tags' }, FAC.expertise.map(t => el('li', { class: 'tag', text: t })))));
    if (list(FAC.researchInterests)) root.append(block('Research interests', el('ul', { class: 'tags' }, FAC.researchInterests.map(t => el('li', { class: 'tag', text: t })))));
    if (list(FAC.publications)) root.append(block('Research publications', el('ul', { class: 'plain-list' }, FAC.publications.map(t => el('li', { text: t })))));
    if (list(FAC.achievements)) root.append(block('Professional achievements', el('ul', { class: 'plain-list' }, FAC.achievements.map(t => el('li', { text: t })))));
    if (list(FAC.profileLinks)) {
      const links = FAC.profileLinks.filter(l => l && /^https?:\/\//i.test(l.url || ''));
      if (links.length) root.append(block('Professional profiles', el('div', { class: 'row' },
        links.map(l => el('a', { class: 'btn ghost', href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label || l.url })))));
    }
    if (c.email || c.phone) {
      const sec = block('Contact', el('div', { class: 'card' }, el('dl', { class: 'kv' },
        c.email ? [el('dt', { text: 'Email' }), el('dd', {}, el('a', { href: 'mailto:' + c.email, text: c.email }))] : null,
        c.phone ? [el('dt', { text: 'Phone' }), el('dd', {}, el('a', { href: 'tel:' + c.phone, text: c.phone }))] : null,
        COL.website ? [el('dt', { text: 'College' }), el('dd', {}, el('a', { href: COL.website, target: '_blank', rel: 'noopener noreferrer', text: COL.website }))] : null)));
      sec.id = 'contact';
      root.append(sec);
    }
  }

  /* ---------------------------------------------------------
     Start
     --------------------------------------------------------- */
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    const page = document.body.dataset.page;
    if (page === 'home') pageHome();
    else if (page === 'subjects') pageCatalog(false);
    else if (page === 'archive') pageCatalog(true);
    else if (page === 'subject') pageSubject();
    else if (page === 'profile') pageProfile();
  });
})();
