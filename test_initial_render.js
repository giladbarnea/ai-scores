// Run on a clean URL after navigation, with scripting enabled.
(async () => {
  if (document.readyState !== "complete") await new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  assert(document.body.classList.contains("zoomable"), "Initial-render timing requires the interactive charts");
  const navigation = performance.getEntriesByType("navigation")[0];
  const initialRender = navigation.domContentLoadedEventEnd - navigation.responseEnd;
  assert(initialRender > 0 && initialRender < 3000,
    `Initial chart rendering must finish within a generous 3 seconds, got ${(initialRender / 1000).toFixed(2)} seconds`);
  return `Initial interactive render completed in ${(initialRender / 1000).toFixed(2)} seconds`;
})();
