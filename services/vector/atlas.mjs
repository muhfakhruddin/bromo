const periods = new Set(['30', '90', '365', 'all']);

export function fail(status, message) {
  throw Object.assign(new Error(message), {status,name:'VectorError'});
}

export async function atlas(db, period, preview) {
  if (!periods.has(period)) fail(400, 'Choose a valid observation period.');
  // Read the flag, stamp and eligible rows in one statement, even for empty periods.
  // Requires the CMS release_state migration before deployment.
  const {rows} = preview
    ? await db.query("select * from bromo_vector.summary((now() at time zone 'Asia/Jakarta')::date,$1)", [period])
    : await db.query(`select s.withdrawn, r.city, r.total, r.verified, r.pending, r.reported,
        (select max(published_at) from bromo_vector.releases) as stamp
      from bromo_vector.release_state s left join bromo_vector.releases r
        on not s.withdrawn and r.period=$1
      order by r.city`,[period]);
  if (!preview && typeof rows[0]?.withdrawn !== 'boolean') fail(503, 'Publication status unavailable.');
  const withdrawn = !preview && rows[0].withdrawn;
  const publishedAt = preview || withdrawn ? null : rows[0].stamp;
  return {
    hasReleases: preview || withdrawn || publishedAt != null, withdrawn, publishedAt,
    period, source: preview ? 'sandbox' : 'published',
    rows: rows.filter(row => row.city && !withdrawn).map(row => ({
      city: row.city, province: row.city.slice(0, 2), total: Number(row.total),
      reported: Number(row.reported), pending: Number(row.pending), verified: Number(row.verified)
    }))
  };
}
