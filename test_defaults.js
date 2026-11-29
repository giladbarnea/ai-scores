// Run on a clean URL, with or without page scripting enabled.
(async () => {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const models = [...document.querySelectorAll('input[name="model"]')];
  const levels = [...document.querySelectorAll('input[name="thinking-level"]')];
  const selected = () => models.filter(input => input.checked).map(input => input.value).sort().join(",");
  const expected = "fable-5-2,gemini-4-carbon,gemini-4-neon,gpt-6-2-astra,opus-5-5";
  assert(selected() === expected, `Default models must be exactly the requested five, got ${selected()}`);
  assert(levels.length === 6 && levels.every(input => input.checked), "Every thinking level must remain on by default");
  const plot = [...document.querySelectorAll('.plot[data-metric="aa-intelligence-index-v5-0-2"]')].find(plot => plot.getBoundingClientRect().width);
  const visible = [...plot.querySelectorAll('.marker')].filter(marker => getComputedStyle(marker).display !== "none");
  assert(visible.length === 22, `Default AA Index must show 22 published points, got ${visible.length}`);
  assert(!new URL(location.href).searchParams.has("models"), "The default URL must omit models");
  if (!document.body.classList.contains("zoomable")) return "No-JS defaults passed: five models, all levels, 22 points";
  assert(document.querySelector('.filter-summary').textContent === "5 models · all levels", "Default summary must describe the five-model view");
  document.querySelector('#models-all').click();
  assert(models.every(input => input.checked), "All must select every model");
  assert(new URL(location.href).searchParams.get('models').split(',').length === 11, "All must be explicit in the URL");
  document.querySelector('#models-none').click();
  assert(selected() === "" && new URL(location.href).searchParams.get('models') === "", "None must encode an explicit empty selection");
  models.forEach(input => { if (input.checked !== expected.split(',').includes(input.value)) input.click(); });
  assert(!new URL(location.href).searchParams.has('models'), "Returning to defaults must clean the URL");
  const navigate = async direction => {
    const changed = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    history[direction]();
    await changed;
  };
  history.pushState(null, '', '?models=');
  window.dispatchEvent(new PopStateEvent('popstate'));
  assert(selected() === '', "An explicit empty URL must restore no models");
  await navigate('back');
  assert(selected() === expected, "Back to an absent models parameter must restore defaults");
  await navigate('forward');
  assert(selected() === '', "Forward must restore the explicit empty selection");
  await navigate('back');
  history.pushState(null, '', `?models=${expected}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
  assert(selected() === expected && !new URL(location.href).searchParams.has('models'),
    "An explicit default list must restore the five models and canonicalize to a clean URL");
  return "Defaults passed: exact five, all levels, clean URL, All/None and Back/Forward";
})();
