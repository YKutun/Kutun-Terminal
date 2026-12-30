// Compact volatility view for FX & Commodities. Reads saved series only.
(function (root) {
    'use strict';

    var INSTRUMENTS = [
        { name: 'Brent Crude', source: 'commodity' },
        { name: 'WTI Crude', source: 'commodity' },
        { name: 'TTF Gas (EUR/MWh)', source: 'reference' },
        { name: 'Natural Gas', source: 'commodity' },
        { name: 'Gold', source: 'commodity' },
        { name: 'USD/CAD', source: 'reference' },
        { name: 'VIX', source: 'reference', kind: 'implied' },
        { name: 'S&P 500', source: 'reference' },
        { name: 'XLE', source: 'sector', label: 'Energy sector (XLE)' }
    ];

    var chart = null;
    var selected = 'WTI Crude';

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function seriesOf(item) {
        if (item.source === 'commodity') {
            var c = typeof commodityData !== 'undefined' ? commodityData[item.name] : null;
            return c && c.labels ? { labels: c.labels, prices: c.prices } : null;
        }
        if (item.source === 'reference') {
            var r = typeof referenceData !== 'undefined' ? referenceData[item.name] : null;
            return r && r.labels ? { labels: r.labels, prices: r.prices } : null;
        }
        var rows = typeof sectorData !== 'undefined' ? sectorData[item.name] : null;
        if (!Array.isArray(rows)) return null;
        return { labels: rows.map(function (p) { return p && p.x; }), prices: rows.map(function (p) { return p && p.y; }) };
    }

    function pct(cell) {
        if (!cell || !cell.ok) return cell && cell.reason ? '—' : '—';
        var v = cell.value * 100;
        return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%';
    }

    function vol(cell) {
        if (!cell || !cell.ok) return '—';
        return (cell.value * 100).toFixed(1) + '%';
    }

    function paintChart(host, item, series) {
        var wrap = host.querySelector('.vol-chart');
        if (!wrap) return;
        wrap.textContent = '';
        var canvas = el('canvas');
        wrap.appendChild(canvas);
        if (!root.Chart || !series) return;
        var clean = root.KutunVolatility.cleanSeries(series.labels, series.prices);
        var labels = clean.labels.slice(-120);
        var prices = clean.prices.slice(-120);
        if (chart) chart.destroy();
        chart = new root.Chart(canvas, {
            type: 'line',
            data: { labels: labels, datasets: [{ data: prices, borderColor: '#6d8fbf', pointRadius: 0, tension: 0.1 }] },
            options: { animation: false, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#8f8f8f', maxTicksLimit: 6 } }, y: { ticks: { color: '#8f8f8f' } } } }
        });
    }

    function mount() {
        var host = document.getElementById('vol-root');
        if (!host || !root.KutunVolatility) return;
        var today = new Date().toISOString().slice(0, 10);
        host.textContent = '';
        var head = el('div', 'vol-head');
        head.appendChild(el('h2', '', 'Volatility'));
        head.appendChild(el('p', 'k-note', 'Daily log returns, annualized with √252. VIX is implied volatility, shown as a level. Missing series are left blank.'));
        host.appendChild(head);
        var table = el('table', 'k-table vol-table');
        var hr = el('tr');
        ['Instrument', '1 session', '5 sessions', '21 sessions', '20-session vol', '60-session vol', 'Percentile', 'Latest', 'Freshness'].forEach(function (h, i) {
            hr.appendChild(el('th', i ? 'num' : '', h));
        });
        table.appendChild(hr);
        INSTRUMENTS.forEach(function (item) {
            var series = seriesOf(item);
            var tr = el('tr', 'vol-row' + (selected === item.name ? ' on' : ''));
            tr.tabIndex = 0;
            var label = item.label || item.name;
            if (!series) {
                tr.appendChild(el('td', '', label));
                var miss = el('td', 'muted', 'Not available');
                miss.colSpan = 8;
                tr.appendChild(miss);
                table.appendChild(tr);
                return;
            }
            var row = root.KutunVolatility.summarize(item.name, series.labels, series.prices, today, item.kind);
            tr.appendChild(el('td', '', label + (item.kind === 'implied' ? ' · implied' : '')));
            [row.r1, row.r5, row.r21].forEach(function (cell) {
                var text = '—';
                if (cell.ok && item.kind === 'implied') {
                    var startPx = null, endPx = null;
                    series.labels.forEach(function (d, i) {
                        if (d === cell.startDate) startPx = series.prices[i];
                        if (d === cell.endDate) endPx = series.prices[i];
                    });
                    if (startPx != null && endPx != null) {
                        var diff = endPx - startPx;
                        text = (diff > 0 ? '+' : diff < 0 ? '−' : '') + Math.abs(diff).toFixed(2) + ' pts';
                    }
                } else if (cell.ok) text = pct(cell);
                var td = el('td', 'num ' + (cell.ok ? (cell.value > 0 ? 'pos' : cell.value < 0 ? 'neg' : '') : 'muted'), text);
                if (!cell.ok) td.title = cell.reason;
                tr.appendChild(td);
            });
            tr.appendChild(el('td', 'num', item.kind === 'implied' ? (row.latest == null ? '—' : row.latest.toFixed(2)) : vol(row.vol20)));
            tr.appendChild(el('td', 'num', item.kind === 'implied' ? 'Implied' : vol(row.vol60)));
            tr.appendChild(el('td', 'num', row.percentile.ok ? Math.round(row.percentile.value * 100) + '%' : '—'));
            tr.appendChild(el('td', 'num', row.latestDate || '—'));
            tr.appendChild(el('td', 'num', row.freshness.label));
            function choose() { selected = item.name; mount(); }
            tr.addEventListener('click', choose);
            tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choose(); } });
            table.appendChild(tr);
        });
        host.appendChild(table);
        var chartWrap = el('div', 'vol-chart');
        host.appendChild(chartWrap);
        var chosen = INSTRUMENTS.filter(function (item) { return item.name === selected; })[0] || INSTRUMENTS[0];
        paintChart(host, chosen, seriesOf(chosen));
        var details = el('details', 'pf-details');
        details.appendChild(el('summary', '', 'Method'));
        details.appendChild(el('p', '', 'Returns use the last saved close and the close 1, 5 or 21 of that series’ own sessions earlier. Realized volatility is the sample standard deviation of daily log returns times √252. The percentile ranks the current 20-session reading against earlier 20-session readings of the same series. Different markets keep their own calendars. A missing price is skipped, not filled.'));
        host.appendChild(details);
    }

    root.KutunVolatilityUI = { mount: mount, show: function () {
        var chartPane = document.getElementById('fx-chart-pane');
        var volPane = document.getElementById('fx-vol-pane');
        if (chartPane) chartPane.hidden = true;
        if (volPane) volPane.hidden = false;
        if (typeof root.ensureReferenceData === 'function') root.ensureReferenceData();
        mount();
    } };
})(typeof window !== 'undefined' ? window : globalThis);
