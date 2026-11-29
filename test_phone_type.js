// Run in the generated page with agent-browser eval --stdin.
(async () => {
  if (innerWidth >= 700) return "Phone typography applies below 700px";
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve))));
  document.querySelector("#models-all").click();
  document.querySelector("#levels-all").click();
  for (const mode of ["effort", "cost"]) {
    document.querySelector(`label[for="x-${mode}"]`).click();
    await settle();
    const intelligence = document.querySelector('[data-chart="aa-intelligence-index-v5-0-2"] > .plot');
    const names = [...intelligence.querySelectorAll(".name text, tspan.name")].filter(node => node.getBoundingClientRect().width);
    assert(names.some(node => node.textContent === "4 Hydrogen"), "Gemini's chart label must retain the model number beside its icon");
    assert(names.some(node => node.textContent === "6.2 Astra"), "GPT's chart label must omit GPT beside its icon");
    assert(intelligence.querySelectorAll(".lab-icon").length >= names.length, "Every compact model name must have a vector lab icon");
    const wrongSizes = [];
    for (const plot of document.querySelectorAll(".panel:not([hidden]) > .plot")) {
      const svg = plot.querySelector("svg.chart");
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      const ticks = [...svg.querySelectorAll(".effort-axis text, .fitted-effort-axis text, .cost-axis text, .fitted-cost-axis text")].filter(label => ["low", "medium", "high", "xhigh", "max"].includes(label.textContent) || label.textContent.startsWith("$"))
        .filter(label => label.getBoundingClientRect().width).map(label => label.getBoundingClientRect());
      assert(!ticks.some((first, index) => ticks.slice(index + 1).some(second =>
        Math.min(first.right, second.right) > Math.max(first.left, second.left)
        && Math.min(first.bottom, second.bottom) > Math.max(first.top, second.top))),
        `${plot.closest(".panel").querySelector("h3").textContent}: axis ticks must not overlap`);
      for (const label of svg.querySelectorAll("text, tspan")) {
        if (!label.getBoundingClientRect().width || !label.textContent.trim()) continue;
        const size = parseFloat(getComputedStyle(label).fontSize) * scale;
        if (Math.abs(size - 9) > 0.5) wrongSizes.push(`${plot.closest(".panel").querySelector("h3").textContent}: ${label.textContent} ${size.toFixed(1)}px`);
      }
    }
    assert(!wrongSizes.length, `${mode}: phone chart text must render at 9px (±0.5px as the SVG scales): ${wrongSizes.slice(0, 8).join(", ")}`);
  }
  document.querySelector('label[for="x-effort"]').click();
  await settle();
  return "Phone chart text is 9 CSS pixels (±0.5px) in both views";
})();
