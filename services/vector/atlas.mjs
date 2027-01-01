const periods = new Set(['30', '90', '365', 'all']);

export function fail(status, message) {
  throw Object.assign(new Error(message), {status,name:'VectorError'});
}

export async function atlas(db, period, preview) {
  if (!periods.has(period)) fail(400, 'Choose a valid observation period.');
  const {rows} = preview
    ? await db.query("select * from bromo_vector.summary((now() at time zone 'Asia/Jakarta')::date,$1)", [period])
    : await db.query('select * from bromo_vector.releases where period=$1 order by city', [period]);
  const hasReleases = preview || rows.length > 0 ||
    (await db.query('select exists(select 1 from bromo_vector.releases) as available')).rows[0].available;
  return {
    hasReleases, period, source: preview ? 'sandbox' : 'published',
    rows: rows.map(row => ({
      city: row.city, province: row.city.slice(0, 2), total: Number(row.total),
      reported: Number(row.reported), pending: Number(row.pending), verified: Number(row.verified)
    }))
  };
}
