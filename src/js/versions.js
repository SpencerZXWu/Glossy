// One element per major version, starting with atomic number 39.
(function () {
  // Selected isotope mass number and neutral ground-state 4d, 5s occupations
  // after [Kr]. See NIST Atomic Spectra Handbook, table 1 for each element.
  const elements = [
    ["钇", "Yttrium", 89, 1, 2],
    ["锆", "Zirconium", 90, 2, 2],
    ["铌", "Niobium", 93, 4, 1],
    ["钼", "Molybdenum", 98, 5, 1],
    ["锝", "Technetium", 99, 5, 2],
    ["钌", "Ruthenium", 102, 7, 1],
    ["铑", "Rhodium", 103, 8, 1],
    ["钯", "Palladium", 106, 10, 0],
    ["银", "Silver", 107, 10, 1],
    ["镉", "Cadmium", 114, 10, 2],
  ];

  function elementFor(version) {
    const index = Number(String(version).split(".")[0]) - 3;
    if (!elements[index]) return null;
    const [name, english, mass, d, outer] = elements[index];
    const protons = 39 + index;
    return { name, english, protons, neutrons: mass - protons, shells: [2, 8, 18, 8 + d, outer].filter(Boolean) };
  }

  function versionTitle(version) {
    const element = elementFor(version);
    return element ? version + " " + element.name + " " + element.english : version;
  }

  versionTitle.elementFor = elementFor;
  if (typeof window !== "undefined") window.Glossy.versionTitle = versionTitle;
  else if (require.main === module) console.log(versionTitle(process.argv[2]));
  else module.exports = versionTitle;
})();
