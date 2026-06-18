/* ============================================================================
 * ADDDAYS — Longevity Score Engine
 * ----------------------------------------------------------------------------
 * Evidence-based estimate of how lifestyle, body metrics, mind & prevention
 * affect remaining life expectancy. Produces:
 *   - A 0–100 Longevity Score (Life's Essential 8 + extended domains)
 *   - An estimated age at death (baseline life table ± modifiable factors)
 *   - Per-behaviour "+X days" recommendations, sorted by impact
 *
 * SCIENTIFIC BASIS (key sources informing the effect sizes below):
 *   - AHA "Life's Essential 8" (Lloyd-Jones 2022) — composite cardiovascular
 *     health, validated against all-cause & CV mortality.
 *   - Fadnes et al. 2022, PLoS Med "Food4HealthyLife" — diet → years gained.
 *   - Moore et al. 2012, PLoS Med — leisure physical activity → +3.4–4.5 yrs.
 *   - Mandsager et al. 2018, JAMA Netw Open — cardiorespiratory fitness.
 *   - Jha et al. 2013, NEJM — smoking shortens life ~10 yrs; cessation recovers.
 *   - Prospective Studies Collaboration 2009, Lancet — BMI & mortality.
 *   - Emerging Risk Factors Collaboration 2010/2011 — diabetes ~6 yrs lost.
 *   - Holt-Lunstad et al. 2010/2015 — social connection & mortality.
 *   - Cappuccio et al. 2010 — sleep duration U-shape & mortality.
 *
 * IMPORTANT: This is a population-level ESTIMATE for education & motivation,
 * NOT a medical diagnosis or individual prediction. Effects do not add up
 * linearly in reality, so the engine applies diminishing-returns compression.
 * ==========================================================================*/

