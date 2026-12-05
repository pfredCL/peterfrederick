/* Results page (laptop): finishers ranked, non-traditional listed separately. Built to be screenshotted for the email. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  // Every column sorts; place sorts like total. Both tables follow the same sort, so non-traditional stays below.
  const COLS = [
    { key: "place", head: '<span aria-hidden="true">#</span><span class="visually-hidden">Place</span>', name: "place", left: true, value: (r) => r.place },
    { key: "name", head: "Name", name: "name", left: true, value: (r) => r.person.name },
    { key: "erg", head: "Erg", name: "erg", value: (r) => r.person.erg },
    { key: "run", head: "Run", name: "run", value: (r) => r.person.run },
    { key: "stadium", head: "Stadium", name: "stadium", value: (r) => r.person.stadium },
    { key: "total", head: "Total", name: "total", value: (r) => r.person.total },
  ];
  let sortKey = "total";
  let sortDir = 1; // 1: fastest (or first place, or A to Z) first
  $("race-name").textContent = CONFIG.race.name + " " + CONFIG.race.year;
  document.title = CONFIG.race.name + " " + CONFIG.race.year + " results";
  $("race-meta").textContent = CONFIG.race.date;
  const store = UI.boot(render, { next: "results" });
  if (!store) return;
  render();
  document.querySelector("main").addEventListener("click", onClick);

  function sorted(rows) {
    const col = COLS.find((c) => c.key === sortKey);
    return rows.slice().sort((a, b) => {
      const x = col.value(a);
      const y = col.value(b);
      const d = typeof x === "string" ? x.localeCompare(y) : x - y;
      return d * sortDir || a.person.total - b.person.total || a.person.name.localeCompare(b.person.name);
    });
  }

  function headHtml(c) {
    const on = c.key === sortKey;
    const arrow = on ? UI.icon(sortDir > 0 ? "arrowUp" : "arrowDown", "icon-16") : "";
    // The arrow sits on the outside edge, so a right-aligned label still lines up with the times below it.
    return '<th class="' + (c.left ? "l" : "") + '" scope="col"' + (on ? ' aria-sort="' + (sortDir > 0 ? "ascending" : "descending") + '"' : "") + ">" +
      '<button type="button" class="sort-button" data-sort="' + c.key + '">' + (c.left ? c.head + arrow : arrow + c.head) + "</button></th>";
  }

  function table(rows, star, cap) {
    return '<div class="table-scroll"><table class="data fixed"><caption class="visually-hidden">' + cap + "</caption><thead><tr>" + COLS.map(headHtml).join("") + "</tr></thead><tbody>" +
      sorted(rows).map((r) => '<tr><td class="rank">' + UI.esc(r.place) + '</td><td class="l">' + UI.esc(r.person.name) + star + "</td><td>" +
        UI.esc(Model.formatTenths(r.person.erg)) + "</td><td>" + UI.esc(Model.formatTenths(r.person.run)) + "</td><td>" + UI.esc(Model.formatTenths(r.person.stadium)) +
        '</td><td class="strong">' + UI.esc(Model.formatTenths(r.person.total)) + "</td></tr>").join("") +
      "</tbody></table></div>";
  }

  function onClick(e) {
    const b = e.target.closest("[data-sort]");
    if (!b) return;
    const key = b.dataset.sort;
    sortDir = key === sortKey ? -sortDir : 1;
    sortKey = key;
    render();
    const col = COLS.find((c) => c.key === key);
    const order = key === "name" ? (sortDir > 0 ? "A to Z" : "Z to A") : key === "place" ? (sortDir > 0 ? "first to last" : "last to first")
      : sortDir > 0 ? "fastest first" : "slowest first";
    UI.announce("Sorted by " + col.name + ", " + order + ".");
  }

  function render() {
    UI.renderStatus(store);
    const v = store.view();
    if (!v) { UI.setHtml($("overall"), UI.loading(store)); return; }
    // A header that had focus keeps it when its table is redrawn.
    const a = document.activeElement;
    const box = a && a.dataset && a.dataset.sort ? a.closest("#overall, #nontrad") : null;
    const keep = box ? "#" + box.id + ' [data-sort="' + a.dataset.sort + '"]' : null;
    const r = Model.rank(v.people);
    const n = r.overall.length + r.nontrad.length;
    $("race-meta").textContent = CONFIG.race.date + (n ? " · " + n + (n === 1 ? " finisher" : " finishers") : "");
    UI.setHtml($("overall"), r.overall.length ? table(r.overall, "", "Overall results") : v.people.length ? '<p class="empty">No one has finished yet.</p>' : UI.emptyRoster());
    $("nontrad-block").hidden = !r.nontrad.length;
    UI.setHtml($("nontrad"), r.nontrad.length ? table(r.nontrad, "*", "Non-traditional results") : "");
    if (keep && document.activeElement !== document.querySelector(keep)) UI.focus(keep);
  }
})();
