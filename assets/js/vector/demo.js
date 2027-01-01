export function nationalExample(areas, period) {
  const days = {30:30, 90:90, 365:365, all:540}[period];
  return Object.entries(areas).flatMap(([province, area]) =>
    Object.keys(area.cities).map(city => {
      const seed = Number(city.replace('.', '')) * 7919;
      const scale = n => Math.floor(n * days / 540);
      const verified = 1 + scale(1 + seed % 11);
      const pending = scale((seed >> 3) % 5);
      const reported = scale((seed >> 6) % 7);
      return {province,city,verified,pending,reported,total:verified+pending+reported};
    }));
}
