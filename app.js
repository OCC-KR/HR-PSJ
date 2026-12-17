(() => {
  const { load, summarize, tenureGroups, source } = window.RetentionData;
  const SMALL_SAMPLE_LIMIT = 20;
  const deptNames = { Sales: '영업', 'Research & Development': '연구개발', 'Human Resources': '인사' };
  const roleNames = {
    'Healthcare Representative': '헬스케어 담당', 'Human Resources': '인사 담당',
    'Laboratory Technician': '실험실 기술원', Manager: '관리자',
    'Manufacturing Director': '제조 책임자', 'Research Director': '연구 책임자',
    'Research Scientist': '연구원', 'Sales Executive': '영업 담당', 'Sales Representative': '영업 대표'
  };
  const byId = id => document.getElementById(id);
  const html = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const fmt = new Intl.NumberFormat('ko-KR');
  const num = n => fmt.format(n);
  const pct = rate => rate === null ? '—' : rate.toFixed(1) + '%';
  const signed = diff => (diff > 0 ? '+' : diff < 0 ? '−' : '') + Math.abs(diff).toFixed(1);
  const pp = diff => signed(diff) + '%p';
  const ratio = stat => num(stat.left) + ' / ' + num(stat.n) + '명';
  const displayable = stat => stat.n > 0;
  const smallSample = stat => displayable(stat) && stat.n < SMALL_SAMPLE_LIMIT;
  const sampleNote = stat => smallSample(stat) ? ' · 소표본' : '';
  function earlyRates(early) {
    return ['Yes', 'No'].map(flag => {
      const stat = early[flag];
      return (flag === 'Yes' ? '야근군 ' : '비야근군 ') +
        (stat.n ? pct(stat.rate) + (smallSample(stat) ? ' (' + stat.n + '명 · 소표본)' : '') : '해당 없음');
    }).join(', ');
  }
  const names = (dictionary, key) => dictionary[key] ?? key;
  const options = (list, dictionary, label) => '<option value="">' + label + '</option>' +
    list.map(key => '<option value="' + html(key) + '">' + html(names(dictionary, key)) + '</option>').join('');
  const distinct = (items, key) => [...new Set(items.map(item => item[key]))].sort();

  let rows = [];
  let baseline;
  let invalid = 0;
  let selectedTenure = 0;
  let sortKey = 'rate';
  let deckRoleSort = 'rate';
  let slide = 0;
  let mainTerrain;
  let deckTerrain;
  let deckTenure = 0;

  const department = byId('department');
  const role = byId('role');
  const deck = byId('deck');

  function deptRows() {
    return department.value ? rows.filter(row => row.department === department.value) : rows;
  }

  function selectedRows() {
    const group = deptRows();
    return role.value ? group.filter(row => row.role === role.value) : group;
  }

  function scopeName() {
    return role.value ? names(roleNames, role.value) : department.value ?
      names(deptNames, department.value) : '전체 조직';
  }

  function updateRoles(preferred = '') {
    role.innerHTML = options(distinct(deptRows(), 'role'), roleNames, '전체 직무');
    if ([...role.options].some(option => option.value === preferred)) role.value = preferred;
  }

  function overtimeStats(group, tenure = null) {
    const eligible = tenure === null ? group : group.filter(row => row.tenureGroup === tenure);
    return Object.fromEntries(['No', 'Yes'].map(flag => [
      flag, summarize(eligible.filter(row => row.overtime === flag))
    ]));
  }

  function heroSummary(early) {
    if (!displayable(early.Yes) || !displayable(early.No)) {
      return '근속 0–2년 · ' + earlyRates(early) + ' · 두 집단 모두 인원이 있을 때만 격차를 계산합니다.';
    }
    const gap = early.Yes.rate - early.No.rate;
    if (smallSample(early.Yes) || smallSample(early.No)) {
      return '근속 0–2년 · ' + earlyRates(early) + ' · 격차 <strong>' + pp(gap) +
        '</strong> <span class="sample-caution">20명 미만 집단은 해석에 주의하세요.</span>';
    }
    const direction = gap > 0 ? '높습니다' : '낮습니다';
    return '근속 0–2년 야근군의 이직 비율은 <b>' + pct(early.Yes.rate) + '</b>' +
      (gap ? '로, 비야근군보다 <strong>' + Math.abs(gap).toFixed(1) + '%p</strong> ' + direction + '.' : '로 비야근군과 같습니다.');
  }

  function metric(value, unit) {
    return value === null ? '—' : value + '<small>' + unit + '</small>';
  }

  function gapMetric(value) {
    return metric(value === null ? null : signed(value), '%p');
  }

  function kpiCards(group) {
    const stat = summarize(group);
    const { Yes, No } = overtimeStats(group);
    const validGap = displayable(Yes) && displayable(No);
    const values = [
      ['분석 대상', metric(num(stat.n), '명'), distinct(group, 'department').length +
        '개 부서 · ' + distinct(group, 'role').length + '개 직무'],
      ['이직 인원', metric(num(stat.left), '명'), '재직 ' + num(stat.n - stat.left) + '명'],
      ['관측 이직 비율', metric(displayable(stat) ? stat.rate.toFixed(1) : null, '%'),
        !displayable(stat) ? '해당 인원 없음' : group === rows ? '전체 직원 기준' :
        '전체 대비 ' + pp(stat.rate - baseline.rate) + sampleNote(stat)],
      ['야근 여부별 격차', gapMetric(validGap ? Yes.rate - No.rate : null),
        '야근 ' + pct(Yes.rate) + ' · 비야근 ' + pct(No.rate) +
          (smallSample(Yes) || smallSample(No) ? ' · 소표본 포함' : '')]
    ];
    return values.map(([label, value, note]) =>
      '<article class="kpi"><div class="kpi-label">' + label +
      '</div><div class="kpi-value">' + value + '</div><div class="kpi-note">' + note +
      '</div></article>').join('');
  }

  function heatmap(group, tenure) {
    function cell(stat, index, flag) {
      const adequate = displayable(stat);
      const active = index === tenure;
      const shade = !adequate ? 'muted-cell' :
        stat.rate >= 40 ? 'hot' : stat.rate >= 25 ? 'warm' : stat.rate >= 15 ? 'medium' : 'cool';
      const attributes = ' type="button" data-tenure="' + index + '" data-flag="' + flag +
        '" aria-pressed="' + active + '" aria-label="' + tenureGroups[index].label + ' ' +
        (flag === 'Yes' ? '야근군' : '비야근군') + ', ' +
        (adequate ? '관측 이직 비율 ' + pct(stat.rate) + ', ' + ratio(stat) + ' 이직' + sampleNote(stat) :
          '해당 인원 없음') + '"';
      return '<td><button' + attributes + ' class="heat-cell ' + shade + (active ? ' selected' : '') +
        '"><strong>' + (adequate ? pct(stat.rate) : '—') + '</strong><small>' +
        (stat.n ? ratio(stat) + sampleNote(stat) : '해당 없음') + '</small></button></td>';
    }
    return '<table class="heat-table"><caption class="sr-only">회사 근속 구간과 야근 여부에 따른 이직 비율 및 이직 인원</caption>' +
      '<thead><tr><th scope="col">회사 근속</th><th scope="col">비야근군</th><th scope="col">야근군</th></tr></thead><tbody>' +
      tenureGroups.map((item, index) => {
        const stats = overtimeStats(group, index);
        return '<tr><th scope="row">' + item.label + '</th>' + cell(stats.No, index, 'No') +
          cell(stats.Yes, index, 'Yes') + '</tr>';
      }).join('') + '</tbody></table><p class="chart-foot">이직 인원 / 집단 인원 · 소표본은 20명 미만 · —는 해당 인원 없음</p>';
  }

  function chartCeiling(group) {
    const rates = terrainData(group).map(bar => bar.rate ?? 0);
    const all = Object.values(overtimeStats(group)).filter(displayable).map(stat => stat.rate);
    return Math.max(60, Math.ceil(Math.max(...rates, ...all) / 20) * 20);
  }

  function compareMarkup(group, tenure) {
    const stats = overtimeStats(group, tenure);
    const gap = displayable(stats.Yes) && displayable(stats.No) ? stats.Yes.rate - stats.No.rate : null;
    const total = summarize(group);
    const leavers = stats.Yes.left + stats.No.left;
    const share = total.left > 0 ? 100 * leavers / total.left : null;
    const range = tenure === null ? '근속 전체' : '근속 ' + tenureGroups[tenure].label;
    const max = chartCeiling(group);
    const bars = [['야근군', stats.Yes, 'overtime'], ['비야근군', stats.No, 'regular']];
    return '<div class="comparison"><div class="range">' + range + '</div><div class="gap">' +
      gapMetric(gap) + '</div><p class="gap-note">' +
      (gap === null ? '한쪽이라도 인원이 없으면 격차를 계산하지 않습니다.' :
        '야근군 이직 비율 − 비야근군 이직 비율' +
        (smallSample(stats.Yes) || smallSample(stats.No) ? '<br><span class="sample-caution">소표본 포함 · 인원수를 함께 확인하세요.</span>' : '')) +
      '</p><div class="bars">' + bars.map(([label, stat, kind]) =>
        '<div class="bar-item"><div class="bar-label"><span class="' + kind + '">' + label + '</span><strong>' +
        (displayable(stat) ? pct(stat.rate) : '—') + '</strong></div><div class="bar-track" aria-hidden="true">' +
        '<i class="' + kind + '" style="width:' + (displayable(stat) ? stat.rate / max * 100 : 0) +
        '%"></i></div><small>' + (stat.n ? ratio(stat) + ' 이직' + sampleNote(stat) : '해당 인원 없음') + '</small></div>'
      ).join('') + '<div class="axis" aria-hidden="true"><span>0%</span><span>' +
      max / 2 + '%</span><span>' + max + '%</span></div></div>' +
      (tenure === null ? '' : '<div class="departure-share">' +
        (share === null ? '' : '<i aria-hidden="true" style="--share:' + share + '%"></i>') +
        '<p>전체 이직자 중 이 구간의 비중</p>' +
        '<div><strong>' + pct(share) + '</strong><span>' + (total.left ? num(leavers) + ' / ' + num(total.left) +
        '명' + sampleNote({ n: total.left }) : '이직자 없음') + '</span></div></div>') + '</div>';
  }

  function rankedRoles(group, key) {
    const stats = distinct(group, 'role').map(name => ({
      name, ...summarize(group.filter(row => row.role === name))
    }));
    const comparableRate = stat => displayable(stat) ? stat.rate : -1;
    return stats.sort((a, b) => key === 'count' ?
      b.left - a.left || comparableRate(b) - comparableRate(a) :
      comparableRate(b) - comparableRate(a) || b.left - a.left);
  }

  function roleTable(group, key) {
    const ranked = rankedRoles(group, key);
    return '<div class="role-scroll"><table class="role-table"><caption class="sr-only">선택 부서의 직무별 이직 비율과 인원</caption>' +
      '<thead><tr><th scope="col">직무</th><th scope="col" aria-sort="' + (key === 'rate' ? 'descending' : 'none') +
      '">이직 비율</th><th scope="col" aria-sort="' + (key === 'count' ? 'descending' : 'none') +
      '">이직 인원</th><th scope="col">전체 인원</th></tr></thead><tbody>' +
      ranked.map(stat => {
        const label = html(names(roleNames, stat.name));
        const chosen = role.value === stat.name;
        const rate = '<strong>' + pct(stat.rate) + sampleNote(stat) + '</strong>';
        const count = '<strong>' + num(stat.left) + '명</strong>';
        const roleLabel = '<button class="role-link" type="button" data-role="' + html(stat.name) +
          '" aria-pressed="' + chosen + '" title="이 직무로 현황 필터 적용">' + label + '</button>';
        return '<tr class="' + (chosen ? 'chosen' : '') + '"><th scope="row">' + roleLabel +
          '</th><td>' + rate + '</td><td>' + count + '</td><td>' + num(stat.n) + '명</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function roleLeaders(group) {
    return {
      rate: rankedRoles(group, 'rate').find(displayable),
      count: rankedRoles(group, 'count')[0]
    };
  }

  function roleValue(stat, key) {
    if (key === 'count') return num(stat.left) + '명';
    return pct(stat.rate);
  }

  function roleBoard(group, key, interactive = true) {
    const ranked = rankedRoles(group, key);
    const leaders = roleLeaders(group);
    const metric = stat => key === 'count' ? stat.left : displayable(stat) ? stat.rate : null;
    const unit = key === 'count' ? '명' : '%';
    const maximum = Math.max(20, Math.ceil(Math.max(0, ...ranked.map(metric)) / 20) * 20);
    const scale = Array.from({ length: 5 }, (_, i) => num(maximum * i / 4) + unit);
    const selectedRole = ranked.find(stat => stat.name === role.value);
    const summary = [['rate', '이직 비율 최고'], ['count', '이직 인원 최다']].map(([kind, title]) => {
      const stat = leaders[kind];
      return '<div class="role-leader' + (kind === key ? ' active' : '') + '"><p>' + title + '</p>' +
        (stat ? '<strong>' + roleValue(stat, kind) + '</strong><div>' + html(names(roleNames, stat.name)) +
          '</div><small>' + ratio(stat) + ' 이직' + sampleNote(stat) + '</small>' : '<small>해당 인원 없음</small>') + '</div>';
    }).join('');
    const bars = ranked.map(stat => {
      const label = html(names(roleNames, stat.name));
      const value = roleValue(stat, key);
      const amount = metric(stat);
      const top = stat === ranked[0] && amount !== null && amount > 0;
      const chosen = role.value === stat.name;
      const tag = interactive ? 'button' : 'div';
      const controls = interactive ? ' type="button" data-role="' + html(stat.name) + '" aria-pressed="' + chosen +
        '" aria-label="' + html(names(roleNames, stat.name) + ', 이직 비율 ' + roleValue(stat, 'rate') +
          ', ' + ratio(stat) + ' 이직' + sampleNote(stat)) + '"' : '';
      return '<li data-rank="' + html(stat.name) + '"><' + tag + controls + ' class="role-rank-row' + (top ? ' leader' : '') +
        (chosen ? ' chosen' : '') + '"><span class="role-name">' + label +
        (smallSample(stat) ? '<small class="rank-sample">소표본 · ' + stat.n + '명</small>' : '') + '</span>' +
        '<span class="role-plot" aria-hidden="true">' +
        (amount > 0 ? '<i class="role-prism" style="width:' + amount / maximum * 100 + '%"></i>' :
          amount === 0 ? '<i class="role-zero"></i>' : '') +
        '</span><strong class="role-value">' + value + '</strong></' + tag + '></li>';
    }).join('');
    const selected = interactive && selectedRole ?
      '<div class="role-selected"><strong>' + html(names(roleNames, selectedRole.name)) + ' 선택</strong><span>' +
      ratio(selectedRole) + ' 이직 · ' + pct(selectedRole.rate) + sampleNote(selectedRole) +
      '</span></div>' : '';
    return '<div class="role-board"><div class="role-plot-wrap"><div class="role-axis" aria-hidden="true">' +
      '<span>직무</span><div>' + scale.map(label => '<span>' + label + '</span>').join('') +
      '</div><span>' + (key === 'count' ? '이직 인원' : '이직 비율') + '</span></div>' +
      '<ol class="role-rank-list">' + bars + '</ol></div><aside class="role-leaders" aria-label="직무별 핵심 수치">' +
      summary + selected + '</aside></div>';
  }

  function terrainMarkup(id) {
    return '<div class="terrain-chart"><div class="terrain-tools">' +
      '<div class="terrain-legend"><span><i></i>비야근군</span><span><i></i>야근군</span></div>' +
      '<div class="camera-controls"><button type="button" class="terrain-home" aria-pressed="true" data-camera-home>전체 보기</button>' +
      '<button type="button" aria-pressed="false" data-camera-focus>핵심 비교 보기</button></div></div>' +
      '<p class="terrain-sample" hidden>* 소표본 (20명 미만) · 인원수와 함께 해석하세요.</p>' +
      '<div class="terrain-stage"><canvas tabindex="0" role="img" aria-label="근속 구간과 야근 여부의 3차원 이직 비율" ' +
      'aria-describedby="' + id + '-help"></canvas><div class="terrain-tooltip" aria-hidden="true" hidden>' +
      '<strong></strong><span></span></div></div>' +
      '<div class="terrain-bottom"><div class="terrain-ranges" role="group" aria-label="비교할 회사 근속 구간">' +
      tenureGroups.map((item, index) => '<button type="button" data-range="' + index +
        '" aria-pressed="false">' + item.label + '</button>').join('') +
      '</div><p id="' + id + '-help" class="terrain-help">드래그로 회전 · 막대를 눌러 비교<span class="sr-only"> · 방향키로도 회전할 수 있습니다. 정확한 값은 비교 차트와 2D 표에서 확인할 수 있습니다.</span></p></div></div>';
  }

  function terrainData(group) {
    return tenureGroups.flatMap(({ label }, index) => {
      const stats = overtimeStats(group, index);
      return ['No', 'Yes'].map(flag => {
        const stat = stats[flag];
        return { index, flag, label, ...stat, smallSample: smallSample(stat) };
      });
    });
  }

  function updateTerrain(host, terrain, group, tenure) {
    const bars = terrainData(group);
    host.querySelector('.terrain-sample').hidden = !bars.some(bar => bar.smallSample);
    terrain.update(bars, tenure, chartCeiling(group));
    host.querySelectorAll('[data-range]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.range) === tenure));
    });
  }

  function selectTenure(index) {
    selectedTenure = index;
    renderSignals();
  }

  function renderSignals() {
    const group = selectedRows();
    if (!mainTerrain) {
      byId('terrain').innerHTML = terrainMarkup('main-terrain');
      mainTerrain = window.RetentionTerrain.mount(byId('terrain'), selectTenure);
    }
    updateTerrain(byId('terrain'), mainTerrain, group, selectedTenure);
    byId('heat').innerHTML = heatmap(group, selectedTenure);
    byId('comparison').innerHTML = compareMarkup(group, selectedTenure);
    byId('all-tenure').setAttribute('aria-pressed', String(selectedTenure === null));
  }

  function showChart(is3D) {
    byId('view-3d').setAttribute('aria-pressed', String(is3D));
    byId('view-2d').setAttribute('aria-pressed', String(!is3D));
    byId('terrain').hidden = !is3D;
    byId('heat').hidden = is3D;
  }

  function drawRanking(host, group, key, interactive = true) {
    const positions = new Map();
    if (host.dataset.measure !== key && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const item of host.querySelectorAll('[data-rank]')) {
        positions.set(item.dataset.rank, {
          top: item.getBoundingClientRect().top,
          width: item.querySelector('.role-prism')?.getBoundingClientRect().width ?? 0
        });
      }
    }
    host.dataset.measure = key;
    host.innerHTML = roleBoard(group, key, interactive);
    if (!positions.size) return;
    for (const item of host.querySelectorAll('[data-rank]')) {
      const previous = positions.get(item.dataset.rank);
      if (!previous) continue;
      const delta = previous.top - item.getBoundingClientRect().top;
      const motion = { duration: 740, easing: 'cubic-bezier(.22,.8,.2,1)' };
      item.animate([{ transform: 'translateY(' + delta + 'px)' }, { transform: 'translateY(0)' }], motion);
      const bar = item.querySelector('.role-prism');
      if (bar) bar.animate([{ width: previous.width + 'px' }, { width: bar.style.width }], motion);
    }
  }

  function renderRoles() {
    byId('by-rate').setAttribute('aria-pressed', String(sortKey === 'rate'));
    byId('by-count').setAttribute('aria-pressed', String(sortKey === 'count'));
    const group = deptRows();
    drawRanking(byId('role-board'), group, sortKey);
    byId('role-table').innerHTML = roleTable(group, sortKey);
  }

  function showRoleView(is3D) {
    byId('roles-3d').setAttribute('aria-pressed', String(is3D));
    byId('roles-table-view').setAttribute('aria-pressed', String(!is3D));
    byId('role-board').hidden = !is3D;
    byId('role-table').hidden = is3D;
  }

  function render() {
    const group = selectedRows();
    const early = overtimeStats(group, 0);
    byId('scope').textContent = scopeName() + ' · ' + num(group.length) + '명';
    byId('hero-summary').innerHTML = heroSummary(early);

    byId('kpis').innerHTML = kpiCards(group);
    byId('action-evidence').innerHTML = '<strong>' + html(scopeName()) + ' 근속 0–2년</strong> · ' +
      earlyRates(early) + '. 우리 팀에서는 어떤 업무가 야근으로 이어지는지 확인합니다.';
    renderSignals();
    renderRoles();
  }

  function deckHeading(label, title, description) {
    return '<div class="overline">' + label + '</div><h2 id="deck-title">' + title + '</h2><p class="deck-intro">' + description + '</p>';
  }

  function renderDeck() {
    deckTerrain?.destroy();
    deckTerrain = undefined;
    const group = selectedRows();
    const early = overtimeStats(group, 0);
    const context = html(scopeName()) + ' · ' + num(group.length) + '명';
    const scope = department.value ? html(names(deptNames, department.value)) : '전체 조직';
    const pages = [
      () => deckHeading('현황 · ' + context, '입사 초기, 야근 여부에 따라 얼마나 다를까?', heroSummary(early)) +
        '<div class="kpis deck-kpis">' + kpiCards(group) + '</div>' +
        '<div class="deck-opening"><div><strong>근속 0–2년</strong><p>야근 여부별 관측 이직 비율</p></div>' +
        ['No', 'Yes'].map(flag => '<div><span>' + (flag === 'Yes' ? '야근군' : '비야근군') + '</span><strong>' +
          pct(early[flag].rate) + '</strong><small>' +
          (early[flag].n ? ratio(early[flag]) + ' 이직' + sampleNote(early[flag]) : '해당 인원 없음') + '</small></div>').join('') + '</div>',
      () => deckHeading('패턴 · ' + context, '같은 근속 구간에서 비교하면?', '야근 여부에 따른 관측 이직 비율과 표본 수') +
        '<div class="signals-grid deck-grid"><div class="panel terrain-panel deck-terrain-panel" id="deck-terrain">' +
        terrainMarkup('presentation-terrain') + '</div><div class="panel compare-panel" id="deck-compare" aria-live="polite">' +
        compareMarkup(group, deckTenure) + '</div></div>',
      () => deckHeading('우선순위 · ' + scope, '어느 직무에 이직이 집중될까?', '이직 비율과 인원을 바꿔 직무별 순위를 비교합니다.') +
        '<div class="panel roles-panel deck-role"><div class="toggle deck-role-toggle" role="group" aria-label="직무별 정렬 기준">' +
        '<button type="button" data-deck-role-sort="rate">이직 비율</button>' +
        '<button type="button" data-deck-role-sort="count">이직 인원</button></div><div id="deck-role-board"></div></div>',
      () => deckHeading('실행 · ' + context, '야근이 몰리는 업무부터 확인', '관측된 차이를 근거로 실제 팀의 업무 배치와 온보딩을 점검할 가설을 세웁니다.') +
        '<div class="actions-grid">' + document.querySelector('#actions .actions-grid').innerHTML + '</div>' +
        '<p class="deck-caveat">표본의 관측 이직 비율입니다. 야근의 인과효과, 개인별 이직 가능성, 기간별 이직률은 이 자료로 판단할 수 없습니다.</p>'
    ];
    byId('deck-body').innerHTML = pages[slide]();
    byId('deck-body').scrollTop = 0;
    if (slide === 1) {
      const host = byId('deck-terrain');
      deckTerrain = window.RetentionTerrain.mount(host, index => {
        deckTenure = index;
        updateTerrain(host, deckTerrain, group, deckTenure);
        byId('deck-compare').innerHTML = compareMarkup(group, deckTenure);
      });
      updateTerrain(host, deckTerrain, group, deckTenure);
    }
    if (slide === 2) renderDeckRoles();
    byId('deck-pages').innerHTML = ['현황', '패턴', '직무', '실행'].map((label, index) =>
      '<button type="button" data-slide="' + index + '" class="page-dot"' +
      (index === slide ? ' aria-current="step"' : '') + '>' + label + '</button>').join('');
    byId('prev-slide').disabled = slide === 0;
    byId('next-slide').disabled = slide === pages.length - 1;
  }

  function renderDeckRoles() {
    deck.querySelectorAll('[data-deck-role-sort]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.deckRoleSort === deckRoleSort));
    });
    drawRanking(byId('deck-role-board'), deptRows(), deckRoleSort, false);
  }

  async function reload() {

    const status = byId('connection');
    const statusText = status.lastElementChild;
    document.querySelectorAll('[data-reload]').forEach(button => { button.disabled = true; });
    status.dataset.state = 'loading';
    statusText.textContent = '시트 연결 중';
    byId('load-text').textContent = '교수님 Google Sheets에서 데이터를 불러오는 중입니다.';
    byId('load-panel').querySelector('button').hidden = true;
    try {
      const result = await load();
      const filters = [department.value, role.value];
      ({ rows, invalid } = result);
      baseline = summarize(rows);
      department.innerHTML = options(distinct(rows, 'department'), deptNames, '전체 부서');
      if ([...department.options].some(option => option.value === filters[0])) department.value = filters[0];
      updateRoles(filters[1]);
      render();
      byId('loaded-at').textContent = '마지막 조회 ' + new Intl.DateTimeFormat('ko-KR', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul'
      }).format(new Date()) + ' (한국 시간).' + (invalid ? ' 형식이 맞지 않는 ' + num(invalid) + '행 제외.' : '');
      status.dataset.state = 'ok';
      statusText.textContent = 'Google Sheets 연결';
      byId('load-panel').hidden = true;
      const firstLoad = byId('dashboard').hidden;
      byId('dashboard').hidden = false;
      if (firstLoad && window.location.hash) {
        const target = byId(window.location.hash.slice(1));
        if (target) target.scrollIntoView({ behavior: 'instant' });
      }
      byId('open-deck').disabled = false;
    } catch (error) {
      status.dataset.state = 'error';
      statusText.textContent = '시트 연결 실패';
      byId('load-panel').hidden = false;
      byId('load-text').textContent = error.message + (rows.length ? ' 아래에는 직전 조회 결과가 표시됩니다.' : '');
      byId('load-panel').querySelector('button').hidden = false;
    } finally {
      document.querySelectorAll('[data-reload]').forEach(button => { button.disabled = false; });
    }
  }

  department.addEventListener('change', () => { updateRoles(); render(); });
  role.addEventListener('change', render);
  byId('reset').addEventListener('click', () => {
    department.value = '';
    updateRoles();
    selectedTenure = 0;
    mainTerrain.reset();
    showChart(true);
    showRoleView(true);
    sortKey = 'rate';
    render();
  });
  byId('heat').addEventListener('click', event => {
    const button = event.target.closest('[data-tenure]');
    if (!button) return;
    selectedTenure = Number(button.dataset.tenure);
    const flag = button.dataset.flag;
    renderSignals();
    byId('heat').querySelector('[data-tenure="' + selectedTenure + '"][data-flag="' + flag + '"]')?.focus({ preventScroll: true });
  });
  byId('all-tenure').addEventListener('click', () => selectTenure(null));
  byId('view-3d').addEventListener('click', () => showChart(true));
  byId('view-2d').addEventListener('click', () => showChart(false));
  byId('by-rate').addEventListener('click', () => { sortKey = 'rate'; renderRoles(); });
  byId('by-count').addEventListener('click', () => { sortKey = 'count'; renderRoles(); });
  byId('roles-3d').addEventListener('click', () => showRoleView(true));
  byId('roles-table-view').addEventListener('click', () => showRoleView(false));
  byId('roles').addEventListener('click', event => {
    const button = event.target.closest('[data-role]');
    if (!button) return;
    const clicked = button.dataset.role;
    role.value = role.value === clicked ? '' : clicked;
    render();
    const activeView = byId('role-board').hidden ? byId('role-table') : byId('role-board');
    [...activeView.querySelectorAll('[data-role]')].find(item => item.dataset.role === clicked)?.focus({ preventScroll: true });
  });
  document.querySelectorAll('[data-reload]').forEach(button => button.addEventListener('click', reload));
  byId('source').href = source;
  byId('open-deck').addEventListener('click', () => {
    slide = 0;
    deckTenure = selectedTenure ?? 0;
    deckRoleSort = sortKey;
    renderDeck();
    deck.showModal();
  });
  deck.addEventListener('close', () => {
    deckTerrain?.destroy();
    deckTerrain = undefined;
  });
  byId('close-deck').addEventListener('click', () => deck.close());
  byId('prev-slide').addEventListener('click', () => { slide -= 1; renderDeck(); });
  byId('next-slide').addEventListener('click', () => { slide += 1; renderDeck(); });
  byId('deck-pages').addEventListener('click', event => {
    const button = event.target.closest('[data-slide]');
    if (!button) return;
    slide = Number(button.dataset.slide);
    renderDeck();
    byId('deck-pages').querySelector('[aria-current="step"]').focus();
  });
  byId('deck-body').addEventListener('click', event => {
    const button = event.target.closest('[data-deck-role-sort]');
    if (!button) return;
    deckRoleSort = button.dataset.deckRoleSort;
    renderDeckRoles();
  });
  deck.addEventListener('keydown', event => {
    const button = event.key === 'ArrowRight' ? byId('next-slide') :
      event.key === 'ArrowLeft' ? byId('prev-slide') : null;
    if (!button) return;
    event.preventDefault();
    if (!button.disabled) button.click();
  });
  function updateNavigation() {
    const active = [...document.querySelectorAll('.nav a')].find(link => link.hash === window.location.hash);
    if (!active) return;
    document.querySelector('.nav [aria-current]')?.removeAttribute('aria-current');
    active.setAttribute('aria-current', 'location');
  }
  window.addEventListener('hashchange', updateNavigation);
  updateNavigation();
  reload();
})();
