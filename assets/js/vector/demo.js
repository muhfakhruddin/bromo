export function nationalExample(areas, period) {
  const days = {30:30, 90:90, 365:365, all:540}[period];
  return Object.entries(areas).flatMap(([province, area]) =>
    Object.keys(area.cities).map(city => {
      const seed = Number(city.replace('.', '')) * 7919;
      const scale = (n, offset) => Math.floor((n * days + offset % 540) / 540);
      const verified = 1 + scale(seed % 5,seed);
      const pending = scale((seed >> 3) % 3,seed >> 4);
      const reported = scale((seed >> 6) % 3,seed >> 8) + (seed % 31 === 0 ? scale(2 + seed % 13,seed) : 0);
      return {province,city,verified,pending,reported,total:verified+pending+reported};
    }));
}
