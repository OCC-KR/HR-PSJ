(() => {
  const sheet = 'https://docs.google.com/spreadsheets/d/1ezVX8CuAOnp07PdeSxoLL6-GeNhf0EbjrXgXw3nn7bY';
  const columns = [
    ['C', '이직'], ['E', '부서'], ['K', '직무'], ['M', '월급여'], ['O', '야근여부'], ['U', '근속년수(회사)']
  ];
  const tenureGroups = [
    { label: '0–2년', max: 2 }, { label: '3–5년', max: 5 },
    { label: '6–10년', max: 10 }, { label: '11년 이상', max: Infinity }
  ];
  let requestId = 0;

  function decode(payload) {
    if (payload?.status !== 'ok' || !payload.table) {
      throw new Error('시트의 공유 권한이나 탭을 확인해 주세요.');
    }
    const table = payload.table;
    if (columns.some(([id, label], index) =>
      table.cols?.[index]?.id !== id || table.cols[index].label.trim() !== label)) {
      throw new Error('시트 열 이름이나 순서가 바뀌었습니다.');
    }
    const rows = [];
    let invalid = 0;
    for (const row of table.rows) {
      const values = columns.map((_, index) => row.c?.[index]?.v ?? null);
      if (values.every(value => value === null || value === '')) continue;
      const [attrition, department, role, pay, overtime, tenure] = values;
      if (![0, 1, '0', '1'].includes(attrition) ||
          typeof department !== 'string' || !department.trim() ||
          typeof role !== 'string' || !role.trim() ||
          !Number.isFinite(pay) || pay < 0 ||
          !['Yes', 'No'].includes(overtime) ||
          typeof tenure !== 'number' || !Number.isInteger(tenure) || tenure < 0) {
        invalid += 1;
        continue;
      }
      rows.push({
        left: Number(attrition), department: department.trim(), role: role.trim(),
        pay, overtime, tenureGroup: tenureGroups.findIndex(group => tenure <= group.max)
      });
    }
    if (!rows.length) throw new Error('시트에 분석할 수 있는 행이 없습니다.');
    // Assign pay bands before filtering so a department change cannot move the threshold.
    const medians = tenureGroups.map((_, i) => {
      const values = rows.filter(r => r.tenureGroup === i).map(r => r.pay).sort((a,b) => a-b);
      const middle = Math.floor(values.length / 2);
      if (!values.length) return null;
      return values.length % 2 ? values[middle] : (values[middle-1] + values[middle]) / 2;
    });
    for (const r of rows) {
      r.high = r.pay >= medians[r.tenureGroup];
      r.condition = (r.high ? 0 : 1) + (r.overtime === 'Yes' ? 2 : 0);
    }
    return { rows, invalid, medians };
  }

  function load() {
    const callback = 'retentionSheetResponse' + ++requestId;
    const query = new URLSearchParams({
      gid: '0', headers: '1', tq: 'select ' + columns.map(([id]) => id).join(','),
      tqx: 'out:json;responseHandler:' + callback, t: String(Date.now())
    });
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => finish(new Error('시트 응답 시간이 초과되었습니다.')), 15000);
      function finish(error, data) {
        clearTimeout(timer);
        delete window[callback];
        script.remove();
        if (error) reject(error);
        else resolve(data);
      }
      window[callback] = payload => {
        try { finish(null, decode(payload)); }
        catch (error) { finish(error); }
      };
      script.onerror = () => finish(new Error('Google Sheets에 연결할 수 없습니다.'));
      script.src = sheet + '/gviz/tq?' + query;
      document.head.append(script);
    });
  }

  function summarize(rows) {
    const n = rows.length;
    const left = rows.reduce((count, row) => count + row.left, 0);
    return { n, left, rate: n ? 100 * left / n : null };
  }

  window.RetentionData = { load, summarize, tenureGroups, source: sheet + '/edit?gid=0#gid=0' };
})();
