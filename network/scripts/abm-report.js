// Runs INSIDE the logged-in AdsByMoney Chrome tab (via osascript). Read-only: it only GETs the SubID report.
// __DATE__ is replaced by the shell script. Result lands in window.__abmSync['__DATE__'] as a JSON string.
(function (D) {
  window.__abmSync = window.__abmSync || {};
  window.__abmSync[D] = 'PENDING';
  var unescape = function (t) { return t.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\\//g, '/'); };
  var rows = [];
  var page = 1;
  function done(obj) { window.__abmSync[D] = JSON.stringify(obj); }
  // AdsByMoney keeps the report date range in the login session and ignores dates on the data endpoint.
  // The shell script first navigates this tab to the dashboard filtered to exactly D and confirms the
  // rendered "Mon D, YYYY to Mon D, YYYY" label before running this file. (setRange kept for reference.)
  function setRange() {
    var u = '/admin/publisher_campaigns?utf8=%E2%9C%93&sort=earnings_desc&pubid=566&dimension=publisher_subid&start_date=' + D + '&end_date=' + D + '&date_range_index=';
    fetch(u, { credentials: 'same-origin' })
      .then(function (r) {
        if (r.status === 401 || r.status === 403 || /sign_in|login/.test(r.url)) throw new Error('logged_out');
        return r.text();
      })
      .then(function (t) {
        var doc = new DOMParser().parseFromString(t, 'text/html');
        var f = doc.querySelector('form[action="/admin/publisher_campaigns"]');
        var sd = f && f.querySelector('[name=start_date]'), ed = f && f.querySelector('[name=end_date]');
        if (!sd || !ed) throw new Error('range_unconfirmed');
        if (sd.value !== D || ed.value !== D) throw new Error('date_mismatch ' + sd.value + '..' + ed.value);
        next();
      })
      .catch(function (e) { done({ date: D, error: String(e && e.message || e) }); });
  }
  function next() {
    var url = '/admin/publisher_subids?dimension=publisher_subid&pubid=566&start_date=' + D + '&end_date=' + D + '&per_page=100&page=' + page + '&format=js';
    fetch(url, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/javascript' } })
      .then(function (r) {
        if (r.status === 401 || r.status === 403 || /sign_in|login/.test(r.url)) throw new Error('logged_out');
        return r.text();
      })
      .then(function (t) {
        if (/<form[^>]+sign_in|Forgot your password/i.test(t)) throw new Error('logged_out');
        var s = unescape(t);
        // If the response states a date range, it must be exactly D (guards against session-based ranges).
        var m = s.match(/start_date[^>]*value="(\d{4}-\d{2}-\d{2})"[\s\S]*?end_date[^>]*value="(\d{4}-\d{2}-\d{2})"/);
        if (m && (m[1] !== D || m[2] !== D)) throw new Error('date_mismatch ' + m[1] + '..' + m[2]);
        var doc = new DOMParser().parseFromString(s, 'text/html');
        var trs = Array.from(doc.querySelectorAll('tr'));
        var header = null, got = 0;
        trs.forEach(function (tr) {
          var cells = Array.from(tr.querySelectorAll('th,td')).map(function (c) { return c.textContent.trim().replace(/\s+/g, ' '); });
          if (!header && cells.indexOf('S1') >= 0 && cells.indexOf('Earnings') >= 0) { header = cells; return; }
          if (!header || cells.length < header.length) return;
          if (/^(SUM|AVG|COUNT)/i.test(cells.join(' ').trim()) || cells.every(function (c) { return !c || /^(SUM|AVG)/.test(c); })) return;
          var get = function (n) { var i = header.indexOf(n); return i >= 0 ? cells[i] : null; };
          var earn = get('Earnings');
          if (!earn || !/\d/.test(earn)) return;
          rows.push({ s1: get('S1'), s2: get('S2'), s3: get('S3'), campaign: get('Campaign'), content_unit: get('Content Unit'), clicks: get('Clicks'), earnings: earn });
          got++;
        });
        if (!header && page === 1 && !/S1/.test(s)) throw new Error('unexpected_response');
        if (got >= 100 && page < 50) { page++; next(); } else done({ date: D, rows: rows });
      })
      .catch(function (e) { done({ date: D, error: String(e && e.message || e) }); });
  }
  next();
  return 'started';
})('__DATE__');
