/* ADDDAYS — UI controller: wizard, charts, results. Vanilla, zero-dep. */
(function () {
  'use strict';

  var E = window.ADDDAYS, ICON = window.ICON;
  window.APP_LANG = localStorage.getItem('adddays_lang') || 'th';

  var state = { answers: {}, step: 0, last: null };

  function L() { return window.I18N[window.APP_LANG]; }
  function t(o) { return E.t(o); }
  function scoreName() { return (window.ADDAYS_CONFIG && window.ADDAYS_CONFIG.mode === 'life') ? 'Life Score' : 'Longevity Score'; }
  function $(s, r) { return (r || document).querySelector(s); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  /* seed defaults */
  E.SECTIONS.forEach(function (s) {
    s.fields.forEach(function (f) { if (state.answers[f.id] == null && f.default != null) state.answers[f.id] = f.default; });
  });

  /* ============ language ============ */
  function setLang(l) {
    window.APP_LANG = l;
    localStorage.setItem('adddays_lang', l);
    document.documentElement.lang = l;
    renderStatic();
    renderHome();
    $('#lang-th').classList.toggle('on', l === 'th');
    $('#lang-en').classList.toggle('on', l === 'en');
    if (window.ADDAUTH) window.ADDAUTH.updateNav();
    var view = currentView();
    if (view === 'assess') renderStep();
    else if (view === 'results' && state.last) renderResults(state.last, true);
    else if (view === 'learn') renderLearn();
    else if (view === 'profile') renderProfile();
  }
  function currentView() {
    if (!$('#results').classList.contains('hidden')) return 'results';
    if (!$('#assess').classList.contains('hidden')) return 'assess';
    if (!$('#learn').classList.contains('hidden')) return 'learn';
    if (!$('#fortune').classList.contains('hidden')) return 'fortune';
    if (!$('#rewards').classList.contains('hidden')) return 'rewards';
    if (!$('#profile').classList.contains('hidden')) return 'profile';
    return 'home';
  }

  /* ============ static UI text ============ */
  function renderStatic() {
    var x = L();
    document.querySelectorAll('[data-i]').forEach(function (n) {
      var k = n.getAttribute('data-i');
      if (x[k] != null) n.innerHTML = x[k];
    });
  }

  /* ============ navigation between views ============ */
  function show(view) {
    if (view !== 'profile' && typeof stopCountdown === 'function') stopCountdown();
    ['home', 'assess', 'results', 'learn', 'fortune', 'rewards', 'profile'].forEach(function (v) {
      $('#' + v).classList.toggle('hidden', v !== view);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startAssess() { state.step = 0; show('assess'); renderStep(); }
  function showLearn() { show('learn'); renderLearn(); }
  function showFortune() { show('fortune'); renderFortune(); }

  /* ============ wizard ============ */
  function renderStep() {
    var s = E.SECTIONS[state.step];
    var total = E.SECTIONS.length;
    var x = L();
    var pct = Math.round(((state.step) / total) * 100);

    var html = '' +
      '<div class="progress"><span style="width:' + (pct + 100 / total) + '%"></span></div>' +
      '<div class="assess-body">' +
        '<div class="step-meta">' + x.step + ' ' + (state.step + 1) + ' ' + x.of + ' ' + total + '</div>' +
        '<h2><span class="ic">' + ICON(s.icon, 26) + '</span>' + t(s.title) + '</h2>' +
        '<p class="assess-desc">' + t(s.desc) + '</p>' +
        '<div class="fields"></div>' +
        '<div class="wizard-nav">' +
          (state.step > 0
            ? '<button class="btn plain" id="w-back">' + ICON('arrowLeft', 18) + ' ' + x.back + '</button>'
            : '<span></span>') +
          '<button class="btn dark" id="w-next">' +
            (state.step === total - 1 ? x.seeresult + ' ' + ICON('spark', 18) : x.next + ' ' + ICON('arrowRight', 18)) +
          '</button>' +
        '</div>' +
      '</div>';

    var card = $('#assess-card');
    card.innerHTML = html;
    var box = $('.fields', card);
    s.fields.forEach(function (f) { box.appendChild(renderField(f)); });

    if (state.step > 0) $('#w-back').onclick = function () { state.step--; renderStep(); };
    $('#w-next').onclick = function () {
      if (state.step === total - 1) { compute(); }
      else { state.step++; renderStep(); }
    };
  }

  function renderField(f) {
    var wrap = el('<div class="field"></div>');
    var lbl = '<label class="q">' + t(f.label) + '</label>';
    if (f.help) lbl += '<div class="help">' + t(f.help) + '</div>';
    wrap.innerHTML = lbl;

    if (f.type === 'number') {
      var inp = el('<input type="number" min="' + f.min + '" max="' + f.max + '" step="' + (f.step || 1) + '" value="' + (state.answers[f.id] != null ? state.answers[f.id] : '') + '">');
      inp.oninput = function () { state.answers[f.id] = +inp.value; };
      wrap.appendChild(inp);

    } else if (f.type === 'slider') {
      var row = el('<div class="slider-row"></div>');
      var rng = el('<input type="range" min="' + f.min + '" max="' + f.max + '" step="' + (f.step || 1) + '" value="' + (state.answers[f.id] != null ? state.answers[f.id] : f.default) + '">');
      var out = el('<div class="slider-val"></div>');
      function paint() { out.innerHTML = rng.value + ' <small>' + (f.unit ? t(f.unit) : '') + '</small>'; }
      rng.oninput = function () { state.answers[f.id] = +rng.value; paint(); };
      paint();
      row.appendChild(rng); row.appendChild(out);
      wrap.appendChild(row);

    } else if (f.type === 'segmented') {
      var seg = el('<div class="seg"></div>');
      f.options.forEach(function (o) {
        var b = el('<button>' + t(o.label) + '</button>');
        if (state.answers[f.id] === o.v) b.classList.add('on');
        b.onclick = function () {
          state.answers[f.id] = o.v;
          seg.querySelectorAll('button').forEach(function (n) { n.classList.remove('on'); });
          b.classList.add('on');
        };
        seg.appendChild(b);
      });
      wrap.appendChild(seg);

    } else if (f.type === 'select') {
      var sel = el('<select class="sel"></select>');
      f.options.forEach(function (o) {
        var op = el('<option value="' + o.v + '">' + t(o.label) + '</option>');
        if (state.answers[f.id] === o.v) op.selected = true;
        sel.appendChild(op);
      });
      sel.onchange = function () { state.answers[f.id] = sel.value; };
      wrap.appendChild(sel);
    }
    return wrap;
  }

  /* ============ compute & results ============ */
  function compute() {
    var r = E.score(state.answers);
    state.last = r;
    try { localStorage.setItem('adddays_last', JSON.stringify(state.answers)); } catch (e) {}
    show('results');
    renderResults(r);
  }

  function renderResults(r, keepScroll) {
    var x = L();
    var c = $('#results-body');
    var up = r.deltaCurrentYears >= 0;

    var html = '' +
      '<div class="result-head-bar">' +
        '<h2>' + x.result_head + '</h2>' +
        '<button class="btn dark btn-save-top" id="r-save-top">' + ICON('download', 18) + ' ' + x.save_result + '</button>' +
      '</div>' +

      ((state.answers && (state.answers.mood === 'low' || state.answers.mood === 'diagnosed')) ?
        '<div class="crisis-note">' + ICON('heart', 22) +
          '<div><div class="ch">' + x.crisis_head + '</div><div class="cb">' + x.crisis_body + '</div></div>' +
        '</div>' : '') +

      '<div class="result-top">' +
        '<div class="card gauge-card">' +
          gaugeSVG(r.score, r.tier.color) +
          '<div class="score-label">' + scoreName() + '</div>' +
          '<div class="tier" style="color:' + r.tier.color + '">' + t(r.tier.label) + '</div>' +
        '</div>' +

        '<div class="card le-card">' +
          '<div>' +
            '<div class="le-label">' + x.le_label + '</div>' +
            '<div class="le-main"><span class="big">~' + r.adjustedLE + '</span><span class="unit">' + x.years + '</span></div>' +
            '<div class="le-range">' + x.le_range + ' <b>' + r.adjustedLELow + '–' + r.adjustedLEHigh + '</b> ' + x.years + '</div>' +
          '</div>' +
          '<div class="delta-badge ' + (up ? 'up' : 'down') + '">' +
            ICON(up ? 'trend' : 'pulse', 16) + ' ' +
            (up ? '+' : '') + r.deltaCurrentYears + ' ' + x.years + ' · ' +
            (up ? x.vs_avg_plus : x.vs_avg_minus) +
          '</div>' +
          '<div class="le-stats">' +
            '<div class="le-stat"><div class="n">' + r.age + '</div><div class="l">' + x.your_age + '</div></div>' +
            '<div class="le-stat"><div class="n">~' + r.yearsLeft + '</div><div class="l">' + x.yearsleft + ' ' + x.years + '</div></div>' +
            '<div class="le-stat"><div class="n">' + r.bmi + '</div><div class="l">' + x.bmi + '</div></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="estimate-note">' + ICON('info', 16) + '<span>' + x.le_estimate_note + '</span></div>' +

      (r.totalPotentialDays > 5 ?
      '<div class="potential">' +
        '<div class="txt"><h3>' + ICON('spark', 18) + ' ' + x.potential_head + '</h3><p>' + x.potential_sub + '</p></div>' +
        '<div class="num"><div class="big">+' + r.totalPotentialDays.toLocaleString() + ' <span style="font-size:20px">' + x.days + '</span></div>' +
          '<div class="small">≈ ' + r.totalPotentialYears + ' ' + x.years + '</div></div>' +
      '</div>' : '') +

      '<div class="card breakdown-card" style="margin-top:22px">' +
        '<div class="le-label" style="margin-bottom:6px">' + x.breakdown + '</div>' +
        '<div class="breakdown">' +
          '<div class="radar-wrap">' + radarSVG(r.pillars) + '</div>' +
          '<div class="bars">' + barsHTML(r.pillars) + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="recs">' +
        '<div class="section-head" style="text-align:left">' +
          '<h2 style="text-align:left;font-size:24px">' + x.recs_head + '</h2>' +
          '<p style="margin:2px 0 0">' + x.recs_sub + '</p>' +
        '</div>' +
        (r.recommendations.length ? '<div class="rec-list">' + recsHTML(r.recommendations) + '</div>'
          : '<div class="allgood">' + ICON('check', 20) + ' ' + x.allgood + '</div>') +
      '</div>' +

      '<details class="method card">' +
        '<summary>' + ICON('info', 18) + ' ' + x.method + '</summary>' +
        methodHTML() +
      '</details>' +

      '<div class="disclaimer">' + ICON('info', 18) + '<span>' + x.disclaimer + '</span></div>' +

      '<div class="result-actions">' +
        '<button class="btn dark" id="r-save">' + ICON('download', 18) + ' ' + ((window.ADDAUTH && window.ADDAUTH.isSignedIn()) ? x.save_result : x.save_login) + '</button>' +
        '<button class="btn plain" id="r-again">' + ICON('refresh', 18) + ' ' + x.again + '</button>' +
        '<button class="btn secondary" id="r-print">' + ICON('print', 18) + ' ' + x.print + '</button>' +
      '</div>';

    c.innerHTML = html;
    $('#r-again').onclick = function () { startAssess(); };
    $('#r-print').onclick = function () { window.print(); };
    function doSave(btn) {
      if (!(window.ADDAUTH && window.ADDAUTH.isSignedIn())) { window.ADDAUTH.signIn(); return; }
      // PDPA: explicit consent before storing sensitive health data.
      if (!hasConsent()) { requestConsent(function () { doSave(btn); }); return; }
      btn.disabled = true; btn.innerHTML = L().save_saving;
      window.ADDAUTH.api('/api/scores', { method: 'POST', body: JSON.stringify({
        score: r.score, tier: t(r.tier.label), age: r.age, sex: r.sex, bmi: r.bmi,
        baseline_le: r.baselineLE, adjusted_le: r.adjustedLE, delta_years: r.deltaCurrentYears,
        potential_days: r.totalPotentialDays, answers: state.answers,
        report: reportSnapshot(r)
      }) }).then(function (res) {
        var done = ICON('check', 18) + ' ' + L().save_done;
        ['r-save', 'r-save-top'].forEach(function (id) { var b = $('#' + id); if (b) { b.innerHTML = done; b.disabled = true; } });
        if (res && res.points && res.points.awarded > 0) pointsToast(res.points.awarded);
      }).catch(function () { btn.disabled = false; btn.innerHTML = ICON('download', 18) + ' ' + L().save_result; });
    }
    ['r-save', 'r-save-top'].forEach(function (id) { var b = $('#' + id); if (b) b.onclick = function () { doSave(b); }; });
    if (!keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---- gauge (semicircle) ---- */
  function gaugeSVG(score, color) {
    var r = 80, cx = 100, cy = 105, circ = Math.PI * r;
    var frac = Math.max(0, Math.min(1, score / 100));
    var dash = circ * frac;
    return '' +
      '<svg width="200" height="128" viewBox="0 0 200 128">' +
        '<path d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="#e8f2ef" stroke-width="16" stroke-linecap="round"/>' +
        '<path d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="' + color + '" stroke-width="16" stroke-linecap="round" ' +
          'stroke-dasharray="' + dash + ' ' + circ + '" style="transition:stroke-dasharray .8s ease"/>' +
        '<text x="100" y="98" text-anchor="middle" font-size="44" font-weight="800" fill="#0f3d3a">' + score + '</text>' +
        '<text x="100" y="120" text-anchor="middle" font-size="13" fill="#8197a0">/ 100</text>' +
      '</svg>';
  }

  /* ---- radar (6 axes) ---- */
  function radarSVG(pillars) {
    var keys = Object.keys(E.PILLARS);
    var n = keys.length, cx = 150, cy = 150, R = 110;
    var rings = '', axes = '', labels = '', pts = [];
    [0.25, 0.5, 0.75, 1].forEach(function (g) {
      var d = '';
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / n;
        var px = cx + Math.cos(a) * R * g, py = cy + Math.sin(a) * R * g;
        d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ' ' + py.toFixed(1) + ' ';
      }
      rings += '<path d="' + d + 'Z" fill="none" stroke="#e2eae8" stroke-width="1"/>';
    });
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / n;
      var ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R;
      axes += '<line x1="' + cx + '" y1="' + cy + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '" stroke="#e2eae8"/>';
      var sc = pillars[keys[i]].score / 100;
      var vx = cx + Math.cos(a) * R * sc, vy = cy + Math.sin(a) * R * sc;
      pts.push(vx.toFixed(1) + ',' + vy.toFixed(1));
      var lx = cx + Math.cos(a) * (R + 24), ly = cy + Math.sin(a) * (R + 24);
      var anchor = Math.abs(Math.cos(a)) < 0.3 ? 'middle' : (Math.cos(a) > 0 ? 'start' : 'end');
      labels += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="' + anchor + '" font-size="11.5" font-weight="600" fill="#4a6168">' + t(E.PILLARS[keys[i]].label) + '</text>';
    }
    return '' +
      '<svg width="300" height="300" viewBox="0 0 300 300">' +
        rings + axes +
        '<polygon points="' + pts.join(' ') + '" fill="rgba(13,148,136,.18)" stroke="#0d9488" stroke-width="2" stroke-linejoin="round"/>' +
        labels +
      '</svg>';
  }

  function barColor(s) { return s >= 80 ? '#10b981' : s >= 60 ? '#22c55e' : s >= 40 ? '#eab308' : s >= 25 ? '#f97316' : '#ef4444'; }
  function barsHTML(pillars) {
    return Object.keys(E.PILLARS).map(function (k) {
      var p = pillars[k];
      return '<div class="bar-row">' +
        '<div class="nm">' + ICON(E.PILLARS[k].icon, 16) + ' ' + t(p.label) + '</div>' +
        '<div class="track"><span style="width:' + p.score + '%;background:' + barColor(p.score) + '"></span></div>' +
        '<div class="v">' + p.score + '</div>' +
      '</div>';
    }).join('');
  }

  function recsHTML(recs) {
    var n = 0;
    var quant = recs.filter(function (r) { return !r.measure; }).slice(0, 10);
    var meas = recs.filter(function (r) { return r.measure; });
    return quant.concat(meas).map(function (r) {
      var tag = t(E.PILLARS[r.pillar] ? E.PILLARS[r.pillar].label : { th: '', en: '' });
      if (r.measure) {
        return '<div class="rec measure">' +
          '<div class="rank">' + ICON('info', 16) + '</div>' +
          '<div class="body"><div class="pill-tag">' + tag + '</div><div class="txt">' + t(r.text) + '</div></div>' +
          '<div class="gain measure-badge">' + ICON('pulse', 15) + '<span>' + L().rec_measure + '</span></div>' +
        '</div>';
      }
      n++;
      return '<div class="rec">' +
        '<div class="rank">' + n + '</div>' +
        '<div class="body"><div class="pill-tag">' + tag + '</div>' +
          '<div class="txt">' + t(r.text) + '</div></div>' +
        '<div class="gain"><div class="d"><span class="plus">+</span>' + r.days.toLocaleString() + '</div><div class="u">' + L().rec_unit + '</div></div>' +
      '</div>';
    }).join('');
  }

  function methodHTML() {
    var th = window.APP_LANG === 'th';
    var intro = th
      ? '<p class="refs">Longevity Score รวมกรอบ <b>Life’s Essential 8</b> ของ AHA เข้ากับปัจจัยยืดอายุที่มีหลักฐานเชิงประจักษ์ แต่ละด้านให้คะแนน 0–100 ถ่วงน้ำหนักเป็นคะแนนรวม ส่วน “อายุขัยโดยประมาณ” เริ่มจากตารางชีพ แล้วปรับด้วยผลของแต่ละพฤติกรรม (หน่วยเป็น “ปีเทียบกับค่าเฉลี่ยคนวัยเดียวกัน”) ค่าสัมประสิทธิ์ดึงมาจากเปเปอร์หลักด้านล่าง:</p>'
      : '<p class="refs">The Longevity Score blends the AHA <b>Life’s Essential 8</b> with additional evidence-based longevity factors. Each domain is scored 0–100 and weighted into the total. The estimated lifespan starts from a life table, then adjusts for each behaviour (in years vs the average person your age). Coefficients are drawn from the primary studies below:</p>';
    var combine = th
      ? '<p class="refs"><b>การรวมปัจจัย:</b> ผลแต่ละด้าน “ไม่บวกตรงๆ” เพราะปัจจัยทับซ้อนกัน (เช่น การออกกำลังกาย–ความฟิต–การนั่ง, อาหาร–BMI) เราจึงใช้ฟังก์ชันบีบอัด (tanh) ที่จำกัดผลรวมสูงสุดให้อยู่ในกรอบที่งานวิจัยพบจริง — <b>Li et al. 2018 (Circulation)</b>: 5 พฤติกรรมสุขภาพดี ยืดอายุ ~14 ปี (หญิง) / ~12 ปี (ชาย) ที่อายุ 50 ตัวเลข “+วัน” ของแต่ละคำแนะนำคือผลส่วนเพิ่ม (marginal) หากแก้ปัจจัยนั้นเพียงอย่างเดียว</p>'
      : '<p class="refs"><b>How factors combine:</b> Effects are NOT simply additive — factors overlap (activity–fitness–sitting; diet–BMI), so a tanh compression caps the total within the empirically observed ceiling. <b>Li et al. 2018 (Circulation)</b>: 5 low-risk habits add ~14 yrs (women) / ~12 yrs (men) at age 50. Each recommendation’s “+days” is the marginal effect of fixing that one factor alone.</p>';
    var limits = th
      ? '<p class="refs"><b>ข้อจำกัด & การปรับเทียบ:</b> (1) ค่าเป็น <b>ช่วงประมาณ ± ปี</b> ไม่ใช่ตัวเลขเป๊ะ — เป็นค่าเฉลี่ยประชากร ไม่ใช่คำทำนายรายบุคคล · (2) เกณฑ์ BMI ปรับเป็นมาตรฐาน <b>เอเชีย-แปซิฟิก</b> (เสี่ยงที่ค่าต่ำกว่าฝรั่ง) · (3) ผลที่ “เพิ่มได้” <b>ลดทอนตามอายุ</b> (ผู้สูงวัยมีเวลาสะสมผลน้อยกว่า) · (4) ค่าสัมประสิทธิ์ส่วนใหญ่มาจาก cohort ตะวันตก/นานาชาติ นำมาปรับกับตารางชีพไทย · (5) ปัจจัยเสี่ยงรุนแรงบางตัว (สูบจัด เบาหวานคุมไม่ได้ ความดันสูงมาก อ้วนมาก โรคร้ายแรง) จะ <b>จำกัดเพดานคะแนน</b> ไม่ให้ดูปลอดภัยเกินจริง · (6) แอปไม่ทราบโรคที่ตรวจไม่เจอ/ไม่ได้กรอก — โปรดตรวจสุขภาพจริง</p>'
      : '<p class="refs"><b>Limitations & calibration:</b> (1) results are a <b>± year range</b>, a population average, not a personal prediction · (2) BMI thresholds use <b>Asia-Pacific</b> cut-offs (risk at lower BMI) · (3) achievable gains are <b>age-attenuated</b> (older = less runway) · (4) most coefficients come from Western/international cohorts mapped onto a Thai life table · (5) a few severe risks (heavy smoking, uncontrolled diabetes, very high BP, severe obesity, serious disease) <b>cap the headline score</b> so it can’t look falsely safe · (6) the app can’t see undiagnosed/unentered conditions — get a real check-up.</p>';
    return intro + '<ul class="refs">' +
      '<li>Lloyd-Jones et al. 2022 — <i>Life’s Essential 8</i>, Circulation.</li>' +
      '<li>Moore et al. 2012 — leisure activity → +1.8 / +3.4 / +4.5 yrs (low/recommended/high), PLoS Med.</li>' +
      '<li>Mandsager et al. 2018 — cardiorespiratory fitness & mortality, JAMA Netw Open.</li>' +
      '<li>Fadnes et al. 2022 — <i>Food4HealthyLife</i>: optimal vs Western diet ≈ +8 yrs at age 60 (legumes/whole grains/nuts top), PLoS Med.</li>' +
      '<li>Jha et al. 2013 — smoking shortens life ~10 yrs; quitting recovers most, NEJM.</li>' +
      '<li>Prospective Studies Collaboration 2009 — BMI mortality nadir 22.5–25; 40–45 ≈ 8–10 yrs lost, Lancet.</li>' +
      '<li>Global BMI Mortality Collaboration 2016 — HR ≈ 1.31 per 5 kg/m² above 25, Lancet.</li>' +
      '<li>Lewington et al. 2002 — vascular mortality ~doubles per +20 mmHg systolic, Lancet.</li>' +
      '<li>Emerging Risk Factors Collaboration 2011 — diabetes HR 1.80; ~6 yrs lost at age 50, NEJM.</li>' +
      '<li>Cappuccio et al. 2010 — sleep U-shape: short RR 1.12, long RR 1.30, Sleep.</li>' +
      '<li>GBD Alcohol 2018 — no risk-free level of drinking, Lancet.</li>' +
      '<li>Holt-Lunstad et al. 2010/2015 — social connection & mortality (≈ smoking-level effect).</li>' +
      '<li>Alimujiang et al. 2019 — life purpose, lowest vs highest HR 2.43, JAMA Netw Open.</li>' +
      '<li>Li et al. 2018 — 5 low-risk lifestyle factors & life expectancy, Circulation.</li>' +
      '<li>Environment & extra factors — AQLI/EPIC (PM2.5 ≈ −0.1 yr per µg/m³; China Huai-River quasi-experiment) · parental-longevity / lifespan heritability ~20–25% · periodontitis RR 1.46 & edentulism RR 1.66 (J Dent Res 2020) · resting heart rate (~+9% all-cause mortality per +10 bpm) · influenza + pneumococcal vaccination (~23% lower mortality in 65+, PMC5215556) · hearing loss HR 1.40, aided HR 0.76 (Lancet Healthy Longev 2023) · coffee J-shaped (modest).</li>' +
      ((window.ADDAYS_CONFIG && window.ADDAYS_CONFIG.accidentEnabled) ?
        '<li>WHO Road Safety (Thailand ~32.7/100k road deaths, ~75% motorcyclists; #1 cause of death ages 10–29) · Cochrane/Liu — helmets cut death risk ~42% (OR 0.58) · NSC — commercial aviation ≈ 0 risk vs general aviation · WHO–ILO occupational injury — the Safety & accidents factor.</li>' : '') +
      '</ul>' + combine + limits;
  }

  /* ============ learn / how it works ============ */
  var LEARN = {
    title: { th: 'วิธีเพิ่มวันให้ชีวิต', en: 'How to add days to your life' },
    intro: { th: 'ทุกคำแนะนำใน AddDays อิงงานวิจัยขนาดใหญ่จริง นี่คือ “lever” ที่พิสูจน์แล้วว่ายืดอายุได้ เรียงจากผลกระทบมากสุด (ตัวเลข ≈ ปีที่ยืดได้เทียบกับกรณีพฤติกรรมแย่)', en: 'Every recommendation in AddDays comes from large real-world studies. These are the proven levers, ranked by impact (numbers ≈ years gained vs the poor-habit case).' },
    groups: [
      { head: { th: 'เริ่มจากตัวที่ทรงพลังที่สุด', en: 'Start with the biggest levers' }, items: [
        { gain: { th: '~10 ปี', en: '~10 yrs' }, icon: 'shield', title: { th: 'ไม่สูบบุหรี่ / เลิกบุหรี่', en: 'Don’t smoke — or quit' }, detail: { th: 'ตัวแปรเดี่ยวที่ทรงพลังที่สุด เลิกก่อนอายุ 40 กู้ความเสี่ยงคืนได้เกือบทั้งหมด', en: 'The single most powerful lever. Quitting before 40 reverses almost all the excess risk.' }, src: 'Jha 2013, NEJM' },
        { gain: { th: '~8–10 ปี', en: '~8–10 yrs' }, icon: 'heart', title: { th: 'คุมน้ำหนัก (BMI 22–25)', en: 'Keep a healthy weight (BMI 22–25)' }, detail: { th: 'อ้วนระดับรุนแรง (BMI 40+) เสียอายุพอๆ กับการสูบบุหรี่', en: 'Severe obesity (BMI 40+) costs about as many years as smoking.' }, src: 'Prospective Studies Collaboration 2009, Lancet' },
        { gain: { th: '~6 ปี', en: '~6 yrs' }, icon: 'pulse', title: { th: 'คุมน้ำตาล / เบาหวาน', en: 'Control blood sugar / diabetes' }, detail: { th: 'เบาหวานที่อายุ 50 ทำให้อายุสั้นลงเฉลี่ย ~6 ปี — คุมได้ช่วยได้มาก', en: 'Diabetes at age 50 shortens life ~6 years on average — control helps a lot.' }, src: 'Emerging Risk Factors Collaboration 2011, NEJM' },
        { gain: { th: '−½ ความเสี่ยง / −20 mmHg', en: '~½ risk per −20 mmHg' }, icon: 'heart', title: { th: 'คุมความดัน < 120/80', en: 'Keep blood pressure under 120/80' }, detail: { th: 'อัตราการตายจากหลอดเลือดเพิ่มราว 2 เท่าทุก 20 mmHg ที่สูงขึ้น', en: 'Vascular mortality roughly doubles for every 20 mmHg higher systolic pressure.' }, src: 'Lewington 2002, Lancet' }
      ] },
      { head: { th: 'อาหารแบบยืดอายุ', en: 'A longevity diet' }, items: [
        { gain: { th: '~8 ปี', en: '~8 yrs' }, icon: 'leaf', title: { th: 'กินแบบ Food4HealthyLife', en: 'Eat the Food4HealthyLife way' }, detail: { th: 'เพิ่ม: ถั่ว/เมล็ดพืช ธัญพืชไม่ขัดสี ปลา ผักผลไม้ · ลด: เนื้อแดง/แปรรูป น้ำหวาน/ของหวาน', en: 'More: legumes, whole grains, nuts, fish, fruit & veg · Less: red/processed meat, sugary drinks & sweets.' }, src: 'Fadnes 2022, PLoS Medicine' }
      ] },
      { head: { th: 'ขยับร่างกาย', en: 'Move your body' }, items: [
        { gain: { th: '+3 ถึง 4.5 ปี', en: '+3 to 4.5 yrs' }, icon: 'activity', title: { th: 'ออกกำลังกายสม่ำเสมอ', en: 'Exercise regularly' }, detail: { th: 'คาร์ดิโอ 150–300+ นาที/สัปดาห์ + เวทเทรนนิ่ง 2–3 วัน + ลดเวลานั่งนาน', en: '150–300+ min/week of cardio + strength training 2–3×/week + less sitting.' }, src: 'Moore 2012, PLoS Med' }
      ] },
      { head: { th: 'จิตใจ สังคม และการพักผ่อน', en: 'Mind, connection & rest' }, items: [
        { gain: { th: 'นอน 7–8 ชม.', en: 'Sleep 7–8 h' }, icon: 'moon', title: { th: 'นอนให้พอและสม่ำเสมอ', en: 'Sleep enough, consistently' }, detail: { th: 'นอนน้อยหรือมากเกินไปเสี่ยงเสียชีวิตทั้งคู่ (U-shape)', en: 'Both short and long sleep raise mortality (U-shaped).' }, src: 'Cappuccio 2010, Sleep' },
        { gain: { th: '≈ เลิกบุหรี่', en: '≈ quitting smoking' }, icon: 'smile', title: { th: 'ความสัมพันธ์ที่แน่นแฟ้น', en: 'Strong relationships' }, detail: { th: 'ความสัมพันธ์ทางสังคมที่ดีมีผลต่ออายุเทียบเท่าการเลิกบุหรี่', en: 'Good social ties affect longevity on par with quitting smoking.' }, src: 'Holt-Lunstad 2010' },
        { gain: { th: 'ไร้เป้าหมาย = เสี่ยง 2.4×', en: '2.4× risk if none' }, icon: 'spark', title: { th: 'มีเป้าหมายในชีวิต', en: 'A sense of purpose' }, detail: { th: 'คนที่รู้สึกไร้เป้าหมายมีความเสี่ยงเสียชีวิตสูงกว่า 2.4 เท่า', en: 'People with the least sense of purpose had 2.4× higher mortality.' }, src: 'Alimujiang 2019, JAMA Netw Open' },
        { gain: { th: 'ยิ่งน้อยยิ่งดี', en: 'Less is better' }, icon: 'leaf', title: { th: 'แอลกอฮอล์', en: 'Alcohol' }, detail: { th: 'งานวิจัยล่าสุดชี้ว่าไม่มีระดับการดื่มที่ “ปลอดภัย” อย่างแท้จริง', en: 'The latest evidence finds no truly “safe” level of drinking.' }, src: 'GBD Alcohol 2018, Lancet' },
        { gain: { th: 'พบเร็ว = รักษาทัน', en: 'Catch it early' }, icon: 'check', title: { th: 'ตรวจสุขภาพประจำปี', en: 'Yearly check-ups' }, detail: { th: 'คัดกรองความดัน น้ำตาล ไขมัน และมะเร็งตามวัย ช่วยพบความเสี่ยงแต่เนิ่นๆ', en: 'Screen BP, glucose, lipids and age-appropriate cancers to catch risks early.' }, src: '—' }
      ] },
      { head: { th: 'ความปลอดภัย & อุบัติเหตุ (Life Score)', en: 'Safety & accidents (Life Score)' }, items: [
        { gain: { th: 'ลดตาย ~42%', en: '~42% fewer deaths' }, icon: 'alert', title: { th: 'สวมหมวกกันน็อกทุกครั้ง', en: 'Always wear a helmet' }, detail: { th: 'อุบัติเหตุจราจรเป็นสาเหตุการเสียชีวิตอันดับ 1 ของคนไทยอายุ 10–29 ปี และ ~75% เป็นมอเตอร์ไซค์ — หมวกกันน็อกลดความเสี่ยงเสียชีวิตราว 42%', en: 'Road crashes are the #1 cause of death for Thais aged 10–29, ~75% on motorcycles — a helmet cuts death risk by about 42%.' }, src: 'WHO Road Safety · Cochrane/Liu (OR 0.58)' },
        { gain: { th: 'คาดเข็มขัด · ไม่ดื่มแล้วขับ', en: 'Belt up · never drink-drive' }, icon: 'shield', title: { th: 'ขับรถอย่างปลอดภัย', en: 'Drive safely' }, detail: { th: 'คาดเข็มขัดนิรภัยทุกครั้ง ไม่ขับเร็ว และไม่ดื่มแล้วขับ ลดความเสี่ยงเสียชีวิตจากอุบัติเหตุได้มาก', en: 'Buckle up every time, don’t speed, and never drink-drive — large reductions in crash deaths.' }, src: 'WHO Road Safety' },
        { gain: { th: 'ใช้ PPE · เลี่ยงงานเสี่ยง', en: 'Use PPE · manage risk' }, icon: 'alert', title: { th: 'อาชีพ & กีฬาผาดโผน', en: 'Risky work & extreme sports' }, detail: { th: 'งานเสี่ยงสูง (ก่อสร้าง เหมือง ดับเพลิง) และกีฬาผาดโผน เพิ่มความเสี่ยง — ใช้อุปกรณ์ป้องกันมาตรฐานเสมอ', en: 'High-risk jobs (construction, mining, firefighting) and extreme sports raise risk — always use proper protective gear.' }, src: 'WHO–ILO occupational' }
      ] },
      { head: { th: 'สิ่งแวดล้อม & ปัจจัยที่มักมองข้าม', en: 'Environment & often-overlooked factors' }, items: [
        { gain: { th: '~3 ปี (พื้นที่ฝุ่นสูง)', en: '~3 yrs (haze areas)' }, icon: 'wind', title: { th: 'อากาศสะอาด (ลด PM2.5)', en: 'Cleaner air (cut PM2.5)' }, detail: { th: 'ฝุ่น PM2.5 ทุก 10 µg/m³ ที่สูงขึ้นเสียอายุราว 1 ปี ภาคเหนือช่วงเผาเสียได้ถึง ~3 ปี — เครื่องฟอกอากาศในห้องนอนและหน้ากาก N95 วันฝุ่นสูงช่วยได้', en: 'Every +10 µg/m³ of PM2.5 costs roughly a year; northern haze season can cost ~3 — a bedroom air purifier and an N95 on bad days help.' }, src: 'AQLI / EPIC, U. Chicago' },
        { gain: { th: 'RR 1.46–1.66', en: 'RR 1.46–1.66' }, icon: 'spark', title: { th: 'ดูแลช่องปาก & ฟัน', en: 'Oral & dental health' }, detail: { th: 'โรคปริทันต์และการสูญเสียฟันสัมพันธ์กับการเสียชีวิตสูงขึ้น — แปรงฟัน+ไหมขัดฟันทุกวัน และพบทันตแพทย์ทุก 6–12 เดือน', en: 'Gum disease and tooth loss track with higher mortality — brush + floss daily and see a dentist every 6–12 months.' }, src: 'Romandini 2021, J Dent Res' },
        { gain: { th: 'ชีพจรต่ำ · วัคซีน · การได้ยิน', en: 'Low RHR · vaccines · hearing' }, icon: 'pulse', title: { th: 'สัญญาณสุขภาพที่มองข้าม', en: 'Overlooked health signals' }, detail: { th: 'ชีพจรขณะพักต่ำ (ฟิต), วัคซีนตามวัย (ไข้หวัดใหญ่/ปอดบวม ลดตาย ~23% ในผู้สูงวัย) และรักษาการได้ยิน (เครื่องช่วยฟังลดเสี่ยงตาย/สมองเสื่อม) ล้วนยืดอายุได้', en: 'A low resting heart rate (fitness), age-appropriate vaccines (flu/pneumococcal ~23% lower mortality in elders), and treating hearing loss (aids lower death & dementia risk) all add life.' }, src: 'Lancet Healthy Longev 2023 · PMC5215556' },
        { gain: { th: 'พันธุกรรม ~20–25%', en: 'Genes ~20–25%' }, icon: 'user', title: { th: 'ประวัติอายุยืนของครอบครัว', en: 'Family longevity history' }, detail: { th: 'พันธุกรรมอธิบายอายุขัยได้ราว 20–25% (แก้ไม่ได้) AddDays ใช้ปรับ “ฐาน” ให้ตรงกับคุณมากขึ้น ไม่ใช่เพื่อโทษกรรมพันธุ์', en: 'Genes explain ~20–25% of lifespan (not modifiable). AddDays uses it to calibrate your baseline more accurately — not to blame your genes.' }, src: 'twin & cohort studies' }
      ] }
    ],
    truths: [
      { title: { th: 'ผลไม่บวกกันตรงๆ — เพดานจริง ~12–14 ปี', en: 'Effects don’t simply add — a real ceiling of ~12–14 yrs' }, body: { th: 'ทำทุกอย่างพร้อมกันไม่เท่ากับเอาตัวเลขมาบวกกัน เพราะปัจจัยทับซ้อนกัน งานวิจัยพบว่าการใช้ชีวิตสุขภาพดีครบทุกด้านยืดอายุได้จริงราว 12–14 ปี — AddDays จึงใช้การบีบอัด (compression) ให้ตัวเลขสมจริง', en: 'Doing everything at once is not the sum of the parts — the factors overlap. A full healthy lifestyle realistically adds about 12–14 years, so AddDays compresses the totals to stay honest.' }, src: 'Li 2018, Circulation' },
      { title: { th: 'ยิ่งเริ่มเร็วยิ่งได้มาก — แต่ได้ผลทุกวัย', en: 'Earlier is better — but it works at every age' }, body: { th: 'ผลตอบแทนสะสมยิ่งเริ่มตอนอายุน้อยยิ่งสูง แต่แม้เริ่มตอนอายุ 60 ก็ยังยืดอายุได้หลายปี ไม่มีคำว่าสายเกินไป', en: 'Benefits compound, so starting young pays most — yet even starting at 60 still adds several years. It is never too late.' }, src: 'Fadnes 2022' },
      { title: { th: 'อุบัติเหตุ & มลพิษ = คนละเส้นทาง', en: 'Accidents & pollution = a separate pathway' }, body: { th: 'อุบัติเหตุและฝุ่น PM2.5 ฆ่าคนผ่านกลไกที่เป็นอิสระจากโรคหัวใจ–เมตาบอลิก (การบาดเจ็บ/ระบบหายใจ) ไม่ว่าสุขภาพคุณดีหรือแย่ ความเสี่ยงเหล่านี้จึง “บวกเพิ่ม” ได้เสมอ AddDays จึงคำนวณแยกถังจากปัจจัยพฤติกรรม เพื่อให้สะท้อนความจริง', en: 'Crashes and PM2.5 kill through pathways independent of cardio-metabolic disease (trauma/respiratory). Healthy or not, that risk always adds on top — so AddDays scores it in a separate bucket from lifestyle factors.' }, src: 'WHO · AQLI' }
    ]
  };

  function renderLearn() {
    var x = L(), th = window.APP_LANG === 'th';
    var html = '<div class="learn-hero"><h1>' + t(LEARN.title) + '</h1><p>' + t(LEARN.intro) + '</p></div>';
    LEARN.groups.forEach(function (g) {
      html += '<div class="learn-group"><h2>' + t(g.head) + '</h2><div class="lever-grid">';
      g.items.forEach(function (it) {
        html += '<div class="lever">' +
          '<div class="lever-top"><span class="lever-ic">' + ICON(it.icon, 20) + '</span><span class="lever-gain">' + t(it.gain) + '</span></div>' +
          '<h3>' + t(it.title) + '</h3><p>' + t(it.detail) + '</p>' +
          (it.src && it.src !== '—' ? '<div class="lever-src">' + it.src + '</div>' : '') +
        '</div>';
      });
      html += '</div></div>';
    });
    html += '<div class="truths">';
    LEARN.truths.forEach(function (tr) {
      html += '<div class="truth">' + ICON('info', 22) + '<div><h3>' + t(tr.title) + '</h3><p>' + t(tr.body) + '</p><div class="lever-src">' + tr.src + '</div></div></div>';
    });
    html += '</div>';
    html += '<div class="learn-cta">' +
      '<button class="btn dark" data-start>' + (th ? 'รู้ตัวเลขของฉัน' : 'See my number') + ' ' + ICON('arrowRight', 18) + '</button>' +
      '<button class="btn plain" data-home>' + (th ? 'กลับหน้าแรก' : 'Back home') + '</button>' +
    '</div>' +
    '<div class="disclaimer">' + ICON('info', 18) + '<span>' + x.disclaimer + '</span></div>';
    $('#learn-body').innerHTML = html;
    // wire the buttons rendered inside (data-start / data-home)
    $('#learn-body').querySelectorAll('[data-start]').forEach(function (b) { b.onclick = startAssess; });
    $('#learn-body').querySelectorAll('[data-home]').forEach(function (b) { b.onclick = function () { show('home'); }; });
  }

  /* ============ fortune — cultural / entertainment companion ============ */
  // Thai zodiac (นักษัตร). Anchor: 2020 = ปีชวด (Rat). Approximate (the Thai year
  // actually turns at Songkran) — this is an explicitly-for-fun feature.
  var ZODIAC = [
    { th: 'ชวด (หนู)', en: 'Rat', trait: { th: 'ช่างคิด ปรับตัวเก่ง', en: 'clever and adaptable' } },
    { th: 'ฉลู (วัว)', en: 'Ox', trait: { th: 'อดทน หนักแน่น', en: 'patient and steadfast' } },
    { th: 'ขาล (เสือ)', en: 'Tiger', trait: { th: 'กล้าหาญ มีพลัง', en: 'brave and energetic' } },
    { th: 'เถาะ (กระต่าย)', en: 'Rabbit', trait: { th: 'อ่อนโยน รอบคอบ', en: 'gentle and careful' } },
    { th: 'มะโรง (มังกร)', en: 'Dragon', trait: { th: 'มั่นใจ มีเสน่ห์', en: 'confident and charismatic' } },
    { th: 'มะเส็ง (งูเล็ก)', en: 'Snake', trait: { th: 'ลึกซึ้ง ช่างสังเกต', en: 'deep and observant' } },
    { th: 'มะเมีย (ม้า)', en: 'Horse', trait: { th: 'รักอิสระ กระตือรือร้น', en: 'free-spirited and lively' } },
    { th: 'มะแม (แพะ)', en: 'Goat', trait: { th: 'ใจดี มีศิลปะ', en: 'kind and artistic' } },
    { th: 'วอก (ลิง)', en: 'Monkey', trait: { th: 'ฉลาด ช่างเจรจา', en: 'witty and sociable' } },
    { th: 'ระกา (ไก่)', en: 'Rooster', trait: { th: 'ขยัน ตรงไปตรงมา', en: 'diligent and straightforward' } },
    { th: 'จอ (หมา)', en: 'Dog', trait: { th: 'ซื่อสัตย์ จริงใจ', en: 'loyal and sincere' } },
    { th: 'กุน (หมู)', en: 'Pig', trait: { th: 'ใจกว้าง มองโลกในแง่ดี', en: 'generous and optimistic' } }
  ];
  var BIRTHDAY = [
    { th: 'อาทิตย์', en: 'Sunday', color: { th: 'สีแดง', en: 'red', hex: '#e23b3b' }, trait: { th: 'มีความเป็นผู้นำ', en: 'a natural leader' } },
    { th: 'จันทร์', en: 'Monday', color: { th: 'สีเหลือง/ครีม', en: 'yellow/cream', hex: '#e6b800' }, trait: { th: 'อ่อนโยน เข้ากับคนง่าย', en: 'gentle and easy-going' } },
    { th: 'อังคาร', en: 'Tuesday', color: { th: 'สีชมพู', en: 'pink', hex: '#e84d8a' }, trait: { th: 'มุ่งมั่น กล้าตัดสินใจ', en: 'determined and decisive' } },
    { th: 'พุธ', en: 'Wednesday', color: { th: 'สีเขียว', en: 'green', hex: '#22a06b' }, trait: { th: 'ช่างพูด มีไหวพริบ', en: 'eloquent and quick-witted' } },
    { th: 'พฤหัสบดี', en: 'Thursday', color: { th: 'สีส้ม', en: 'orange', hex: '#f07a1a' }, trait: { th: 'ใจบุญ น่าเคารพ', en: 'wise and respected' } },
    { th: 'ศุกร์', en: 'Friday', color: { th: 'สีฟ้า', en: 'blue', hex: '#2f8fe0' }, trait: { th: 'รักสวยรักงาม มีเสน่ห์', en: 'charming and sociable' } },
    { th: 'เสาร์', en: 'Saturday', color: { th: 'สีม่วง/ดำ', en: 'purple/black', hex: '#7c3aed' }, trait: { th: 'หนักแน่น พึ่งพาได้', en: 'grounded and dependable' } }
  ];

  // Western zodiac (ราศี) — widely known in Thailand too. [startMonth, startDay]
  var RASI = [
    { f: [1, 20], th: 'กุมภ์', en: 'Aquarius', el: { th: 'ลม', en: 'Air' } },
    { f: [2, 19], th: 'มีน', en: 'Pisces', el: { th: 'น้ำ', en: 'Water' } },
    { f: [3, 21], th: 'เมษ', en: 'Aries', el: { th: 'ไฟ', en: 'Fire' } },
    { f: [4, 20], th: 'พฤษภ', en: 'Taurus', el: { th: 'ดิน', en: 'Earth' } },
    { f: [5, 21], th: 'เมถุน', en: 'Gemini', el: { th: 'ลม', en: 'Air' } },
    { f: [6, 21], th: 'กรกฎ', en: 'Cancer', el: { th: 'น้ำ', en: 'Water' } },
    { f: [7, 23], th: 'สิงห์', en: 'Leo', el: { th: 'ไฟ', en: 'Fire' } },
    { f: [8, 23], th: 'กันย์', en: 'Virgo', el: { th: 'ดิน', en: 'Earth' } },
    { f: [9, 23], th: 'ตุล', en: 'Libra', el: { th: 'ลม', en: 'Air' } },
    { f: [10, 23], th: 'พิจิก', en: 'Scorpio', el: { th: 'น้ำ', en: 'Water' } },
    { f: [11, 22], th: 'ธนู', en: 'Sagittarius', el: { th: 'ไฟ', en: 'Fire' } },
    { f: [12, 22], th: 'มังกร', en: 'Capricorn', el: { th: 'ดิน', en: 'Earth' } }
  ];
  function rasiOf(d) {
    var m = d.getMonth() + 1, day = d.getDate(), pick = RASI[11];
    for (var i = 0; i < RASI.length; i++) {
      var s = RASI[i].f;
      if (m > s[0] || (m === s[0] && day >= s[1])) pick = RASI[i];
    }
    // wrap: late Dec → Capricorn already; early Jan (before Jan20) → Capricorn
    if (m === 1 && day < 20) pick = RASI[11];
    return pick;
  }
  function luckyNum(d) { var s = d.getDate() + (d.getMonth() + 1); while (s > 9) { s = String(s).split('').reduce(function (a, c) { return a + (+c); }, 0); } return s || 9; }
  // Fun "health by element" reading (Barnum-style, always ends with a positive
  // self-care nudge). Keyed by the English element name.
  var HEALTH_EL = {
    Air: { th: 'ธาตุลมมักกระฉับกระเฉงและคิดเร็ว แต่พลังงานขึ้นลงง่าย ควรระวังความเครียดสะสม การนอน และระบบหายใจ — พักผ่อนให้พอแล้วจะสดใส', en: 'Air types are lively and quick-thinking but their energy swings; watch stress, sleep and the respiratory system — rest well and you’ll shine.' },
    Fire: { th: 'ธาตุไฟมีพลังและความมุ่งมั่นสูง แต่ใจร้อนและหักโหมง่าย ควรระวังความดัน หัวใจ และการพักผ่อน — ออกกำลังแต่พอดีจะดีต่อหัวใจ', en: 'Fire types are driven and energetic but can overdo it; watch blood pressure, heart and rest — exercise in moderation is best for the heart.' },
    Earth: { th: 'ธาตุดินหนักแน่นและอึด แต่บางครั้งนิ่งเกินไป ควรระวังน้ำหนัก ระบบย่อยอาหาร และการขยับตัว — ขยับร่างกายบ่อยๆ จะแข็งแรงยืนยาว', en: 'Earth types are steady and tough but can be too still; watch weight, digestion and movement — keep moving to stay strong for years.' },
    Water: { th: 'ธาตุน้ำอ่อนไหวและลึกซึ้ง เก็บความรู้สึกเก่ง ควรระวังอารมณ์ ความเครียด และการนอน — ดูแลใจให้ดี ร่างกายก็จะดีตาม', en: 'Water types are sensitive and deep, holding feelings in; watch mood, stress and sleep — care for your mind and the body follows.' }
  };

  function renderFortune() {
    var x = L();
    var box = $('#fortune-body');
    var th = window.APP_LANG === 'th';
    var months = th
      ? ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
      : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var dayOpts = '', monthOpts = '', yearOpts = '';
    for (var dd = 1; dd <= 31; dd++) dayOpts += '<option value="' + dd + '"' + (dd === 15 ? ' selected' : '') + '>' + dd + '</option>';
    for (var mm = 1; mm <= 12; mm++) monthOpts += '<option value="' + mm + '"' + (mm === 6 ? ' selected' : '') + '>' + (th ? (mm + '. ') : '') + months[mm - 1] + '</option>';
    for (var yy = 2026; yy >= 1920; yy--) yearOpts += '<option value="' + yy + '"' + (yy === 1990 ? ' selected' : '') + '>' + (th ? (yy + ' · พ.ศ. ' + (yy + 543)) : yy) + '</option>';
    box.innerHTML = '' +
      '<div class="fortune-hero">' +
        '<div class="fortune-flag">' + ICON('spark', 15) + ' ' + x.fortune_flag + '</div>' +
        '<h1>' + x.fortune_title + '</h1>' +
        '<p>' + x.fortune_intro + '</p>' +
      '</div>' +
      '<div class="card fortune-input">' +
        '<label class="q">' + x.fortune_date_label + '</label>' +
        '<div class="ft-dob">' +
          '<select id="ft-d" class="pf-input" aria-label="' + x.fortune_dd + '">' + dayOpts + '</select>' +
          '<select id="ft-m" class="pf-input" aria-label="' + x.fortune_mm + '">' + monthOpts + '</select>' +
          '<select id="ft-y" class="pf-input" aria-label="' + x.fortune_yyyy + '">' + yearOpts + '</select>' +
        '</div>' +
        '<div class="ft-fmt">' + x.fortune_dob_fmt + '</div>' +
        '<div class="ft-err" id="ft-err" hidden></div>' +
        '<button class="btn dark" id="ft-go" style="margin-top:12px">' + ICON('spark', 18) + ' ' + x.fortune_go + '</button>' +
      '</div>' +
      '<div id="ft-result"></div>';
    var go = function () {
      var d = +$('#ft-d').value, m = +$('#ft-m').value, y = +$('#ft-y').value;
      var err = $('#ft-err');
      var date = new Date(y, m - 1, d);
      // reject impossible dates (JS rolls 31 Feb → Mar)
      if (isNaN(date.getTime()) || date.getMonth() !== m - 1 || date.getDate() !== d) {
        err.textContent = x.fortune_bad_date; err.hidden = false; return;
      }
      err.hidden = true;
      renderFortuneResult(date);
    };
    $('#ft-go').onclick = go;
    ['ft-d', 'ft-m', 'ft-y'].forEach(function (id) { var s = $('#' + id); if (s) s.onchange = function () { var e = $('#ft-err'); if (e) e.hidden = true; }; });
  }

  function renderFortuneResult(d) {
    var x = L();
    var zod = ZODIAC[((d.getFullYear() - 2020) % 12 + 12) % 12];
    var day = BIRTHDAY[d.getDay()];
    var rasi = rasiOf(d);
    var lucky = luckyNum(d);
    // Composed "reading" — deliberately a flattering, fits-everyone (Barnum) text,
    // which is exactly what the science card below then explains.
    var reading = (window.APP_LANG === 'th')
      ? ('ด้วยพลังของปี' + zod.th + ' บวกกับการเกิดวัน' + day.th + ' คุณจึงเป็นคน' + t(zod.trait) + 'และ' + t(day.trait) + ' '
        + 'ภายนอกคุณดูเข้มแข็งและมั่นใจ แต่ลึกๆ ก็มีบางช่วงที่ลังเลและต้องการกำลังใจ คุณมีความสามารถหลายอย่างที่ยังไม่ได้ใช้เต็มที่ '
        + 'ช่วงนี้เป็นจังหวะดีที่จะเริ่มดูแลตัวเองและไขว่คว้าสิ่งที่ตั้งใจไว้')
      : ('Powered by the Year of the ' + zod.en + ' and born on a ' + day.en + ', you are ' + t(zod.trait) + ' and ' + t(day.trait) + '. '
        + 'Outwardly you seem strong and confident, yet at times you hesitate and need encouragement. You have talents you haven’t fully used — '
        + 'and now is a good moment to start taking care of yourself and reaching for what you want.');
    var html = '' +
      '<div class="card fortune-read">' +
        '<div class="fortune-flag small">' + ICON('spark', 13) + ' ' + x.fortune_flag + '</div>' +
        '<div class="fortune-rows">' +
          '<div class="fortune-row"><span class="fr-k">' + x.fortune_zodiac + '</span>' +
            '<span class="fr-v">' + t(zod) + ' <small>· ' + t(zod.trait) + '</small></span></div>' +
          '<div class="fortune-row"><span class="fr-k">' + x.fortune_rasi + '</span>' +
            '<span class="fr-v">' + t(rasi) + ' <small>· ' + x.fortune_element + ' ' + t(rasi.el) + '</small></span></div>' +
          '<div class="fortune-row"><span class="fr-k">' + x.fortune_day + '</span>' +
            '<span class="fr-v">' + t(day) + ' <small>· ' + t(day.trait) + '</small></span></div>' +
          '<div class="fortune-row"><span class="fr-k">' + x.fortune_color + '</span>' +
            '<span class="fr-v"><span class="fr-dot" style="background:' + day.color.hex + '"></span>' + t(day.color) + '</span></div>' +
          '<div class="fortune-row"><span class="fr-k">' + x.fortune_lucky + '</span>' +
            '<span class="fr-v">' + lucky + '</span></div>' +
        '</div>' +
        '<div class="fortune-reading"><div class="fr-rk">' + x.fortune_reading_head + '</div>' +
          '<p>' + reading + '</p>' +
        '</div>' +
        '<div class="fortune-reading"><div class="fr-rk">' + ICON('heart', 15) + ' ' + x.fortune_health_head + '</div>' +
          '<p>' + t(HEALTH_EL[rasi.el.en] || HEALTH_EL.Air) + '</p>' +
        '</div>' +
        '<div class="fortune-reading"><div class="fr-rk">' + ICON('clock', 15) + ' ' + x.fortune_age_head + '</div>' +
          '<p>' + x.fortune_age_body + '</p>' +
          '<div class="fr-hint">' + x.fortune_reading_hint + ' ↓</div>' +
        '</div>' +
      '</div>' +

      '<div class="card fortune-science">' +
        '<h3>' + ICON('info', 18) + ' ' + x.fortune_science_head + '</h3>' +
        '<p>' + x.fortune_science_body + '</p>' +
        '<a class="fortune-srclink" href="/research.html#astro" target="_blank" rel="noopener">' + x.fortune_science_link + ' →</a>' +
      '</div>' +

      '<div class="fortune-punch">' +
        '<div class="fp-big">' + x.fortune_punch_big + '</div>' +
        '<p>' + x.fortune_punch_sub + '</p>' +
        '<button class="btn dark" id="ft-cta">' + x.fortune_cta + ' ' + ICON('arrowRight', 18) + '</button>' +
      '</div>' +

      '<div class="disclaimer">' + ICON('info', 16) + '<span>' + x.fortune_disclaimer + '</span></div>';
    $('#ft-result').innerHTML = html;
    $('#ft-cta').onclick = function () { startAssess(); };
    $('#ft-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ============ home landing — levers preview ============ */
  var HOME_LEVERS = [
    { num: '~10', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'เลิกบุหรี่', en: 'Quit smoking' }, src: 'Jha 2013', icon: 'shield' },
    { num: '~8', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'อาหารยืดอายุ', en: 'Longevity diet' }, src: 'Fadnes 2022', icon: 'leaf' },
    { num: '8–10', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'คุมน้ำหนัก', en: 'Healthy weight' }, src: 'PSC 2009', icon: 'heart' },
    { num: '+4.5', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'ออกกำลังกาย', en: 'Exercise' }, src: 'Moore 2012', icon: 'activity' },
    { num: '~6', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'คุมเบาหวาน', en: 'Control diabetes' }, src: 'ERFC 2011', icon: 'pulse' },
    { num: '~3', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'อากาศสะอาด (PM2.5)', en: 'Cleaner air (PM2.5)' }, src: 'AQLI', icon: 'wind' },
    { num: '−42%', unit: { th: 'ตาย', en: 'deaths' }, label: { th: 'หมวกกันน็อก/ขับปลอดภัย', en: 'Helmet / safe driving' }, src: 'WHO·Cochrane', icon: 'alert' },
    { num: '≈', unit: { th: 'เลิกบุหรี่', en: 'quitting' }, label: { th: 'ความสัมพันธ์ที่ดี', en: 'Strong relationships' }, src: 'Holt-Lunstad', icon: 'smile' }
  ];
  function renderHome() {
    var box = $('#home-levers');
    if (box) {
      box.innerHTML = HOME_LEVERS.map(function (l) {
        return '<div class="lever-stat">' +
          '<div class="ls-ic">' + ICON(l.icon, 20) + '</div>' +
          '<div class="ls-num">' + l.num + ' <span>' + t(l.unit) + '</span></div>' +
          '<div class="ls-label">' + t(l.label) + '</div>' +
          '<div class="ls-src">' + l.src + '</div>' +
        '</div>';
      }).join('');
    }
    renderAI();
  }

  /* ============ AI / deep-research story ============ */
  var AI_FLOW = [
    { icon: 'globe', t: { th: 'Deep Research', en: 'Deep Research' }, d: { th: 'AI กวาดอ่านงานวิจัยชั้นนำ (NEJM · Lancet · JAMA · PLoS)', en: 'AI sweeps top journals (NEJM · Lancet · JAMA · PLoS)' } },
    { icon: 'spark', t: { th: 'AI สังเคราะห์', en: 'AI synthesis' }, d: { th: 'กลั่นเป็นโมเดลคะแนน + ตรวจสอบแบบ adversarial', en: 'Distilled into a scoring model, adversarially checked' } },
    { icon: 'pulse', t: { th: 'Longevity Score', en: 'Longevity Score' }, d: { th: 'คำนวณอายุขัยของคุณจากทุกปัจจัย', en: 'Computes your lifespan from every factor' } },
    { icon: 'trend', t: { th: 'Add Days Plan', en: 'Add-days plan' }, d: { th: 'บอกว่าแต่ละพฤติกรรมยืดอายุได้กี่วัน', en: 'Shows how many days each habit can add' } }
  ];
  var AI_STATS = [
    { num: '10M+', label: { th: 'คนในงานวิจัยอ้างอิง', en: 'people in the evidence' } },
    { num: '20+', label: { th: 'ปัจจัยสุขภาพที่วิเคราะห์', en: 'health factors analysed' } },
    { num: '~14', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'เพดานยืดอายุ (Li 2018)', en: 'add-life ceiling (Li 2018)' } }
  ];
  function renderAI() {
    var flow = $('#ai-flow');
    if (flow) {
      flow.innerHTML = AI_FLOW.map(function (s, i) {
        return '<div class="ai-step"><div class="ai-step-ic">' + ICON(s.icon, 22) + '</div>' +
          '<div class="ai-step-no">0' + (i + 1) + '</div>' +
          '<h3>' + t(s.t) + '</h3><p>' + t(s.d) + '</p></div>';
      }).join('<div class="ai-arrow">' + ICON('arrowRight', 22) + '</div>');
    }
    var stats = $('#ai-stats');
    if (stats) {
      stats.innerHTML = AI_STATS.map(function (s) {
        return '<div class="ai-stat"><div class="ai-stat-num">' + s.num + (s.unit ? ' <span>' + t(s.unit) + '</span>' : '') + '</div>' +
          '<div class="ai-stat-label">' + t(s.label) + '</div></div>';
      }).join('');
    }
  }

  /* ============ my profile + score history ============ */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtDate(s) {
    try { return new Date(String(s).replace(' ', 'T') + 'Z').toLocaleDateString(window.APP_LANG === 'th' ? 'th-TH' : 'en-US', { day: 'numeric', month: 'short', year: '2-digit' }); }
    catch (e) { return String(s); }
  }
  function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function sparkline(scores) {
    if (scores.length < 2) return '';
    var w = 560, h = 120, pad = 16, n = scores.length;
    var xs = scores.map(function (_, i) { return pad + i * (w - 2 * pad) / (n - 1); });
    var ys = scores.map(function (s) { return h - pad - (clampN(+s.score || 0, 0, 100) / 100) * (h - 2 * pad); });
    var d = xs.map(function (x, i) { return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + ys[i].toFixed(1); }).join(' ');
    var area = 'M' + xs[0].toFixed(1) + ' ' + (h - pad) + ' ' + d.slice(1) + ' L' + xs[n - 1].toFixed(1) + ' ' + (h - pad) + ' Z';
    var dots = xs.map(function (x, i) { return '<circle cx="' + x.toFixed(1) + '" cy="' + ys[i].toFixed(1) + '" r="4" fill="#0d9488"/>'; }).join('');
    return '<svg class="sparkline" viewBox="0 0 ' + w + ' ' + h + '" width="100%" preserveAspectRatio="none">' +
      '<path d="' + area + '" fill="rgba(13,148,136,.10)" stroke="none"/>' +
      '<path d="' + d + '" fill="none" stroke="#0d9488" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' + dots + '</svg>';
  }

  function showProfile() { show('profile'); renderProfile(); }

  /* live countdown of estimated time remaining (from the latest assessment) */
  var cdTimer = null;
  function stopCountdown() { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function deathTsFrom(s) {
    var yearsLeft = (+s.adjusted_le) - (+s.age);
    var assessTs = new Date(String(s.created_at).replace(' ', 'T') + 'Z').getTime();
    if (isNaN(assessTs)) assessTs = Date.now();
    return assessTs + yearsLeft * 365.25 * 86400000;
  }
  function startCountdown(deathTs) {
    stopCountdown();
    var Y = 365.25 * 86400000;
    function tick() {
      var rem = deathTs - Date.now(); if (rem < 0) rem = 0;
      var totalDays = Math.floor(rem / 86400000);
      var y = Math.floor(rem / Y); rem -= y * Y;
      var d = Math.floor(rem / 86400000); rem -= d * 86400000;
      var h = Math.floor(rem / 3600000); rem -= h * 3600000;
      var m = Math.floor(rem / 60000); rem -= m * 60000;
      var sec = Math.floor(rem / 1000);
      var set = function (id, v) { var el = $('#' + id); if (el) el.textContent = v; };
      set('cd-y', y); set('cd-d', d); set('cd-h', pad2(h)); set('cd-m', pad2(m)); set('cd-s', pad2(sec));
      set('cd-total', totalDays.toLocaleString());
    }
    tick(); cdTimer = setInterval(tick, 1000);
  }
  function cdUnit(id, label) { return '<span class="cd-unit"><b id="' + id + '">--</b><small>' + label + '</small></span>'; }
  function statCard(color, val, label) {
    return '<div class="dash-stat"><div class="ds-val" style="color:' + color + '">' + val + '</div><div class="ds-lbl">' + label + '</div></div>';
  }

  function renderProfile() {
    stopCountdown();
    var x = L(), c = $('#profile-body');
    if (!c) return;
    if (!window.ADDAUTH || !window.ADDAUTH.isSignedIn()) {
      c.innerHTML = '<div class="profile-signin card">' +
        '<h2>' + x.profile_title + '</h2><p>' + x.save_login + '</p>' +
        '<button class="btn dark" id="p-signin">' + ICON('arrowRight', 18) + ' ' + x.auth_signin + '</button></div>';
      var sb = $('#p-signin'); if (sb) sb.onclick = function () { window.ADDAUTH.signIn(); };
      return;
    }
    var u = window.ADDAUTH.getUser();
    var email = (u && u.primaryEmailAddress && u.primaryEmailAddress.emailAddress) || '';
    var fname = (u && u.firstName) || '';
    c.innerHTML =
      '<div class="section-head" style="text-align:left"><h2 style="text-align:left">' + x.profile_title + '</h2><p style="margin:2px 0 0">' + x.profile_sub + '</p></div>' +
      '<div class="countdown-card" id="cd-card">' +
        '<div class="cd-label">' + ICON('clock', 16) + ' ' + x.cd_label + '</div>' +
        '<div class="cd-timer">' +
          cdUnit('cd-y', x.cd_yr) + cdUnit('cd-d', x.cd_day) + cdUnit('cd-h', x.cd_hr) + cdUnit('cd-m', x.cd_min) + cdUnit('cd-s', x.cd_sec) +
        '</div>' +
        '<div class="cd-total">≈ <b id="cd-total">--</b> ' + x.cd_total_suffix + '</div>' +
        '<div class="cd-sub" id="cd-sub">' + x.cd_sub + '</div>' +
      '</div>' +
      '<div class="dash-stats" id="dash-stats"></div>' +
      '<div id="points-card"></div>' +
      '<div class="card history-card" id="pf-history"><div class="le-label">' + x.profile_history + '</div><div class="muted" style="margin-top:10px">…</div></div>' +
      '<div class="card profile-card dash-account">' +
        '<div class="pf-id"><span class="pf-av-lg">' + (fname.charAt(0) || (email.charAt(0)) || '?').toUpperCase() + '</span>' +
          '<div><div class="pf-name">' + esc(fname || email) + '</div><div class="pf-email">' + esc(email) + '</div></div></div>' +
        '<label class="q" style="margin-top:14px">' + x.profile_name + '</label>' +
        '<input id="pf-display" type="text" class="pf-input" placeholder="' + esc(fname) + '">' +
        '<div class="pf-actions"><button class="btn dark" id="pf-save">' + x.profile_save + '</button>' +
          '<button class="btn plain" id="pf-signout">' + x.profile_signout + '</button></div>' +
        '<div class="pf-data-row">' +
          '<a class="pf-privacy" href="/privacy.html" target="_blank" rel="noopener">' + ICON('shield', 14) + ' ' + x.privacy_link + '</a>' +
          '<button class="pf-delete" id="pf-delete">' + ICON('info', 14) + ' ' + x.delete_data + '</button>' +
        '</div>' +
      '</div>';

    $('#pf-signout').onclick = function () { stopCountdown(); window.ADDAUTH.signOut(); show('home'); };
    $('#pf-delete').onclick = function () {
      if (!window.confirm(x.delete_confirm)) return;
      var b = $('#pf-delete'); b.disabled = true;
      window.ADDAUTH.api('/api/scores', { method: 'DELETE' })
        .then(function () { b.textContent = x.delete_done; stopCountdown(); renderDashboard([]); })
        .catch(function () { b.disabled = false; });
    };
    $('#pf-save').onclick = function () {
      var v = $('#pf-display').value.trim(); if (!v) return;
      var btn = $('#pf-save'); btn.disabled = true;
      window.ADDAUTH.api('/api/profile', { method: 'PUT', body: JSON.stringify({ display_name: v }) })
        .then(function () { btn.textContent = x.profile_saved; })
        .catch(function () { btn.disabled = false; });
    };
    window.ADDAUTH.api('/api/profile').then(function (p) { if (p && p.display_name) $('#pf-display').value = p.display_name; }).catch(function () {});
    window.ADDAUTH.api('/api/scores').then(function (d) { renderDashboard(d.scores || []); })
      .catch(function (e) { var h = $('#pf-history'); if (h) h.innerHTML = '<div class="le-label">' + x.profile_history + '</div><div class="muted" style="margin-top:10px">' + esc(e.message) + '</div>'; });
    renderPoints();
  }

  /* ---- AddDays Rewards: points & tier card ---- */
  var TIER_ICON = { bronze: 'award', silver: 'award', gold: 'award', platinum: 'gem' };
  var TIER_RANK = { bronze: 0, silver: 1, gold: 2, platinum: 3 };
  // Internal tier keys → AddDays-native display names.
  var TIER_LABEL = { bronze: { th: 'Spark', en: 'Spark' }, silver: { th: 'Glow', en: 'Glow' }, gold: { th: 'Vital', en: 'Vital' }, platinum: { th: 'Radiant', en: 'Radiant' } };
  var BADGES = [
    { key: 'start', icon: 'leaf', label: { th: 'เริ่มต้น', en: 'Started' }, has: function (s) { return s.lifetime > 0; } },
    { key: 'reassessor', icon: 'refresh', label: { th: 'นักประเมิน', en: 'Re-assessor' }, has: function (s) { return (s.counts && s.counts.reassess) >= 3; } },
    { key: 'improver', icon: 'trend', label: { th: 'พัฒนาตัวเอง', en: 'Improver' }, has: function (s) { return (s.counts && s.counts.improve) >= 1; } },
    { key: 'checkin7', icon: 'flame', label: { th: 'เช็คอิน 7 วัน', en: '7 check-ins' }, has: function (s) { return (s.counts && s.counts.checkin) >= 7; } },
    { key: 'weekly', icon: 'target', label: { th: 'เป้าสัปดาห์', en: 'Weekly goal' }, has: function (s) { return s.week && s.week.met; } },
    { key: 'silver', icon: 'award', label: { th: 'Glow', en: 'Glow' }, has: function (s) { return (TIER_RANK[s.tier && s.tier.key] || 0) >= 1; } },
    { key: 'gold', icon: 'award', label: { th: 'Vital', en: 'Vital' }, has: function (s) { return (TIER_RANK[s.tier && s.tier.key] || 0) >= 2; } },
    { key: 'redeemer', icon: 'gift', label: { th: 'นักแลก', en: 'Redeemer' }, has: function (s) { return (s.counts && s.counts.redeem) >= 1; } }
  ];
  function renderPoints() {
    var host = $('#points-card');
    if (!host || !(window.ADDAUTH && window.ADDAUTH.isSignedIn())) return;
    window.ADDAUTH.api('/api/points').then(function (p) {
      if (!p || p.error) { host.innerHTML = ''; return; }
      host.innerHTML = pointsCardHTML(p) + goalsCardHTML(p) + badgesCardHTML(p) + '<div id="connect-card"></div>';
      var ci = $('#pts-checkin'); if (ci) ci.onclick = function () { doCheckin(ci); };
      var rw = $('#pts-rewards'); if (rw) rw.onclick = function () { showRewards(); };
      renderConnect();
    }).catch(function () { host.innerHTML = ''; });
  }

  /* ---- connect & earn more: Strava + push notifications ---- */
  function urlB64ToBytes(s) {
    s = (s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushSupported() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
  function renderConnect() {
    var x = L(), host = $('#connect-card'); if (!host) return;
    host.innerHTML = '<div class="card connect-card"><div class="pe-h">' + ICON('spark', 15) + ' ' + x.connect_head + '</div>' +
      '<div class="connect-rows">' +
        '<div class="connect-row" id="cn-strava"><span>' + ICON('activity', 16) + ' Strava</span><span class="cn-act">…</span></div>' +
        '<div class="connect-row" id="cn-push"><span>' + ICON('info', 16) + ' ' + x.push_label + '</span><span class="cn-act"></span></div>' +
      '</div></div>';
    // Strava state
    window.ADDAUTH.api('/api/strava').then(function (s) {
      var act = $('#cn-strava .cn-act'); if (!act) return;
      if (!s || !s.configured) { act.innerHTML = '<span class="cn-soon">' + x.connect_soon + '</span>'; return; }
      if (!s.connected) { act.innerHTML = '<button class="btn dark pts-sm" id="cn-strava-btn">' + x.strava_connect + '</button>'; $('#cn-strava-btn').onclick = connectStrava; }
      else { act.innerHTML = '<button class="btn secondary pts-sm" id="cn-strava-btn">' + x.strava_sync + '</button>'; $('#cn-strava-btn').onclick = function () { syncStrava($('#cn-strava-btn')); }; }
    }).catch(function () {});
    // Push state
    var pa = $('#cn-push .cn-act');
    if (pa) {
      if (!pushSupported()) { pa.innerHTML = '<span class="cn-soon">' + x.push_unsupported + '</span>'; }
      else if (Notification.permission === 'granted') { pa.innerHTML = '<span class="cn-on">' + x.push_on + '</span>'; }
      else { pa.innerHTML = '<button class="btn secondary pts-sm" id="cn-push-btn">' + x.push_enable + '</button>'; $('#cn-push-btn').onclick = function () { enablePush($('#cn-push-btn')); }; }
    }
  }
  function connectStrava() {
    window.ADDAUTH.api('/api/strava', { method: 'POST', body: JSON.stringify({ action: 'connect' }) })
      .then(function (r) { if (r && r.url) location.href = r.url; else alert(L().connect_soon); })
      .catch(function () { alert(L().connect_soon); });
  }
  function syncStrava(btn) {
    var x = L(); if (btn) { btn.disabled = true; btn.textContent = '…'; }
    window.ADDAUTH.api('/api/strava', { method: 'POST', body: JSON.stringify({ action: 'sync' }) })
      .then(function (r) {
        if (r && r.awarded > 0) pointsToast(r.awarded);
        else if (r && r.counted === 0) { if (btn) btn.textContent = x.strava_none; }
        renderPoints();
      })
      .catch(function () { if (btn) { btn.disabled = false; btn.textContent = x.strava_sync; } });
  }
  function enablePush(btn) {
    var x = L(); if (!pushSupported()) return;
    if (btn) btn.disabled = true;
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { if (btn) btn.disabled = false; return; }
      navigator.serviceWorker.ready.then(function (reg) {
        var pub = (window.ADDAYS_CONFIG && window.ADDAYS_CONFIG.vapidPublic) || '';
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(pub) });
      }).then(function (sub) {
        return window.ADDAUTH.api('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
      }).then(function () { renderConnect(); })
        .catch(function () { if (btn) btn.disabled = false; });
    });
  }
  function doCheckin(btn) {
    var x = L();
    if (btn) btn.disabled = true;
    window.ADDAUTH.api('/api/points', { method: 'POST', body: JSON.stringify({ action: 'checkin' }) })
      .then(function (r) {
        if (r && r.already) { if (btn) { btn.innerHTML = ICON('check', 16) + ' ' + x.pts_checked; } return; }
        if (r && r.awarded > 0) pointsToast(r.awarded);
        renderPoints();
      })
      .catch(function () { if (btn) btn.disabled = false; });
  }

  /* ============ rewards (redeem points) ============ */
  function showRewards() { show('rewards'); renderRewards(); }
  function renderRewards() {
    var x = L(), box = $('#rewards-body');
    if (!box) return;
    box.innerHTML = '<div class="section-head" style="text-align:left"><h2 style="text-align:left">' + x.rewards_title + '</h2>' +
      '<p style="margin:2px 0 0">' + x.rewards_sub + '</p></div><div class="muted">…</div>';
    if (!(window.ADDAUTH && window.ADDAUTH.isSignedIn())) { box.innerHTML += '<div class="card">' + x.save_login + '</div>'; return; }
    window.ADDAUTH.api('/api/rewards').then(function (d) {
      if (!d || d.error) { box.querySelector('.muted').textContent = (d && d.error) || 'error'; return; }
      box.innerHTML = rewardsHTML(d);
      box.querySelectorAll('[data-redeem]').forEach(function (b) {
        b.onclick = function () { doRedeem(b.getAttribute('data-redeem'), b); };
      });
      box.querySelectorAll('[data-back]').forEach(function (b) { b.onclick = function () { showProfile(); }; });
    }).catch(function (e) { box.querySelector('.muted').textContent = e.message; });
  }
  var REWARD_FUND = { runshup: { th: 'RunShup', en: 'RunShup' }, partner: { th: 'พาร์ตเนอร์', en: 'Partner' }, platform: { th: 'AddDays', en: 'AddDays' } };
  function rewardsHTML(d) {
    var x = L();
    var bal = Number(d.balance || 0);
    var cards = (d.rewards || []).map(function (r) {
      var afford = bal >= r.cost;
      var tierOk = (TIER_RANK[d.tier && d.tier.key] || 0) >= (TIER_RANK[r.min_tier] || 0);
      var can = afford && tierOk;
      var tierName = t(TIER_LABEL[r.min_tier] || { th: r.min_tier, en: r.min_tier });
      var note = !tierOk ? (x.rewards_need_tier.replace('{tier}', tierName))
        : !afford ? (x.rewards_need_pts.replace('{n}', (r.cost - bal).toLocaleString())) : '';
      return '<div class="rwd-card">' +
        '<div class="rwd-top"><span class="rwd-fund">' + t(REWARD_FUND[r.fund] || { th: r.fund, en: r.fund }) + '</span>' +
          (r.min_tier && r.min_tier !== 'bronze' ? '<span class="rwd-tier">' + t(TIER_LABEL[r.min_tier] || { th: r.min_tier, en: r.min_tier }) + '+</span>' : '') + '</div>' +
        '<div class="rwd-title">' + esc(r.title) + '</div>' +
        '<div class="rwd-descr">' + esc(r.descr || '') + '</div>' +
        '<div class="rwd-foot"><span class="rwd-cost">' + Number(r.cost).toLocaleString() + ' ' + x.pts_unit + '</span>' +
          '<button class="btn dark pts-sm" data-redeem="' + r.id + '"' + (can ? '' : ' disabled') + '>' + x.rewards_redeem + '</button></div>' +
        (note ? '<div class="rwd-note">' + note + '</div>' : '') +
      '</div>';
    }).join('');
    var reds = (d.redemptions || []).length
      ? (d.redemptions || []).map(function (r) {
          return '<div class="pts-row"><span class="pl-d">' + fmtDate(r.created_at) + '</span>' +
            '<span class="pl-a"><code>' + esc(r.code) + '</code></span>' +
            '<span class="pl-p">−' + Number(r.cost).toLocaleString() + '</span></div>';
        }).join('')
      : '<div class="muted" style="font-size:13px">' + x.rewards_none_red + '</div>';
    return '<div class="section-head" style="text-align:left"><h2 style="text-align:left">' + x.rewards_title + '</h2>' +
        '<p style="margin:2px 0 0">' + x.rewards_sub + '</p></div>' +
      '<div class="rwd-bal card">' + ICON('spark', 18) + ' <span>' + x.pts_balance + '</span> <b>' + bal.toLocaleString() + '</b> ' + x.pts_unit +
        ' <button class="btn plain pts-sm" data-back>' + ICON('arrowLeft', 15) + ' ' + x.rewards_back + '</button></div>' +
      '<div class="rwd-note-top">' + ICON('info', 15) + ' ' + x.rewards_pending + '</div>' +
      '<div class="rwd-grid">' + cards + '</div>' +
      '<div class="card"><div class="pe-h">' + x.rewards_my + '</div>' + reds + '</div>';
  }
  function doRedeem(rewardId, btn) {
    var x = L();
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    window.ADDAUTH.api('/api/rewards', { method: 'POST', body: JSON.stringify({ action: 'redeem', reward_id: rewardId }) })
      .then(function (r) {
        if (r && r.error) { if (btn) { btn.disabled = false; btn.textContent = x.rewards_redeem; } alert(x.rewards_fail); return; }
        if (r && r.code) alert(x.rewards_done.replace('{code}', r.code));
        renderRewards();
      })
      .catch(function () { if (btn) { btn.disabled = false; btn.textContent = x.rewards_redeem; } });
  }
  function pointsLedgerLabel(action) {
    var x = L();
    return action === 'onboard' ? x.pts_act_onboard
      : action === 'reassess' ? x.pts_act_reassess
      : action === 'improve' ? x.pts_act_improve
      : action;
  }
  function pointsCardHTML(p) {
    var x = L();
    var tierKey = (p.tier && p.tier.key) || 'bronze';
    var tierColor = (p.tier && p.tier.color) || '#b06a3b';
    var tierIcon = TIER_ICON[tierKey] || 'award';
    // progress to next tier
    var bar = '', sub = '';
    if (p.next) {
      var span = Math.max(1, p.next.min - (p.tier.min || 0));
      var done = Math.max(0, Math.min(1, (p.points - (p.tier.min || 0)) / span));
      bar = '<div class="pts-bar"><span style="width:' + Math.round(done * 100) + '%;background:' + (p.next.color || tierColor) + '"></span></div>';
      sub = x.pts_to_next.replace('{n}', Number(p.next.toNext).toLocaleString()).replace('{tier}', t(p.next.label));
    } else {
      bar = '<div class="pts-bar"><span style="width:100%;background:' + tierColor + '"></span></div>';
      sub = x.pts_top;
    }
    var ledger = (p.ledger || []).map(function (r) {
      return '<div class="pts-row"><span class="pl-d">' + fmtDate(r.created_at) + '</span>' +
        '<span class="pl-a">' + pointsLedgerLabel(r.action) + '</span>' +
        '<span class="pl-p">+' + Number(r.points).toLocaleString() + '</span></div>';
    }).join('') || ('<div class="muted" style="font-size:13px">' + x.pts_none + '</div>');

    return '<div class="card pts-card">' +
        '<div class="pts-head">' +
          '<div class="pts-tier" style="background:' + tierColor + '"><span class="pt-em">' + ICON(tierIcon, 22) + '</span>' +
            '<span class="pt-tx"><b>' + t(p.tier.label) + '</b><small>' + x.pts_title + '</small></span></div>' +
          '<div class="pts-amt"><b>' + Number(p.points).toLocaleString() + '</b><small>' + x.pts_points + '</small></div>' +
        '</div>' +
        bar +
        '<div class="pts-sub">' + sub + '</div>' +
        '<div class="pts-meta">' +
          '<span class="pts-chip">' + x.pts_balance + ' <b>' + Number(p.balance != null ? p.balance : p.points).toLocaleString() + '</b></span>' +
          '<span class="pts-chip">' + x.pts_lifetime + ' <b>' + Number(p.lifetime).toLocaleString() + '</b></span>' +
        '</div>' +
        '<div class="pts-actions">' +
          '<button class="btn dark pts-sm" id="pts-checkin">' + ICON('check', 16) + ' ' + x.pts_checkin + '</button>' +
          '<button class="btn secondary pts-sm" id="pts-rewards">' + ICON('spark', 16) + ' ' + x.pts_rewards_btn + '</button>' +
        '</div>' +
        '<div class="pts-earn"><div class="pe-h">' + x.pts_earn_head + '</div>' +
          '<div class="pe-row">' + ICON('refresh', 14) + ' ' + x.pts_earn_reassess + '</div>' +
          '<div class="pe-row">' + ICON('trend', 14) + ' ' + x.pts_earn_improve + '</div>' +
          '<div class="pe-row pe-soon">' + ICON('clock', 14) + ' ' + x.pts_earn_soon + '</div>' +
        '</div>' +
        '<div class="pts-ledger"><div class="pe-h">' + x.pts_recent + '</div>' + ledger + '</div>' +
      '</div>';
  }
  function goalsCardHTML(p) {
    var x = L();
    var w = p.week || { target: 150, earned: 0, met: false };
    var pct = Math.max(0, Math.min(100, Math.round(w.earned / Math.max(1, w.target) * 100)));
    return '<div class="card goal-card">' +
      '<div class="pe-h">' + ICON('trend', 15) + ' ' + x.goal_head + '</div>' +
      '<div class="goal-bar"><span style="width:' + pct + '%' + (w.met ? ';background:var(--emerald,#10b981)' : '') + '"></span></div>' +
      '<div class="goal-sub">' + (w.met
        ? ('<span class="goal-met">' + x.goal_met + '</span>')
        : x.goal_progress.replace('{a}', Number(w.earned).toLocaleString()).replace('{b}', Number(w.target).toLocaleString())) +
      '</div>' +
    '</div>';
  }
  function badgesCardHTML(p) {
    var x = L();
    var grid = BADGES.map(function (b) {
      var on = false; try { on = !!b.has(p); } catch (e) { on = false; }
      return '<div class="badge' + (on ? ' on' : '') + '"><span class="b-em">' + ICON(b.icon, 22) + '</span>' +
        '<span class="b-lb">' + t(b.label) + '</span></div>';
    }).join('');
    var got = BADGES.filter(function (b) { try { return b.has(p); } catch (e) { return false; } }).length;
    return '<div class="card badges-card">' +
      '<div class="pe-h">' + ICON('spark', 15) + ' ' + x.badges_head + ' <span class="badge-count">' + got + '/' + BADGES.length + '</span></div>' +
      '<div class="badge-grid">' + grid + '</div>' +
    '</div>';
  }
  function pointsToast(n) {
    var x = L();
    var el = document.createElement('div');
    el.className = 'pts-toast';
    el.innerHTML = ICON('spark', 18) + ' <b>+' + Number(n).toLocaleString() + '</b> ' + x.pts_earned;
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 350); }, 3200);
  }

  function renderDashboard(scores) {
    var x = L();
    if (!scores.length) {
      var cd = $('#cd-card');
      if (cd) {
        cd.innerHTML = '<div class="cd-label">' + ICON('clock', 16) + ' ' + x.cd_label + '</div>' +
          '<div class="cd-none">' + x.cd_none + '</div>' +
          '<div style="margin-top:16px"><button class="btn" data-start>' + x.profile_assess + ' ' + ICON('arrowRight', 18) + '</button></div>';
        cd.querySelectorAll('[data-start]').forEach(function (b) { b.onclick = startAssess; });
      }
      var ds = $('#dash-stats'); if (ds) ds.innerHTML = '';
      renderHistory([]);
      return;
    }
    var latest = scores[scores.length - 1];
    startCountdown(deathTsFrom(latest));
    var sub = $('#cd-sub');
    if (sub) {
      var pot = Number(latest.potential_days || 0);
      sub.innerHTML = x.cd_motivate + (pot > 0 ? ' — ' + x.cd_gain + ' <b>+' + pot.toLocaleString() + ' ' + x.days + '</b> <button class="cd-cta" type="button" data-learn>' + x.cd_cta + ' ' + ICON('arrowRight', 15) + '</button>' : '');
      sub.querySelectorAll('[data-learn]').forEach(function (b) { b.onclick = function () { showLearn(); }; });
    }
    var ds2 = $('#dash-stats');
    if (ds2) ds2.innerHTML =
      statCard(barColor(latest.score), latest.score, x.dash_score) +
      statCard('var(--teal-deep)', (Math.round(latest.adjusted_le * 10) / 10) + ' <small style="font-size:14px">' + x.years + '</small>', x.dash_le) +
      statCard('var(--emerald)', '+' + Number(latest.potential_days || 0).toLocaleString() + ' <small style="font-size:14px">' + x.days + '</small>', x.dash_pot);
    renderHistory(scores);
  }

  function renderHistory(scores) {
    var x = L(), h = $('#pf-history'); if (!h) return;
    if (!scores.length) {
      h.innerHTML = '<div class="le-label">' + x.profile_history + '</div>' +
        '<div class="allgood" style="margin-top:12px">' + x.profile_nohistory + '</div>';
      return;
    }
    var ordered = scores.slice().reverse();
    // A row is viewable if it has a stored report snapshot OR raw answers we can
    // re-score (covers entries saved before report snapshots existed).
    var viewable = function (s) { return !!(s.report || s.answers); };
    var rows = ordered.map(function (s, i) {
      var ok = viewable(s);
      return '<div class="hist-row' + (ok ? ' clickable' : '') + '"' + (ok ? ' data-report="' + i + '" role="button" tabindex="0"' : '') + '>' +
        '<div class="hist-date">' + fmtDate(s.created_at) + '</div>' +
        '<div class="hist-score" style="color:' + barColor(s.score) + '">' + s.score + '</div>' +
        '<div class="hist-le">' + (s.adjusted_le != null ? (Math.round(s.adjusted_le * 10) / 10) + ' ' + x.years : '—') + '</div>' +
        '<div class="hist-pot">' + (s.potential_days != null ? '+' + Number(s.potential_days).toLocaleString() + ' ' + x.days : '') + '</div>' +
        '<div class="hist-view">' + (ok ? ICON('arrowRight', 16) + '<span>' + x.hist_view + '</span>' : '') + '</div>' +
      '</div>';
    }).join('');
    var anyViewable = ordered.some(viewable);
    h.innerHTML = '<div class="le-label">' + x.profile_history + '</div>' +
      (scores.length >= 2 ? '<div class="spark-wrap"><div class="muted" style="font-size:12px;margin-bottom:4px">' + x.profile_chart + '</div>' + sparkline(scores) + '</div>' : '') +
      (anyViewable ? '<div class="hist-hint muted">' + x.hist_hint + '</div>' : '') +
      '<div class="hist-list">' + rows + '</div>';
    h.querySelectorAll('[data-report]').forEach(function (row) {
      var open = function () {
        var s = ordered[+row.getAttribute('data-report')];
        if (!s) return;
        // Prefer the stored snapshot; otherwise re-score the saved answers.
        if (s.report) {
          var rep; try { rep = typeof s.report === 'string' ? JSON.parse(s.report) : s.report; } catch (e) { return; }
          openReportModal(rep, s.created_at, false);
        } else if (s.answers) {
          var ans; try { ans = typeof s.answers === 'string' ? JSON.parse(s.answers) : s.answers; } catch (e) { return; }
          try { openReportModal(reportSnapshot(window.ADDDAYS.score(ans)), s.created_at, true); } catch (e) {}
        }
      };
      row.onclick = open;
      row.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
  }

  /* ---- saved-report snapshot + viewer (faithful to engine version at save) ---- */
  function reportSnapshot(r) {
    return {
      v: 1,
      mode: (window.ADDAYS_CONFIG || {}).mode,
      scoreName: scoreName(),
      score: r.score, tier: r.tier,
      age: r.age, bmi: r.bmi, yearsLeft: r.yearsLeft,
      baselineLE: r.baselineLE, adjustedLE: r.adjustedLE,
      deltaCurrentYears: r.deltaCurrentYears,
      totalPotentialDays: r.totalPotentialDays, totalPotentialYears: r.totalPotentialYears,
      pillars: r.pillars, recommendations: r.recommendations
    };
  }
  // Render bars/radar/recs from the STORED pillars (each carries its own label &
  // icon), so a saved report shows exactly as captured — even across mode toggles.
  function savedRadarSVG(pillars) {
    var keys = Object.keys(pillars), n = keys.length, cx = 150, cy = 150, R = 110;
    var rings = '', axes = '', labels = '', pts = [];
    [0.25, 0.5, 0.75, 1].forEach(function (g) {
      var d = '';
      for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; d += (i === 0 ? 'M' : 'L') + (cx + Math.cos(a) * R * g).toFixed(1) + ' ' + (cy + Math.sin(a) * R * g).toFixed(1) + ' '; }
      rings += '<path d="' + d + 'Z" fill="none" stroke="#e2eae8" stroke-width="1"/>';
    });
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / n;
      axes += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * R).toFixed(1) + '" y2="' + (cy + Math.sin(a) * R).toFixed(1) + '" stroke="#e2eae8"/>';
      var sc = pillars[keys[i]].score / 100;
      pts.push((cx + Math.cos(a) * R * sc).toFixed(1) + ',' + (cy + Math.sin(a) * R * sc).toFixed(1));
      var lx = cx + Math.cos(a) * (R + 24), ly = cy + Math.sin(a) * (R + 24);
      var anchor = Math.abs(Math.cos(a)) < 0.3 ? 'middle' : (Math.cos(a) > 0 ? 'start' : 'end');
      labels += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="' + anchor + '" font-size="11.5" font-weight="600" fill="#4a6168">' + t(pillars[keys[i]].label) + '</text>';
    }
    return '<svg width="300" height="300" viewBox="0 0 300 300">' + rings + axes +
      '<polygon points="' + pts.join(' ') + '" fill="rgba(13,148,136,.18)" stroke="#0d9488" stroke-width="2" stroke-linejoin="round"/>' + labels + '</svg>';
  }
  function savedBarsHTML(pillars) {
    return Object.keys(pillars).map(function (k) {
      var p = pillars[k];
      return '<div class="bar-row"><div class="nm">' + ICON(p.icon || 'info', 16) + ' ' + t(p.label) + '</div>' +
        '<div class="track"><span style="width:' + p.score + '%;background:' + barColor(p.score) + '"></span></div>' +
        '<div class="v">' + p.score + '</div></div>';
    }).join('');
  }
  function savedRecsHTML(recs, pillars) {
    var n = 0;
    var quant = recs.filter(function (r) { return !r.measure; }).slice(0, 10);
    var meas = recs.filter(function (r) { return r.measure; });
    return quant.concat(meas).map(function (r) {
      var tag = pillars[r.pillar] ? t(pillars[r.pillar].label) : '';
      if (r.measure) {
        return '<div class="rec measure"><div class="rank">' + ICON('info', 16) + '</div>' +
          '<div class="body"><div class="pill-tag">' + tag + '</div><div class="txt">' + t(r.text) + '</div></div>' +
          '<div class="gain measure-badge">' + ICON('pulse', 15) + '<span>' + L().rec_measure + '</span></div></div>';
      }
      n++;
      return '<div class="rec"><div class="rank">' + n + '</div>' +
        '<div class="body"><div class="pill-tag">' + tag + '</div><div class="txt">' + t(r.text) + '</div></div>' +
        '<div class="gain"><div class="d"><span class="plus">+</span>' + (r.days || 0).toLocaleString() + '</div><div class="u">' + L().rec_unit + '</div></div></div>';
    }).join('');
  }
  function savedReportHTML(rep) {
    var x = L(), up = rep.deltaCurrentYears >= 0;
    return '' +
      '<div class="result-top">' +
        '<div class="card gauge-card">' + gaugeSVG(rep.score, (rep.tier && rep.tier.color) || '#0d9488') +
          '<div class="score-label">' + (rep.scoreName || x.le_label) + '</div>' +
          '<div class="tier" style="color:' + ((rep.tier && rep.tier.color) || '#0d9488') + '">' + (rep.tier ? t(rep.tier.label) : '') + '</div>' +
        '</div>' +
        '<div class="card le-card"><div><div class="le-label">' + x.le_label + '</div>' +
          '<div class="le-main"><span class="big">' + rep.adjustedLE + '</span><span class="unit">' + x.years + '</span></div></div>' +
          '<div class="delta-badge ' + (up ? 'up' : 'down') + '">' + ICON(up ? 'trend' : 'pulse', 16) + ' ' + (up ? '+' : '') + rep.deltaCurrentYears + ' ' + x.years + '</div>' +
          '<div class="le-stats">' +
            '<div class="le-stat"><div class="n">' + rep.age + '</div><div class="l">' + x.your_age + '</div></div>' +
            '<div class="le-stat"><div class="n">~' + rep.yearsLeft + '</div><div class="l">' + x.yearsleft + ' ' + x.years + '</div></div>' +
            '<div class="le-stat"><div class="n">' + rep.bmi + '</div><div class="l">' + x.bmi + '</div></div>' +
          '</div></div>' +
      '</div>' +
      (rep.totalPotentialDays > 5 ?
      '<div class="potential"><div class="txt"><h3>' + ICON('spark', 18) + ' ' + x.potential_head + '</h3></div>' +
        '<div class="num"><div class="big">+' + rep.totalPotentialDays.toLocaleString() + ' <span style="font-size:20px">' + x.days + '</span></div>' +
        '<div class="small">≈ ' + rep.totalPotentialYears + ' ' + x.years + '</div></div></div>' : '') +
      '<div class="card breakdown-card" style="margin-top:18px"><div class="le-label" style="margin-bottom:6px">' + x.breakdown + '</div>' +
        '<div class="breakdown"><div class="radar-wrap">' + savedRadarSVG(rep.pillars) + '</div><div class="bars">' + savedBarsHTML(rep.pillars) + '</div></div></div>' +
      (rep.recommendations && rep.recommendations.length ?
        '<div class="recs"><div class="section-head" style="text-align:left"><h2 style="text-align:left;font-size:22px">' + x.recs_head + '</h2></div>' +
        '<div class="rec-list">' + savedRecsHTML(rep.recommendations, rep.pillars) + '</div></div>' : '');
  }
  function openReportModal(rep, createdAt, recomputed) {
    var x = L();
    var m = $('#report-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'report-modal'; m.className = 'report-modal';
      m.innerHTML = '<div class="report-modal-back" data-close></div>' +
        '<div class="report-modal-card"><div class="report-modal-head">' +
          '<div class="report-modal-title"></div>' +
          '<button class="report-modal-x" data-close aria-label="close">' + ICON('arrowLeft', 18) + '</button></div>' +
        '<div class="report-modal-body"></div></div>';
      document.body.appendChild(m);
      m.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeReportModal; });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeReportModal(); });
    }
    m.querySelector('.report-modal-title').innerHTML = ICON('clock', 16) + ' ' + (createdAt ? fmtDate(createdAt) : x.hist_view);
    var note = recomputed ? '<div class="report-recomputed">' + ICON('info', 15) + '<span>' + x.hist_recomputed + '</span></div>' : '';
    m.querySelector('.report-modal-body').innerHTML = note + savedReportHTML(rep);
    m.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeReportModal() {
    var m = $('#report-modal'); if (m) m.classList.remove('open');
    document.body.style.overflow = '';
  }

  /* ---- PDPA consent gate (before storing sensitive health data) ---- */
  function hasConsent() { try { return localStorage.getItem('adddays_consent') === '1'; } catch (e) { return false; } }
  function requestConsent(onAgree) {
    var x = L();
    var m = document.createElement('div');
    m.className = 'report-modal open consent-modal';
    m.innerHTML = '<div class="report-modal-back"></div>' +
      '<div class="report-modal-card consent-card">' +
        '<div class="consent-h">' + ICON('shield', 20) + ' ' + x.consent_head + '</div>' +
        '<p class="consent-b">' + x.consent_body + '</p>' +
        '<label class="consent-chk"><input type="checkbox" id="consent-cb"> ' +
          '<span>' + x.consent_check + ' <a href="/privacy.html" target="_blank" rel="noopener">' + x.consent_policy + '</a></span></label>' +
        '<div class="consent-actions">' +
          '<button class="btn plain" id="consent-cancel">' + x.consent_cancel + '</button>' +
          '<button class="btn dark" id="consent-ok" disabled>' + x.consent_agree + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m); document.body.style.overflow = 'hidden';
    function close() { m.remove(); document.body.style.overflow = ''; }
    m.querySelector('#consent-cb').onchange = function (e) { m.querySelector('#consent-ok').disabled = !e.target.checked; };
    m.querySelector('#consent-cancel').onclick = close;
    m.querySelector('.report-modal-back').onclick = close;
    m.querySelector('#consent-ok').onclick = function () {
      try { localStorage.setItem('adddays_consent', '1'); } catch (e) {}
      close(); onAgree();
    };
  }

  /* ============ boot ============ */
  function boot() {
    renderStatic();
    renderHome();
    $('#lang-th').onclick = function () { setLang('th'); };
    $('#lang-en').onclick = function () { setLang('en'); };
    $('#lang-th').classList.toggle('on', window.APP_LANG === 'th');
    $('#lang-en').classList.toggle('on', window.APP_LANG === 'en');
    document.documentElement.lang = window.APP_LANG;
    document.querySelectorAll('[data-start]').forEach(function (b) { b.onclick = startAssess; });
    document.querySelectorAll('[data-learn]').forEach(function (b) { b.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); showLearn(); }; });
    document.querySelectorAll('[data-fortune]').forEach(function (b) { b.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); showFortune(); }; });
    document.querySelectorAll('[data-profile]').forEach(function (b) { b.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); showProfile(); }; });
    document.querySelectorAll('[data-home]').forEach(function (b) { b.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); show('home'); }; });
    var seg = $('#mode-seg');
    if (seg) seg.querySelectorAll('button').forEach(function (b) {
      var m = b.getAttribute('data-mode');
      b.classList.toggle('on', m === window.ADDAYS_CONFIG.mode);
      b.onclick = function () {
        if (m === window.ADDAYS_CONFIG.mode) return;
        window.ADDAYS_CONFIG.setMode(m);
        location.reload();
      };
    });
    window.addEventListener('adddays-open-profile', showProfile);
    if (window.ADDAUTH) {
      window.ADDAUTH.subscribe(function () {
        var v = currentView();
        if (v === 'results' && state.last) renderResults(state.last, true);
        else if (v === 'profile') renderProfile();
      });
    }
    // restore previous answers if present
    try {
      var prev = JSON.parse(localStorage.getItem('adddays_last') || 'null');
      if (prev) Object.keys(prev).forEach(function (k) { state.answers[k] = prev[k]; });
    } catch (e) {}

    // returning from Strava OAuth → open dashboard
    try {
      if (/[?&]strava=connected/.test(location.search)) {
        history.replaceState({}, '', location.pathname);
        setTimeout(function () { if (window.ADDAUTH && window.ADDAUTH.isSignedIn()) showProfile(); }, 200);
      }
    } catch (e) {}

    // deep-link from the landing page: ?start=assess|fortune|learn|profile
    try {
      var st = new URLSearchParams(location.search).get('start');
      var route = { assess: startAssess, fortune: showFortune, learn: showLearn, profile: showProfile };
      if (route[st]) {
        history.replaceState({}, '', location.pathname);
        setTimeout(route[st], 80);
      }
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
