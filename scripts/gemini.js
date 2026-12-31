(() => {
  const root = document.getElementById("gemini");
  const find = selector => root.querySelector(selector);
  const all = selector => [...root.querySelectorAll(selector)];
  const cards = all(".model-card");
  const panels = all(".offer-panel");
  const presets = all(".preset-btn");
  const sorts = all(".sort-btn");
  const filters = all("[data-filter]");
  const input = find("#in-tok");
  const output = find("#out-tok");
  const anchor = find("#calc-anchor");
  let active = panels.find(panel => `#${panel.id}` === location.hash) || panels[0];
  let sort = "rank";

  function toggle(button, on, cls = "is-active") {
    button.classList.toggle(cls, on);
    button.setAttribute("aria-pressed", String(on));
  }

  function yen(value) {
    return value > 0 && value < 0.01 ? "<¥0.01" : `¥${value.toFixed(2)}`;
  }

  function savings(cost, reference) {
    if (!reference) return "";
    const delta = (1 - cost / reference) * 100;
    return `${delta < 0 ? "高" : "省"} ${Math.abs(delta).toFixed(1)}%`;
  }

  function render() {
    const a = input.valueAsNumber;
    const b = output.valueAsNumber;
    const valid = input.validity.valid && output.validity.valid;
    const cost = (i, o) => (a * i + b * o) / 100;
    const reference = cost(active.dataset.offIn, active.dataset.offOut);
    const tbody = active.querySelector("tbody");
    const rows = [...tbody.rows].map(row => ({ row, amount: cost(row.dataset.in, row.dataset.out) }));
    find("#calc-err").hidden = valid;
    anchor.hidden = !valid;
    anchor.replaceChildren();
    if (valid) {
      const values = rows.map(item => item.amount).sort((x, y) => x - y);
      const mid = Math.floor(values.length / 2);
      const median = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
      const price = document.createElement("strong");
      price.textContent = yen(median);
      if (reference) anchor.append(`官价参考 ${yen(reference)} · `);
      anchor.append("本榜中位 ", price, reference ? `（${savings(median, reference)}）` : "");
    }
    for (const btn of presets) toggle(btn, a === Number(btn.dataset.in) && b === Number(btn.dataset.out));
    for (const btn of sorts) toggle(btn, btn.dataset.sort === sort);
    rows.sort((x, y) => {
      const rank = x.row.dataset.rank - y.row.dataset.rank;
      if (sort === "price" && valid) return x.amount - y.amount || rank;
      if (sort === "uptime") return y.row.dataset.up - x.row.dataset.up || rank;
      return rank;
    });
    const required = filters.filter(btn => btn.classList.contains("is-on")).map(btn => btn.dataset.filter);
    let visible = 0;
    for (const { row, amount } of rows) {
      const flags = row.dataset.flags.split(" ");
      row.hidden = !required.every(flag => flags.includes(flag));
      if (!row.hidden) visible++;
      row.querySelector(".est-val").textContent = valid ? yen(amount) : "—";
      row.querySelector(".est-save").textContent = valid ? savings(amount, reference) : "";
      tbody.append(row);
    }
    find("#match-count").textContent = `显示 ${visible} / ${rows.length} 家`;
    active.querySelector(".empty-filter").hidden = visible > 0;
  }

  function select(panel) {
    active = panel;
    for (const item of panels) item.hidden = item !== active;
    for (const card of cards) {
      const current = card.hash === `#${active.id}`;
      card.classList.toggle("is-active", current);
      card.setAttribute("aria-current", String(current));
    }
    render();
  }

  if (active) {
    find(".toolbar").hidden = false;
    cards.forEach((card, index) => card.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      select(panels[index]);
    }));
    for (const btn of presets) btn.addEventListener("click", () => {
      input.value = btn.dataset.in;
      output.value = btn.dataset.out;
      render();
    });
    for (const btn of sorts) btn.addEventListener("click", () => {
      sort = btn.dataset.sort;
      render();
    });
    for (const btn of filters) {
      toggle(btn, false, "is-on");
      btn.addEventListener("click", () => {
        toggle(btn, !btn.classList.contains("is-on"), "is-on");
        render();
      });
    }
    input.addEventListener("input", render);
    output.addEventListener("input", render);
    select(active);
  }

  const directory = all(".dir-row");
  const search = find("#dir-search");
  const quoted = find("#dir-quoted-only");
  const expand = find("#dir-expand-btn");
  const limit = 15;
  let expanded = false;
  let quotedOnly = false;
  function renderDirectory() {
    const query = search.value.trim().toLowerCase();
    const filtering = Boolean(query || quotedOnly);
    let shown = 0;
    for (const row of directory) {
      row.hidden = !row.dataset.search.includes(query) || (quotedOnly && row.dataset.quoted !== "1")
        || (!filtering && !expanded && shown >= limit);
      if (!row.hidden) shown++;
    }
    toggle(quoted, quotedOnly, "is-on");
    find("#dir-count").textContent = shown ? `显示 ${shown} / ${directory.length} 家` : "没有匹配站点";
    find(".expand-bar").hidden = filtering || directory.length <= limit;
    expand.textContent = expanded ? "收起目录" : `展开其余 ${directory.length - shown} 家`;
    expand.setAttribute("aria-expanded", String(expanded));
  }
  find(".dir-controls").hidden = false;
  expand.addEventListener("click", () => {
    expanded = !expanded;
    renderDirectory();
    if (!expanded) find("#directory").scrollIntoView();
  });
  quoted.addEventListener("click", () => {
    quotedOnly = !quotedOnly;
    renderDirectory();
  });
  search.addEventListener("input", renderDirectory);
  renderDirectory();
})();
