// Coordinates are in model units. The tilted shell paths and the scale between
// releases are artistic conventions, not quantum orbitals or atomic radii.
(function () {
  const planes = [
    // Inclination, orientation, signed angular speed, precession speed
    [.76, -.31, .78, .082],
    [1.16, .74, -.57, -.061],
    [.94, -1.08, .41, .048],
    [1.21, -.64, -.32, .035],
    [.82, .38, .24, -.024],
  ];

  function build(element) {
    const { protons, neutrons, shells } = element;
    const size = 1 + (protons - 39) * .016;
    const layers = shells.map((count, i) => ({
      count, radius: 102 + 90 * i / (shells.length - 1), plane: planes[i],
    }));
    // Distribute nucleons around a solid core. Golden-angle sampling avoids
    // visible rows, and each layer has its own offset to break up seams.
    const particles = [];
    const mass = protons + neutrons;
    for (const [radius, count] of [[0, 1], [14, 12], [27, 28], [40, mass - 41]]) {
      for (let i = 0; i < count; i++) {
        const y = 1 - (2*i + 1) / count;
        const latitude = radius * Math.sqrt(1 - y*y);
        const phi = 2.39996323 * i + radius;
        particles.push({
          x: latitude * Math.cos(phi), y: radius * y, z: latitude * Math.sin(phi),
          proton: particles.length * protons % mass < protons,
        });
      }
    }
    return { size, layers, particles };
  }

  // Rotate the orbital plane about two axes, then apply camera yaw and pitch.
  function orbit(layer, time, yaw, pitch) {
    const [inc, angle, , rate] = layer.plane;
    const tilt = inc + .13 * Math.sin(time * rate * 3);
    const a = angle + rate * time;
    const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(tilt), st = Math.sin(tilt);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return phase => {
      const u = layer.radius * Math.cos(phase);
      const v = layer.radius * Math.sin(phase);
      const x = u * ca - v * ct * sa, y = u * sa + v * ct * ca, z = v * st;
      const depth = z * cy - x * sy;
      return { x: x * cy + z * sy, y: y * cp - depth * sp, z: y * sp + depth * cp };
    };
  }

  function project({ x, y, z }) {
    const scale = 820 / (820 - z);
    return { x: x * scale, y: y * scale, z, scale };
  }

  const model = { build, orbit, project };
  if (typeof window === "undefined") module.exports = model;
  else window.Glossy.atomModel = model;
})();
