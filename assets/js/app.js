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
    ['home', 'assess', 'results', 'learn', 'profile'].forEach(function (v) {
      $('#' + v).classList.toggle('hidden', v !== view);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startAssess() { state.step = 0; show('assess'); renderStep(); }
  function showLearn() { show('learn'); renderLearn(); }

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

      '<div class="result-top">' +
        '<div class="card gauge-card">' +
          gaugeSVG(r.score, r.tier.color) +
          '<div class="score-label">' + scoreName() + '</div>' +
          '<div class="tier" style="color:' + r.tier.color + '">' + t(r.tier.label) + '</div>' +
        '</div>' +

        '<div class="card le-card">' +
          '<div>' +
            '<div class="le-label">' + x.le_label + '</div>' +
            '<div class="le-main"><span class="big">' + r.adjustedLE + '</span><span class="unit">' + x.years + '</span></div>' +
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
      btn.disabled = true; btn.innerHTML = L().save_saving;
      window.ADDAUTH.api('/api/scores', { method: 'POST', body: JSON.stringify({
        score: r.score, tier: t(r.tier.label), age: r.age, sex: r.sex, bmi: r.bmi,
        baseline_le: r.baselineLE, adjusted_le: r.adjustedLE, delta_years: r.deltaCurrentYears,
        potential_days: r.totalPotentialDays, answers: state.answers
      }) }).then(function () {
        var done = ICON('check', 18) + ' ' + L().save_done;
        ['r-save', 'r-save-top'].forEach(function (id) { var b = $('#' + id); if (b) { b.innerHTML = done; b.disabled = true; } });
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
      ((window.ADDAYS_CONFIG && window.ADDAYS_CONFIG.accidentEnabled) ?
        '<li>WHO Road Safety (Thailand ~32.7/100k road deaths, ~75% motorcyclists; #1 cause of death ages 10–29) · Cochrane/Liu — helmets cut death risk ~42% (OR 0.58) · NSC — commercial aviation ≈ 0 risk vs general aviation · WHO–ILO occupational injury — the Safety & accidents factor.</li>' : '') +
      '</ul>' + combine;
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
      ] }
    ],
    truths: [
      { title: { th: 'ผลไม่บวกกันตรงๆ — เพดานจริง ~12–14 ปี', en: 'Effects don’t simply add — a real ceiling of ~12–14 yrs' }, body: { th: 'ทำทุกอย่างพร้อมกันไม่เท่ากับเอาตัวเลขมาบวกกัน เพราะปัจจัยทับซ้อนกัน งานวิจัยพบว่าการใช้ชีวิตสุขภาพดีครบทุกด้านยืดอายุได้จริงราว 12–14 ปี — AddDays จึงใช้การบีบอัด (compression) ให้ตัวเลขสมจริง', en: 'Doing everything at once is not the sum of the parts — the factors overlap. A full healthy lifestyle realistically adds about 12–14 years, so AddDays compresses the totals to stay honest.' }, src: 'Li 2018, Circulation' },
      { title: { th: 'ยิ่งเริ่มเร็วยิ่งได้มาก — แต่ได้ผลทุกวัย', en: 'Earlier is better — but it works at every age' }, body: { th: 'ผลตอบแทนสะสมยิ่งเริ่มตอนอายุน้อยยิ่งสูง แต่แม้เริ่มตอนอายุ 60 ก็ยังยืดอายุได้หลายปี ไม่มีคำว่าสายเกินไป', en: 'Benefits compound, so starting young pays most — yet even starting at 60 still adds several years. It is never too late.' }, src: 'Fadnes 2022' }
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

  /* ============ home landing — levers preview ============ */
  var HOME_LEVERS = [
    { num: '~10', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'เลิกบุหรี่', en: 'Quit smoking' }, src: 'Jha 2013', icon: 'shield' },
    { num: '~8', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'อาหารยืดอายุ', en: 'Longevity diet' }, src: 'Fadnes 2022', icon: 'leaf' },
    { num: '8–10', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'คุมน้ำหนัก', en: 'Healthy weight' }, src: 'PSC 2009', icon: 'heart' },
    { num: '+4.5', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'ออกกำลังกาย', en: 'Exercise' }, src: 'Moore 2012', icon: 'activity' },
    { num: '~6', unit: { th: 'ปี', en: 'yrs' }, label: { th: 'คุมเบาหวาน', en: 'Control diabetes' }, src: 'ERFC 2011', icon: 'pulse' },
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
      '<div class="card history-card" id="pf-history"><div class="le-label">' + x.profile_history + '</div><div class="muted" style="margin-top:10px">…</div></div>' +
      '<div class="card profile-card dash-account">' +
        '<div class="pf-id"><span class="pf-av-lg">' + (fname.charAt(0) || (email.charAt(0)) || '?').toUpperCase() + '</span>' +
          '<div><div class="pf-name">' + esc(fname || email) + '</div><div class="pf-email">' + esc(email) + '</div></div></div>' +
        '<label class="q" style="margin-top:14px">' + x.profile_name + '</label>' +
        '<input id="pf-display" type="text" class="pf-input" placeholder="' + esc(fname) + '">' +
        '<div class="pf-actions"><button class="btn dark" id="pf-save">' + x.profile_save + '</button>' +
          '<button class="btn plain" id="pf-signout">' + x.profile_signout + '</button></div>' +
      '</div>';

    $('#pf-signout').onclick = function () { stopCountdown(); window.ADDAUTH.signOut(); show('home'); };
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
    var rows = scores.slice().reverse().map(function (s) {
      return '<div class="hist-row">' +
        '<div class="hist-date">' + fmtDate(s.created_at) + '</div>' +
        '<div class="hist-score" style="color:' + barColor(s.score) + '">' + s.score + '</div>' +
        '<div class="hist-le">' + (s.adjusted_le != null ? (Math.round(s.adjusted_le * 10) / 10) + ' ' + x.years : '—') + '</div>' +
        '<div class="hist-pot">' + (s.potential_days != null ? '+' + Number(s.potential_days).toLocaleString() + ' ' + x.days : '') + '</div>' +
      '</div>';
    }).join('');
    h.innerHTML = '<div class="le-label">' + x.profile_history + '</div>' +
      (scores.length >= 2 ? '<div class="spark-wrap"><div class="muted" style="font-size:12px;margin-bottom:4px">' + x.profile_chart + '</div>' + sparkline(scores) + '</div>' : '') +
      '<div class="hist-list">' + rows + '</div>';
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
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
