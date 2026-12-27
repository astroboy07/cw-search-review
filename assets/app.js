(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const THRESHOLD_TWOF = 143;
  const NOISE_MAX_TWOF = 136;

  function fmtInt(n) {
    return Number(n).toLocaleString('en-US');
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  async function fetchJSON(path) {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${path}`);
    return res.json();
  }

  function parseCSV(text) {
    const rows = [];
    let field = '';
    let row = [];
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.length > 1 || row[0] !== '') rows.push(row);
    }
    if (rows.length === 0) return [];
    const headers = rows[0];
    return rows.slice(1).map((cols) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      return obj;
    });
  }

  async function fetchCSV(path) {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${path}`);
    return parseCSV(await res.text());
  }

  function showLoadError(container, err) {
    if (!container) return;
    const msg =
      window.location.protocol === 'file:'
        ? 'This browser blocks reading CSV and JSON files over file://. Serve the folder over HTTP (for example http://127.0.0.1:8765/).'
        : `Could not load site data: ${err.message}`;
    const banner = document.createElement('div');
    banner.className = 'error-banner';
    banner.textContent = msg;
    container.prepend(banner);
  }

  function applyHeaderStatus(status) {
    const text = `Update ${status.update} · ${status.date}`;
    document.querySelectorAll('[data-update-badge]').forEach((node) => {
      node.textContent = text;
    });
  }

  function positionTooltip(tooltip, stage, clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    let x = clientX - rect.left + 14;
    let y = clientY - rect.top - 10;
    tooltip.classList.add('is-visible');
    const tw = tooltip.offsetWidth;
    const th = tooltip.offsetHeight;
    if (x + tw > rect.width - 8) x = clientX - rect.left - tw - 14;
    if (x < 8) x = 8;
    if (y + th > rect.height - 8) y = rect.height - th - 8;
    if (y < 8) y = 8;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  /* =========================================================================
   * Page 1: Overview (index.html)
   * ======================================================================= */
  async function initHome(status) {
    const totals = await fetchJSON('data/pilot_totals.json');

    const headlineEl = document.getElementById('home-headline');
    const resultEl = document.getElementById('home-result');
    if (headlineEl) headlineEl.textContent = status.headline;
    if (resultEl) resultEl.textContent = status.result;

    const setStat = (id, value, label) => {
      const v = document.getElementById(`${id}-value`);
      const l = document.getElementById(`${id}-label`);
      if (v) v.textContent = value;
      if (l) l.textContent = label;
    };

    setStat(
      'stat-freq',
      `${totals.freq_from_hz.toFixed(0)}–${totals.freq_to_hz.toFixed(1)} Hz`,
      `${fmtInt(totals.bands)} frequency bands, no gaps`
    );
    setStat(
      'stat-patches',
      fmtInt(totals.sky_patches),
      `sky patches searched (${fmtInt(totals.failed_patches)} failed)`
    );
    setStat(
      'stat-quiet',
      `${fmtInt(totals.bands_quiet)} / ${fmtInt(totals.bands)}`,
      `bands below 2F = ${THRESHOLD_TWOF}`
    );
    setStat(
      'stat-gpu',
      `${fmtInt(totals.gpu_hours)} GPU-h`,
      `${totals.wall_clock_hours} h wall-clock (${totals.start} to ${totals.end})`
    );
  }

  /* =========================================================================
   * Page 2: Status (status.html)
   * ======================================================================= */
  async function initStatus(status) {
    const totals = await fetchJSON('data/pilot_totals.json');

    const setText = (id, text) => {
      const node = document.getElementById(id);
      if (node) node.textContent = text;
    };

    setText('status-kicker', `Update ${status.update} · ${status.date}`);
    setText('status-headline', status.headline);
    setText('status-result', status.result);

    const list = document.getElementById('stages-list');
    if (list) {
      const labels = { done: 'Done', next: 'Next', later: 'Later' };
      list.innerHTML = status.stages
        .map((st) => {
          const cls =
            st.state === 'done'
              ? 'state-done'
              : st.state === 'next'
                ? 'state-next'
                : 'state-later';
          const label = labels[st.state] || st.state;
          return `
            <li class="timeline-item">
              <span class="stage-state ${cls}">
                <span class="stage-dot" aria-hidden="true"></span>${escapeHtml(label)}
              </span>
              <div>
                <div class="stage-name">${escapeHtml(st.name)}</div>
                <div class="stage-text">${escapeHtml(st.text)}</div>
              </div>
            </li>`;
        })
        .join('');
    }

    const tbody = document.getElementById('totals-table-body');
    if (tbody) {
      const someOnly =
        totals.patches_buffer_full_in_some_run - totals.patches_buffer_full_in_all_runs;
      const rows = [
        ['Run dates', `${totals.start} to ${totals.end}`],
        ['Frequency range', `${totals.freq_from_hz.toFixed(1)} to ${totals.freq_to_hz.toFixed(4)} Hz (${fmtInt(totals.bands)} bands)`],
        ['Sky patches searched', `${fmtInt(totals.sky_patches)} (${fmtInt(totals.failed_patches)} failed)`],
        ['Pruning runs', `${fmtInt(totals.runs)} (16 per sky patch)`],
        ['Candidates kept', fmtInt(totals.candidates_kept)],
        ['Grouped sources', fmtInt(totals.sources)],
        [`Quiet bands (no candidate at or above 2F = ${THRESHOLD_TWOF})`, `${fmtInt(totals.bands_quiet)} of ${fmtInt(totals.bands)}`],
        [`Loud bands (at least one candidate with 2F >= ${THRESHOLD_TWOF})`, `${fmtInt(totals.bands_2f_ge_143)} of ${fmtInt(totals.bands)}`],
        [`Sky patches with 2F >= ${THRESHOLD_TWOF}`, fmtInt(totals.patches_2f_ge_143)],
        ['Sky patches keeping no candidate', fmtInt(totals.patches_without_candidate)],
        ['Patches with full buffer in all 16 runs', fmtInt(totals.patches_buffer_full_in_all_runs)],
        [
          'Additional patches with full buffer in some runs',
          `${fmtInt(someOnly)} (${fmtInt(totals.patches_buffer_full_in_some_run)} in at least one run)`
        ],
        ['Loudest candidate 2F', totals.loudest_2f.toFixed(1)],
        ['Compute cost', `${fmtInt(totals.gpu_hours)} GPU-hours (${totals.wall_clock_hours} h wall-clock)`]
      ];
      tbody.innerHTML = rows
        .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td class="num">${escapeHtml(v)}</td></tr>`)
        .join('');
    }
  }

  /* =========================================================================
   * Page 4: Pilot Results (results.html)
   * ======================================================================= */
  async function initResults() {
    const [rawBands, rawHist, totals] = await Promise.all([
      fetchCSV('data/bands.csv'),
      fetchCSV('data/patch_histogram.csv'),
      fetchJSON('data/pilot_totals.json')
    ]);

    const bands = rawBands.map((r) => ({
      band: Number(r.band),
      freq_from_hz: Number(r.freq_from_hz),
      freq_to_hz: Number(r.freq_to_hz),
      sky_patches: Number(r.sky_patches),
      patch_radius_deg: Number(r.patch_radius_deg),
      loudest_2f: Number(r.loudest_2f),
      loudest_freq_hz: Number(r.loudest_freq_hz),
      loudest_fdot_hz_per_s: Number(r.loudest_fdot_hz_per_s),
      loudest_fdot_str: r.loudest_fdot_hz_per_s,
      loudest_ra_deg: Number(r.loudest_ra_deg),
      loudest_dec_deg: Number(r.loudest_dec_deg),
      loudest_ecliptic_lat_deg: Number(r.loudest_ecliptic_lat_deg),
      loudest_found_in_runs: Number(r.loudest_found_in_runs),
      patches_2f_ge_143: Number(r.patches_2f_ge_143),
      sources_2f_ge_143: Number(r.sources_2f_ge_143),
      patches_buffer_full_in_some_run: Number(r.patches_buffer_full_in_some_run),
      patches_buffer_full_in_all_runs: Number(r.patches_buffer_full_in_all_runs),
      subtracted_hardware_injection: (r.subtracted_hardware_injection || '').trim(),
      note: (r.note || '').trim(),
      isLoud: Number(r.loudest_2f) >= THRESHOLD_TWOF || (r.note || '').trim().length > 0
    }));

    const histBins = rawHist.map((r) => ({
      from: Number(r.twof_from),
      to: Number(r.twof_to),
      quiet: Number(r.patches_quiet_bands),
      loud: Number(r.patches_loud_bands)
    }));

    const histMissing = document.getElementById('hist-missing-count');
    if (histMissing) histMissing.textContent = fmtInt(totals.patches_without_candidate);

    const someOnly =
      totals.patches_buffer_full_in_some_run - totals.patches_buffer_full_in_all_runs;
    const bufAllEl = document.getElementById('limits-buf-all');
    const bufSomeEl = document.getElementById('limits-buf-some');
    if (bufAllEl) bufAllEl.textContent = fmtInt(totals.patches_buffer_full_in_all_runs);
    if (bufSomeEl) bufSomeEl.textContent = fmtInt(someOnly);

    const tableCtrl = setupBandsTable(bands);
    setupScatterPlot(bands, (bandId) => tableCtrl.selectBand(bandId));
    setupHistogramPlot(histBins);
  }

  function setupScatterPlot(bands, onSelectBand) {
    const stage = document.getElementById('scatter-stage');
    const tooltip = document.getElementById('scatter-tooltip');
    if (!stage || !tooltip) return;

    let mode = 'full';

    const buttons = document.querySelectorAll('[data-scatter-mode]');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.scatterMode;
        buttons.forEach((b) => b.classList.toggle('is-active', b === btn));
        render();
      });
    });

    function render() {
      stage.querySelectorAll('svg').forEach((s) => s.remove());
      const W = 960;
      const H = 370;
      const pad = { top: 20, right: 20, bottom: 48, left: 58 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;

      const xMin = 19.5;
      const xMax = 111.0;
      const xScale = (f) => pad.left + ((f - xMin) / (xMax - xMin)) * plotW;

      let yScale;
      let yTicks;
      let yClipMax = Infinity;
      if (mode === 'zoom') {
        const yMin = 105;
        const yMax = 220;
        yClipMax = yMax;
        yScale = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;
        yTicks = [110, 120, 130, 143, 160, 180, 200, 220];
      } else if (mode === 'log') {
        const logMin = Math.log10(100);
        const logMax = Math.log10(700);
        yScale = (v) =>
          pad.top + ((logMax - Math.log10(Math.max(100, v))) / (logMax - logMin)) * plotH;
        yTicks = [100, 120, 143, 200, 300, 400, 500, 650];
      } else {
        const yMin = 95;
        const yMax = 660;
        yScale = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;
        yTicks = [100, 143, 200, 300, 400, 500, 600];
      }

      const svg = el(
        'svg',
        {
          viewBox: `0 0 ${W} ${H}`,
          role: 'img',
          'aria-label': 'Loudest 2F against frequency for all 538 bands'
        },
        stage
      );

      yTicks.forEach((yv) => {
        const y = yScale(yv);
        const isRef = yv === THRESHOLD_TWOF;
        if (!isRef) {
          el(
            'line',
            {
              x1: pad.left,
              x2: pad.left + plotW,
              y1: y,
              y2: y,
              stroke: 'var(--plot-grid)',
              'stroke-width': 1
            },
            svg
          );
        }
        const label = el(
          'text',
          {
            x: pad.left - 10,
            y: y + 4,
            'text-anchor': 'end',
            'font-size': 11,
            fill: isRef ? 'var(--loud)' : 'var(--muted)',
            'font-weight': isRef ? '600' : '400'
          },
          svg
        );
        label.textContent = String(yv);
      });

      el(
        'line',
        {
          x1: pad.left,
          x2: pad.left + plotW,
          y1: pad.top + plotH,
          y2: pad.top + plotH,
          stroke: 'var(--border-strong)',
          'stroke-width': 1
        },
        svg
      );

      for (let f = 20; f <= 110; f += 10) {
        const x = xScale(f);
        el(
          'line',
          {
            x1: x,
            x2: x,
            y1: pad.top + plotH,
            y2: pad.top + plotH + 5,
            stroke: 'var(--border-strong)',
            'stroke-width': 1
          },
          svg
        );
        const lbl = el(
          'text',
          {
            x,
            y: pad.top + plotH + 19,
            'text-anchor': 'middle',
            'font-size': 11,
            fill: 'var(--muted)'
          },
          svg
        );
        lbl.textContent = String(f);
      }

      const xTitle = el(
        'text',
        {
          x: pad.left + plotW / 2,
          y: H - 8,
          'text-anchor': 'middle',
          'font-size': 12,
          fill: 'var(--muted)'
        },
        svg
      );
      xTitle.textContent = 'Frequency (Hz)';

      const yTitle = el(
        'text',
        {
          x: 16,
          y: pad.top + plotH / 2,
          'text-anchor': 'middle',
          'font-size': 12,
          fill: 'var(--muted)',
          transform: `rotate(-90 16 ${pad.top + plotH / 2})`
        },
        svg
      );
      yTitle.textContent = mode === 'log' ? 'Loudest 2F (log scale)' : 'Loudest 2F';

      const yNoise = yScale(NOISE_MAX_TWOF);
      el(
        'line',
        {
          x1: pad.left,
          x2: pad.left + plotW,
          y1: yNoise,
          y2: yNoise,
          stroke: 'var(--subtle)',
          'stroke-width': 1.1,
          'stroke-dasharray': '2,4'
        },
        svg
      );
      const noiseTxt = el(
        'text',
        {
          x: pad.left + plotW - 4,
          y: yNoise + 13,
          'text-anchor': 'end',
          'font-size': 10.5,
          fill: 'var(--muted)'
        },
        svg
      );
      noiseTxt.textContent = 'noise ~136';

      const yThr = yScale(THRESHOLD_TWOF);
      el(
        'line',
        {
          x1: pad.left,
          x2: pad.left + plotW,
          y1: yThr,
          y2: yThr,
          stroke: 'var(--loud)',
          'stroke-width': 1.25,
          'stroke-dasharray': '5,4'
        },
        svg
      );
      const thrTxt = el(
        'text',
        {
          x: pad.left + plotW - 4,
          y: yThr - 6,
          'text-anchor': 'end',
          'font-size': 10.5,
          'font-weight': '500',
          fill: 'var(--loud)'
        },
        svg
      );
      thrTxt.textContent = '2F = 143';

      const quietLayer = el('g', {}, svg);
      const loudLayer = el('g', {}, svg);
      const injLayer = el('g', {}, svg);
      const hoverRing = el(
        'circle',
        {
          r: 7.5,
          fill: 'none',
          stroke: 'var(--ink)',
          'stroke-width': 1.4,
          visibility: 'hidden',
          'pointer-events': 'none'
        },
        svg
      );

      const attachEvents = (node, b, cx, cy) => {
        node.style.cursor = 'pointer';
        node.addEventListener('mouseenter', (ev) => {
          hoverRing.setAttribute('cx', String(cx));
          hoverRing.setAttribute('cy', String(cy));
          hoverRing.setAttribute('visibility', 'visible');
          const injLine = b.subtracted_hardware_injection
            ? `<div>Subtracted signal: <strong>${escapeHtml(b.subtracted_hardware_injection)}</strong></div>`
            : '';
          const noteLine = b.note ? `<div class="tt-note">${escapeHtml(b.note)}</div>` : '';
          tooltip.innerHTML = `
            <div class="tt-title">Band ${b.band} · ${b.freq_from_hz.toFixed(3)}–${b.freq_to_hz.toFixed(3)} Hz</div>
            <div>Loudest 2F: <strong>${b.loudest_2f.toFixed(1)}</strong> at ${b.loudest_freq_hz.toFixed(6)} Hz</div>
            <div>Spin-down: ${escapeHtml(b.loudest_fdot_str)} Hz/s · Ecl. lat: ${b.loudest_ecliptic_lat_deg.toFixed(1)}°</div>
            <div>Runs: ${b.loudest_found_in_runs} · Patches ≥ 143: ${fmtInt(b.patches_2f_ge_143)}</div>
            <div>Full buffer: ${fmtInt(b.patches_buffer_full_in_some_run)} (≥1 run), ${fmtInt(b.patches_buffer_full_in_all_runs)} (all 16)</div>
            ${injLine}
            ${noteLine}
          `;
          positionTooltip(tooltip, stage, ev.clientX, ev.clientY);
        });
        node.addEventListener('mousemove', (ev) => {
          positionTooltip(tooltip, stage, ev.clientX, ev.clientY);
        });
        node.addEventListener('mouseleave', () => {
          hoverRing.setAttribute('visibility', 'hidden');
          tooltip.classList.remove('is-visible');
        });
        node.addEventListener('click', () => onSelectBand(b.band));
      };

      let clippedCount = 0;

      bands.forEach((b) => {
        const cx = xScale(b.loudest_freq_hz);
        const clipped = b.loudest_2f > yClipMax;
        if (clipped) clippedCount += 1;
        const cy = clipped ? pad.top + 6 : yScale(b.loudest_2f);

        if (b.isLoud) {
          if (clipped) {
            const tri = el(
              'polygon',
              {
                points: `${cx},${cy - 4.5} ${cx - 4},${cy + 3.5} ${cx + 4},${cy + 3.5}`,
                fill: 'var(--loud)',
                stroke: 'var(--bg)',
                'stroke-width': 0.8
              },
              loudLayer
            );
            attachEvents(tri, b, cx, cy);
          } else {
            const c = el(
              'circle',
              {
                cx,
                cy,
                r: 4.2,
                fill: 'var(--loud)',
                'fill-opacity': 0.92,
                stroke: 'var(--bg)',
                'stroke-width': 0.9
              },
              loudLayer
            );
            attachEvents(c, b, cx, cy);
          }
        } else {
          const c = el(
            'circle',
            {
              cx,
              cy,
              r: 2.9,
              fill: 'var(--quiet)',
              'fill-opacity': 0.72
            },
            quietLayer
          );
          attachEvents(c, b, cx, cy);
        }

        if (b.subtracted_hardware_injection) {
          const ring = el(
            'circle',
            {
              cx,
              cy,
              r: 6.8,
              fill: 'none',
              stroke: 'var(--inj)',
              'stroke-width': 1.6
            },
            injLayer
          );
          attachEvents(ring, b, cx, cy);
          const lbl = el(
            'text',
            {
              x: cx,
              y: cy - 10,
              'text-anchor': 'middle',
              'font-size': 10,
              'font-weight': '600',
              fill: 'var(--inj)'
            },
            injLayer
          );
          lbl.textContent = b.subtracted_hardware_injection;
        }
      });

      if (clippedCount > 0) {
        const note = el(
          'text',
          {
            x: pad.left + 6,
            y: pad.top + 14,
            'font-size': 10.5,
            fill: 'var(--loud)'
          },
          svg
        );
        note.textContent = `▲ ${clippedCount} bands above 2F = ${yClipMax}`;
      }
    }

    render();
  }

  function setupHistogramPlot(bins) {
    const stage = document.getElementById('hist-stage');
    const tooltip = document.getElementById('hist-tooltip');
    if (!stage || !tooltip) return;

    let xMode = 'full';
    let showQuiet = true;
    let showLoud = true;

    const modeBtns = document.querySelectorAll('[data-hist-mode]');
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        xMode = btn.dataset.histMode;
        modeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        render();
      });
    });

    const quietChk = document.getElementById('hist-toggle-quiet');
    const loudChk = document.getElementById('hist-toggle-loud');
    if (quietChk) {
      quietChk.addEventListener('change', () => {
        showQuiet = quietChk.checked;
        render();
      });
    }
    if (loudChk) {
      loudChk.addEventListener('change', () => {
        showLoud = loudChk.checked;
        render();
      });
    }

    function render() {
      stage.querySelectorAll('svg').forEach((s) => s.remove());
      const W = 960;
      const H = 360;
      const pad = { top: 20, right: 20, bottom: 48, left: 64 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;

      const xMin = xMode === 'bulk' ? 88 : 85;
      const xMax = xMode === 'bulk' ? 260 : 640;
      const xScale = (v) => pad.left + ((v - xMin) / (xMax - xMin)) * plotW;

      const logMin = Math.log10(0.5);
      const logMax = 6;
      const yBase = pad.top + plotH;
      const yScale = (count) => {
        if (count <= 0) return yBase;
        return pad.top + ((logMax - Math.log10(count)) / (logMax - logMin)) * plotH;
      };

      const svg = el(
        'svg',
        {
          viewBox: `0 0 ${W} ${H}`,
          role: 'img',
          'aria-label': 'Logarithmic histogram of loudest 2F per sky patch'
        },
        stage
      );

      const powers = [0, 1, 2, 3, 4, 5, 6];
      const superscripts = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶'];
      powers.forEach((p) => {
        const val = 10 ** p;
        const y = yScale(val);
        el(
          'line',
          {
            x1: pad.left,
            x2: pad.left + plotW,
            y1: y,
            y2: y,
            stroke: 'var(--plot-grid)',
            'stroke-width': 1
          },
          svg
        );
        const lbl = el(
          'text',
          {
            x: pad.left - 10,
            y: y + 4,
            'text-anchor': 'end',
            'font-size': 11,
            fill: 'var(--muted)'
          },
          svg
        );
        lbl.textContent = p === 0 ? '1' : `10${superscripts[p]}`;
      });

      el(
        'line',
        {
          x1: pad.left,
          x2: pad.left + plotW,
          y1: yBase,
          y2: yBase,
          stroke: 'var(--border-strong)',
          'stroke-width': 1
        },
        svg
      );

      const xTicks =
        xMode === 'bulk'
          ? [90, 100, 120, 143, 160, 180, 200, 220, 240, 260]
          : [100, 143, 200, 250, 300, 350, 400, 450, 500, 550, 600, 632];
      xTicks.forEach((xv) => {
        const x = xScale(xv);
        const isRef = xv === THRESHOLD_TWOF;
        el(
          'line',
          {
            x1: x,
            x2: x,
            y1: yBase,
            y2: yBase + 5,
            stroke: isRef ? 'var(--loud)' : 'var(--border-strong)',
            'stroke-width': 1
          },
          svg
        );
        const lbl = el(
          'text',
          {
            x,
            y: yBase + 19,
            'text-anchor': 'middle',
            'font-size': 11,
            fill: isRef ? 'var(--loud)' : 'var(--muted)',
            'font-weight': isRef ? '600' : '400'
          },
          svg
        );
        lbl.textContent = String(xv);
      });

      const xTitle = el(
        'text',
        {
          x: pad.left + plotW / 2,
          y: H - 8,
          'text-anchor': 'middle',
          'font-size': 12,
          fill: 'var(--muted)'
        },
        svg
      );
      xTitle.textContent = 'Loudest 2F in sky patch (bin width 1)';

      const yTitle = el(
        'text',
        {
          x: 16,
          y: pad.top + plotH / 2,
          'text-anchor': 'middle',
          'font-size': 12,
          fill: 'var(--muted)',
          transform: `rotate(-90 16 ${pad.top + plotH / 2})`
        },
        svg
      );
      yTitle.textContent = 'Sky patches per bin (log scale)';

      const quietLayer = el('g', {}, svg);
      const loudLayer = el('g', {}, svg);
      const hitLayer = el('g', {}, svg);

      const visibleBins = bins.filter((b) => b.to > xMin && b.from < xMax);

      visibleBins.forEach((b) => {
        const x0 = Math.max(pad.left, xScale(b.from));
        const x1 = Math.min(pad.left + plotW, xScale(b.to));
        const bw = Math.max(1.8, x1 - x0);

        if (showQuiet && b.quiet > 0) {
          const yq = yScale(b.quiet);
          el(
            'rect',
            {
              x: x0,
              y: yq,
              width: bw,
              height: Math.max(1, yBase - yq),
              fill: 'var(--quiet)',
              'fill-opacity': 0.5,
              stroke: 'var(--quiet)',
              'stroke-width': xMode === 'bulk' ? 0.5 : 0.2
            },
            quietLayer
          );
        }

        if (showLoud && b.loud > 0) {
          const yl = yScale(b.loud);
          el(
            'rect',
            {
              x: x0,
              y: yl,
              width: bw,
              height: Math.max(1, yBase - yl),
              fill: 'var(--loud)',
              'fill-opacity': 0.55,
              stroke: 'var(--loud)',
              'stroke-width': xMode === 'bulk' ? 0.5 : 0.2
            },
            loudLayer
          );
        }

        const hitW = Math.max(4, x1 - x0);
        const hitX = x0 - (hitW - (x1 - x0)) / 2;
        const hit = el(
          'rect',
          {
            x: Math.max(pad.left, hitX),
            y: pad.top,
            width: hitW,
            height: plotH,
            fill: 'transparent'
          },
          hitLayer
        );
        hit.addEventListener('mouseenter', (ev) => {
          hit.setAttribute('fill', 'rgba(128, 138, 155, 0.12)');
          tooltip.innerHTML = `
            <div class="tt-title">2F bin [${b.from}, ${b.to})</div>
            <div>505 quiet bands: <strong>${fmtInt(b.quiet)}</strong></div>
            <div>33 loud bands: <strong>${fmtInt(b.loud)}</strong></div>
            <div>Total: <strong>${fmtInt(b.quiet + b.loud)}</strong></div>
          `;
          positionTooltip(tooltip, stage, ev.clientX, ev.clientY);
        });
        hit.addEventListener('mousemove', (ev) => {
          positionTooltip(tooltip, stage, ev.clientX, ev.clientY);
        });
        hit.addEventListener('mouseleave', () => {
          hit.setAttribute('fill', 'transparent');
          tooltip.classList.remove('is-visible');
        });
      });

      const xThr = xScale(THRESHOLD_TWOF);
      el(
        'line',
        {
          x1: xThr,
          x2: xThr,
          y1: pad.top,
          y2: yBase,
          stroke: 'var(--loud)',
          'stroke-width': 1.25,
          'stroke-dasharray': '5,4'
        },
        svg
      );
      const thrLabel = el(
        'text',
        {
          x: xThr + 6,
          y: pad.top + 14,
          'font-size': 10.5,
          'font-weight': '500',
          fill: 'var(--loud)'
        },
        svg
      );
      thrLabel.textContent = '2F = 143';
    }

    render();
  }

  function setupBandsTable(bands) {
    const tbody = document.getElementById('bands-tbody');
    const countLabel = document.getElementById('bands-count-label');
    const searchInput = document.getElementById('bands-search');
    const radecToggle = document.getElementById('toggle-radec');
    const filterBtns = document.querySelectorAll('[data-band-filter]');
    const headers = document.querySelectorAll('#bands-table th.sortable');

    let activeFilter = 'all';
    let searchTerm = '';
    let sortKey = 'band';
    let sortDir = 1;
    let selectedBand = null;
    let showRaDec = false;

    const counts = {
      all: bands.length,
      loud: bands.filter((b) => b.isLoud).length,
      quiet: bands.filter((b) => !b.isLoud).length,
      full_all: bands.filter((b) => b.patches_buffer_full_in_all_runs > 0).length,
      full_some: bands.filter((b) => b.patches_buffer_full_in_some_run > 0).length,
      hw_inj: bands.filter((b) => b.subtracted_hardware_injection !== '').length
    };
    filterBtns.forEach((btn) => {
      const key = btn.dataset.bandFilter;
      const span = btn.querySelector('.tab-count');
      if (span && key in counts) span.textContent = ` (${counts[key]})`;
      btn.addEventListener('click', () => {
        activeFilter = key;
        filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        render();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        searchTerm = searchInput.value.trim();
        render();
      });
    }

    if (radecToggle) {
      radecToggle.addEventListener('change', () => {
        showRaDec = radecToggle.checked;
        document.querySelectorAll('.col-radec').forEach((cell) => {
          cell.classList.toggle('is-hidden', !showRaDec);
        });
      });
    }

    headers.forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sortKey;
        if (sortKey === key) {
          sortDir = -sortDir;
        } else {
          sortKey = key;
          const descFirst =
            key === 'loudest_2f' ||
            key === 'patches_2f_ge_143' ||
            key === 'sources_2f_ge_143' ||
            key === 'patches_buffer_full_in_some_run' ||
            key === 'patches_buffer_full_in_all_runs';
          sortDir = descFirst ? -1 : 1;
        }
        render();
      });
    });

    function matchesSearch(b, q) {
      if (!q) return true;
      const ql = q.toLowerCase();
      const numVal = Number(q);
      if (!Number.isNaN(numVal) && q !== '') {
        if (b.band === numVal) return true;
        if (numVal >= b.freq_from_hz && numVal <= b.freq_to_hz) return true;
      }
      return (
        String(b.band).includes(ql) ||
        b.freq_from_hz.toFixed(4).includes(ql) ||
        b.freq_to_hz.toFixed(4).includes(ql) ||
        b.loudest_freq_hz.toFixed(6).includes(ql) ||
        b.subtracted_hardware_injection.toLowerCase().includes(ql) ||
        b.note.toLowerCase().includes(ql)
      );
    }

    function applyFilter(b) {
      switch (activeFilter) {
        case 'loud':
          return b.isLoud;
        case 'quiet':
          return !b.isLoud;
        case 'full_all':
          return b.patches_buffer_full_in_all_runs > 0;
        case 'full_some':
          return b.patches_buffer_full_in_some_run > 0;
        case 'hw_inj':
          return b.subtracted_hardware_injection !== '';
        default:
          return true;
      }
    }

    function render() {
      if (!tbody) return;

      headers.forEach((th) => {
        const isSorted = th.dataset.sortKey === sortKey;
        th.classList.toggle('is-sorted', isSorted);
        const arrow = th.querySelector('.sort-arrow');
        if (arrow) arrow.textContent = isSorted ? (sortDir === 1 ? '▲' : '▼') : '';
      });

      const filtered = bands.filter((b) => applyFilter(b) && matchesSearch(b, searchTerm));
      filtered.sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (typeof av === 'number' && typeof bv === 'number') {
          return (av - bv) * sortDir || a.band - b.band;
        }
        return String(av).localeCompare(String(bv)) * sortDir || a.band - b.band;
      });

      if (countLabel) {
        countLabel.textContent = `${fmtInt(filtered.length)} of ${fmtInt(bands.length)} bands`;
      }

      const radecCls = showRaDec ? 'num col-radec' : 'num col-radec is-hidden';

      tbody.innerHTML = filtered
        .map((b) => {
          const classes = [];
          if (b.isLoud) classes.push('row-loud');
          if (b.band === selectedBand) classes.push('row-selected');
          const injHtml = b.subtracted_hardware_injection
            ? `<span class="val-inj">${escapeHtml(b.subtracted_hardware_injection)}</span>`
            : '—';
          const twofHtml = b.isLoud
            ? `<span class="val-loud">${b.loudest_2f.toFixed(1)}</span>`
            : b.loudest_2f.toFixed(1);
          return `
            <tr data-band-row="${b.band}" class="${classes.join(' ')}">
              <td class="num">${b.band}</td>
              <td class="num">${b.freq_from_hz.toFixed(3)}–${b.freq_to_hz.toFixed(3)}</td>
              <td class="num">${fmtInt(b.sky_patches)}</td>
              <td class="num">${b.patch_radius_deg.toFixed(2)}</td>
              <td class="num">${twofHtml}</td>
              <td class="num">${b.loudest_freq_hz.toFixed(6)}</td>
              <td class="num mono">${escapeHtml(b.loudest_fdot_str)}</td>
              <td class="${radecCls}">${b.loudest_ra_deg.toFixed(3)}</td>
              <td class="${radecCls}">${b.loudest_dec_deg.toFixed(3)}</td>
              <td class="num">${b.loudest_ecliptic_lat_deg.toFixed(1)}</td>
              <td class="num">${b.loudest_found_in_runs}</td>
              <td class="num">${fmtInt(b.patches_2f_ge_143)}</td>
              <td class="num">${fmtInt(b.sources_2f_ge_143)}</td>
              <td class="num">${fmtInt(b.patches_buffer_full_in_some_run)}</td>
              <td class="num">${fmtInt(b.patches_buffer_full_in_all_runs)}</td>
              <td>${injHtml}</td>
              <td class="muted">${b.note ? escapeHtml(b.note) : '—'}</td>
            </tr>`;
        })
        .join('');

      document.querySelectorAll('#bands-table th.col-radec').forEach((th) => {
        th.classList.toggle('is-hidden', !showRaDec);
      });
    }

    render();

    return {
      selectBand(bandId) {
        selectedBand = bandId;
        activeFilter = 'all';
        searchTerm = '';
        if (searchInput) searchInput.value = '';
        filterBtns.forEach((btn) =>
          btn.classList.toggle('is-active', btn.dataset.bandFilter === 'all')
        );
        render();
        const row = tbody && tbody.querySelector(`tr[data-band-row="${bandId}"]`);
        if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
  }

  /* =========================================================================
   * Page 5: Tests (tests.html — Hardware Injections + Hidden Weak Signals)
   * ======================================================================= */
  async function initTests() {
    const [rawHw, rawHidden] = await Promise.all([
      fetchCSV('data/hardware_injections.csv'),
      fetchCSV('data/hidden_signals_by_strength.csv')
    ]);

    const items = rawHw.map((r) => ({
      name: r.name,
      freq_mid_run_hz: Number(r.freq_mid_run_hz),
      twof_found: Number(r.twof_found),
      twof_in_searched_data: Number(r.twof_in_searched_data),
      twof_before_line_cleaning: Number(r.twof_before_line_cleaning),
      runs_that_found_it: Number(r.runs_that_found_it),
      runs_total: Number(r.runs_total),
      freq_error_uhz: Number(r.freq_error_uhz),
      sky_error_deg: Number(r.sky_error_deg)
    }));

    const tbody = document.getElementById('hw-inj-tbody');
    if (tbody) {
      tbody.innerHTML = items
        .map((it) => {
          const share = (100 * it.twof_found) / it.twof_in_searched_data;
          return `
            <tr>
              <td><strong>${escapeHtml(it.name)}</strong></td>
              <td class="num">${it.freq_mid_run_hz.toFixed(4)}</td>
              <td class="num"><strong>${fmtInt(it.twof_found)}</strong></td>
              <td class="num">${fmtInt(it.twof_in_searched_data)}</td>
              <td class="num" style="color:var(--inj);font-weight:500;">${share.toFixed(1)}%</td>
              <td class="num">${fmtInt(it.twof_before_line_cleaning)}</td>
              <td class="num">${it.runs_that_found_it} / ${it.runs_total}</td>
              <td class="num">${it.freq_error_uhz.toFixed(3)}</td>
              <td class="num">${it.sky_error_deg.toFixed(3)}</td>
            </tr>`;
        })
        .join('');
    }

    renderHardwareInjectionChart(items);
    initHiddenSignals(rawHidden);
  }

  function renderHardwareInjectionChart(items) {
    const stage = document.getElementById('hw-inj-chart-stage');
    if (!stage) return;

    let chartMode = 'searched';
    const modeBtns = document.querySelectorAll('[data-inj-mode]');
    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        chartMode = btn.dataset.injMode;
        modeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        render();
      });
    });

    function render() {
      stage.querySelectorAll('svg').forEach((s) => s.remove());
      const W = 900;
      const rowH = 58;
      const pad = { top: 14, right: 125, bottom: 38, left: 96 };
      const H = pad.top + pad.bottom + items.length * rowH;
      const plotW = W - pad.left - pad.right;

      const maxVal =
        chartMode === 'cleaning'
          ? Math.max(...items.map((i) => i.twof_before_line_cleaning)) * 1.04
          : Math.max(...items.map((i) => i.twof_in_searched_data)) * 1.08;
      const xScale = (v) => pad.left + (v / maxVal) * plotW;

      const svg = el(
        'svg',
        {
          viewBox: `0 0 ${W} ${H}`,
          role: 'img',
          'aria-label': 'Found 2F compared with 2F in the searched data for four hardware injections'
        },
        stage
      );

      const ticks =
        chartMode === 'cleaning'
          ? [0, 2000, 4000, 6000, 8000, 10000]
          : [0, 500, 1000, 1500, 2000, 2500];

      ticks.forEach((tv) => {
        if (tv > maxVal) return;
        const x = xScale(tv);
        el(
          'line',
          {
            x1: x,
            x2: x,
            y1: pad.top,
            y2: H - pad.bottom,
            stroke: 'var(--plot-grid)',
            'stroke-width': 1
          },
          svg
        );
        const lbl = el(
          'text',
          {
            x,
            y: H - pad.bottom + 17,
            'text-anchor': 'middle',
            'font-size': 11,
            fill: 'var(--muted)'
          },
          svg
        );
        lbl.textContent = fmtInt(tv);
      });

      el(
        'line',
        {
          x1: pad.left,
          x2: pad.left + plotW,
          y1: H - pad.bottom,
          y2: H - pad.bottom,
          stroke: 'var(--border-strong)',
          'stroke-width': 1
        },
        svg
      );

      const xTitle = el(
        'text',
        {
          x: pad.left + plotW / 2,
          y: H - 4,
          'text-anchor': 'middle',
          'font-size': 11.5,
          fill: 'var(--muted)'
        },
        svg
      );
      xTitle.textContent = '2F';

      items.forEach((it, idx) => {
        const y0 = pad.top + idx * rowH + 8;

        const nameLbl = el(
          'text',
          {
            x: pad.left - 12,
            y: y0 + 16,
            'text-anchor': 'end',
            'font-size': 12.5,
            'font-weight': '600',
            fill: 'var(--ink)'
          },
          svg
        );
        nameLbl.textContent = it.name;

        const freqLbl = el(
          'text',
          {
            x: pad.left - 12,
            y: y0 + 31,
            'text-anchor': 'end',
            'font-size': 10.5,
            fill: 'var(--muted)'
          },
          svg
        );
        freqLbl.textContent = `${it.freq_mid_run_hz.toFixed(2)} Hz`;

        if (chartMode === 'cleaning') {
          el(
            'rect',
            {
              x: pad.left,
              y: y0 + 3,
              width: Math.max(1, xScale(it.twof_before_line_cleaning) - pad.left),
              height: 10,
              rx: 2,
              fill: 'var(--plot-bar-tertiary)'
            },
            svg
          );
          el(
            'rect',
            {
              x: pad.left,
              y: y0 + 16,
              width: Math.max(1, xScale(it.twof_in_searched_data) - pad.left),
              height: 10,
              rx: 2,
              fill: 'var(--plot-bar-secondary)'
            },
            svg
          );
          el(
            'rect',
            {
              x: pad.left,
              y: y0 + 29,
              width: Math.max(1, xScale(it.twof_found) - pad.left),
              height: 10,
              rx: 2,
              fill: 'var(--inj)'
            },
            svg
          );
          const valTxt = el(
            'text',
            {
              x: xScale(it.twof_before_line_cleaning) + 8,
              y: y0 + 12,
              'font-size': 10.5,
              fill: 'var(--muted)'
            },
            svg
          );
          valTxt.textContent = `${fmtInt(it.twof_before_line_cleaning)} → ${fmtInt(it.twof_found)}`;
        } else {
          const share = ((100 * it.twof_found) / it.twof_in_searched_data).toFixed(1);
          el(
            'rect',
            {
              x: pad.left,
              y: y0 + 6,
              width: Math.max(1, xScale(it.twof_in_searched_data) - pad.left),
              height: 13,
              rx: 2,
              fill: 'var(--plot-bar-secondary)'
            },
            svg
          );
          el(
            'rect',
            {
              x: pad.left,
              y: y0 + 22,
              width: Math.max(1, xScale(it.twof_found) - pad.left),
              height: 13,
              rx: 2,
              fill: 'var(--inj)'
            },
            svg
          );
          const valTxt = el(
            'text',
            {
              x: xScale(it.twof_in_searched_data) + 8,
              y: y0 + 25,
              'font-size': 11,
              'font-weight': '500',
              fill: 'var(--inj)'
            },
            svg
          );
          valTxt.textContent = `${fmtInt(it.twof_found)} / ${fmtInt(it.twof_in_searched_data)} (${share}%)`;
        }
      });
    }

    render();
  }

  function initHiddenSignals(rawRows) {
    const bins = rawRows.map((r) => {
      const from = Number(r.expected_2f_from);
      const toRaw = (r.expected_2f_to || '').trim();
      const label = toRaw === 'inf' ? `≥${from}` : `${from}–${toRaw}`;
      return {
        from,
        toRaw,
        label,
        signals: Number(r.signals),
        raw: Number(r.found_hidden_in_raw_data),
        sameSnr: Number(r.found_added_after_cleaning_same_snr),
        fullStr: Number(r.found_added_after_cleaning_full_strength),
        noSig: Number(r.found_without_signals)
      };
    });

    // Summary totals for expected 2F >= 110
    const fair = bins.filter((b) => b.from >= 110);
    const sum = (key) => fair.reduce((acc, b) => acc + b[key], 0);
    const fairTotal = sum('signals');
    const fairRaw = sum('raw');
    const fairSame = sum('sameSnr');
    const fairFull = sum('fullStr');
    const fairZero = sum('noSig');

    const summaryBody = document.getElementById('hidden-summary-tbody');
    if (summaryBody && fairTotal > 0) {
      const pct = (v) => `${((100 * v) / fairTotal).toFixed(1)}%`;
      summaryBody.innerHTML = `
        <tr>
          <th>Hidden in raw data, before cleaning</th>
          <td class="num"><strong>${fmtInt(fairRaw)}</strong> of ${fmtInt(fairTotal)} (${pct(fairRaw)})</td>
        </tr>
        <tr>
          <th>Added after cleaning, at the same signal-to-noise ratio</th>
          <td class="num">${fmtInt(fairSame)} of ${fmtInt(fairTotal)} (${pct(fairSame)})</td>
        </tr>
        <tr>
          <th>Added after cleaning, at original strength</th>
          <td class="num">${fmtInt(fairFull)} of ${fmtInt(fairTotal)} (${pct(fairFull)})</td>
        </tr>
        <tr>
          <th>No signal added (chance matches)</th>
          <td class="num">${fmtInt(fairZero)}</td>
        </tr>
      `;
    }

    // Per-bin table
    const binTbody = document.getElementById('hidden-sig-tbody');
    if (binTbody) {
      binTbody.innerHTML = bins
        .map((b) => {
          const p = (v) => `${((100 * v) / b.signals).toFixed(1)}%`;
          return `
            <tr>
              <td class="num">${escapeHtml(b.label)}</td>
              <td class="num">${fmtInt(b.signals)}</td>
              <td class="num"><strong>${fmtInt(b.raw)}</strong> <span class="muted">(${p(b.raw)})</span></td>
              <td class="num">${fmtInt(b.sameSnr)} <span class="muted">(${p(b.sameSnr)})</span></td>
              <td class="num">${fmtInt(b.fullStr)} <span class="muted">(${p(b.fullStr)})</span></td>
              <td class="num">${fmtInt(b.noSig)}</td>
            </tr>`;
        })
        .join('');
    }

    // Interactive share-found vs expected-2F plot
    const stage = document.getElementById('hidden-sig-chart-stage');
    const tooltip = document.getElementById('hidden-sig-tooltip');
    const fullToggle = document.getElementById('toggle-full-strength');
    if (!stage || !tooltip) return;

    let showFull = false;
    if (fullToggle) {
      fullToggle.addEventListener('change', () => {
        showFull = fullToggle.checked;
        render();
      });
    }

    function render() {
      stage.querySelectorAll('svg').forEach((s) => s.remove());
      const W = 960;
      const H = 365;
      const pad = { top: 24, right: 24, bottom: 68, left: 58 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;

      const step = plotW / bins.length;
      const xCenter = (idx) => pad.left + (idx + 0.5) * step;
      const yScale = (frac) => pad.top + (1 - frac) * plotH;

      const svg = el(
        'svg',
        {
          viewBox: `0 0 ${W} ${H}`,
          role: 'img',
          'aria-label': 'Share of hidden weak signals found against expected 2F strength'
        },
        stage
      );

      // Horizontal gridlines 0% to 100%
      [0, 0.2, 0.4, 0.6, 0.8, 1.0].forEach((f) => {
        const y = yScale(f);
        el(
          'line',
          {
            x1: pad.left,
            x2: pad.left + plotW,
            y1: y,
            y2: y,
            stroke: f === 0 ? 'var(--border-strong)' : 'var(--plot-grid)',
            'stroke-width': 1
          },
          svg
        );
        const lbl = el(
          'text',
          {
            x: pad.left - 10,
            y: y + 4,
            'text-anchor': 'end',
            'font-size': 11,
            fill: 'var(--muted)'
          },
          svg
        );
        lbl.textContent = `${Math.round(f * 100)}%`;
      });

      // Vertical divider at expected 2F = 110 (between bin index 2 and 3)
      const splitIdx = bins.findIndex((b) => b.from >= 110);
      if (splitIdx > 0) {
        const xDiv = pad.left + splitIdx * step;
        el(
          'line',
          {
            x1: xDiv,
            x2: xDiv,
            y1: pad.top,
            y2: pad.top + plotH,
            stroke: 'var(--border-strong)',
            'stroke-width': 1.1,
            'stroke-dasharray': '4,4'
          },
          svg
        );
        const divTxt = el(
          'text',
          {
            x: xDiv + 6,
            y: pad.top + 12,
            'font-size': 10.5,
            fill: 'var(--muted)'
          },
          svg
        );
        divTxt.textContent = `expected 2F ≥ 110 (${fmtInt(fairTotal)} signals) →`;
      }

      // X labels + signal counts per bin
      bins.forEach((b, idx) => {
        const cx = xCenter(idx);
        el(
          'line',
          {
            x1: cx,
            x2: cx,
            y1: pad.top + plotH,
            y2: pad.top + plotH + 5,
            stroke: 'var(--border-strong)',
            'stroke-width': 1
          },
          svg
        );
        const binLbl = el(
          'text',
          {
            x: cx,
            y: pad.top + plotH + 19,
            'text-anchor': 'middle',
            'font-size': 11,
            fill: 'var(--ink)'
          },
          svg
        );
        binLbl.textContent = b.label;

        const nLbl = el(
          'text',
          {
            x: cx,
            y: pad.top + plotH + 34,
            'text-anchor': 'middle',
            'font-size': 10,
            fill: 'var(--subtle)'
          },
          svg
        );
        nLbl.textContent = `n=${b.signals}`;
      });

      const xTitle = el(
        'text',
        {
          x: pad.left + plotW / 2,
          y: H - 10,
          'text-anchor': 'middle',
          'font-size': 12,
          fill: 'var(--muted)'
        },
        svg
      );
      xTitle.textContent = 'Expected 2F bin (with number of signals per bin)';

      const yTitle = el(
        'text',
        {
          x: 16,
          y: pad.top + plotH / 2,
          'text-anchor': 'middle',
          'font-size': 12,
          fill: 'var(--muted)',
          transform: `rotate(-90 16 ${pad.top + plotH / 2})`
        },
        svg
      );
      yTitle.textContent = 'Share of signals found';

      const linePath = (key) =>
        bins
          .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xCenter(i)} ${yScale(b[key] / b.signals)}`)
          .join(' ');

      // Optional full-strength dotted line
      if (showFull) {
        el(
          'path',
          {
            d: linePath('fullStr'),
            fill: 'none',
            stroke: 'var(--muted)',
            'stroke-width': 1.5,
            'stroke-dasharray': '2,3'
          },
          svg
        );
        bins.forEach((b, i) => {
          el(
            'circle',
            {
              cx: xCenter(i),
              cy: yScale(b.fullStr / b.signals),
              r: 3,
              fill: 'var(--muted)'
            },
            svg
          );
        });
      }

      // Added after cleaning, same SNR (dashed quiet-blue + open circles)
      el(
        'path',
        {
          d: linePath('sameSnr'),
          fill: 'none',
          stroke: 'var(--quiet)',
          'stroke-width': 2,
          'stroke-dasharray': '5,4'
        },
        svg
      );
      bins.forEach((b, i) => {
        el(
          'circle',
          {
            cx: xCenter(i),
            cy: yScale(b.sameSnr / b.signals),
            r: 4.2,
            fill: 'var(--bg)',
            stroke: 'var(--quiet)',
            'stroke-width': 1.8
          },
          svg
        );
      });

      // Hidden in raw data before cleaning (solid teal + filled circles)
      el(
        'path',
        {
          d: linePath('raw'),
          fill: 'none',
          stroke: 'var(--inj)',
          'stroke-width': 2.2
        },
        svg
      );
      bins.forEach((b, i) => {
        el(
          'circle',
          {
            cx: xCenter(i),
            cy: yScale(b.raw / b.signals),
            r: 4.2,
            fill: 'var(--inj)',
            stroke: 'var(--bg)',
            'stroke-width': 1
          },
          svg
        );
      });

      // Interactive column hover regions
      bins.forEach((b, i) => {
        const hit = el(
          'rect',
          {
            x: pad.left + i * step,
            y: pad.top,
            width: step,
            height: plotH,
            fill: 'transparent'
          },
          svg
        );
        const pct = (v) => `${((100 * v) / b.signals).toFixed(1)}%`;
        hit.addEventListener('mouseenter', (ev) => {
          hit.setAttribute('fill', 'rgba(128, 138, 155, 0.08)');
          tooltip.innerHTML = `
            <div class="tt-title">Expected 2F ${escapeHtml(b.label)} · ${fmtInt(b.signals)} signals</div>
            <div>Hidden in raw data: <strong>${b.raw}/${b.signals} (${pct(b.raw)})</strong></div>
            <div>After cleaning (same SNR): <strong>${b.sameSnr}/${b.signals} (${pct(b.sameSnr)})</strong></div>
            <div>After cleaning (full strength): ${b.fullStr}/${b.signals} (${pct(b.fullStr)})</div>
            <div>Without signals: ${b.noSig}</div>
          `;
          positionTooltip(tooltip, stage, ev.clientX, ev.clientY);
        });
        hit.addEventListener('mousemove', (ev) => {
          positionTooltip(tooltip, stage, ev.clientX, ev.clientY);
        });
        hit.addEventListener('mouseleave', () => {
          hit.setAttribute('fill', 'transparent');
          tooltip.classList.remove('is-visible');
        });
      });
    }

    render();
  }

  /* =========================================================================
   * Bootstrap
   * ======================================================================= */
  async function boot() {
    const main = document.querySelector('main.container');
    try {
      const status = await fetchJSON('data/status.json');
      applyHeaderStatus(status);

      const page = document.body.dataset.page;
      if (page === 'home') await initHome(status);
      else if (page === 'status') await initStatus(status);
      else if (page === 'results') await initResults();
      else if (page === 'tests') await initTests();
    } catch (err) {
      showLoadError(main, err);
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
