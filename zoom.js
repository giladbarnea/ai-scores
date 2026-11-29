// Keep inactive SVG layouts out of the live document; large benchmark collections otherwise stall on resize.
(() => {
  const data = JSON.parse(document.getElementById("chart-data").textContent);
  const { layouts } = data;
  const modelInputs = data.models.map(model => document.getElementById(`show-${model.slug}`));
  const levelInputs = [...document.querySelectorAll('input[name="thinking-level"]')];
  const pointCache = new WeakMap();
  const entries = [...document.querySelectorAll("template[data-layout]")].map(template => ({
    template, plot: template.content.firstElementChild, layout: template.dataset.layout,
  }));
  let active;
  const panels = new Map([...document.querySelectorAll(".panel")].map(panel => [panel.dataset.chart, panel]));
  const versionFamilies = data.versions.map(family => ({ ...family, versions: family.versions.map(version => ({
    ...version, charts: version.charts.map(chart => ({ ...chart, panel: panels.get(chart.key) })),
  })) }));
  const versionOverrides = new Map();
  const versionDialog = document.getElementById("benchmark-versions");
  let versionCoverage = new Map();

  function mountLayout() {
    const layout = layouts.findLast(layout => innerWidth >= layout.minViewport).name;
    const mode = document.getElementById("x-cost").checked ? "cost" : "effort";
    const selection = `${layout} ${mode}`;
    if (selection === active) return false;
    for (const entry of entries) {
      if (entry.layout === layout && entry.plot.classList.contains(mode)) {
        entry.template.before(entry.plot);
        continue;
      }
      entry.template.content.append(entry.plot);
    }
    active = selection;
    return true;
  }

  // With a mouse, drag to zoom. On touch screens, hold still first so a quick swipe can still scroll.
  const dialog = document.getElementById("zoom");
  const plotHost = dialog.querySelector(".zoom-plot");
  const SVG = "http://www.w3.org/2000/svg";
  const MINIMUM_DRAG_PIXELS = 8;
  const LONG_PRESS_MILLISECONDS = 1000;
  const LONG_PRESS_TOLERANCE_PIXELS = 8;  // a finger that moves farther before the press completes is scrolling
  let drag = null;
  let press = null;
  let shown = null;

  document.body.classList.add("zoomable");

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function axesBox(plot) {
    const box = plot.getBoundingClientRect();
    const [left, top, width, height] = plot.dataset.axes.split(",").map(Number);
    return { x: box.left + box.width * left / 100, y: box.top + box.height * top / 100,
             width: box.width * width / 100, height: box.height * height / 100 };
  }

  function toData(metric, plot, axes, clientX, clientY) {
    const [xLow, xHigh] = plot.dataset.xLimits.split(",").map(Number);
    const [yLow, yHigh] = plot.dataset.yLimits?.split(",").map(Number) ?? metric.yRange;
    const fraction = clamp((clientX - axes.x) / axes.width, 0, 1);
    return {
      x: plot.dataset.mode === "cost" ? xLow * (xHigh / xLow) ** fraction : xLow + fraction * (xHigh - xLow),
      score: yHigh - clamp((clientY - axes.y) / axes.height, 0, 1) * (yHigh - yLow),
    };
  }

  function startDrag(plot, clientX, clientY) {
    const box = document.createElement("div");
    box.className = "selection";
    plot.append(box);
    document.body.classList.add("dragging");
    drag = { plot, box, startX: clientX, startY: clientY, endX: clientX, endY: clientY };
  }

  function endDrag() {
    const finished = drag;
    drag = null;
    finished.box.remove();
    document.body.classList.remove("dragging");
    return finished;
  }

  function cancelPress() {
    clearTimeout(press?.timer);
    press = null;
  }

  function pressAndHold(plot, event) {
    const { clientX, clientY } = event;
    press = { clientX, clientY, timer: setTimeout(() => {
      press = null;
      startDrag(plot, clientX, clientY);
      navigator.vibrate?.(10);
    }, LONG_PRESS_MILLISECONDS) };
  }

  document.addEventListener("pointerdown", event => {
    const plot = event.target.closest(".plot[data-metric]");
    if (!plot || !event.isPrimary) return;
    if (event.pointerType !== "mouse") return pressAndHold(plot, event);
    if (event.button !== 0) return;
    event.preventDefault();
    startDrag(plot, event.clientX, event.clientY);
  });

  // Once a touch selection starts, the finger draws the rectangle instead of scrolling the page.
  document.addEventListener("touchmove", event => { if (drag) event.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", event => { if (press || drag) event.preventDefault(); });
  document.addEventListener("pointercancel", () => {
    cancelPress();
    if (drag) endDrag();
  });

  document.addEventListener("pointermove", event => {
    if (press && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > LONG_PRESS_TOLERANCE_PIXELS) {
      cancelPress();
    }
    if (!drag) return;
    drag.endX = event.clientX;
    drag.endY = event.clientY;
    const plotBox = drag.plot.getBoundingClientRect();
    Object.assign(drag.box.style, {
      left: `${Math.min(drag.startX, drag.endX) - plotBox.left}px`,
      top: `${Math.min(drag.startY, drag.endY) - plotBox.top}px`,
      width: `${Math.abs(drag.endX - drag.startX)}px`,
      height: `${Math.abs(drag.endY - drag.startY)}px`,
    });
  });

  document.addEventListener("pointerup", () => {
    cancelPress();
    if (!drag) return;
    const finished = endDrag();
    const tooSmall = Math.abs(finished.endX - finished.startX) < MINIMUM_DRAG_PIXELS
      || Math.abs(finished.endY - finished.startY) < MINIMUM_DRAG_PIXELS;
    if (tooSmall) return;
    const metric = data.metrics[finished.plot.dataset.metric];
    const axes = axesBox(finished.plot);
    const topLeft = toData(metric, finished.plot, axes, Math.min(finished.startX, finished.endX), Math.min(finished.startY, finished.endY));
    const bottomRight = toData(metric, finished.plot, axes, Math.max(finished.startX, finished.endX), Math.max(finished.startY, finished.endY));
    const mode = finished.plot.dataset.mode;
    const points = selectedPoints(metric, mode, topLeft, bottomRight);
    if (!points.length) return;
    const selectedWidth = Math.min(Math.max(finished.startX, finished.endX), axes.x + axes.width)
      - Math.max(Math.min(finished.startX, finished.endX), axes.x);
    const selectedHeight = Math.min(Math.max(finished.startY, finished.endY), axes.y + axes.height)
      - Math.max(Math.min(finished.startY, finished.endY), axes.y);
    const sourceRatio = axes.width / axes.height;
    shown = { metric, points, mode, plot: finished.plot,
      aspectRatio: clamp(selectedWidth / selectedHeight, sourceRatio / 2, sourceRatio * 2) };
    dialog.showModal();
    dialog.focus();  // the close button would otherwise take focus and show its ring
    render();
  });

  function selectedPoints(metric, mode, topLeft, bottomRight) {
    const visible = data.models.filter(model =>
      model.slug in metric.scores && document.getElementById(`show-${model.slug}`).checked);
    return visible.flatMap(model => metric.scores[model.slug]
      .map((score, level) => ({ model, level, score, cost: metric.costs[model.slug]?.[level] }))
      .filter(point => point.score !== null && levelIsShown(data.levels[point.level])
        && (mode !== "cost" || Number.isFinite(point.cost))
        && (mode === "cost" ? point.cost : point.level) >= topLeft.x
        && (mode === "cost" ? point.cost : point.level) <= bottomRight.x
        && point.score <= topLeft.score && point.score >= bottomRight.score));
  }

  function scaleTicks(low, high, minimumStep = 0, maximumStep = Infinity, bounds = [-Infinity, Infinity]) {
    const rawStep = (high - low) / 5;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const roundedStep = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(candidate => candidate >= rawStep);
    const step = clamp(roundedStep, minimumStep, maximumStep);
    const first = Math.max(bounds[0], Math.floor(low / step) * step);
    const last = Math.min(bounds[1], Math.ceil(high / step) * step);
    const decimals = (String(Number(step.toFixed(10))).split(".")[1] || "").length;
    const values = [];
    for (let index = Math.ceil(first / step - 1e-9); index <= last / step + 1e-9; index += 1) values.push(index * step);
    return { low: first, high: last, values, decimals };
  }

  function fittedScoreTicks(metric, points) {
    const scores = points.map(point => point.score);
    const low = Math.min(...scores);
    const high = Math.max(...scores);
    const padding = Math.max((high - low) * 0.04, Math.min(metric.tickStep * 0.15, (high - low) * 0.25), 0.5, 1.5 * 10 ** -metric.decimals);
    const ticks = scaleTicks(low - padding, high + padding, 10 ** -metric.decimals, metric.tickStep, metric.yRange);
    if (ticks.low === metric.yRange[0] && ticks.high === metric.yRange[1]) return null;
    return ticks;
  }

  function fittedCostTicks(allPoints, points, bounds) {
    const allCosts = allPoints.map(point => point.cost);
    const decades = Math.log10(Math.max(...allCosts) / Math.min(...allCosts));
    const multiples = decades <= 1.5 ? [1, 2, 5] : decades <= 2.5 ? [1, 3] : [1];
    const candidates = [];
    for (let power = Math.floor(Math.log10(bounds[0])) - 1; power <= Math.ceil(Math.log10(bounds[1])) + 1; power += 1) {
      candidates.push(...multiples.map(multiple => Number((multiple * 10 ** power).toPrecision(12))));
    }
    const costs = points.map(point => point.cost);
    const low = Math.max(bounds[0], candidates.findLast(value => value < Math.min(...costs)));
    const high = Math.min(bounds[1], candidates.find(value => value > Math.max(...costs)));
    return { low, high, values: candidates.filter(value => value >= low && value <= high) };
  }

  function fittedAxes(metric, allPoints, points, costMode, limits, bounds) {
    const scoreTicks = points.length ? fittedScoreTicks(metric, points) : null;
    const costTicks = costMode && points.length ? fittedCostTicks(allPoints, points, limits) : null;
    const levels = points.map(point => point.level);
    const first = Math.min(...levels);
    const last = Math.max(...levels);
    const effortTicks = !costMode && points.length ? { low: first - 0.85, high: last + 0.9,
      values: Array.from({ length: last - first + 1 }, (_, index) => first + index) } : null;
    const [xLow, xHigh] = costTicks ? [costTicks.low, costTicks.high] : effortTicks ? [effortTicks.low, effortTicks.high] : limits;
    const [yLow, yHigh] = scoreTicks ? [scoreTicks.low, scoreTicks.high] : metric.yRange;
    const x = value => bounds.left + (costMode ? Math.log10(value / xLow) / Math.log10(xHigh / xLow)
      : (value - xLow) / (xHigh - xLow)) * bounds.width;
    const y = score => bounds.top + (yHigh - score) / (yHigh - yLow) * bounds.height;
    return { scoreTicks, costTicks, effortTicks, x, y };
  }

  // Spread sorted positions so neighbors sit at least minimumGap apart, each crowded group centered on its mean.
  function spread(positions, minimumGap) {
    const layout = group => {
      const center = group.reduce((sum, value) => sum + value, 0) / group.length;
      return group.map((_, offset) => center + (offset - (group.length - 1) / 2) * minimumGap);
    };
    const groups = [];
    for (const position of [...positions].sort((a, b) => a - b)) {
      groups.push([position]);
      while (groups.length > 1 && layout(groups.at(-1))[0] - layout(groups.at(-2)).at(-1) < minimumGap) {
        groups.splice(-2, 2, [...groups.at(-2), ...groups.at(-1)]);
      }
    }
    return groups.flatMap(layout);
  }

  function element(parent, name, attributes, style = {}) {
    const node = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    Object.assign(node.style, style);
    parent.append(node);
    return node;
  }

  function formatCost(value) {
    return value >= 1000 ? `$${Number((value / 1000).toPrecision(3))}k` : `$${Number(value.toPrecision(3))}`;
  }

  function render() {
    const { metric, points, mode, plot, aspectRatio } = shown;
    const costMode = mode === "cost";
    const levels = points.map(point => point.level);
    const firstLevel = Math.min(...levels);
    const lastLevel = Math.max(...levels);
    const scores = points.map(point => point.score);
    const models = data.models.filter(model => points.some(point => point.model === model));
    const format = score => score.toFixed(metric.decimals);
    const costs = points.map(point => point.cost);

    dialog.querySelector("h3").textContent = metric.name;
    dialog.querySelector(".zoom-unit").textContent = metric.unit;
    const range = costMode ? `${formatCost(Math.min(...costs))} to ${formatCost(Math.max(...costs))} · ${metric.costUnit}`
      : `${data.levels[firstLevel]} to ${data.levels[lastLevel]}`;
    dialog.querySelector(".zoom-range").textContent = `${range} · scores ${format(Math.min(...scores))} to ${format(Math.max(...scores))}`;
    plotHost.replaceChildren();
    const narrow = plotHost.clientWidth < 520;
    const labelScale = narrow ? 1 : 1.5;
    const margin = { left: narrow ? 34 : 60, right: costMode ? 16 : narrow ? 112 : 200, top: 16, bottom: 44 };
    const axesWidth = Math.min(plotHost.clientWidth - margin.left - margin.right,
      (plotHost.clientHeight - margin.top - margin.bottom) * aspectRatio);
    const bounds = { left: margin.left, top: margin.top, width: axesWidth, height: axesWidth / aspectRatio };
    const width = bounds.width + margin.left + margin.right;
    const height = bounds.height + margin.top + margin.bottom;
    const chart = document.createElement("div");
    chart.className = "zoom-chart";
    chart.dataset.mode = mode;
    Object.assign(chart.style, { width: `${width}px`, height: `${height}px` });
    plotHost.append(chart);
    const svg = element(chart, "svg", { viewBox: `0 0 ${width} ${height}` });
    const limits = plot.dataset.fullXLimits.split(",").map(Number);
    const allPoints = plotPoints(plot, metric);
    const axes = fittedAxes(metric, allPoints, points, costMode, limits, bounds);
    const { x, y } = axes;
    const ticks = axes.scoreTicks ?? scaleTicks(...metric.yRange, metric.tickStep, metric.tickStep, metric.yRange);
    const costTicks = axes.costTicks;
    const pointX = point => x(costMode ? point.cost : point.level);
    const text = { fontFamily: "inherit", fontSize: narrow ? "13px" : "15px" };
    element(element(svg, "defs", {}), "clipPath", { id: "zoom-bounds" });
    element(svg.querySelector("clipPath"), "rect", { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height });

    for (const value of ticks.values) {
      element(svg, "line", { x1: margin.left, x2: width - margin.right, y1: y(value), y2: y(value) },
        { stroke: "var(--grid)", strokeWidth: "1" });
      element(svg, "text", { x: margin.left - 12, y: y(value), "text-anchor": "end", "dominant-baseline": "middle" },
        { ...text, fill: "var(--ink-3)" }).textContent = value.toFixed(ticks.decimals);
    }
    element(svg, "line", { x1: costMode ? margin.left : x(firstLevel - 0.35),
      x2: costMode ? width - margin.right : x(lastLevel + 0.35), y1: y(ticks.low), y2: y(ticks.low) },
      { stroke: "var(--baseline)", strokeWidth: "1" });
    const horizontalTicks = costMode ? costTicks.values : axes.effortTicks.values;
    for (const value of horizontalTicks) {
      const tickY = costMode ? height - margin.bottom + 28
        : effortTickY(plot.querySelector(".effort-axis"), value, height - margin.bottom + 20, narrow ? 13 / 9 : 1);
      element(svg, "text", { x: x(value), y: tickY, "text-anchor": "middle" },
        { ...text, fill: "var(--ink-3)" }).textContent = costMode ? formatCost(value) : data.levels[value];
    }

    for (const model of models) {
      const own = points.filter(point => point.model === model);
      for (const [from, to] of own.slice(0, -1).map((point, index) => [point, own[index + 1]])) {
        if (to.level !== from.level + 1) continue;
        element(svg, "line", { x1: pointX(from), y1: y(from.score), x2: pointX(to), y2: y(to.score) },
          { stroke: `var(--${model.color})`, strokeWidth: "3", strokeLinecap: "round", opacity: costMode ? ".35" : "1" });
      }
    }
    const markers = [];
    for (const point of points) {
      const estimated = metric.estimated.some(([slug, level]) => slug === point.model.slug && level === point.level);
      const position = { x: pointX(point), y: y(point.score) };
      const radius = 6.5;
      const marker = element(svg, "circle", { cx: position.x, cy: position.y, r: radius,
        "data-model": point.model.slug, "data-level": data.levels[point.level] }, {
        fill: estimated ? "var(--surface)" : `var(--${point.model.color})`,
        stroke: estimated ? `var(--${point.model.color})` : "var(--surface)",
        strokeWidth: "2",
      });
      element(marker, "title", {}).textContent = costMode ? `${describeCostPoint(point, metric)} · ${metric.costUnit}`
        : `${point.model.name} ${data.levels[point.level]}: ${format(point.score)}`;
      const original = allPoints.find(original => original.model === point.model && original.level === point.level);
      const source = costMode ? original.target : original.ring.parentElement;
      const tip = source.querySelector(".tip").cloneNode(true);
      tip.querySelector(".beaten")?.remove();
      for (const row of tip.querySelectorAll(".row")) {
        if (!costMode && !row.classList.contains(`m-${point.model.slug}`)) row.remove();
      }
      const target = document.createElement("span");
      target.className = `cost-point m-${point.model.slug}`;
      target.dataset.level = data.levels[point.level];
      Object.assign(target.style, { left: `${100 * position.x / width}%`, top: `${100 * position.y / height}%` });
      target.append(tip);
      chart.append(target);
      markers.push({ ...point, ...position, estimated, marker, symbol: marker, radius, target });
    }
    if (costMode) drawDominance(svg, metric, markers, "dominance-zoom");
    else markers.forEach(registerPointTooltip);
    const templates = element(svg, "g", {}, { visibility: "hidden" });
    const scoreTemplate = element(element(templates, "g", { class: "end" }), "text", { x: x(lastLevel + 0.32) },
      { fontSize: `${9.5 * labelScale}px`, fontWeight: "500", fill: "var(--ink-1)" });
    scoreTemplate.textContent = format(Math.max(...scores));
    element(element(templates, "g", { class: "name" }), "text", { x: x(lastLevel + 0.32) + 5 + scoreTemplate.getBBox().width },
      { fontFamily: "Menlo, monospace", fontSize: `${9 * labelScale}px`, fill: "var(--ink-3)" });
    filteredLabels(chart, metric, markers, labelScale);
    decorateLabIcons(chart);
    templates.remove();
  }

  function levelIsShown(level) {
    return document.getElementById(`level-${level}`).checked;
  }

  function plotPoints(plot, metric) {
    if (pointCache.has(plot)) return pointCache.get(plot);
    const points = data.models.flatMap(model => [...plot.querySelectorAll(`.marker.m-${model.slug}`)].map(marker => {
      const level = data.levels.indexOf(marker.dataset.level);
      const symbol = marker.querySelector("use");
      const originalX = Number(symbol.getAttribute("x"));
      const originalY = Number(symbol.getAttribute("y"));
      return { model, level, score: metric.scores[model.slug][level], cost: metric.costs[model.slug]?.[level], marker, symbol,
        x: originalX, originalX, y: originalY, originalY, radius: data.markerRadius,
        estimated: metric.estimated.some(([slug, index]) => slug === model.slug && index === level),
        target: plot.querySelector(`.cost-point.m-${model.slug}[data-level="${data.levels[level]}"]`),
        ring: plot.querySelector(`.column[data-level="${data.levels[level]}"] .ring.m-${model.slug}`) };
    }));
    pointCache.set(plot, points);
    return points;
  }

  function effortTickY(axis, level, baseline, scale = 1) {
    const labels = [...axis.querySelectorAll("text")];
    const top = Math.min(...labels.map(label => Number(label.getAttribute("y"))));
    const label = labels.find(label => label.textContent === data.levels[level]);
    return (baseline ?? top) + (Number(label.getAttribute("y")) - top) * scale;
  }

  function renderAxisTicks(plot, svg, axis, ticks, position, start, end) {
    const horizontal = axis !== "score";
    const originalAxis = svg.querySelector(`.${axis}-axis`);
    const existing = svg.querySelector(`.fitted-${axis}-axis`);
    const limitKey = horizontal ? "xLimits" : "yLimits";
    if (!ticks) {
      if (!existing) return;
      existing.remove();
      originalAxis.style.display = "";
      if (!horizontal) delete plot.dataset.yLimits;
      return;
    }
    const limits = `${ticks.low},${ticks.high}`;
    const values = ticks.values.join(",");
    if (plot.dataset[limitKey] === limits && existing?.dataset.values === values) return;
    existing?.remove();
    plot.dataset[limitKey] = limits;
    originalAxis.style.display = "none";
    const fittedAxis = element(svg, "g", { class: `fitted-${axis}-axis`, "data-values": values });
    originalAxis.after(fittedAxis);
    const template = originalAxis.querySelector("text");
    const textStyle = template.getAttribute("style");
    const costLabels = axis === "cost" && Number(svg.querySelector("clipPath rect").getAttribute("width")) < 144
      ? new Set(Array.from({ length: 3 }, (_, index) => ticks.values[Math.round(index * (ticks.values.length - 1) / 2)])) : null;
    for (const value of ticks.values) {
      const offset = position(value);
      if (axis !== "effort") element(fittedAxis, "line", horizontal ? { x1: offset, x2: offset, y1: start, y2: end }
        : { x1: start, x2: end, y1: offset, y2: offset },
        { stroke: "var(--grid)", strokeWidth: ".7", strokeLinecap: "square" });
      const tickY = axis === "effort" ? effortTickY(originalAxis, value) : template.getAttribute("y");
      element(fittedAxis, "text", horizontal ? { x: offset, y: tickY, style: textStyle }
        : { x: start - 5, y: offset, "dominant-baseline": "central", style: textStyle })
        .textContent = axis === "effort" ? data.levels[value] : horizontal ? (!costLabels || costLabels.has(value) ? formatCost(value) : "")
          : value.toFixed(ticks.decimals).replace("-", "−");
    }
    if (axis === "cost") fittedAxis.append(originalAxis.querySelector(".cost-unit").cloneNode(true));
  }

  function fitAxes(plot, metric, allPoints, points) {
    const svg = plot.querySelector("svg.chart");
    const { x, y, width, height } = svg.querySelector("clipPath rect");
    const left = x.baseVal.value;
    const top = y.baseVal.value;
    const axesWidth = width.baseVal.value;
    const axesHeight = height.baseVal.value;
    const costMode = plot.dataset.mode === "cost";
    plot.dataset.fullXLimits ??= plot.dataset.xLimits;
    const limits = plot.dataset.fullXLimits.split(",").map(Number);
    const axes = fittedAxes(metric, allPoints, points, costMode, limits,
      { left, top, width: axesWidth, height: axesHeight });
    const { scoreTicks, effortTicks, x: effortPosition, y: scorePosition } = axes;
    renderAxisTicks(plot, svg, "score", scoreTicks, scorePosition, left, left + axesWidth);
    const costTicks = axes.costTicks && (axes.costTicks.low !== limits[0] || axes.costTicks.high !== limits[1]) ? axes.costTicks : null;
    const costPosition = axes.x;
    if (costMode) renderAxisTicks(plot, svg, "cost", costTicks, costPosition, top, top + axesHeight);
    if (effortTicks) {
      renderAxisTicks(plot, svg, "effort", effortTicks, effortPosition, top, top + axesHeight);
      svg.querySelector(".effort-baseline path").setAttribute("d", `M${effortPosition(effortTicks.values[0] - 0.35)},${top + axesHeight} H${effortPosition(effortTicks.values.at(-1) + 0.35)}`);
      for (const column of plot.querySelectorAll(".column")) {
        const level = data.levels.indexOf(column.dataset.level);
        Object.assign(column.style, { left: `${100 * effortPosition(level - 0.5) / svg.viewBox.baseVal.width}%`,
          width: `${100 * (effortPosition(level + 0.5) - effortPosition(level - 0.5)) / svg.viewBox.baseVal.width}%` });
      }
    }
    if (!costTicks && !effortTicks) plot.dataset.xLimits = plot.dataset.fullXLimits;
    for (const point of points) {
      const pointX = costTicks ? costPosition(point.cost) : effortTicks ? effortPosition(point.level) : point.originalX;
      const pointY = scoreTicks ? scorePosition(point.score) : point.originalY;
      if (pointX === point.x && pointY === point.y) continue;
      point.x = pointX;
      point.y = pointY;
      point.symbol.setAttribute("x", point.x);
      point.symbol.setAttribute("y", point.y);
      if (point.target) Object.assign(point.target.style, { left: `${100 * point.x / svg.viewBox.baseVal.width}%`,
        top: `${100 * point.y / svg.viewBox.baseVal.height}%` });
      if (point.ring) point.ring.style.top = `${100 * (point.y - top) / axesHeight}%`;
    }
    return Boolean(scoreTicks || costTicks || (effortTicks && `${effortTicks.low},${effortTicks.high}` !== plot.dataset.fullXLimits));
  }

  const labIcons = data.labIcons;
  const compactName = name => name.startsWith("MAI ") ? name : "\u2003" + name.replace(/^(GPT-|Gemini )/, "");

  function decorateLabIcons(plot) {
    const labels = [...plot.querySelectorAll(".name text, tspan.name")]
      .filter(text => text.textContent.startsWith("\u2003") && text.getClientRects().length)
      .map(text => {
        const style = getComputedStyle(text);
        return { text, start: text.getStartPositionOfChar(0), anchor: style.textAnchor, fontSize: parseFloat(style.fontSize) };
      });
    for (const { text, start, anchor, fontSize } of labels) {
      const model = data.models.find(model => text.closest(".m-" + model.slug)
        || text.parentElement.dataset.model === model.slug);
      const lab = model.name.startsWith("GPT-") ? "openai" : model.name.startsWith("Gemini ") ? "googlegemini"
        : "anthropic";
      const icon = element(text.ownerSVGElement, "svg", { x: start.x, y: start.y - fontSize * 0.76, width: fontSize * 0.8, height: fontSize * 0.8,
        viewBox: "0 0 24 24", class: "lab-icon", "aria-hidden": "true" }, { fill: "var(--ink-3)" });
      if (text.tagName === "tspan") text.parentElement.before(icon);
      else text.before(icon);
      text.textContent = text.textContent.slice(1);
      if (anchor !== "end") text.setAttribute("dx", Number(text.getAttribute("dx") || 0) + fontSize);
      element(icon, "path", { d: labIcons[lab] });
    }
  }

  function filteredLabels(plot, metric, points, labelScale = 1) {
    const svg = plot.querySelector("svg");
    const group = element(svg, "g", { class: "filtered-labels" });
    const costMode = plot.dataset.mode === "cost";
    const ends = data.models.map(model => points.filter(point => point.model === model)
      .sort((first, second) => costMode ? first.cost - second.cost : first.level - second.level).at(-1)).filter(Boolean);
    if (costMode) return filteredCostLabels(svg, group, metric, ends, labelScale);
    const scoreTemplate = svg.querySelector(".end text");
    const nameTemplate = svg.querySelector(".name text");
    const labelX = Number(scoreTemplate.getAttribute("x"));
    ends.sort((first, second) => first.y - second.y);
    const heights = spread(ends.map(point => point.y), data.endLabelGap * labelScale);
    const bounds = svg.querySelector("clipPath rect");
    const top = Number(bounds.getAttribute("y")) + 6;
    const bottom = Number(bounds.getAttribute("y")) + Number(bounds.getAttribute("height")) - 6;
    const offset = Math.max(top - heights[0], Math.min(0, bottom - heights.at(-1)));
    ends.forEach((point, index) => {
      element(group, "path", { d: `M${point.x + 5},${point.y} L${labelX - 4},${heights[index] + offset}` },
        { stroke: "var(--baseline)", strokeWidth: "0.6", fill: "none" });
      for (const [role, template, value] of [["end", scoreTemplate, point.score.toFixed(metric.decimals)],
                                           ["name", nameTemplate, compactName(point.model.name)]]) {
        const parent = element(group, "g", { class: `${role} m-${point.model.slug}`, "data-level": data.levels[point.level] });
        const label = template.cloneNode(true);
        label.removeAttribute("dx");
        label.setAttribute("y", heights[index] + offset);
        label.setAttribute("dominant-baseline", "middle");
        label.textContent = value;
        parent.append(label);
      }
    });
    filteredMeeting(group, metric, points, ends);
  }

  function filteredCostLabels(svg, group, metric, ends, labelScale) {
    const bounds = svg.querySelector("clipPath rect");
    const left = Number(bounds.getAttribute("x")) + 4;
    const right = left + Number(bounds.getAttribute("width")) - 8;
    ends.sort((first, second) => first.y - second.y);
    const heights = spread(ends.map(point => point.y - 8 * labelScale), data.endLabelGap * labelScale);
    const top = Number(bounds.getAttribute("y")) + 8;
    const bottom = top + Number(bounds.getAttribute("height")) - 16;
    const offset = Math.max(top - heights[0], Math.min(0, bottom - heights.at(-1)));
    ends.forEach((point, index) => {
      const label = element(group, "text", { x: point.x + 7, y: heights[index] + offset, "dominant-baseline": "middle",
        "data-level": data.levels[point.level], "data-model": point.model.slug },
        { fontSize: `${9.5 * labelScale}px`, fontWeight: "500", fill: "var(--ink-1)", stroke: "var(--surface)",
          strokeWidth: "3px", paintOrder: "stroke", strokeLinejoin: "round" });
      label.textContent = point.score.toFixed(metric.decimals);
      element(label, "tspan", { dx: "5", class: "name" }, { fontFamily: "Menlo, monospace", fontSize: `${9 * labelScale}px`, fontWeight: "400",
        fill: "var(--ink-3)" }).textContent = compactName(point.model.name);
      const box = label.getBBox();
      const x = clamp(point.x + 7, left, right - box.width);
      label.setAttribute("x", x);
      const nearX = clamp(point.x, x, x + box.width);
      const nearY = clamp(point.y, box.y, box.y + box.height);
      if (Math.hypot(nearX - point.x, nearY - point.y) <= 12) return;
      const leader = element(group, "path", { d: `M${point.x},${point.y} L${nearX},${nearY}` },
        { stroke: "var(--baseline)", strokeWidth: ".6", fill: "none" });
      label.before(leader);
    });
  }

  function filteredMeeting(group, metric, points, ends) {
    const models = data.models.filter(model => document.getElementById(`show-${model.slug}`).checked);
    if (models.length !== 2) return;
    const first = points.filter(point => point.model === models[0]);
    const second = points.filter(point => point.model === models[1]);
    const pairs = first.flatMap(from => second.map(to => [from, to]));
    pairs.sort(([firstFrom, firstTo], [secondFrom, secondTo]) =>
      Math.abs(firstFrom.score - firstTo.score) - Math.abs(secondFrom.score - secondTo.score));
    if (!pairs.length || pairs[0][0].level === pairs[0][1].level) return;
    const [from, to] = pairs[0];
    element(group, "line", { x1: from.x, x2: to.x, y1: Math.max(from.y, to.y), y2: Math.max(from.y, to.y) },
      { stroke: "var(--ink-3)", strokeWidth: "0.9", strokeDasharray: "2.5 2.5", opacity: "0.8" });
    for (const point of [from, to]) {
      const start = group.ownerSVGElement.querySelector(`.start.m-${point.model.slug}`);
      if (ends.includes(point) || (point === points.find(other => other.model === point.model)
        && start && getComputedStyle(start).display !== "none")) continue;
      element(group, "text", { x: point.x, y: point.y - 9, "text-anchor": "middle" },
        { fontSize: "9.5px", fontWeight: "500", fill: "var(--ink-1)", stroke: "var(--surface)",
          strokeWidth: "3px", paintOrder: "stroke" }).textContent = point.score.toFixed(metric.decimals);
    }
  }

  function beats(winner, loser) {
    return winner.cost <= loser.cost && winner.score >= loser.score
      && (winner.cost < loser.cost || winner.score > loser.score);
  }

  function describeCostPoint(point, metric) {
    return `${point.model.name} ${data.levels[point.level]}: ${point.score.toFixed(metric.decimals)} at ${formatCost(point.cost)}`;
  }

  function positionCostTip(target, event, anchors = [target]) {
    const tip = target.querySelector(".tip");
    const { width, height } = tip.getBoundingClientRect();
    const bounds = anchors.map(anchor => anchor.getBoundingClientRect());
    const below = Math.max(...bounds.map(box => box.bottom)) + 8;
    const above = Math.min(...bounds.map(box => box.top)) - height - 8;
    const top = below + height + 12 <= innerHeight ? below : above;
    tip.style.left = `${clamp(event.clientX + 12, 12, document.documentElement.clientWidth - width - 12)}px`;
    tip.style.top = `${clamp(top, 12, innerHeight - height - 12)}px`;
  }

  function registerPointTooltip(point) {
    const highlight = (active, event, anchors = [point.marker]) => {
      point.target.classList.toggle("dominance-hover", active);
      if (active) positionCostTip(point.target, event, anchors);
    };
    dominanceInteractions.set(point.marker, highlight);
    dominanceInteractions.set(point.target, highlight);
  }

  document.addEventListener("pointerover", event => {
    const target = event.target.closest(".cost-point");
    if (target) positionCostTip(target, event);
  });

  const dominanceInteractions = new WeakMap();
  let activeDominance = null;
  let dominancePress = null;

  function clearDominance() {
    activeDominance?.(false);
    activeDominance = null;
  }

  function showDominance(highlight, event) {
    clearDominance();
    highlight(true, event);
    activeDominance = highlight;
  }

  function dominanceAt(target) {
    return dominanceInteractions.get(target.closest(".cost-point, .dominance-hit, .cost-marker, circle[data-model]"));
  }

  document.addEventListener("pointerover", event => {
    if (event.pointerType !== "mouse") return;
    const highlight = dominanceAt(event.target);
    if (highlight && highlight !== activeDominance) showDominance(highlight, event);
  });

  document.addEventListener("pointerout", event => {
    if (event.pointerType !== "mouse") return;
    const next = event.relatedTarget instanceof Element ? dominanceAt(event.relatedTarget) : null;
    if (next !== activeDominance) clearDominance();
  });

  document.addEventListener("pointerdown", event => {
    const highlight = dominanceAt(event.target);
    if (highlight !== activeDominance) clearDominance();
    dominancePress = highlight ? { highlight, x: event.clientX, y: event.clientY, time: performance.now() } : null;
  });

  document.addEventListener("pointermove", event => {
    if (dominancePress && Math.hypot(event.clientX - dominancePress.x, event.clientY - dominancePress.y) > LONG_PRESS_TOLERANCE_PIXELS) {
      dominancePress = null;
    }
  });

  document.addEventListener("pointerup", event => {
    const pressed = dominancePress;
    dominancePress = null;
    if (!pressed || event.pointerType === "mouse" || performance.now() - pressed.time >= LONG_PRESS_MILLISECONDS) return;
    showDominance(pressed.highlight, event);
  });

  document.addEventListener("pointercancel", () => { dominancePress = null; });
  window.addEventListener("scroll", clearDominance, { passive: true });

  function drawDominance(svg, metric, points, arrowId) {
    clearDominance();
    svg.querySelector(".dominance-links")?.remove();
    svg.parentElement.querySelector(":scope > .dominance-hit-layer")?.remove();
    const unbeaten = points.filter(point => !points.some(other => beats(other, point)));
    const beaten = points.filter(point => !unbeaten.includes(point));
    for (const point of points) {
      registerPointTooltip(point);
      const dominated = beaten.includes(point);
      const color = `var(--${point.model.color})`;
      point.marker.classList.add("cost-marker");
      point.marker.classList.remove("highlighted");
      point.marker.classList.toggle("dominated", dominated);
      point.target?.classList.toggle("dominated", dominated);
      point.marker.style.transformOrigin = `${point.x}px ${point.y}px`;
      point.symbol.style.fill = point.estimated ? "var(--surface)" : color;
      point.symbol.style.stroke = point.estimated ? color : "none";
    }
    if (!beaten.length) return;
    const links = element(svg, "g", { class: "dominance-links" });
    points[0].marker.before(links);
    const hits = element(svg.parentElement, "svg", { class: "dominance-hit-layer", viewBox: svg.getAttribute("viewBox"),
      "aria-hidden": "true" });
    const arrow = element(element(links, "defs", {}), "marker", { id: arrowId, viewBox: "0 0 10 10", refX: "9", refY: "5",
      markerWidth: "5", markerHeight: "5", orient: "auto", markerUnits: "userSpaceOnUse" });
    element(arrow, "path", { d: "M0,0 L10,5 L0,10 Z", fill: "var(--ink-3)" });

    for (const loser of beaten) {
      // These SVG coordinates already include the logarithmic cost scale and the layout's aspect ratio.
      const distance = point => (point.x - loser.x) ** 2 + (point.y - loser.y) ** 2;
      const winner = unbeaten.filter(point => beats(point, loser))
        .reduce((nearest, point) => distance(point) < distance(nearest) ? point : nearest);
      const angle = Math.atan2(winner.y - loser.y, winner.x - loser.x);
      const limit = Math.sqrt(distance(winner)) / 3;
      const inset = (point, direction) => {
        const offset = direction * Math.min(point.radius + 2, limit);
        return `${point.x + Math.cos(angle) * offset},${point.y + Math.sin(angle) * offset}`;
      };
      const path = `M${inset(loser, 1)} L${inset(winner, -1)}`;
      const winnerDescription = describeCostPoint(winner, metric);
      const description = `${winnerDescription} beats ${describeCostPoint(loser, metric)}`;
      const relation = { "data-loser-model": loser.model.slug, "data-loser-level": data.levels[loser.level],
        "data-winner-model": winner.model.slug, "data-winner-level": data.levels[winner.level] };
      const line = element(links, "path", { class: "dominance-link", d: path, "marker-end": `url(#${arrowId})`,
        ...relation, role: "img", "aria-label": description });
      const hit = element(hits, "path", { class: "dominance-hit", d: path, ...relation });
      if (loser.target) {
        const note = document.createElement("span");
        note.className = "beaten";
        note.textContent = `Beaten by ${winnerDescription}`;
        loser.target.querySelector(".tip").append(note);
      } else {
        element(hit, "title", {}).textContent = description;
      }
      const tooltip = dominanceInteractions.get(loser.marker);
      const highlight = (active, event) => {
        for (const node of [line, loser.marker, winner.marker]) node.classList.toggle("highlighted", active);
        tooltip(active, event, [loser.marker, winner.marker]);
      };
      dominanceInteractions.set(hit, highlight);
      dominanceInteractions.set(loser.marker, highlight);
      if (loser.target) dominanceInteractions.set(loser.target, highlight);
    }
  }

  function updateCostDominance(plot, metric, allPoints, points) {
    for (const point of allPoints) {
      point.target.classList.remove("dominance-hover");
      point.target.querySelector(".beaten")?.remove();
    }
    drawDominance(plot.querySelector("svg.chart"), metric, points, `dominance-chart-${plot.dataset.metric}`);
  }

  function updateVersions(models) {
    versionCoverage = new Map([...panels.values()].map(panel => {
      const plot = panel.querySelector(":scope > .plot");
      const marks = [...plot.querySelectorAll(".marker, .bar")].filter(mark => levelIsShown(mark.dataset.level));
      const present = models.filter(model => marks.some(mark => mark.classList.contains(`m-${model.slug}`)));
      panel.hidden = !present.length;
      return [panel, present];
    }));
    for (const family of versionFamilies) {
      const available = chart => versionCoverage.get(chart.panel).length;
      const current = family.versions.find(version => version.charts.some(available));
      const override = family.versions.flatMap(version => version.charts)
        .find(chart => chart.key === versionOverrides.get(family.name) && available(chart));
      for (const [index, version] of family.versions.entries()) {
        for (const chart of version.charts) {
          const { panel } = chart;
          panel.hidden = !available(chart) || (override ? chart !== override : version !== current);
          if (panel.hidden) continue;
          panel.dataset.temporary = String(Boolean(override));
          let controls = panel.querySelector(".version-controls");
          if (!controls) {
            controls = document.createElement("div");
            controls.className = "version-controls";
            panel.querySelector("figcaption").append(controls);
          }
          controls.replaceChildren();
          if (index > 0) {
            const label = document.createElement("span");
            label.className = "old-version";
            label.textContent = "Older version";
            label.title = "Different tasks or scoring. Scores are not comparable across benchmark versions.";
            controls.append(label);
          }
          if (override) {
            const reset = document.createElement("button");
            reset.type = "button";
            reset.className = "version-reset";
            reset.textContent = "Back to latest available";
            reset.addEventListener("click", () => {
              versionOverrides.delete(family.name);
              renderCharts();
              current.charts.find(available).panel.scrollIntoView({ block: "nearest" });
            });
            controls.append(document.createTextNode("Temporary view · "), reset);
          }
          const earlier = family.versions.slice(index + 1).flatMap(version => version.charts).filter(available);
          if (!earlier.length) continue;
          const notice = document.createElement("button");
          notice.type = "button";
          notice.className = "older-versions";
          notice.setAttribute("aria-haspopup", "dialog");
          notice.textContent = "Some of the selected models have scores in older versions";
          const open = () => showVersions(family, earlier);
          notice.addEventListener("click", open);
          notice.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") open(); });
          controls.append(notice);
        }
      }
    }
    for (const section of document.querySelectorAll("main > section")) section.hidden = !section.querySelector(".panel:not([hidden])");
  }

  function showVersions(family, earlier) {
    if (versionDialog.open) return;
    const list = versionDialog.querySelector(".version-list");
    list.replaceChildren(...earlier.map(chart => {
      const row = document.createElement("button");
      row.type = "button";
      row.dataset.versionChoice = chart.key;
      const models = document.createElement("span");
      models.textContent = versionCoverage.get(chart.panel).map(model => model.name).join(", ");
      const version = document.createElement("span");
      version.textContent = `${chart.panel.querySelector("h3").textContent} · ${chart.runner}`;
      row.append(models, version);
      row.addEventListener("click", () => {
        versionOverrides.set(family.name, chart.key);
        versionDialog.close();
        renderCharts();
        chart.panel.scrollIntoView({ block: "nearest" });
      });
      return row;
    }));
    versionDialog.showModal();
  }

  versionDialog.addEventListener("click", event => { if (event.target === versionDialog) versionDialog.close(); });

  function fitBars(plot, models) {
    const svg = plot.querySelector("svg.chart");
    const rows = [...svg.querySelectorAll(".bar")].reverse();
    const selected = rows.filter(row => models.some(model => row.classList.contains(`m-${model.slug}`))
      && levelIsShown(row.dataset.level));
    const rowHeight = Number(plot.dataset.rowHeight);
    const removed = (rows.length - selected.length) * rowHeight;
    svg.viewBox.baseVal.height = Number(plot.dataset.fullHeight) - removed;
    selected.forEach((row, index) => {
      const modelClass = [...row.classList].find(name => name.startsWith("m-"));
      const offset = (index - rows.indexOf(row)) * rowHeight;
      svg.querySelectorAll(`.${modelClass}`).forEach(node => node.setAttribute("transform", `translate(0 ${offset})`));
    });
    const bounds = svg.querySelector("clipPath rect");
    const top = bounds.y.baseVal.value;
    const height = bounds.height.baseVal.value;
    const bottom = top + height;
    const scale = (height - removed) / height;
    const axis = svg.querySelector(".bar-axis");
    axis.setAttribute("transform", `translate(0 ${-removed})`);
    axis.querySelectorAll("path[clip-path]").forEach(line => line.setAttribute("transform",
      `translate(0 ${bottom}) scale(1 ${scale}) translate(0 ${-bottom})`));
    svg.querySelector(".bar-baseline").setAttribute("transform",
      `translate(0 ${top}) scale(1 ${scale}) translate(0 ${-top})`);
  }

  function applyFilters() {
    const models = data.models.filter(model => document.getElementById(`show-${model.slug}`).checked);
    updateVersions(models);
    const partial = data.levels.some(level => !levelIsShown(level));
    for (const { plot } of entries.filter(entry => entry.plot.isConnected && !entry.plot.closest(".panel").hidden)) {
      if (plot.dataset.rowHeight) {
        fitBars(plot, models);
        continue;
      }
      const metric = data.metrics[plot.dataset.metric];
      const allPoints = plotPoints(plot, metric);
      const points = allPoints.filter(point => models.includes(point.model) && levelIsShown(data.levels[point.level]));
      const fitted = fitAxes(plot, metric, allPoints, points);
      const redrawLabels = partial || fitted || (plot.dataset.mode === "cost" && points.length < allPoints.length);
      for (const series of plot.querySelectorAll(".series")) {
        const own = points.filter(point => series.classList.contains(`m-${point.model.slug}`));
        series.querySelector("path").setAttribute("d", own.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" "));
      }
      plot.querySelector(".filtered-labels")?.remove();
      plot.querySelectorAll(".end, .name, .leader, .meeting, .meeting-line").forEach(node => {
        node.style.display = redrawLabels ? "none" : "";
      });
      for (const start of plot.querySelectorAll(".start")) {
        const point = points.find(point => start.classList.contains(`m-${point.model.slug}`));
        start.style.display = partial ? "none" : "";
        if (fitted && point) start.setAttribute("transform", `translate(${point.x - point.originalX} ${point.y - point.originalY})`);
        else start.removeAttribute("transform");
      }
      if (plot.dataset.mode === "cost") updateCostDominance(plot, metric, allPoints, points);
      if (redrawLabels && points.length) filteredLabels(plot, metric, points);
    }
    decorateLabIcons(document);
  }

  function readViewFromUrl() {
    const params = new URL(location.href).searchParams;
    for (const [name, inputs] of [["models", modelInputs], ["levels", levelInputs]]) {
      const selection = params.get(name);
      const values = new Set(selection?.split(","));
      inputs.forEach(input => { input.checked = selection === null ? input.defaultChecked : values.has(input.value); });
    }
    document.getElementById("x-cost").checked = params.get("axis") === "cost";
    document.getElementById("x-effort").checked = params.get("axis") !== "cost";
  }

  function writeViewToUrl() {
    const url = new URL(location.href);
    for (const [name, inputs] of [["models", modelInputs], ["levels", levelInputs]]) {
      const selected = inputs.filter(input => input.checked).map(input => input.value);
      if (inputs.every(input => input.checked === input.defaultChecked)) url.searchParams.delete(name);
      else url.searchParams.set(name, selected.join(","));
    }
    if (document.getElementById("x-cost").checked) url.searchParams.set("axis", "cost");
    else url.searchParams.delete("axis");
    history.replaceState(history.state, "", url);
  }

  const controls = document.querySelector(".controls");
  const filtersOpen = document.getElementById("filters-open");
  const summary = controls.querySelector(".filter-summary");
  const groups = { models: modelInputs, levels: levelInputs };
  const wide = matchMedia("(min-width: 960px)");
  let pendingRender = 0;

  function describe(inputs, noun) {
    const chosen = inputs.filter(input => input.checked).map(input => input.dataset.label);
    if (chosen.length === inputs.length) return `all ${noun}`;
    return chosen.length > 2 ? `${chosen.length} ${noun}` : chosen.join(", ") || `no ${noun}`;
  }

  function renderCharts() {
    mountLayout();
    applyFilters();
  }

  function showSelection() {
    summary.textContent = `${describe(modelInputs, "models")} · ${describe(levelInputs, "levels")}`;
    controls.classList.toggle("narrowed", [...modelInputs, ...levelInputs].some(input => !input.checked));
  }

  // Optimistic: the controls repaint at once; the charts follow on the next frame, coalescing rapid taps.
  function controlsChanged() {
    versionOverrides.clear();
    if (versionDialog.open) versionDialog.close();
    showSelection();
    writeViewToUrl();
    cancelAnimationFrame(pendingRender);
    pendingRender = requestAnimationFrame(() => { pendingRender = requestAnimationFrame(renderCharts); });
  }

  controls.addEventListener("change", event => { if (event.target !== filtersOpen) controlsChanged(); });
  controls.addEventListener("click", event => {
    const button = event.target.closest("button[data-group]");
    if (!button) return;
    groups[button.dataset.group].forEach(input => { input.checked = button.dataset.checked === "true"; });
    controlsChanged();
  });
  // On narrow screens the open panel covers the charts, so a tap elsewhere or Escape closes it.
  document.addEventListener("pointerdown", event => {
    if (!wide.matches && !controls.contains(event.target)) filtersOpen.checked = false;
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") filtersOpen.checked = false; });

  function showUrlView() {
    versionOverrides.clear();
    readViewFromUrl();
    writeViewToUrl();
    showSelection();
    renderCharts();
  }

  showUrlView();
  window.addEventListener("resize", () => { if (mountLayout()) applyFilters(); });
  window.addEventListener("popstate", showUrlView);
  dialog.addEventListener("close", () => { shown = null; });
  window.addEventListener("resize", () => { if (shown) render(); });
})();
