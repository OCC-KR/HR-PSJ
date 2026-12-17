(() => {
  const colors = [
    { face:'#5bdeca', base:'#188a83', side:'#196678', cap:'#93f8e7', text:'#a3fff1' },
    { face:'#76aeff', base:'#3465bd', side:'#2d5491', cap:'#b6d8ff', text:'#b6d8ff' },
    { face:'#ffab50', base:'#e8671c', side:'#aa541e', cap:'#ffd392', text:'#ffdaa1' },
    { face:'#ff6c59', base:'#cb373d', side:'#9d333a', cap:'#ffa795', text:'#ffafa4' }
  ];
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const initial = { yaw: .46, pitch: .42, focus: 0 };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  function mount(host, onSelect) {
    const canvas = host.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const tooltip = host.querySelector('.terrain-tooltip');
    const home = host.querySelector('[data-camera-home]');
    const focusButton = host.querySelector('[data-camera-focus]');
    const controller = new AbortController();
    const listen = (node, type, handler) => node.addEventListener(type, handler, { signal: controller.signal });
    let selected = 0;
    let data = [];
    let ceiling = 80;
    let pairIds = [3, 0];
    let width = 0;
    let height = 0;
    let targets = [];
    let camera = { ...initial };
    let animation;
    let previousPair;
    let drag;
    let hover;
    let frame;
    let focused = false;

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function moveTo(detail) {
      if (!detail) previousPair = null;
      focused = detail;
      focusButton.setAttribute('aria-pressed', String(detail));
      home.setAttribute('aria-pressed', String(!detail));
      host.querySelector('.terrain-help').textContent = detail
        ? '다른 근속 구간을 선택해 비교하세요' : '드래그로 회전 · 막대를 눌러 비교';
      const to = detail ? { yaw: Math.PI / 2, pitch: 0, focus: 1 } : initial;
      animation = { from: { ...camera }, to, start: performance.now() };
      hideTooltip();
      schedule();
    }

    function choose(index, flag) {
      previousPair = focused && camera.focus === 1 && index !== selected
        ? data.filter(item => item.index === selected) : null;
      onSelect(index, flag);
      moveTo(true);
    }

    function line(a, b, color, thickness = 1) {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.stroke();
    }

    function polygon(points, fill, stroke) {
      const path = new Path2D();
      points.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
      path.closePath();
      ctx.fillStyle = fill;
      ctx.fill(path);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke(path);
      }
      return path;
    }

    function text(value, x, y, color, size, weight = 600, align = 'center') {
      ctx.font = weight + ' ' + size + 'px "Space Grotesk", Pretendard, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    }

    function draw(time) {
      frame = 0;
      if (!width || !height || !data.length) return;
      if (animation) {
        const { from, to, start } = animation;
        const progress = reduced.matches ? 1 : clamp((time - start) / (previousPair ? 440 : 720), 0, 1);
        const eased = progress * progress * (3 - 2 * progress);
        for (const key of Object.keys(to)) camera[key] = mix(from[key], to[key], eased);
        if (progress < 1) schedule();
        else {
          animation = null;
          previousPair = null;
        }
      }
      ctx.clearRect(0, 0, width, height);
      targets = [];
      const { yaw, pitch, focus } = camera;
      const small = width < 500;
      const pad = small ? 38 : 52;
      const bottom = height - (small ? 32 : 42);
      const top = small ? 32 : 37;
      const mid = (width + pad - 20) / 2;
      const plotWidth = width - pad - 20;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const spread = 4 * cos + 1.52 * sin;
      const xScale = plotWidth / mix(spread, 2.08, focus);
      const depth = 4 * sin + 1.52 * cos;
      const tilt = Math.min((bottom - top) * .49 / depth, xScale * Math.sin(pitch));
      const baseline = bottom - tilt * depth / 2;
      const rise = (bottom - top - tilt * depth) / ceiling;
      const center = selected === null ? 0 : (selected - 1.5) * focus;

      // Orthographic projection keeps parallel edges and a shared scale for both series.
      function project(x, z, rate = 0) {
        return [mid + ((x - center) * cos - z * sin) * xScale,
          baseline + ((x - center) * sin + z * cos) * tilt - rate * rise];
      }
      const plane = (x, z, dx, dz, value = 0) => [
        project(x - dx, z - dz, value), project(x + dx, z - dz, value),
        project(x + dx, z + dz, value), project(x - dx, z + dz, value)
      ];
      const fade = clamp(1 - focus * 2.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = fade;
      const floor = plane(0, 0, 2, .76);
      const wash = ctx.createLinearGradient(0, top, 0, bottom);
      wash.addColorStop(0, '#344448');
      wash.addColorStop(1, '#1f2c31');
      polygon(floor, wash, '#597278');
      if (selected !== null) polygon(plane(selected - 1.5, 0, .493, .76), '#80d7cc21', '#add8d2aa');
      for (let x = -2; x <= 2; x += .25) {
        line(project(x, -.76), project(x, .76), Number.isInteger(x) ? '#8aaba88c' : '#abc4c324');
      }
      for (let j = -3; j <= 3; j++) line(project(-2, j * .19), project(2, j * .19), '#8daaaa30');
      const step = ceiling === 60 ? 15 : ceiling / 4;
      for (let i = 0; i <= 4; i++) {
        const value = step * i;
        const corner = project(-2, -.76, value);
        const edge = project(-2, .76, value);
        line(corner, project(2, -.76, value), '#86999d55');
        line(corner, edge, '#86999d55');
        text(value + '%', edge[0] - 7, edge[1], '#b7c5c4', small ? 10 : 13, 500, 'right');
      }
      line(project(-2, -.76), project(-2, -.76, ceiling), '#8fa5a466');
      for (const group of data.filter(item => item.flag === 0)) {
        const [x, y] = project(group.index - 1.5, .76);
        text(group.label, x, y + 21, group.index === selected ? '#ffffff' : '#cedcd9', small ? 11 : 15);
      }
      ctx.restore();

      if (focus > .6) {
        ctx.save();
        ctx.globalAlpha = (focus - .6) / .4;
        for (let i = 0; i <= 4; i++) {
          const y = baseline - i * step * rise;
          line([pad, y], [width - 20, y], '#445456aa');
          text(i * step + '%', pad - 7, y, '#b6c8c6', small ? 10 : 13, 500, 'right');
        }
        ctx.restore();
      }
      const bars = data.map(item => {
        let rate = item.rate;
        if (previousPair && animation && item.index === selected && rate !== null) {
          const old = previousPair.find(stat => stat.flag === item.flag);
          if (old?.rate != null) rate = mix(old.rate, rate, clamp((time - animation.start) / 440, 0, 1));
        }
        const offset = item.flag - 1.5;
        const x = item.index - 1.5 + offset * .114 * (1 - focus);
        const z = mix(-offset * .25, item.flag === pairIds[0] ? .47 : -.47, focus);
        const size = mix(.084, .19, focus);
        const base = plane(x, z, size, size);
        const cap = plane(x, z, size, size, rate || 0);
        return { ...item, base, cap, x, z, distance: x * sin + z * cos };
      }).sort((a, b) => a.distance - b.distance);

      const labels = [];
      for (const bar of bars) {
        const { base, cap, rate, flag, index, x, z } = bar;
        const active = selected === index && pairIds.includes(flag);
        const hovered = hover?.flag === flag && hover.index === index;
        const color = colors[flag];
        if (!active && !fade) continue;
        ctx.save();
        ctx.globalAlpha = active ? 1 : fade;
        const face = (points, fill, stroke) => {
          const path = polygon(points, fill, stroke);
          if (!animation && bar.n) targets.push({ path, bar });
        };
        if (rate > 0) {
          if (focus < .9) {
            ctx.save();
            ctx.shadowColor = '#080e0fee';
            ctx.shadowBlur = 12;
            ctx.shadowOffsetY = 4;
            polygon(base, '#10171b');
            ctx.restore();
          }
          const edge = hovered ? '#ffffff' : '#ffffff38';
          const gradient = ctx.createLinearGradient(0, cap[2][1], 0, base[2][1]);
          gradient.addColorStop(0, color.face);
          gradient.addColorStop(1, color.base);
          face([base[3], base[2], cap[2], cap[3]], focus > .8 ? color.side : gradient, edge);
          face([base[1], base[2], cap[2], cap[1]], focus > .8 ? gradient : color.side, edge);
        }
        if (focus < 1) face(cap, rate === null ? '#43506d' : color.cap, '#ffffff66');
        const [px, py] = project(x, z, rate || 0);
        labels.push({ x: px, y: Math.min(py, cap[0][1]) - (small ? 10 : 14), bar, opacity: ctx.globalAlpha });
        ctx.restore();
      }

      if (focus > .85 && selected !== null) {
        ctx.save();
        ctx.globalAlpha = (focus - .85) / .15;
        const pair = pairIds.map(id => data.find(item => item.index === selected && item.flag === id));
        const [no, yes] = pair;
        const valueY = stat => baseline - rise * stat.rate;
        if (!previousPair && pair.every(item => item.rate !== null)) {
          const near = valueY(no);
          const far = valueY(yes);
          const middle = (near + far) / 2;
          const diff = no.rate - yes.rate;
          const gap = (diff > 0 ? '+' : diff < 0 ? '−' : '') + Math.abs(diff).toFixed(1) + '%p';
          const barEdge = xScale * .225;
          ctx.setLineDash([4, 4]);
          line([mid - barEdge, near], [mid, near], '#dfebe8');
          line([mid + barEdge, far], [mid, far], '#dfebe8');
          ctx.setLineDash([]);
          line([mid, near], [mid, far], '#dfebe8', 1.5);
          const boxWidth = small ? 64 : 106;
          const boxY = Math.min(middle, baseline - 16);
          ctx.beginPath();
          ctx.roundRect(mid - boxWidth / 2, boxY - 14, boxWidth, 28, 8);
          ctx.fillStyle = '#fbfcf7';
          ctx.fill();
          text(gap, mid, boxY, '#152121', small ? 11 : 17, 800);
        }
        for (const item of pair) {
          const px = mid + (item.flag === pairIds[0] ? -1 : 1) * .47 * xScale;
          text((item.flag === pairIds[0] ? 'A  ' : 'B  ') + item.title, px, baseline + 18, colors[item.flag].text, small ? 11 : 15);
        }
        ctx.restore();
      }

      const used = [];
      for (const { x, y, bar, opacity } of labels.reverse().sort((a, b) => Number(a.bar.rate === null) - Number(b.bar.rate === null))) {
        if (focus < .5 && (small || width < 690) && bar.index !== selected && !(hover && hover.index === bar.index && hover.flag === bar.flag)) continue;
        const size = mix(small ? 11 : width < 840 ? 13 : 15, small ? 15 : 24, focus);
        const caption = bar.rate === null ? (focus > .9 ? '해당 없음' : '—') :
          bar.rate.toFixed(1) + '%' + (bar.smallSample ? '*' : '');
        let labelY = Math.max(size*.65, y - focus * 5);
        const overlaps = () => used.some(point => Math.abs(point.x - x) < size * 3.6 && Math.abs(point.y - labelY) < size + 2);
        if (bar.rate === null && overlaps()) continue;
        while (overlaps() && labelY > size * 1.6) labelY -= size + 3;
        if (overlaps()) labelY = y + size + 3;
        used.push({ x, y: labelY });
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.shadowColor = '#0b1616';
        ctx.shadowBlur = 6;
        text(caption, x, labelY, bar.rate === null ? '#b1bfd8' : colors[bar.flag].text, size, 750);
        ctx.restore();
      }
    }

    function resize() {
      const box = canvas.getBoundingClientRect();
      width = box.width;
      height = box.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      schedule();
    }

    function hit(event) {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const target = targets.findLast(t => ctx.isPointInPath(t.path, x * canvas.width / width, y * canvas.height / height));
      return { x, y, bar: target?.bar };
    }

    function hideTooltip() {
      hover = null;
      tooltip.hidden = true;
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.fonts.ready.then(() => {
      if (!controller.signal.aborted) schedule();
    });
    listen(home, 'click', () => moveTo(false));
    listen(focusButton, 'click', () => choose(selected ?? 0));
    listen(host, 'click', event => {
      const button = event.target.closest('[data-range]');
      if (button) choose(Number(button.dataset.range));
    });
    listen(canvas, 'pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || animation) return;
      drag = { x: event.clientX, y: event.clientY, ...camera, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    listen(canvas, 'pointermove', event => {
      if (!event.isPrimary || animation) return;
      if (drag) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (focused || (!drag.moved && Math.hypot(dx, dy) < 5)) return;
        drag.moved = true;
        camera.yaw = clamp(drag.yaw + dx / 260, .10, .88);
        camera.pitch = clamp(drag.pitch - dy / 300, .13, .66);
        hideTooltip();
        schedule();
        return;
      }
      const { x, y, bar } = hit(event);
      if (!bar) hideTooltip();
      else {
        hover = bar;
        tooltip.hidden = false;
        tooltip.querySelector('strong').textContent = bar.label + ' · ' + bar.title;
        tooltip.querySelector('span').textContent = (bar.rate === null ? '해당 없음' : bar.rate.toFixed(1) + '%') +
          ' · ' + bar.n + '명 중 ' + bar.left + '명 이직' + (bar.smallSample ? ' · 소표본' : '');
        tooltip.style.left = clamp(x + 12, 0, width - tooltip.offsetWidth) + 'px';
        tooltip.style.top = Math.max(0, y - tooltip.offsetHeight - 12) + 'px';
      }
      schedule();
    });
    listen(canvas, 'pointerup', event => {
      if (!drag || !event.isPrimary) return;
      const { bar } = hit(event);
      if (!drag.moved && bar && !focused) choose(bar.index, bar.flag);
      drag = null;
    });
    listen(canvas, 'pointercancel', () => { drag = null; });
    listen(canvas, 'pointerleave', () => { hideTooltip(); schedule(); });
    listen(canvas, 'keydown', event => {
      const delta = { ArrowLeft: [-.08, 0], ArrowRight: [.08, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[event.key];
      if (!delta) return;
      event.stopPropagation();
      event.preventDefault();
      if (animation) return;
      if (focused) choose(clamp(selected + Math.sign(delta[0] || delta[1]), 0, 3));
      else {
        camera.yaw = clamp(camera.yaw + delta[0], .10, .88);
        camera.pitch = clamp(camera.pitch + delta[1], .13, .66);
        schedule();
      }
    });

    return {
      update(items, index, max, selection) {
        pairIds = [...selection];
        data = items;
        selected = index;
        ceiling = max;
        hideTooltip();
        if (selected === null && focused) moveTo(false);
        schedule();
      },
      reset() { moveTo(false); },
      destroy() {
        observer.disconnect();
        controller.abort();
        cancelAnimationFrame(frame);
      }
    };
  }
  window.RetentionTerrain = { mount };
})();
