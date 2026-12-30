const climateLags = (() => {
  const bounds = {temperature:[-100,70], rainfall:[0,10000], humidity:[0,100], sunshine:[0,24], cases:[0,1e9]};
  const labels = {temperature:'Temperature', rainfall:'Rainfall', humidity:'Humidity', sunshine:'Sunshine'};

  function monday(week) {
    const year = Number(week.slice(0, 4));
    const jan = new Date(Date.UTC(2000, 0, 4));
    jan.setUTCFullYear(year);
    const ms = +jan + (Number(week.slice(6)) - 1) * 604800000 - (jan.getUTCDay() + 6) % 7 * 86400000;
    if (!/^\d{4}-W\d{2}$/.test(week) || !year || new Date(ms + 259200000).getUTCFullYear() !== year) {
      throw Error('Use valid ISO weeks such as 2024-W01.');
    }
    return ms;
  }

  function parse(text) {
    const lines = text.split(/\r\n?|\n/).filter(Boolean);
    const fields = s => s.split(',').map(v => v.trim().replace(/^"([^"]*)"$/, '$1').trim());
    const header = fields(lines.shift() || '').map(v => v.toLowerCase());
    if (!['week,temperature,rainfall,humidity,sunshine,cases','week,temperature,rainfall,humidity,cases'].includes(header.join(','))) {
      throw Error('Check the CSV header and column order.');
    }
    if (lines.length < 4 || lines.length > 1000) throw Error('Provide 4 to 1,000 weekly observations.');
    let previous;
    const rows = lines.map(line => {
      const cells = fields(line);
      if (cells.length !== header.length) throw Error('Check the number of CSV columns.');
      const week = cells[0], date = monday(week);
      if (previous !== undefined && date - previous !== 604800000) throw Error('Use consecutive weeks in ascending order.');
      previous = date;
      const row = {week};
      for (const [j, key] of header.entries()) {
        if (!j) continue;
        const value = Number(cells[j]), [min, max] = bounds[key];
        if (!cells[j] && key !== 'cases') continue;
        if (!/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(cells[j]) ||
            value < min || value > max || (key === 'cases' && !Number.isInteger(value))) {
          throw Error('Check ' + key + ' in ' + week + '.');
        }
        row[key] = value;
      }
      return row;
    });
    const keys = header.slice(1,-1).filter(k => rows.every(row => k in row));
    if (!keys.length) throw Error('Provide at least one complete climate column.');
    return {keys, rows};
  }

  function ranks(values) {
    const order = values.map((_, i) => i).sort((a,b) => values[a] - values[b]);
    const result = [];
    for (let i = 0; i < order.length;) {
      let end = i + 1;
      while (end < order.length && values[order[end]] === values[order[i]]) end++;
      // Average tied ranks, centered on the common mean rank.
      for (let j = i; j < end; j++) result[order[j]] = (i + end - order.length) / 2;
      i = end;
    }
    return result;
  }

  function analyze({keys, rows}, limit, end, minLag) {
    const targets = ranks(rows.slice(limit, end).map(d => d.cases));
    const yy = targets.reduce((s, v) => s + v * v, 0);
    const scores = {}, peaks = {};
    for (const key of keys) {
      scores[key] = [];
      let best = null;
      for (let lag = 1; lag <= limit; lag++) {
        const x = ranks(rows.slice(limit - lag, end - lag).map(d => d[key]));
        let xx = 0, xy = 0;
        x.forEach((v, i) => { xx += v * v; xy += v * targets[i]; });
        const rho = xx && yy ? xy / Math.sqrt(xx * yy) : null;
        const item = {lag, rho};
        scores[key].push(item);
        if (lag >= minLag && rho !== null && (!best || Math.abs(rho) > Math.abs(best.rho))) best = item;
      }
      peaks[key] = best;
    }
    return {scores, peaks, limit, end};
  }

  return {labels, parse, analyze};
})();
