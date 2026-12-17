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
  const names = (dictionary, key) => dictionary[key] ?? key;
  const options = (list, dictionary, label) => '<option value="">' + label + '</option>' +
    list.map(key => '<option value="' + html(key) + '">' + html(names(dictionary, key)) + '</option>').join('');
  const distinct = (items, key) => [...new Set(items.map(item => item[key]))].sort();

  let rows = [];
  let invalid = 0;
  let sortKey = 'rate';
  let deckRoleSort = 'rate';
  let slide = 0;
  let mainTerrain;
  let deckTerrain;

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


  const labels = ['상위 · 비야근', '하위 · 비야근', '상위 · 야근', '하위 · 야근'];
  const tones = ['#50d4bd','#76aeff','#ffab50','#ff705a'];
  const inks = ['#167d70','#406fba','#bc5a0b','#c63f31'];
  function selectBar(state, index, flag) {
    state.tenure = index;
    if (flag != null && !state.pair.includes(flag)) state.pair[0] = flag;
  }
  const start = () => ({ tenure: 0, pair: [3,0], sim: [[0,2],[0,1]] });
  let main = start();
  let story;
  let medians = [];
  const tabs = ['현황','근속','급여','비교','직무','질문'];
  const gap = (a,b) => a.n && b.n ? a.rate - b.rate : null;
  const delta = d => d === null ? '—' : pp(d);
  const count = s => s.n ? ratio(s) + ' 이직' + sampleNote(s) : '해당 인원 없음';
  const scopeText = () => html(scopeName()) + ' · ' + num(selectedRows().length) + '명';
  const threshold = t => medians[t] == null ? '—' : num(medians[t]);
  const titleFor = t => '근속 ' + tenureGroups[t].label;
  const block = (group, t) => group.filter(r => r.tenureGroup === t);
  function cells(group,t) {
    const period = block(group,t);
    return labels.map((title,flag) => {
      const stat = summarize(period.filter(r => r.condition === flag));
      return { ...stat, index:t, label:tenureGroups[t].label, flag, title, smallSample:smallSample(stat) };
    });
  }
  const allCells = group => tenureGroups.flatMap((_,i) => cells(group,i));
  const opts = (list,value) => list.map((label,i)=>`<option value="${i}" ${i===value?'selected':''}>${label}</option>`).join('');
  function heroSummary(group) {
    const [highNo,lowNo,highYes,lowYes] = cells(group,0);
    const d=gap(highYes,lowNo);
    if (d===null) return '근속 0–2년의 급여 상위·야근과 하위·비야근 중 인원이 없는 조건이 있어요. 다른 근속 구간도 확인해 보세요.';
    return `근속 0–2년 이직 비율은 급여 상위·야근 <strong>${pct(highYes.rate)}</strong>, 하위·비야근 <b>${pct(lowNo.rate)}</b>입니다.${smallSample(highYes)||smallSample(lowNo)?' (소표본 포함)':''}`;
  }
  function kpiCards(group) {
    const early=block(group,0);
    const c=cells(group,0);
    const cards=[['전체 근속 · 이직 비율',summarize(group)],['근속 0–2년 · 이직 비율',summarize(early)],
      ['0–2년 · 급여 하위 + 야근',c[3]],['0–2년 · 급여 상위 + 비야근',c[0]]];
    return cards.map(([label,s])=>`<article class="kpi"><div class="kpi-label">${label}</div>
      <div class="kpi-value">${s.n?s.rate.toFixed(1)+'<small>%</small>':'—'}</div>
      <div class="kpi-note">${count(s)}</div></article>`).join('');
  }
  function heatmap(group, tenure) {
    return `<div class="heat-scroll"><table class="heat-table"><caption class="sr-only">급여 및 야근별 관측 이직 비율</caption>
    <thead><tr><th>근속</th>${labels.map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>
    ${tenureGroups.map(({label},i)=>`<tr><th>${label}</th>${cells(group,i).map(s=>{
      const shade=!s.n?'muted-cell':s.rate>=40?'hot':s.rate>=25?'warm':s.rate>=15?'medium':'cool';
      return `<td><button type="button" data-tenure="${i}" data-flag="${s.flag}" aria-label="${label} 급여 ${s.title} ${pct(s.rate)} ${count(s)}" aria-pressed="${i===tenure}" class="heat-cell ${shade} ${i===tenure?'selected':''}"><strong>${pct(s.rate)}</strong><small>${s.n?ratio(s)+sampleNote(s):'해당 없음'}</small></button></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div><p class="chart-foot">이직 인원 / 집단 인원 · 셀을 누르면 해당 근속 구간을 비교합니다.</p>`;
  }
  function compareMarkup(group,state) {
    const c=cells(group,state.tenure), [a,b]=state.pair.map(i=>c[i]),d=gap(a,b);
    return `<div class="comparison"><div class="panel-head"><h2>두 조건의 이직 격차</h2><span class="tag-tenure">${tenureGroups[state.tenure].label}</span></div>
    <div class="gap">${d===null?'—':signed(d)+'<small>%p</small>'}</div>
    <p class="gap-note">${d===null?'양쪽에 인원이 있을 때 격차를 계산합니다.':'조건 A − 조건 B · 관측 이직 비율 차이'}</p>
    <div class="bars">${[a,b].map((s,j)=>`<div class="bar-item">
       <div class="bar-label"><label><i style="background:${inks[s.flag]}">${'AB'[j]}</i><select data-pair="${j}" aria-label="비교 ${'AB'[j]} 급여와 야근">${opts(labels,s.flag)}</select></label><strong>${pct(s.rate)}</strong></div>
       <div class="bar-track"><i style="background:${inks[s.flag]};width:${s.rate??0}%"></i></div><small>${count(s)}</small></div>`).join('')}
       <div class="axis"><span>0%</span><span>50%</span><span>100%</span></div></div>
       <div class="pay-key"><b>${titleFor(state.tenure)} 월급여 중앙값　${threshold(state.tenure)}</b>
       <p>구간 내 중앙값 미만은 하위, 이상은 상위입니다.</p></div></div>`;
  }
  function terrainMarkup(id) {
    return `<div class="terrain-chart"><div class="terrain-tools">
      <div class="terrain-legend">${labels.map((l,i)=>`<span><i style="background:${tones[i]}"></i>${l}</span>`).join('')}</div>
      <div class="camera-controls"><button type="button" data-camera-home aria-pressed="true">전체 보기</button><button type="button" data-camera-focus aria-pressed="false">핵심 비교 보기</button></div></div>
      <p class="terrain-sample" hidden>* 소표본 (20명 미만) · 인원수와 함께 해석하세요.</p>
      <div class="terrain-stage"><canvas tabindex="0" role="img" aria-label="근속 4구간과 급여·야근 4조건의 이직 비율" aria-describedby="${id}-help"></canvas>
      <div class="terrain-tooltip" aria-hidden="true" hidden><strong></strong><span></span></div></div>
      <div class="terrain-bottom"><div class="terrain-ranges" role="group" aria-label="비교할 회사 근속 구간">
      ${tenureGroups.map((item,index)=>`<button type="button" data-range="${index}">${item.label}</button>`).join('')}</div>
      <p id="${id}-help" class="terrain-help">드래그로 회전 · 막대를 눌러 비교</p></div></div>`;
  }
  function updateTerrain(host, terrain, group, state) {
    const bars=allCells(group);
    host.querySelector('.terrain-sample').hidden=!bars.some(b=>b.smallSample);
    const ceiling=Math.max(60,Math.ceil(Math.max(...bars.map(s=>s.rate??0))/20)*20);
    terrain.update(bars,state.tenure,ceiling,state.pair);
    host.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed', String(+b.dataset.range===state.tenure)));
  }
  function renderSignals() {
    const group=selectedRows(), host=byId('terrain');
    if(!mainTerrain){
      host.innerHTML=terrainMarkup('main-terrain');
      mainTerrain=window.RetentionTerrain.mount(host, (i,flag)=>{selectBar(main,i,flag);renderSignals();});
    }
    updateTerrain(host,mainTerrain,group,main);
    byId('heat').innerHTML=heatmap(group,main.tenure);
    byId('comparison').innerHTML=compareMarkup(group,main);
    byId('slope').innerHTML=slopeMarkup(group,main);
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

  function deckHeading(label, title, description) {
    return '<div class="overline">' + label + '</div><h2 id="deck-title">' + title + '</h2><p class="deck-intro">' + description + '</p>';
  }


  function slopeMarkup(group,state){
    const c=cells(group,state.tenure);
    const series=[{name:'급여 하위',a:c[1],b:c[3],color:'#d04a21'},{name:'급여 상위',a:c[0],b:c[2],color:'#107b70'}];
    const ys=series.map(s=>[s.a,s.b].map(v=>v.n?210-v.rate*1.9:null));
    const points=series.map((s,j)=>{
      const [y1,y2]=ys[j];
      const path=(y1===null||y2===null)?'':`<line x1="76" x2="404" y1="${y1}" y2="${y2}" stroke="${s.color}" stroke-width="3.5" ${j?'stroke-dasharray="8 6"':''}/>`;
      return path+[s.a,s.b].map((v,k)=>{
        if(!v.n)return '';
        const x=k?404:76, y=ys[j][k];
        const close=ys[1-j][k]!==null&&Math.abs(y-ys[1-j][k])<22;
        const shift=close ? (j?-11:11):0;
        return `<circle cx="${x}" cy="${y}" r="${j?4:6}" fill="${s.color}" stroke="white" stroke-width="1.5"><title>${s.name} ${k?'야근':'비야근'} · ${count(v)}</title></circle>
          <text x="${k?415:65}" y="${y+shift+5}" text-anchor="${k?'start':'end'}" fill="${s.color}">${pct(v.rate)}${v.smallSample?'*':''}</text>`;
      }).join('');
    }).join('');
    return `<header class="panel-head"><div><h2>급여에 따라 야근군과 비야근군의 격차는 얼마나 다를까?</h2>
      <p>${titleFor(state.tenure)} · ${scopeText()} · 각 선의 양 끝은 서로 다른 직원 집단입니다.</p></div>
      <div class="toggle range-choice" aria-label="급여별 격차의 근속 구간">${tenureGroups.map((v,i)=>`<button data-slope="${i}" aria-pressed="${i===state.tenure}">${v.label}</button>`).join('')}</div></header>
      <div class="slope-content"><svg class="slopes" viewBox="0 0 480 252" aria-label="급여 수준별 비야근군과 야근군의 이직 비율 비교" role="img">
      ${[0,25,50,75,100].map(p=>`<line x1="76" x2="404" y1="${210-p*1.9}" y2="${210-p*1.9}" stroke="#d8dfdb" stroke-width="1"/>
      <text x="240" y="${206-p*1.9}" class="scale" text-anchor="middle">${p}%</text>`).join('')}
      ${points}<text x="76" y="244" text-anchor="middle">비야근</text><text x="404" y="244" text-anchor="middle">야근</text></svg>
      <div class="slope-info">${series.map(s=>`<article style="--accent:${s.color}"><header><b>${s.name}</b><strong>${delta(gap(s.b,s.a))}</strong></header>
      <p>비야근 ${pct(s.a.rate)} (${count(s.a)})</p><p>야근 ${pct(s.b.rate)} (${count(s.b)})</p></article>`).join('')}
      <p>야근군 − 비야근군 · 직급과 직무 구성이 다를 수 있어 급여의 효과로 단정할 수 없습니다.${c.some(s=>s.smallSample)?' * 소표본은 20명 미만입니다.':''}</p></div></div>`;
  }
  function simMarkup(group,state){
    const values=state.sim.map(([t,id])=>cells(group,t)[id]);
    const d=gap(...values);
    const same=state.sim[0].join()===state.sim[1].join();
    const explanation=d===null?'양쪽 모두 인원이 있는 조건을 선택해 보세요.':same?'같은 집단입니다. 조건 하나를 바꿔 비교해 보세요.':
      !d?'두 집단의 관측 이직 비율이 같습니다.':`조건 ${d>0?'A':'B'}의 관측 이직 비율이 ${Math.abs(d).toFixed(1)}%p 높습니다.`;
    return `<header class="panel-head"><div><h2>나의 근무 조건 비교</h2><p>${scopeText()} · 두 조건을 선택하면 시트에서 해당하는 직원 집단을 찾아 비교합니다.</p></div>
      <button type="button" class="button compact" data-default>기본 조건 복원</button></header>
      <div class="sim-grid">${values.map((s,i)=>{
        const name='조건 '+'AB'[i];
        const select=(label,key,list,v)=>`<label>${label}<select data-side="${i}" data-field="${key}" aria-label="${name} ${label}">${opts(list,v)}</select></label>`;
        return `<article style="--accent:${inks[s.flag]}"><header><h3>${name}</h3><strong>${pct(s.rate)}</strong></header>
        <div class="controls">${select('회사 근속','t',tenureGroups.map(x=>x.label),s.index)}
        ${select('월급여','p',['상위','하위'],s.flag%2)}${select('야근 여부','o',['비야근','야근'],s.flag>>1)}</div>
        <div class="meter"><i style="width:${s.rate??0}%"></i></div>
        <p>${count(s)} · 구간 중앙값 ${threshold(s.index)}</p></article>`;
      }).join('')}</div>
      <div class="sim-result" aria-live="polite"><strong>${explanation}</strong>
      <p>${values.some(s=>s.smallSample)?'소표본이 포함되어 있습니다. ':''}월급여 상·하위는 근속 구간별 중앙값 기준입니다. 개인의 이직 확률을 예측하지 않습니다.</p></div>`;
  }
  function render() {
    const group=selectedRows();
    byId('scope').textContent=scopeName()+' · '+num(group.length)+'명';
    byId('hero-summary').innerHTML=heroSummary(group);
    byId('kpis').innerHTML=kpiCards(group);
    byId('thresholds').textContent=tenureGroups.map((v,i)=>v.label+' '+threshold(i)).join('　·　')+' (원본 시트 단위)';
    renderSignals();
    byId('simulate').innerHTML=simMarkup(group,main);
    renderRoles();
  }
  function renderDeckSignals() {
    const host=byId('deck-terrain'),g=selectedRows();
    updateTerrain(host,deckTerrain,g,story);
    byId('deck-compare').innerHTML=compareMarkup(g,story);
  }
  function renderDeck() {
    deckTerrain?.destroy();
    deckTerrain=undefined;
    const group=selectedRows(), c=cells(group,0);
    const heading=(title,desc)=>deckHeading(tabs[slide]+' · '+scopeText(),title,desc);
    const pages=[
      ()=>heading('높은 급여는 야근을 보상할 수 있을까?',heroSummary(group))+
        '<div class="kpis">'+kpiCards(group)+'</div>'+
        `<div class="deck-opening"><div><strong>근속 0–2년</strong><p>월급여 중앙값 ${threshold(0)} 기준</p></div>
        ${[1,2].map(j=>`<div><span>급여 ${c[j].title}</span><strong>${pct(c[j].rate)}</strong><small>${count(c[j])}</small></div>`).join('')}</div>`,
      ()=>heading('근속 구간별로 네 조건을 비교하면?','급여는 같은 근속 구간 내 월급여 중앙값 기준입니다. A와 B를 바꿔 비교해 보세요.')+
        '<div class="signals-grid deck-grid"><div class="panel terrain-panel" id="deck-terrain">'+terrainMarkup('presentation-terrain')+
        '</div><div class="panel compare-panel" id="deck-compare" aria-live="polite"></div></div>',
      ()=>heading('야근 여부에 따른 격차를 살펴봅니다','각 급여 집단에서 비야근과 야근을 비교합니다.')+'<div class="panel pay-panel" id="deck-slope">'+slopeMarkup(group,story)+'</div>',
      ()=>heading('어떤 근무 조건을 선택하시겠어요?','급여와 야근 조건을 바꿔 두 집단의 이직 비율을 살펴보세요.')+'<div class="panel pay-panel" id="deck-sim">'+simMarkup(group,story)+'</div>',
      ()=>deckHeading('관심 직무 · '+html(department.value?names(deptNames,department.value):'전체 부서'),'어느 직무에 이직이 집중될까?','같은 부서 범위에서 이직 비율과 인원으로 순위를 비교합니다.')+
        '<div class="panel roles-panel deck-role"><div class="toggle deck-role-toggle" role="group" aria-label="직무별 정렬 기준"><button type="button" data-deck-role-sort="rate">이직 비율</button><button type="button" data-deck-role-sort="count">이직 인원</button></div><div id="deck-role-board"></div></div>',
      ()=>heading('면접에서 꼭 물어볼 세 가지','급여와 함께 실제 업무 시간, 추가 보상, 초기 적응 지원을 확인하세요.')+
        '<div class="actions-grid">'+byId('actions').querySelector('.actions-grid').innerHTML+'</div>'+
        '<p class="deck-caveat">IBM 가상 직원 자료입니다. 근속 초기에는 경력 입사자도 포함됩니다. 국내 직무별 이직률이나 급여의 인과효과로 해석할 수 없습니다.</p>'
    ];
    byId('deck-body').innerHTML=pages[slide]();
    byId('deck-body').scrollTop=0;
    if(slide===1){
      deckTerrain=window.RetentionTerrain.mount(byId('deck-terrain'),(i,flag)=>{selectBar(story,i,flag);renderDeckSignals();});
      renderDeckSignals();
    }
    if(slide===4)renderDeckRoles();
    byId('deck-pages').innerHTML=tabs.map((label,i)=>`<button type="button" data-slide="${i}" class="page-dot" ${i===slide?'aria-current="step"':''}>${label}</button>`).join('');
    byId('prev-slide').disabled=slide===0;
    byId('next-slide').disabled=slide===pages.length-1;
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
      ({ rows, invalid, medians } = result);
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
    main = start();
    mainTerrain.reset();
    showChart(true);
    showRoleView(true);
    sortKey = 'rate';
    render();
  });
  byId('heat').addEventListener('click', event => {
    const button = event.target.closest('[data-tenure]');
    if (!button) return;
    main.tenure = Number(button.dataset.tenure);
    const flag = button.dataset.flag;
    renderSignals();
    byId('heat').querySelector('[data-tenure="' + main.tenure + '"][data-flag="' + flag + '"]')?.focus({ preventScroll: true });
  });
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
    story = structuredClone(main);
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
    if(event.target.tagName==='SELECT')return;
    const button = event.key === 'ArrowRight' ? byId('next-slide') :
      event.key === 'ArrowLeft' ? byId('prev-slide') : null;
    if (!button) return;
    event.preventDefault();
    if (!button.disabled) button.click();
  });

  // Scope presentation interactions separately from the main dashboard.
  function refreshSim(inDeck, selector) {
    const panel=byId(inDeck?'deck-sim':'simulate');
    panel.innerHTML=simMarkup(selectedRows(),inDeck?story:main);
    panel.querySelector(selector)?.focus({preventScroll:true});
  }
  document.addEventListener('change',e=>{
    const el=e.target, inDeck=deck.contains(el), state=inDeck?story:main;
    if(el.matches('[data-pair]')){
      const j=+el.dataset.pair,v=+el.value;
      if(v===state.pair[1-j])state.pair[1-j]=state.pair[j];
      state.pair[j]=v;
      if(inDeck)renderDeckSignals();else renderSignals();
      byId(inDeck?'deck-compare':'comparison').querySelector('[data-pair="'+j+'"]').focus({preventScroll:true});
    }
    if(el.matches('[data-side]')){
      const {side,field}=el.dataset;
      const row=state.sim[side],v=+el.value;
      if(field==='t')row[0]=v;
      if(field==='p')row[1]=(row[1]&2)+v;
      if(field==='o')row[1]=2*v+(row[1]%2);
      refreshSim(inDeck,'[data-side="'+side+'"][data-field="'+field+'"]');
    }
  });
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-slope],[data-default]');
    if(!el)return;
    const inDeck=deck.contains(el), state=inDeck?story:main;
    if(el.matches('[data-default]')){
      state.sim=start().sim;
      refreshSim(inDeck,'[data-default]');
    } else {
      state.tenure=+el.dataset.slope;
      const target=byId(inDeck?'deck-slope':'slope');
      if(inDeck)target.innerHTML=slopeMarkup(selectedRows(),state);else renderSignals();
      target.querySelector('[data-slope="'+state.tenure+'"]').focus({preventScroll:true});
    }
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