window.ADDDAYS = window.VITALIS = (function () {
  'use strict';

  /* ---- i18n helper: every label is {th, en} ---- */
  function t(o) {
    if (o == null) return '';
    if (typeof o === 'string') return o;
    var l = window.APP_LANG || 'th';
    return o[l] || o.th || o.en || '';
  }

  /* ---- math helpers ---- */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function interp(pts, x) {
    if (x <= pts[0][0]) return pts[0][1];
    var n = pts.length;
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    for (var i = 1; i < n; i++) {
      if (x <= pts[i][0]) {
        var x0 = pts[i - 1][0], y0 = pts[i - 1][1], x1 = pts[i][0], y1 = pts[i][1];
        return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
      }
    }
    return pts[n - 1][1];
  }
  // Diminishing-returns compression so stacked effects stay within the
  // empirically observed ceiling. Li et al. 2018 (Circulation): 5 low-risk
  // lifestyle factors → ~14.0 (women) / 12.2 (men) extra years at age 50 for
  // 5 vs 0 factors. tanh with SWING=7 caps a "perfect" profile at ~+7 yrs above
  // the cohort average and the worst at ~−7, i.e. a full modifiable swing of
  // ~14 yrs — matching that empirical bound.
  var SWING = 7;
  function compress(x) { return SWING * Math.tanh(x / SWING); }

  /* ---- baseline remaining life expectancy (period life table, TH-blended) ---- */
  var LE_MALE = [[0, 73], [10, 64], [20, 54], [30, 45], [40, 36], [50, 27], [60, 19], [70, 12], [80, 7], [90, 4]];
  var LE_FEMALE = [[0, 80], [10, 71], [20, 61], [30, 51], [40, 42], [50, 33], [60, 24], [70, 16], [80, 9], [90, 5]];
  function baselineAgeAtDeath(age, sex) {
    var tbl = sex === 'female' ? LE_FEMALE : LE_MALE;
    return age + interp(tbl, age);
  }

  /* ========================================================================
   * FACTOR DEFINITIONS
   * Each scored SELECT option carries:  eff = years vs population average,
   *                                     sc  = 0–100 sub-score.
   * Numeric fields use a curve() returning {eff, sc} with worst/best anchors.
   * ======================================================================*/

  // Reusable option builders for the diet "frequency" scale -----------------
  // Diet effects derived from Fadnes 2022 (Food4HealthyLife): optimal vs Western
  // diet ≈ +8y at age 60 (+10-13y at 20), with legumes/whole grains/nuts the top
  // contributors. Six items, each ~±0.8-0.95y vs average → diet swing ≈ ±5y.
  function goodFreq() {
    return [
      { v: 'rarely', label: { th: 'แทบไม่กิน', en: 'Rarely' }, eff: -0.7, sc: 0 },
      { v: 'sometimes', label: { th: 'บางครั้ง', en: 'Sometimes' }, eff: -0.15, sc: 40 },
      { v: 'often', label: { th: 'บ่อย', en: 'Often' }, eff: 0.45, sc: 80 },
      { v: 'daily', label: { th: 'ทุกวัน', en: 'Daily' }, eff: 0.95, sc: 100 }
    ];
  }
  function badFreq() {
    return [
      { v: 'daily', label: { th: 'ทุกวัน', en: 'Daily' }, eff: -0.8, sc: 0 },
      { v: 'often', label: { th: 'บ่อย', en: 'Often' }, eff: -0.3, sc: 35 },
      { v: 'sometimes', label: { th: 'บางครั้ง', en: 'Sometimes' }, eff: 0.3, sc: 75 },
      { v: 'rarely', label: { th: 'แทบไม่กิน', en: 'Rarely' }, eff: 0.8, sc: 100 }
    ];
  }

  // Numeric curves ----------------------------------------------------------
  var CURVES = {
    // moderate-equivalent min/week. Moore 2012 PLoS Med: vs no activity, +1.8y
    // (low ~75min), +3.4y (recommended 150-299), +4.5y (high). Curve here is
    // years vs the POPULATION AVERAGE (~low-active), so shifted down by ~1.8.
    activity: {
      worst: -1.8, best: 2.7, optimal: 350,
      pts: [[0, -1.8], [75, 0], [150, 1.6], [300, 2.4], [450, 2.7], [600, 2.6]]
    },
    // sedentary hr/day. Ekelund 2016 Lancet: sitting risk largely attenuated by
    // MVPA → kept deliberately small to avoid double-counting with activity.
    sitting: {
      worst: -1.0, best: 0.3, optimal: 3,
      pts: [[2, 0.3], [4, 0.05], [6, -0.3], [8, -0.55], [10, -0.8], [14, -1.0]]
    },
    // hr/night. Cappuccio 2010 Sleep meta-analysis: short <6h RR 1.12,
    // long >9h RR 1.30 (U-shaped); long-sleep partly reverse causation.
    sleep: {
      worst: -2.0, best: 0.6, optimal: 7.5,
      pts: [[3, -2.0], [5, -1.2], [6, -0.4], [7, 0.5], [7.5, 0.6], [8, 0.4], [9, -0.6], [10, -1.5], [12, -2.0]]
    },
    // Global BMI Mortality Collaboration 2016 / PSC 2009 Lancet: nadir ~22-25,
    // HR ~1.31 per 5 kg/m2 above 25; BMI 40-45 ≈ 8-10 years of life lost.
    bmi: {
      worst: -8.5, best: 0.7, optimal: 22,
      pts: [[15, -2.0], [17, -1.0], [18.5, 0.2], [20, 0.6], [22, 0.7], [25, 0.0], [27, -0.6], [30, -1.8], [35, -4.0], [40, -6.5], [45, -8.5]]
    }
  };
  function curveEval(key, v) {
    var c = CURVES[key];
    var eff = interp(c.pts, v);
    var sc = clamp((eff - c.worst) / (c.best - c.worst) * 100, 0, 100);
    return { eff: eff, sc: sc };
  }

  /* ---- Section / field schema (drives BOTH the form and the scoring) ---- */
  var SECTIONS = [
    {
      id: 'basic', icon: 'user',
      title: { th: 'ข้อมูลพื้นฐาน', en: 'About you' },
      desc: { th: 'ใช้ตั้งค่าฐานอายุขัยตามเพศและอายุ', en: 'Sets your baseline life expectancy.' },
      fields: [
        { id: 'age', type: 'number', pillar: null, label: { th: 'อายุ (ปี)', en: 'Age (years)' }, min: 18, max: 90, step: 1, default: 35 },
        {
          id: 'sex', type: 'segmented', pillar: null, label: { th: 'เพศโดยกำเนิด', en: 'Sex at birth' }, default: 'male',
          options: [
            { v: 'male', label: { th: 'ชาย', en: 'Male' } },
            { v: 'female', label: { th: 'หญิง', en: 'Female' } }
          ]
        },
        { id: 'height', type: 'number', pillar: null, label: { th: 'ส่วนสูง (ซม.)', en: 'Height (cm)' }, min: 130, max: 210, step: 1, default: 170 },
        { id: 'weight', type: 'number', pillar: 'body', label: { th: 'น้ำหนัก (กก.)', en: 'Weight (kg)' }, min: 35, max: 180, step: 1, default: 68, curve: 'bmi', derive: 'bmi' }
      ]
    },
    {
      id: 'movement', icon: 'activity',
      title: { th: 'การออกกำลังกาย', en: 'Movement' },
      desc: { th: 'การเคลื่อนไหวคือยาอายุวัฒนะที่ทรงพลังที่สุด', en: 'Movement is the most powerful longevity lever.' },
      fields: [
        {
          id: 'activity', type: 'slider', pillar: 'movement', curve: 'activity',
          label: { th: 'ออกกำลังกายระดับปานกลาง–หนัก', en: 'Moderate–vigorous exercise' },
          help: { th: 'นาที/สัปดาห์ (เดินเร็ว วิ่ง ปั่น) — เป้าหมายขั้นต่ำ 150 นาที', en: 'Minutes/week (brisk walk, run, cycle). Target ≥150.' },
          min: 0, max: 600, step: 15, unit: { th: 'นาที/สัปดาห์', en: 'min/week' }, default: 120
        },
        {
          id: 'strength', type: 'segmented', pillar: 'movement',
          label: { th: 'เวทเทรนนิ่ง / ฝึกกล้ามเนื้อ', en: 'Strength training' },
          help: { th: 'วัน/สัปดาห์', en: 'days/week' }, default: '1',
          options: [
            { v: '0', label: { th: 'ไม่เลย', en: 'None' }, eff: -0.3, sc: 0 },
            { v: '1', label: { th: '1 วัน', en: '1 day' }, eff: 0.1, sc: 50 },
            { v: '2', label: { th: '2 วัน', en: '2 days' }, eff: 0.4, sc: 80 },
            { v: '3', label: { th: '3+ วัน', en: '3+ days' }, eff: 0.6, sc: 100 }
          ]
        },
        {
          id: 'fitness', type: 'segmented', pillar: 'movement',
          label: { th: 'ระดับความฟิต (หัวใจ–ปอด)', en: 'Cardio fitness level' },
          help: { th: 'ประเมินตนเองเทียบคนวัยเดียวกัน', en: 'Self-rated vs peers your age.' }, default: 'fair',
          options: [
            { v: 'poor', label: { th: 'ต่ำ', en: 'Low' }, eff: -0.8, sc: 0 },
            { v: 'fair', label: { th: 'พอใช้', en: 'Fair' }, eff: -0.2, sc: 45 },
            { v: 'good', label: { th: 'ดี', en: 'Good' }, eff: 0.4, sc: 80 },
            { v: 'excellent', label: { th: 'ดีเยี่ยม', en: 'Excellent' }, eff: 0.9, sc: 100 }
          ]
        },
        {
          id: 'sitting', type: 'slider', pillar: 'movement', curve: 'sitting',
          label: { th: 'เวลานั่งอยู่กับที่ต่อวัน', en: 'Daily sitting time' },
          help: { th: 'ชั่วโมง/วัน (รวมทำงาน + พักผ่อน)', en: 'Hours/day (work + leisure).' },
          min: 2, max: 14, step: 1, unit: { th: 'ชม./วัน', en: 'hr/day' }, default: 8
        }
      ]
    },
    {
      id: 'nutrition', icon: 'leaf',
      title: { th: 'โภชนาการ', en: 'Nutrition' },
      desc: { th: 'อิงโมเดล Food4HealthyLife (Fadnes 2022)', en: 'Based on the Food4HealthyLife model (Fadnes 2022).' },
      fields: [
        { id: 'veg', type: 'segmented', pillar: 'nutrition', label: { th: 'ผักและผลไม้', en: 'Vegetables & fruit' }, default: 'sometimes', options: goodFreq() },
        { id: 'wholegrain', type: 'segmented', pillar: 'nutrition', label: { th: 'ธัญพืชไม่ขัดสี', en: 'Whole grains' }, default: 'sometimes', options: goodFreq() },
        { id: 'legumes', type: 'segmented', pillar: 'nutrition', label: { th: 'ถั่ว & เมล็ดพืช', en: 'Legumes & nuts' }, default: 'sometimes', options: goodFreq() },
        { id: 'fish', type: 'segmented', pillar: 'nutrition', label: { th: 'ปลา', en: 'Fish' }, default: 'sometimes', options: goodFreq() },
        { id: 'redmeat', type: 'segmented', pillar: 'nutrition', label: { th: 'เนื้อแดง & เนื้อแปรรูป', en: 'Red & processed meat' }, default: 'sometimes', options: badFreq() },
        { id: 'sugary', type: 'segmented', pillar: 'nutrition', label: { th: 'น้ำหวาน & ของหวาน', en: 'Sugary drinks & sweets' }, default: 'sometimes', options: badFreq() },
        {
          id: 'alcohol', type: 'segmented', pillar: 'nutrition',
          label: { th: 'แอลกอฮอล์', en: 'Alcohol' }, help: { th: 'แก้ว/สัปดาห์', en: 'drinks/week' }, default: 'light',
          options: [
            { v: 'none', label: { th: 'ไม่ดื่ม', en: 'None' }, eff: 0.3, sc: 100 },
            { v: 'light', label: { th: '1–3', en: '1–3' }, eff: 0.1, sc: 88 },
            { v: 'moderate', label: { th: '4–7', en: '4–7' }, eff: -0.5, sc: 60 },
            { v: 'heavy', label: { th: '8–14', en: '8–14' }, eff: -1.8, sc: 28 },
            { v: 'veryheavy', label: { th: '15+', en: '15+' }, eff: -3.5, sc: 0 }
          ]
        }
      ]
    },
    {
      id: 'body', icon: 'heart',
      title: { th: 'ตัวชี้วัดสุขภาพ', en: 'Body & vitals' },
      desc: { th: 'ตัวเลขจากการตรวจสุขภาพ (ถ้าไม่ทราบเลือก "ไม่ทราบ")', en: 'From your check-ups (pick "Unknown" if unsure).' },
      fields: [
        {
          id: 'bp', type: 'select', pillar: 'body', label: { th: 'ความดันโลหิต (ตัวบน)', en: 'Blood pressure (systolic)' }, default: 'unknown',
          options: [
            { v: 'lt120', label: { th: 'ต่ำกว่า 120', en: 'Below 120' }, eff: 0.8, sc: 100 },
            { v: '120s', label: { th: '120–129', en: '120–129' }, eff: 0.3, sc: 80 },
            { v: '130s', label: { th: '130–139', en: '130–139' }, eff: -0.5, sc: 55 },
            { v: '140s', label: { th: '140–159', en: '140–159' }, eff: -1.8, sc: 25 },
            { v: '160plus', label: { th: '160 ขึ้นไป', en: '160+' }, eff: -4.0, sc: 0 },
            { v: 'unknown', label: { th: 'ไม่ทราบ', en: 'Unknown' }, eff: 0, sc: 50 }
          ]
        },
        {
          id: 'glucose', type: 'select', pillar: 'body', label: { th: 'น้ำตาลในเลือด / เบาหวาน', en: 'Blood sugar / diabetes' }, default: 'unknown',
          options: [
            { v: 'normal', label: { th: 'ปกติ', en: 'Normal' }, eff: 0.5, sc: 100 },
            { v: 'pre', label: { th: 'เสี่ยง (ก่อนเบาหวาน)', en: 'Prediabetes' }, eff: -0.8, sc: 55 },
            { v: 'controlled', label: { th: 'เบาหวาน–คุมได้', en: 'Diabetes — controlled' }, eff: -3.0, sc: 30 },
            { v: 'uncontrolled', label: { th: 'เบาหวาน–คุมไม่ได้', en: 'Diabetes — uncontrolled' }, eff: -6.5, sc: 0 },
            { v: 'unknown', label: { th: 'ไม่ทราบ', en: 'Unknown' }, eff: 0, sc: 50 }
          ]
        },
        {
          id: 'cholesterol', type: 'select', pillar: 'body', label: { th: 'ไขมันในเลือด (LDL/รวม)', en: 'Cholesterol (LDL/total)' }, default: 'unknown',
          options: [
            { v: 'normal', label: { th: 'ปกติ', en: 'Normal' }, eff: 0.4, sc: 100 },
            { v: 'borderline', label: { th: 'ก้ำกึ่ง', en: 'Borderline' }, eff: -0.4, sc: 60 },
            { v: 'high', label: { th: 'สูง', en: 'High' }, eff: -1.5, sc: 20 },
            { v: 'unknown', label: { th: 'ไม่ทราบ', en: 'Unknown' }, eff: 0, sc: 55 }
          ]
        }
      ]
    },
    {
      id: 'rest', icon: 'moon',
      title: { th: 'การนอนหลับ', en: 'Sleep' },
      desc: { th: 'จุดเหมาะที่สุดคือ 7–8 ชั่วโมง', en: 'The sweet spot is 7–8 hours.' },
      fields: [
        {
          id: 'sleep', type: 'slider', pillar: 'rest', curve: 'sleep',
          label: { th: 'ชั่วโมงการนอนเฉลี่ย/คืน', en: 'Average sleep per night' },
          min: 3, max: 11, step: 0.5, unit: { th: 'ชม.', en: 'hr' }, default: 7
        }
      ]
    },
    {
      id: 'mind', icon: 'smile',
      title: { th: 'จิตใจ & สังคม', en: 'Mind & social' },
      desc: { th: 'ความสัมพันธ์และจิตใจส่งผลต่ออายุขัยเทียบเท่าปัจจัยทางกาย', en: 'Connection & mind rival physical factors for longevity.' },
      fields: [
        {
          id: 'stress', type: 'segmented', pillar: 'mind', label: { th: 'ระดับความเครียดเรื้อรัง', en: 'Chronic stress level' }, default: 'moderate',
          options: [
            { v: 'low', label: { th: 'ต่ำ', en: 'Low' }, eff: 0.6, sc: 100 },
            { v: 'moderate', label: { th: 'ปานกลาง', en: 'Moderate' }, eff: 0, sc: 65 },
            { v: 'high', label: { th: 'สูง', en: 'High' }, eff: -1.2, sc: 30 },
            { v: 'severe', label: { th: 'รุนแรง', en: 'Severe' }, eff: -2.5, sc: 0 }
          ]
        },
        {
          id: 'mood', type: 'segmented', pillar: 'mind', label: { th: 'อารมณ์ / สุขภาพใจ', en: 'Mood / mental health' }, default: 'ok',
          options: [
            { v: 'good', label: { th: 'ดี', en: 'Good' }, eff: 0.5, sc: 100 },
            { v: 'ok', label: { th: 'พอใช้', en: 'Okay' }, eff: 0, sc: 65 },
            { v: 'low', label: { th: 'หม่นหมอง', en: 'Low' }, eff: -1.0, sc: 30 },
            { v: 'diagnosed', label: { th: 'ซึมเศร้า/วินิจฉัยแล้ว', en: 'Depressed/diagnosed' }, eff: -2.2, sc: 0 }
          ]
        },
        {
          id: 'social', type: 'segmented', pillar: 'mind', label: { th: 'ความสัมพันธ์ทางสังคม', en: 'Social connection' }, default: 'moderate',
          options: [
            { v: 'strong', label: { th: 'แน่นแฟ้น', en: 'Strong' }, eff: 1.5, sc: 100 },
            { v: 'moderate', label: { th: 'ปานกลาง', en: 'Moderate' }, eff: 0.2, sc: 70 },
            { v: 'weak', label: { th: 'น้อย', en: 'Weak' }, eff: -1.0, sc: 35 },
            { v: 'isolated', label: { th: 'โดดเดี่ยว', en: 'Isolated' }, eff: -2.5, sc: 0 }
          ]
        },
        {
          id: 'purpose', type: 'segmented', pillar: 'mind', label: { th: 'เป้าหมาย/ความหมายในชีวิต', en: 'Sense of purpose' }, default: 'some',
          options: [
            { v: 'strong', label: { th: 'ชัดเจน', en: 'Strong' }, eff: 0.9, sc: 100 },
            { v: 'some', label: { th: 'พอมี', en: 'Some' }, eff: 0, sc: 55 },
            { v: 'little', label: { th: 'แทบไม่มี', en: 'Little' }, eff: -1.3, sc: 0 }
          ]
        }
      ]
    },
    {
      id: 'prevention', icon: 'shield',
      title: { th: 'การป้องกัน', en: 'Prevention' },
      desc: { th: 'บุหรี่และการตรวจสุขภาพคือตัวแปรที่เปลี่ยนชีวิตได้มากที่สุด', en: 'Smoking & screening are the biggest single levers.' },
      fields: [
        {
          id: 'smoking', type: 'segmented', pillar: 'prevention', label: { th: 'การสูบบุหรี่', en: 'Smoking' }, default: 'never',
          options: [
            { v: 'never', label: { th: 'ไม่เคยสูบ', en: 'Never' }, eff: 1.5, sc: 100 },
            { v: 'former', label: { th: 'เลิกแล้ว', en: 'Former' }, eff: 0.3, sc: 70 },
            { v: 'light', label: { th: 'สูบเล็กน้อย', en: 'Light' }, eff: -4.0, sc: 25 },
            { v: 'heavy', label: { th: 'สูบจัด', en: 'Heavy' }, eff: -9.0, sc: 0 }
          ]
        },
        {
          id: 'checkups', type: 'segmented', pillar: 'prevention', label: { th: 'ตรวจสุขภาพ/คัดกรองโรค', en: 'Health check-ups / screening' }, default: 'occasional',
          options: [
            { v: 'regular', label: { th: 'สม่ำเสมอทุกปี', en: 'Regular (yearly)' }, eff: 0.8, sc: 100 },
            { v: 'occasional', label: { th: 'นานๆ ครั้ง', en: 'Occasional' }, eff: 0, sc: 55 },
            { v: 'never', label: { th: 'ไม่เคยตรวจ', en: 'Never' }, eff: -0.7, sc: 0 }
          ]
        }
      ]
    },
    {
      id: 'safety', icon: 'alert',
      title: { th: 'ความปลอดภัย & อุบัติเหตุ', en: 'Safety & accidents' },
      desc: { th: 'อุบัติเหตุเป็นสาเหตุการเสียชีวิตอันดับต้นๆ ของคนวัยหนุ่มสาว — โดยเฉพาะรถจักรยานยนต์ในไทย', en: 'Accidents are a leading cause of death for young adults — especially motorcycles in Thailand.' },
      fields: [
        { id: 'moto', type: 'segmented', pillar: 'safety', label: { th: 'รถจักรยานยนต์', en: 'Motorcycle' }, default: 'helmet',
          options: [
            { v: 'never', label: { th: 'ไม่ขับ/ไม่นั่ง', en: 'Don’t ride' }, eff: 0.2, sc: 100 },
            { v: 'helmet', label: { th: 'ขับ–ใส่หมวกเสมอ', en: 'Ride — always helmet' }, eff: -0.5, sc: 65 },
            { v: 'nohelmet', label: { th: 'ขับ–ไม่ค่อยใส่หมวก', en: 'Ride — rarely helmet' }, eff: -1.5, sc: 25 },
            { v: 'risky', label: { th: 'ขับบ่อย/เร็ว/เสี่ยง', en: 'Ride often/fast/risky' }, eff: -2.2, sc: 0 }
          ]
        },
        { id: 'driving', type: 'segmented', pillar: 'safety', label: { th: 'การขับรถยนต์', en: 'Car / driving' }, default: 'safe',
          options: [
            { v: 'safe', label: { th: 'คาดเข็มขัดเสมอ ขับระวัง', en: 'Always belt, careful' }, eff: 0.2, sc: 100 },
            { v: 'mostly', label: { th: 'ส่วนใหญ่ปลอดภัย', en: 'Mostly safe' }, eff: -0.2, sc: 60 },
            { v: 'risky', label: { th: 'ขับเร็ว/ไม่คาดเข็มขัด/ดื่มแล้วขับ', en: 'Speed / no belt / drink-drive' }, eff: -1.3, sc: 0 }
          ]
        },
        { id: 'air', type: 'segmented', pillar: 'safety', label: { th: 'การเดินทางทางอากาศ', en: 'Air travel' }, default: 'commercial',
          options: [
            { v: 'commercial', label: { th: 'พาณิชย์ปกติ (ปลอดภัยมาก)', en: 'Commercial (very safe)' }, eff: 0, sc: 100 },
            { v: 'frequent', label: { th: 'บินพาณิชย์บ่อยมาก', en: 'Very frequent commercial' }, eff: 0, sc: 92 },
            { v: 'private', label: { th: 'เครื่องเล็ก/ส่วนตัว/กระโดดร่ม', en: 'Small/private aircraft, skydiving' }, eff: -0.6, sc: 0 }
          ]
        },
        { id: 'extreme', type: 'segmented', pillar: 'safety', label: { th: 'กีฬาผาดโผน', en: 'Extreme sports' }, default: 'none',
          options: [
            { v: 'none', label: { th: 'ไม่เล่น', en: 'None' }, eff: 0.1, sc: 100 },
            { v: 'protected', label: { th: 'เล่นบ้าง มีอุปกรณ์ป้องกัน', en: 'Sometimes, with gear' }, eff: -0.3, sc: 55 },
            { v: 'frequent', label: { th: 'เล่นประจำ ความเสี่ยงสูง', en: 'Regularly, high-risk' }, eff: -1.0, sc: 0 }
          ]
        },
        { id: 'occupation', type: 'segmented', pillar: 'safety', label: { th: 'อาชีพเสี่ยง', en: 'Risky occupation' }, default: 'safe',
          options: [
            { v: 'safe', label: { th: 'งานทั่วไป (ปลอดภัย)', en: 'Low-risk job' }, eff: 0.1, sc: 100 },
            { v: 'moderate', label: { th: 'เสี่ยงปานกลาง', en: 'Moderate risk' }, eff: -0.5, sc: 55 },
            { v: 'high', label: { th: 'เสี่ยงสูง (ก่อสร้าง/เหมือง/ดับเพลิง)', en: 'High-risk (construction/mining/etc.)' }, eff: -1.5, sc: 0 }
          ]
        }
      ]
    }
  ];

  /* ---- Pillars (for the radar + headline cards) ---- */
  var PILLARS = {
    movement: { label: { th: 'ออกกำลังกาย', en: 'Movement' }, icon: 'activity', weight: 0.17 },
    nutrition: { label: { th: 'โภชนาการ', en: 'Nutrition' }, icon: 'leaf', weight: 0.17 },
    body: { label: { th: 'ตัวชี้วัดกาย', en: 'Body & vitals' }, icon: 'heart', weight: 0.21 },
    rest: { label: { th: 'การนอน', en: 'Sleep' }, icon: 'moon', weight: 0.09 },
    mind: { label: { th: 'จิตใจ & สังคม', en: 'Mind & social' }, icon: 'smile', weight: 0.14 },
    prevention: { label: { th: 'การป้องกัน', en: 'Prevention' }, icon: 'shield', weight: 0.14 },
    safety: { label: { th: 'ความปลอดภัย', en: 'Safety' }, icon: 'alert', weight: 0.08 }
  };

  /* ---- Recommendation copy per field (shown when sub-optimal) ---- */
  var REC = {
    activity: { th: 'เพิ่มการออกกำลังกายให้ถึง ~300 นาที/สัปดาห์ (เดินเร็ว วิ่ง ปั่น ว่ายน้ำ)', en: 'Build toward ~300 min/week of moderate exercise.' },
    strength: { th: 'ฝึกกล้ามเนื้อ 2–3 วัน/สัปดาห์ ช่วยลดการเสียชีวิตจากทุกสาเหตุ', en: 'Add 2–3 strength sessions/week — lowers all-cause mortality.' },
    fitness: { th: 'พัฒนาความฟิตหัวใจ–ปอด (VO₂max) ด้วยคาร์ดิโอต่อเนื่อง + อินเทอร์วัล', en: 'Raise cardio fitness (VO₂max) with steady cardio + intervals.' },
    sitting: { th: 'ลุกขยับทุก 30–60 นาที ลดเวลานั่งรวมต่อวัน', en: 'Break up sitting every 30–60 min; cut total sedentary time.' },
    veg: { th: 'กินผักผลไม้ให้ได้ทุกวัน (เล็ง 5 ส่วน/วัน)', en: 'Eat vegetables & fruit daily (aim ~5 servings).' },
    wholegrain: { th: 'เปลี่ยนข้าว/แป้งขัดสีเป็นธัญพืชไม่ขัดสี', en: 'Swap refined grains for whole grains.' },
    legumes: { th: 'เพิ่มถั่วและเมล็ดพืช — แหล่งโปรตีน & ไขมันดี', en: 'Add legumes & nuts for protein and healthy fats.' },
    fish: { th: 'กินปลา (โดยเฉพาะปลาทะเล) 2–3 ครั้ง/สัปดาห์', en: 'Eat fish (oily fish) 2–3 times/week.' },
    redmeat: { th: 'ลดเนื้อแดงและเนื้อแปรรูป (ไส้กรอก เบคอน)', en: 'Cut back red & processed meat.' },
    sugary: { th: 'ลดน้ำหวานและของหวาน — ตัวการน้ำตาล/น้ำหนักเกิน', en: 'Reduce sugary drinks & sweets.' },
    alcohol: { th: 'ลดแอลกอฮอล์ลง ยิ่งน้อยยิ่งดีต่ออายุขัย', en: 'Reduce alcohol — less is better for longevity.' },
    bp: { th: 'คุมความดันโลหิตให้ต่ำกว่า 120/80 (อาหาร เกลือ ออกกำลัง ยา)', en: 'Get blood pressure under 120/80.' },
    glucose: { th: 'คุมน้ำตาลในเลือด — ลดน้ำตาล เพิ่มการเคลื่อนไหว ปรึกษาแพทย์', en: 'Control blood sugar; see a clinician if diabetic.' },
    cholesterol: { th: 'ลดไขมันในเลือด (LDL) ด้วยอาหาร ออกกำลัง และยาเมื่อจำเป็น', en: 'Lower LDL cholesterol via diet, exercise, meds if needed.' },
    sleep: { th: 'ปรับการนอนให้ได้ 7–8 ชม./คืนอย่างสม่ำเสมอ', en: 'Aim for a consistent 7–8 hours of sleep.' },
    stress: { th: 'จัดการความเครียด: หายใจ/สมาธิ ธรรมชาติ ขอบเขตงาน', en: 'Manage stress: breathing/meditation, nature, boundaries.' },
    mood: { th: 'ดูแลสุขภาพใจ พูดคุยกับคนใกล้ชิดหรือผู้เชี่ยวชาญ', en: 'Care for mental health; talk to someone you trust or a pro.' },
    social: { th: 'ลงทุนกับความสัมพันธ์ — พบเพื่อน ครอบครัว ชุมชน', en: 'Invest in relationships — friends, family, community.' },
    purpose: { th: 'หาเป้าหมาย/กิจกรรมที่มีความหมายในแต่ละวัน', en: 'Cultivate daily purpose and meaning.' },
    smoking: { th: 'เลิกบุหรี่ — ตัวแปรเดี่ยวที่ยืดอายุได้มากที่สุด', en: 'Quit smoking — the single biggest lever.' },
    checkups: { th: 'ตรวจสุขภาพ/คัดกรองโรคประจำปี เพื่อพบความเสี่ยงแต่เนิ่นๆ', en: 'Get yearly check-ups & age-appropriate screening.' },
    moto: { th: 'สวมหมวกกันน็อกทุกครั้ง ขับช้าลง และลดการใช้มอเตอร์ไซค์ถ้าทำได้', en: 'Always wear a helmet, slow down, and ride less when you can.' },
    driving: { th: 'คาดเข็มขัดนิรภัยทุกครั้ง ไม่ขับเร็ว และไม่ดื่มแล้วขับ', en: 'Always buckle up, don’t speed, and never drink-drive.' },
    air: { th: 'การบินพาณิชย์ปลอดภัยมาก ระวังเฉพาะเครื่องเล็ก/กิจกรรมทางอากาศเสี่ยง', en: 'Commercial flying is very safe — take care only with small aircraft / risky air sports.' },
    extreme: { th: 'ใช้อุปกรณ์ป้องกันมาตรฐานทุกครั้งเมื่อเล่นกีฬาผาดโผน', en: 'Always use proper safety gear for extreme sports.' },
    occupation: { th: 'ปฏิบัติตามมาตรฐานความปลอดภัยในงานและใช้อุปกรณ์ป้องกัน (PPE)', en: 'Follow workplace safety standards and use protective equipment (PPE).' }
  };

  // Prompts for clinical values marked "unknown" — worth measuring, but with no
  // claimable day-gain (we don't advise on data we don't have).
  var REC_MEASURE = {
    bp: { th: 'ไปวัดความดันโลหิต เพื่อรู้ตัวเลขจริงของคุณ', en: 'Measure your blood pressure to learn your real number.' },
    glucose: { th: 'ตรวจน้ำตาลในเลือด (FBS หรือ HbA1c)', en: 'Check your blood sugar (fasting glucose or HbA1c).' },
    cholesterol: { th: 'ตรวจไขมันในเลือด (lipid profile)', en: 'Check your cholesterol (lipid profile).' }
  };

  /* ---- collect all scored fields with helpers ---- */
  function eachScoredField(cb) {
    SECTIONS.forEach(function (s) {
      s.fields.forEach(function (f) {
        if (f.pillar || f.curve) cb(f, s);
      });
    });
  }

  function bmiOf(ans) {
    var h = (+ans.height || 170) / 100;
    return (+ans.weight || 68) / (h * h);
  }

  // returns {eff, sc, optimalEff, optimalLabel}
  function evalField(f, ans) {
    if (f.curve) {
      var val = f.id === 'weight' ? bmiOf(ans) : +ans[f.id];
      if (isNaN(val)) val = CURVES[f.curve].optimal;
      var r = curveEval(f.curve, val);
      var optE = curveEval(f.curve, CURVES[f.curve].optimal).eff;
      return { eff: r.eff, sc: r.sc, optimalEff: optE };
    }
    // option-based
    var v = ans[f.id];
    var opt = null, best = null;
    f.options.forEach(function (o) {
      if (o.v === v) opt = o;
      if (o.eff != null && (best === null || o.eff > best.eff)) best = o;
    });
    if (!opt) opt = f.options[0];
    var optimalEff = best ? best.eff : 0;
    // "Unknown" clinical values are truly neutral: no penalty to the score, but
    // also no claimable upside or recommendation — we don't advise on data we
    // don't have (the check-ups factor already nudges "go get measured").
    if (v === 'unknown') optimalEff = opt.eff || 0;
    return { eff: opt.eff || 0, sc: opt.sc != null ? opt.sc : 50, optimalEff: optimalEff };
  }

  /* ===================== main scoring ===================== */
  function score(ans) {
    var age = clamp(+ans.age || 35, 18, 95);
    var sex = ans.sex === 'female' ? 'female' : 'male';

    var rawCurrent = 0, rawOptimal = 0;
    var pillarAgg = {}; // id -> {sum, n}
    Object.keys(PILLARS).forEach(function (p) { pillarAgg[p] = { sum: 0, n: 0 }; });

    var recs = [];
    var factors = [];

    eachScoredField(function (f) {
      var e = evalField(f, ans);
      rawCurrent += e.eff;
      rawOptimal += e.optimalEff;
      factors.push({ f: f, eff: e.eff, optimalEff: e.optimalEff });

      if (f.pillar && pillarAgg[f.pillar]) {
        pillarAgg[f.pillar].sum += e.sc;
        pillarAgg[f.pillar].n += 1;
      }
    });

    // pillar scores 0–100
    var pillars = {};
    var overall = 0, wsum = 0;
    Object.keys(PILLARS).forEach(function (p) {
      var a = pillarAgg[p];
      var sc = a.n ? a.sum / a.n : 50;
      pillars[p] = { score: Math.round(sc), label: PILLARS[p].label, icon: PILLARS[p].icon };
      overall += sc * PILLARS[p].weight;
      wsum += PILLARS[p].weight;
    });
    overall = Math.round(overall / wsum);

    // life expectancy
    var baseLE = baselineAgeAtDeath(age, sex);
    var deltaCurrent = compress(rawCurrent);
    var deltaOptimal = compress(rawOptimal);
    var adjustedLE = baseLE + deltaCurrent;
    var bestLE = baseLE + deltaOptimal;
    var totalPotentialYears = Math.max(0, bestLE - adjustedLE);

    // Distribute the honest combined potential (totalPotentialYears) across the
    // levers in proportion to each factor's gap-to-optimal. This guarantees the
    // per-recommendation days SUM to the total, ranks by true lever size (so the
    // biggest risk leads), and stays sensible for high-risk profiles — where any
    // single isolated fix would otherwise look tiny because of competing risks
    // and compression saturation.
    var totalGap = 0;
    factors.forEach(function (x) {
      var g = x.optimalEff - x.eff;
      if (g > 0.05 && REC[x.f.id]) totalGap += g;
    });
    var totalDays = Math.round(totalPotentialYears * 365);
    factors.forEach(function (x) {
      var gap = x.optimalEff - x.eff;
      if (gap > 0.05 && REC[x.f.id] && totalGap > 0) {
        var days = Math.round(totalDays * gap / totalGap);
        if (days >= 1) recs.push({ id: x.f.id, pillar: x.f.pillar, text: REC[x.f.id], days: days });
      }
    });

    recs.sort(function (a, b) { return b.days - a.days; });

    // Append "go measure" prompts for clinical values left as "unknown".
    ['bp', 'glucose', 'cholesterol'].forEach(function (id) {
      if (ans[id] === 'unknown' && REC_MEASURE[id]) {
        recs.push({ id: id, pillar: 'body', text: REC_MEASURE[id], measure: true });
      }
    });

    var tier = scoreTier(overall);

    return {
      lang: window.APP_LANG || 'th',
      age: age, sex: sex,
      bmi: Math.round(bmiOf(ans) * 10) / 10,
      score: overall,
      tier: tier,
      pillars: pillars,
      baselineLE: Math.round(baseLE * 10) / 10,
      adjustedLE: Math.round(adjustedLE * 10) / 10,
      deltaCurrentYears: Math.round(deltaCurrent * 10) / 10,
      totalPotentialYears: Math.round(totalPotentialYears * 10) / 10,
      totalPotentialDays: Math.round(totalPotentialYears * 365),
      yearsLeft: Math.round((adjustedLE - age) * 10) / 10,
      recommendations: recs
    };
  }

  function scoreTier(s) {
    if (s >= 85) return { key: 'excellent', label: { th: 'ยอดเยี่ยม', en: 'Excellent' }, color: '#10b981' };
    if (s >= 70) return { key: 'good', label: { th: 'ดีมาก', en: 'Very good' }, color: '#22c55e' };
    if (s >= 55) return { key: 'fair', label: { th: 'ดี', en: 'Good' }, color: '#eab308' };
    if (s >= 40) return { key: 'improve', label: { th: 'ควรปรับปรุง', en: 'Needs work' }, color: '#f97316' };
    return { key: 'risk', label: { th: 'ต้องดูแลด่วน', en: 'At risk' }, color: '#ef4444' };
  }

  // V1 (longevity only) vs V2 (+ accident): drop the Safety & accidents section
  // and pillar unless the runtime config enables it. Score normalises by the sum
  // of present pillar weights, so no re-weighting is needed.
  if (!(window.ADDAYS_CONFIG && window.ADDAYS_CONFIG.accidentEnabled)) {
    SECTIONS = SECTIONS.filter(function (s) { return s.id !== 'safety'; });
    delete PILLARS.safety;
  }

  return {
    SECTIONS: SECTIONS,
    PILLARS: PILLARS,
    t: t,
    score: score,
    baselineAgeAtDeath: baselineAgeAtDeath
  };
})();
