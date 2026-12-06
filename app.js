/* Adilabad PC-01 Delimitation & Village Analytics Dashboard */

const AC_COLORS = {
  1: "#2563eb",  // Sirpur
  5: "#0d9488",  // Asifabad (ST)
  6: "#059669",  // Khanapur (ST)
  7: "#d97706",  // Adilabad
  8: "#7c3aed",  // Boath (ST)
  9: "#db2777",  // Nirmal
  10: "#dc2626", // Mudhole
};

const state = {
  villages: [],            // original array of GeoJSON features
  baselineProps: new Map(),// village_id -> deep copy of original properties
  acStats: [],             // SSR-2025 AC official stats
  selectedIds: new Set(),  // currently selected village_ids
  mode: "select",          // 'select' | 'inspect'
  choropleth: "ac",        // 'ac' | 'mandal' | 'st_pct' | 'sc_pct' | 'total_voters'
  filters: {
    district: "",
    acNo: "",
    mandal: "",
    search: "",
  },
  layers: {},
  villageFeatureLayers: new Map(), // village_id -> Leaflet layer
  chart: null,
};

let map;

document.addEventListener("DOMContentLoaded", init);

async function init() {
  initMap();
  bindUI();
  await loadAllData();
}

function initMap() {
  map = L.map("map", {
    center: [19.45, 78.75],
    zoom: 9,
    preferCanvas: true,
  });

  L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    attribution: "&copy; OpenStreetMap &copy; CARTO",
    maxZoom: 18,
  }).addTo(map);
}

async function loadAllData() {
  const [villagesGj, pc01Gj, distGj, acGj, mandalGj, acStats] = await Promise.all([
    fetchJson("./public/data/villages_master.geojson"),
    fetchJson("./public/data/boundaries_pc01.geojson"),
    fetchJson("./public/data/boundaries_districts.geojson"),
    fetchJson("./public/data/boundaries_assemblies.geojson"),
    fetchJson("./public/data/boundaries_mandals.geojson"),
    fetchJson("./public/data/ac_voter_stats.json"),
  ]);

  state.villages = villagesGj.features;
  state.acStats = acStats;
  state.villages.forEach((f) => {
    state.baselineProps.set(f.properties.village_id, { ...f.properties });
  });

  // Render Villages Layer (Explicit L.canvas for 60fps performance & guaranteed clickability)
  const villageCanvas = L.canvas({ padding: 0.5 });
  state.layers.villages = L.geoJSON(villagesGj, {
    renderer: villageCanvas,
    interactive: true,
    style: styleVillage,
    onEachFeature: onEachVillage,
  }).addTo(map);

  // Render Mandal Boundaries
  state.layers.mandals = L.geoJSON(mandalGj, {
    interactive: false,
    style: {
      color: "#475569",
      weight: 1.2,
      dashArray: "4 3",
      fillOpacity: 0,
    },
  }).addTo(map);

  // Render Assembly Boundaries + Labels
  state.layers.assemblies = L.geoJSON(acGj, {
    interactive: false,
    style: {
      color: "#0f172a",
      weight: 2.5,
      fillOpacity: 0,
    },
    onEachFeature: (feat, layer) => {
      const center = layer.getBounds().getCenter();
      const label = L.marker(center, {
        interactive: false,
        icon: L.divIcon({
          className: "ac-label-wrap",
          html: `<div class="ac-label-icon">${feat.properties.ac_no}-${feat.properties.ac_name}</div>`,
        }),
      });
      if (!state.layers.acLabels) state.layers.acLabels = L.layerGroup().addTo(map);
      state.layers.acLabels.addLayer(label);
    },
  }).addTo(map);

  // Render District Boundaries (off by default)
  state.layers.districts = L.geoJSON(distGj, {
    interactive: false,
    style: {
      color: "#1e40af",
      weight: 3,
      dashArray: "8 4",
      fillOpacity: 0,
    },
  });

  // Outer PC-01 Boundary
  state.layers.pc01 = L.geoJSON(pc01Gj, {
    interactive: false,
    style: {
      color: "#020617",
      weight: 3,
      fillOpacity: 0,
    },
  }).addTo(map);

  map.fitBounds(state.layers.pc01.getBounds(), { padding: [15, 15] });

  populateFilterDropdowns();
  populateTargetDropdowns();
  renderLegend();
  refreshAll();
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.json();
}

function bindUI() {
  document.getElementById("selDistrict").addEventListener("change", (e) => {
    state.filters.district = e.target.value;
    state.filters.acNo = "";
    state.filters.mandal = "";
    populateFilterDropdowns();
    zoomToFiltered();
    refreshAll();
  });

  document.getElementById("selAssembly").addEventListener("change", (e) => {
    state.filters.acNo = e.target.value;
    state.filters.mandal = "";
    populateFilterDropdowns();
    zoomToFiltered();
    refreshAll();
  });

  document.getElementById("selMandal").addEventListener("change", (e) => {
    state.filters.mandal = e.target.value;
    zoomToFiltered();
    refreshAll();
  });

  document.getElementById("txtVillageSearch").addEventListener("input", (e) => {
    state.filters.search = e.target.value.trim().toLowerCase();
    renderVillageChecklist();
  });

  document.getElementById("btnResetFilters").addEventListener("click", () => {
    state.filters = { district: "", acNo: "", mandal: "", search: "" };
    document.getElementById("txtVillageSearch").value = "";
    populateFilterDropdowns();
    if (state.layers.pc01) map.fitBounds(state.layers.pc01.getBounds(), { padding: [15, 15] });
    refreshAll();
  });

  document.getElementById("btnSelectVisible").addEventListener("click", () => {
    getFilteredVillages().forEach((f) => state.selectedIds.add(f.properties.village_id));
    refreshSelectionUI();
    restyleAllVillages();
  });

  // Layer toggles
  document.getElementById("chkAssemblies").addEventListener("change", (e) => {
    toggleLayer(state.layers.assemblies, e.target.checked);
    toggleLayer(state.layers.acLabels, e.target.checked);
  });
  document.getElementById("chkMandals").addEventListener("change", (e) => {
    toggleLayer(state.layers.mandals, e.target.checked);
  });
  document.getElementById("chkVillages").addEventListener("change", (e) => {
    toggleLayer(state.layers.villages, e.target.checked);
  });
  document.getElementById("chkDistricts").addEventListener("change", (e) => {
    toggleLayer(state.layers.districts, e.target.checked);
  });

  document.getElementById("selChoropleth").addEventListener("change", (e) => {
    state.choropleth = e.target.value;
    renderLegend();
    restyleAllVillages();
  });

  // Mode toggle
  document.getElementById("btnModeInspect").addEventListener("click", () => setMode("inspect"));
  document.getElementById("btnModeSelect").addEventListener("click", () => setMode("select"));

  // Selection & Reallocation
  document.getElementById("btnSelectAllMandal").addEventListener("click", () => {
    getFilteredVillages().forEach((f) => state.selectedIds.add(f.properties.village_id));
    refreshSelectionUI();
    renderVillageChecklist();
    restyleAllVillages();
  });

  document.getElementById("btnClearSel").addEventListener("click", () => {
    state.selectedIds.clear();
    refreshSelectionUI();
    restyleAllVillages();
  });

  document.getElementById("btnResetAll").addEventListener("click", () => {
    state.villages.forEach((f) => {
      const orig = state.baselineProps.get(f.properties.village_id);
      f.properties = { ...orig };
    });
    state.selectedIds.clear();
    populateFilterDropdowns();
    refreshAll();
  });

  document.getElementById("tgtDistrict").addEventListener("change", updateTargetAssemblies);
  document.getElementById("tgtAssembly").addEventListener("change", updateTargetMandals);
  document.getElementById("tgtMandal").addEventListener("change", renderDeltaPreview);

  document.getElementById("btnApplyRealloc").addEventListener("click", applyReallocation);

  // Chart Drawer
  document.getElementById("btnToggleChart").addEventListener("click", () => {
    document.getElementById("chartDrawer").classList.toggle("hidden");
    renderAcChart();
  });
  document.getElementById("btnCloseChart").addEventListener("click", () => {
    document.getElementById("chartDrawer").classList.add("hidden");
  });

  // Exports
  document.getElementById("btnExportCsv").addEventListener("click", exportCsv);
  document.getElementById("btnExportJson").addEventListener("click", exportJson);
}

function toggleLayer(layer, show) {
  if (!layer) return;
  if (show && !map.hasLayer(layer)) map.addLayer(layer);
  if (!show && map.hasLayer(layer)) map.removeLayer(layer);
}

function setMode(mode) {
  state.mode = mode;
  document.getElementById("btnModeInspect").classList.toggle("active", mode === "inspect");
  document.getElementById("btnModeSelect").classList.toggle("active", mode === "select");
}

/* ---------- Filtering & Cascading Dropdowns ---------- */

function getFilteredVillages() {
  const { district, acNo, mandal, search } = state.filters;
  return state.villages.filter((f) => {
    const p = f.properties;
    if (district && p.district_name !== district) return false;
    if (acNo && String(p.ac_no) !== acNo) return false;
    if (mandal && p.mandal_name !== mandal) return false;
    if (search && !p.village_name.toLowerCase().includes(search)) return false;
    return true;
  });
}

function populateFilterDropdowns() {
  const selD = document.getElementById("selDistrict");
  const selA = document.getElementById("selAssembly");
  const selM = document.getElementById("selMandal");

  const districts = [...new Set(state.villages.map((f) => f.properties.district_name))].sort();
  selD.innerHTML = `<option value="">All PC-01 (4 Districts)</option>` +
    districts.map((d) => `<option value="${d}" ${state.filters.district === d ? "selected" : ""}>${d}</option>`).join("");

  const byDist = state.filters.district
    ? state.villages.filter((f) => f.properties.district_name === state.filters.district)
    : state.villages;

  const acMap = new Map();
  byDist.forEach((f) => acMap.set(f.properties.ac_no, f.properties.ac_name));
  const acs = [...acMap.entries()].sort((a, b) => a[0] - b[0]);
  selA.innerHTML = `<option value="">All ${acs.length} Segments</option>` +
    acs.map(([no, name]) => `<option value="${no}" ${state.filters.acNo === String(no) ? "selected" : ""}>${String(no).padStart(3, "0")}-${name}</option>`).join("");

  const byAc = state.filters.acNo
    ? byDist.filter((f) => String(f.properties.ac_no) === state.filters.acNo)
    : byDist;

  const mandals = [...new Set(byAc.map((f) => f.properties.mandal_name))].sort();
  selM.innerHTML = `<option value="">All Mandals (${mandals.length})</option>` +
    mandals.map((m) => `<option value="${m}" ${state.filters.mandal === m ? "selected" : ""}>${m}</option>`).join("");
}

function zoomToFiltered() {
  const filtered = getFilteredVillages();
  if (!filtered.length) return;
  const group = L.featureGroup(filtered.map((f) => state.villageFeatureLayers.get(f.properties.village_id)).filter(Boolean));
  if (group.getLayers().length) {
    map.fitBounds(group.getBounds(), { padding: [20, 20] });
  }
}

/* ---------- Map Styling & Interactions ---------- */

function getVillageColor(p) {
  if (state.selectedIds.has(p.village_id)) return "#f59e0b";

  if (state.choropleth === "ac") {
    return AC_COLORS[p.ac_no] || "#64748b";
  }
  if (state.choropleth === "mandal") {
    let hash = 0;
    for (let i = 0; i < p.mandal_name.length; i++) {
      hash = p.mandal_name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 62%, 52%)`;
  }
  if (state.choropleth === "st_pct") {
    const pct = p.total_pop > 0 ? (p.st_pop / p.total_pop) * 100 : 0;
    if (pct >= 75) return "#0f766e";
    if (pct >= 50) return "#14b8a6";
    if (pct >= 25) return "#5eead4";
    if (pct >= 10) return "#99f6e4";
    return "#f1f5f9";
  }
  if (state.choropleth === "sc_pct") {
    const pct = p.total_pop > 0 ? (p.sc_pop / p.total_pop) * 100 : 0;
    if (pct >= 50) return "#6d28d9";
    if (pct >= 25) return "#8b5cf6";
    if (pct >= 15) return "#c4b5fd";
    if (pct >= 5) return "#ddd6fe";
    return "#f1f5f9";
  }
  if (state.choropleth === "total_voters") {
    const v = p.total_voters;
    if (v >= 3000) return "#991b1b";
    if (v >= 1500) return "#dc2626";
    if (v >= 800) return "#f87171";
    if (v >= 300) return "#fecaca";
    return "#fef2f2";
  }
  return "#64748b";
}

function isVillageInFilter(p) {
  const { district, acNo, mandal } = state.filters;
  if (district && p.district_name !== district) return false;
  if (acNo && String(p.ac_no) !== acNo) return false;
  if (mandal && p.mandal_name !== mandal) return false;
  return true;
}

function styleVillage(feat) {
  const p = feat.properties;
  const selected = state.selectedIds.has(p.village_id);
  const inScope = isVillageInFilter(p);
  return {
    color: selected ? "#78350f" : "#ffffff",
    weight: selected ? 2 : 0.5,
    fillColor: getVillageColor(p),
    fillOpacity: selected ? 0.85 : (inScope ? 0.62 : 0.12),
  };
}

function restyleAllVillages() {
  if (!state.layers.villages) return;
  state.layers.villages.setStyle(styleVillage);
}

function onEachVillage(feat, layer) {
  const p = feat.properties;
  state.villageFeatureLayers.set(p.village_id, layer);

  layer.bindTooltip(() => {
    const cur = feat.properties;
    const stPct = cur.total_pop > 0 ? ((cur.st_pop / cur.total_pop) * 100).toFixed(1) : "0.0";
    const scPct = cur.total_pop > 0 ? ((cur.sc_pop / cur.total_pop) * 100).toFixed(1) : "0.0";
    return `
      <div style="font-size:12px;line-height:1.4">
        <strong>${cur.village_name}</strong> (${cur.mandal_name})<br/>
        District: ${cur.district_name} &middot; AC-${cur.ac_no} ${cur.ac_name}<br/>
        Pop: <b>${cur.total_pop.toLocaleString()}</b> &middot; ST: <b>${stPct}%</b> &middot; SC: <b>${scPct}%</b><br/>
        Est. Voters: <b>${cur.total_voters.toLocaleString()}</b>
      </div>
    `;
  }, { sticky: true });

  layer.on("mouseover", () => {
    layer.setStyle({ weight: 2.5, color: "#0f172a" });
  });

  layer.on("mouseout", () => {
    layer.setStyle(styleVillage(feat));
  });

  layer.on("click", () => {
    if (state.mode === "select") {
      toggleSelectVillage(feat.properties.village_id);
    } else {
      map.fitBounds(layer.getBounds(), { maxZoom: 13, padding: [30, 30] });
    }
  });
}

function toggleSelectVillage(vid) {
  if (state.selectedIds.has(vid)) {
    state.selectedIds.delete(vid);
  } else {
    state.selectedIds.add(vid);
  }
  refreshSelectionUI();
  renderVillageChecklist();
  restyleAllVillages();
}

/* ---------- KPI & UI Rendering ---------- */

function refreshAll() {
  updateKPIs();
  renderVillageChecklist();
  refreshSelectionUI();
  restyleAllVillages();
  if (!document.getElementById("chartDrawer").classList.contains("hidden")) {
    renderAcChart();
  }
}

function updateKPIs() {
  const list = getFilteredVillages();
  let pop = 0, male = 0, female = 0, sc = 0, st = 0, voters = 0;
  list.forEach((f) => {
    const p = f.properties;
    pop += p.total_pop;
    male += p.male_pop;
    female += p.female_pop;
    sc += p.sc_pop;
    st += p.st_pop;
    voters += p.total_voters;
  });

  // Official booth count when viewing whole PC-01 or a single AC
  let boothsText = "N/A";
  if (!state.filters.district && !state.filters.acNo && !state.filters.mandal) {
    const totalB = state.acStats.reduce((acc, r) => acc + Number(r.total_booths), 0);
    boothsText = totalB.toLocaleString();
  } else if (state.filters.acNo && !state.filters.mandal) {
    const row = state.acStats.find((r) => String(r.ac_no) === state.filters.acNo);
    if (row) boothsText = Number(row.total_booths).toLocaleString();
  }

  document.getElementById("kpiPop").textContent = pop.toLocaleString();
  document.getElementById("kpiStPct").textContent = pop > 0 ? `${((st / pop) * 100).toFixed(1)}%` : "0.0%";
  document.getElementById("kpiScPct").textContent = pop > 0 ? `${((sc / pop) * 100).toFixed(1)}%` : "0.0%";
  document.getElementById("kpiVoters").textContent = voters.toLocaleString();
  document.getElementById("kpiGender").textContent = male > 0 ? Math.round((female / male) * 1000) : "--";
  document.getElementById("kpiBooths").textContent = boothsText;
  document.getElementById("kpiVillages").textContent = list.length.toLocaleString();

  const scopeParts = [];
  if (state.filters.district) scopeParts.push(state.filters.district);
  if (state.filters.acNo) {
    const ac = list[0]?.properties?.ac_name || state.filters.acNo;
    scopeParts.push(`AC-${state.filters.acNo} ${ac}`);
  }
  if (state.filters.mandal) scopeParts.push(state.filters.mandal);
  document.getElementById("activeScopeBadge").textContent =
    scopeParts.length ? `Scope: ${scopeParts.join(" > ")}` : "Scope: Entire Adilabad PC-01";
}

function renderVillageChecklist() {
  const container = document.getElementById("villageChecklist");
  const filtered = getFilteredVillages();
  const limit = 250;
  const slice = filtered.slice(0, limit);

  if (!slice.length) {
    container.innerHTML = `<div style="padding:10px;font-size:11px;color:#64748b">No villages match current filter.</div>`;
    return;
  }

  container.innerHTML = slice.map((f) => {
    const p = f.properties;
    const checked = state.selectedIds.has(p.village_id) ? "checked" : "";
    return `
      <div class="village-item">
        <label title="${p.village_name} (${p.mandal_name})">
          <input type="checkbox" data-vid="${p.village_id}" ${checked} />
          <span>${p.village_name}</span>
        </label>
        <span class="village-meta">${p.total_pop.toLocaleString()}</span>
      </div>
    `;
  }).join("") + (filtered.length > limit ? `<div style="padding:6px 8px;font-size:10px;color:#64748b">Showing first ${limit} of ${filtered.length} villages. Narrow filter to see all.</div>` : "");

  container.querySelectorAll("input[type=checkbox]").forEach((cb) => {
    cb.addEventListener("change", (e) => toggleSelectVillage(e.target.dataset.vid));
  });
}

function refreshSelectionUI() {
  const count = state.selectedIds.size;
  document.getElementById("selCountBadge").textContent = count;
  const pillsEl = document.getElementById("selectedPills");

  if (count === 0) {
    pillsEl.innerHTML = `<p class="empty-hint">Switch to <strong>Select &amp; Reallocate Mode</strong> and click villages on the map or checklist.</p>`;
  } else {
    const selectedFeats = state.villages.filter((f) => state.selectedIds.has(f.properties.village_id));
    pillsEl.innerHTML = selectedFeats.map((f) => {
      const p = f.properties;
      return `<span class="pill">${p.village_name} (${p.mandal_name}) <button data-vid="${p.village_id}" title="Remove">&times;</button></span>`;
    }).join("");

    pillsEl.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => toggleSelectVillage(btn.dataset.vid));
    });
  }

  // Combined metrics
  let pop = 0, st = 0, sc = 0, voters = 0, mv = 0, fv = 0, ha = 0;
  state.villages.forEach((f) => {
    const p = f.properties;
    if (state.selectedIds.has(p.village_id)) {
      pop += p.total_pop;
      st += p.st_pop;
      sc += p.sc_pop;
      voters += p.total_voters;
      mv += p.male_voters;
      fv += p.female_voters;
      ha += p.area_hectares;
    }
  });

  const stPct = pop > 0 ? ((st / pop) * 100).toFixed(1) : "0.0";
  const scPct = pop > 0 ? ((sc / pop) * 100).toFixed(1) : "0.0";
  document.getElementById("selPop").textContent = pop.toLocaleString();
  document.getElementById("selSt").textContent = `${st.toLocaleString()} (${stPct}%)`;
  document.getElementById("selSc").textContent = `${sc.toLocaleString()} (${scPct}%)`;
  document.getElementById("selVoters").textContent = `${voters.toLocaleString()} (${mv.toLocaleString()} / ${fv.toLocaleString()})`;
  document.getElementById("selArea").textContent = Math.round(ha).toLocaleString();
  document.getElementById("selBoothsLit").textContent = "0 / N/A";
  document.getElementById("btnApplyRealloc").disabled = count === 0;

  renderDeltaPreview();
}

/* ---------- Reallocation Simulator ---------- */

function populateTargetDropdowns() {
  const districts = [...new Set(state.villages.map((f) => f.properties.district_name))].sort();
  document.getElementById("tgtDistrict").innerHTML = districts.map((d) => `<option value="${d}">${d}</option>`).join("");
  updateTargetAssemblies();
}

function updateTargetAssemblies() {
  const dist = document.getElementById("tgtDistrict").value;
  const acMap = new Map();
  state.villages
    .filter((f) => f.properties.district_name === dist)
    .forEach((f) => acMap.set(f.properties.ac_no, f.properties.ac_name));
  const acs = [...acMap.entries()].sort((a, b) => a[0] - b[0]);
  document.getElementById("tgtAssembly").innerHTML = acs
    .map(([no, name]) => `<option value="${no}">${String(no).padStart(3, "0")}-${name}</option>`)
    .join("");
  updateTargetMandals();
}

function updateTargetMandals() {
  const dist = document.getElementById("tgtDistrict").value;
  const acNo = Number(document.getElementById("tgtAssembly").value);
  const mandals = [...new Set(
    state.villages
      .filter((f) => f.properties.district_name === dist && f.properties.ac_no === acNo)
      .map((f) => f.properties.mandal_name)
  )].sort();
  document.getElementById("tgtMandal").innerHTML = mandals.map((m) => `<option value="${m}">${m}</option>`).join("");
  renderDeltaPreview();
}

function aggregateByAc(overrideSelectedTarget = null) {
  const mapAc = new Map();
  state.villages.forEach((f) => {
    const p = f.properties;
    let acNo = p.ac_no;
    let acName = p.ac_name;
    let acRes = p.ac_reservation;
    if (overrideSelectedTarget && state.selectedIds.has(p.village_id)) {
      acNo = overrideSelectedTarget.acNo;
      acName = overrideSelectedTarget.acName;
      acRes = overrideSelectedTarget.acRes;
    }
    if (!mapAc.has(acNo)) {
      mapAc.set(acNo, { acNo, acName, acRes, pop: 0, st: 0, sc: 0, voters: 0 });
    }
    const row = mapAc.get(acNo);
    row.pop += p.total_pop;
    row.st += p.st_pop;
    row.sc += p.sc_pop;
    row.voters += p.total_voters;
  });
  return mapAc;
}

function renderDeltaPreview() {
  const container = document.getElementById("deltaContainer");
  if (state.selectedIds.size === 0) {
    container.innerHTML = `<p class="empty-hint">Select villages and choose a target jurisdiction to preview Before vs. After delimitation impact.</p>`;
    return;
  }

  const tgtAcNo = Number(document.getElementById("tgtAssembly").value);
  const tgtAcText = document.getElementById("tgtAssembly").selectedOptions[0]?.textContent || "";
  const tgtAcName = tgtAcText.replace(/^\d+-/, "");
  const tgtAcRes = tgtAcName.includes("(ST)") ? "ST" : "General";

  const beforeMap = aggregateByAc(null);
  const afterMap = aggregateByAc({ acNo: tgtAcNo, acName: tgtAcName, acRes: tgtAcRes });

  const totalPcVoters = [...beforeMap.values()].reduce((s, r) => s + r.voters, 0);
  const avgElectorsPerAc = totalPcVoters / 7;

  const affectedAcs = new Set([tgtAcNo]);
  state.villages.forEach((f) => {
    if (state.selectedIds.has(f.properties.village_id)) affectedAcs.add(f.properties.ac_no);
  });

  let html = "";
  [...affectedAcs].sort((a, b) => a - b).forEach((acNo) => {
    const b = beforeMap.get(acNo) || { acNo, acName: tgtAcName, acRes: tgtAcRes, pop: 0, st: 0, sc: 0, voters: 0 };
    const a = afterMap.get(acNo) || { acNo, acName: tgtAcName, acRes: tgtAcRes, pop: 0, st: 0, sc: 0, voters: 0 };
    const dPop = a.pop - b.pop;
    const dVoters = a.voters - b.voters;
    if (dPop === 0 && dVoters === 0) return;

    const bStPct = b.pop > 0 ? (b.st / b.pop) * 100 : 0;
    const aStPct = a.pop > 0 ? (a.st / a.pop) * 100 : 0;
    const bScPct = b.pop > 0 ? (b.sc / b.pop) * 100 : 0;
    const aScPct = a.pop > 0 ? (a.sc / a.pop) * 100 : 0;
    const bParity = avgElectorsPerAc > 0 ? ((b.voters - avgElectorsPerAc) / avgElectorsPerAc) * 100 : 0;
    const aParity = avgElectorsPerAc > 0 ? ((a.voters - avgElectorsPerAc) / avgElectorsPerAc) * 100 : 0;

    const isDonor = dPop < 0;
    const stWarn = (b.acRes === "ST" && aStPct < 50 && Math.abs(aStPct - bStPct) > 0.1)
      || Math.abs(aStPct - bStPct) >= 2.0;

    html += `
      <div class="delta-card">
        <div class="delta-title">
          <span>AC-${acNo} ${b.acName}</span>
          <span class="${isDonor ? "badge-donor" : "badge-gain"}">${isDonor ? "Donor" : "Recipient"}</span>
        </div>
        ${stWarn ? `<div class="warn-banner">ST % shift: ${bStPct.toFixed(1)}% &rarr; ${aStPct.toFixed(1)}%${b.acRes === "ST" && aStPct < 50 ? " (below 50%)" : ""}</div>` : ""}
        <table class="delta-table">
          <tr><td>Population</td><td class="num">${b.pop.toLocaleString()} &rarr; ${a.pop.toLocaleString()}</td><td class="num ${dPop >= 0 ? "pos" : "neg"}">${dPop >= 0 ? "+" : ""}${dPop.toLocaleString()}</td></tr>
          <tr><td>ST %</td><td class="num">${bStPct.toFixed(1)}% &rarr; ${aStPct.toFixed(1)}%</td><td class="num">${(aStPct - bStPct >= 0 ? "+" : "")}${(aStPct - bStPct).toFixed(2)}%</td></tr>
          <tr><td>SC %</td><td class="num">${bScPct.toFixed(1)}% &rarr; ${aScPct.toFixed(1)}%</td><td class="num">${(aScPct - bScPct >= 0 ? "+" : "")}${(aScPct - bScPct).toFixed(2)}%</td></tr>
          <tr><td>Voters</td><td class="num">${b.voters.toLocaleString()} &rarr; ${a.voters.toLocaleString()}</td><td class="num ${dVoters >= 0 ? "pos" : "neg"}">${dVoters >= 0 ? "+" : ""}${dVoters.toLocaleString()}</td></tr>
          <tr><td>Seat Parity</td><td class="num">${bParity >= 0 ? "+" : ""}${bParity.toFixed(1)}% &rarr; ${aParity >= 0 ? "+" : ""}${aParity.toFixed(1)}%</td><td class="num">${(aParity - bParity >= 0 ? "+" : "")}${(aParity - bParity).toFixed(1)}%</td></tr>
        </table>
      </div>
    `;
  });

  container.innerHTML = html || `<p class="empty-hint">Selected villages already belong to Target AC-${tgtAcNo}.</p>`;
}

function applyReallocation() {
  if (state.selectedIds.size === 0) return;
  const tgtDist = document.getElementById("tgtDistrict").value;
  const tgtAcNo = Number(document.getElementById("tgtAssembly").value);
  const tgtAcText = document.getElementById("tgtAssembly").selectedOptions[0]?.textContent || "";
  const tgtAcName = tgtAcText.replace(/^\d+-/, "");
  const tgtAcRes = tgtAcName.includes("(ST)") ? "ST" : "General";
  const tgtMandal = document.getElementById("tgtMandal").value;

  state.villages.forEach((f) => {
    if (state.selectedIds.has(f.properties.village_id)) {
      f.properties.district_name = tgtDist;
      f.properties.ac_no = tgtAcNo;
      f.properties.ac_name = tgtAcName;
      f.properties.ac_reservation = tgtAcRes;
      f.properties.mandal_name = tgtMandal;
    }
  });

  state.selectedIds.clear();
  populateFilterDropdowns();
  refreshAll();
}

/* ---------- Legend & Chart ---------- */

function renderLegend() {
  const el = document.getElementById("mapLegend");
  if (state.choropleth === "ac") {
    el.innerHTML = Object.entries(AC_COLORS).map(([no, col]) => {
      const row = state.acStats.find((r) => String(r.ac_no) === no);
      return `<div class="legend-item"><span class="swatch" style="background:${col}"></span><span>${no.padStart(3, "0")}-${row ? row.ac_name : ""}</span></div>`;
    }).join("");
  } else if (state.choropleth === "st_pct") {
    el.innerHTML = `
      <div class="legend-item"><span class="swatch" style="background:#0f766e"></span><span>&ge; 75% ST</span></div>
      <div class="legend-item"><span class="swatch" style="background:#14b8a6"></span><span>50% - 75% ST</span></div>
      <div class="legend-item"><span class="swatch" style="background:#5eead4"></span><span>25% - 50% ST</span></div>
      <div class="legend-item"><span class="swatch" style="background:#99f6e4"></span><span>10% - 25% ST</span></div>
      <div class="legend-item"><span class="swatch" style="background:#f1f5f9"></span><span>&lt; 10% ST</span></div>`;
  } else if (state.choropleth === "sc_pct") {
    el.innerHTML = `
      <div class="legend-item"><span class="swatch" style="background:#6d28d9"></span><span>&ge; 50% SC</span></div>
      <div class="legend-item"><span class="swatch" style="background:#8b5cf6"></span><span>25% - 50% SC</span></div>
      <div class="legend-item"><span class="swatch" style="background:#c4b5fd"></span><span>15% - 25% SC</span></div>
      <div class="legend-item"><span class="swatch" style="background:#ddd6fe"></span><span>5% - 15% SC</span></div>
      <div class="legend-item"><span class="swatch" style="background:#f1f5f9"></span><span>&lt; 5% SC</span></div>`;
  } else if (state.choropleth === "total_voters") {
    el.innerHTML = `
      <div class="legend-item"><span class="swatch" style="background:#991b1b"></span><span>&ge; 3,000 voters</span></div>
      <div class="legend-item"><span class="swatch" style="background:#dc2626"></span><span>1,500 - 3,000</span></div>
      <div class="legend-item"><span class="swatch" style="background:#f87171"></span><span>800 - 1,500</span></div>
      <div class="legend-item"><span class="swatch" style="background:#fecaca"></span><span>300 - 800</span></div>
      <div class="legend-item"><span class="swatch" style="background:#fef2f2"></span><span>&lt; 300 voters</span></div>`;
  } else {
    el.innerHTML = `<div class="legend-item"><span class="swatch" style="background:#6366f1"></span><span>Distinct hue per Mandal</span></div>`;
  }
}

function renderAcChart() {
  const byAc = aggregateByAc(null);
  const rows = [...byAc.values()].sort((a, b) => a.acNo - b.acNo);
  const ctx = document.getElementById("acChart").getContext("2d");
  if (state.chart) state.chart.destroy();

  state.chart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: rows.map((r) => `${r.acNo}-${r.acName}`),
      datasets: [
        {
          label: "Total Pop",
          data: rows.map((r) => r.pop),
          backgroundColor: "#3b82f6",
        },
        {
          label: "ST Pop",
          data: rows.map((r) => r.st),
          backgroundColor: "#0d9488",
        },
        {
          label: "SC Pop",
          data: rows.map((r) => r.sc),
          backgroundColor: "#8b5cf6",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top" } },
      scales: { y: { beginAtZero: true } },
    },
  });
}

/* ---------- Export Modified Plan ---------- */

function exportJson() {
  const data = state.villages.map((f) => {
    const p = f.properties;
    const orig = state.baselineProps.get(p.village_id);
    return {
      ...p,
      original_ac_no: orig.ac_no,
      original_ac_name: orig.ac_name,
      original_mandal: orig.mandal_name,
      reassigned: orig.ac_no !== p.ac_no || orig.mandal_name !== p.mandal_name,
    };
  });
  downloadFile("adilabad_pc01_modified_plan.json", JSON.stringify(data, null, 2), "application/json");
}

function exportCsv() {
  const cols = [
    "village_id", "village_name", "census_code", "lgd_code",
    "district_name", "ac_no", "ac_name", "mandal_name",
    "total_pop", "st_pop", "sc_pop", "total_voters", "reassigned"
  ];
  const lines = [cols.join(",")];
  state.villages.forEach((f) => {
    const p = f.properties;
    const orig = state.baselineProps.get(p.village_id);
    const reassigned = orig.ac_no !== p.ac_no || orig.mandal_name !== p.mandal_name;
    const vals = cols.map((c) => {
      const v = c === "reassigned" ? reassigned : p[c];
      return `"${String(v ?? "").replace(/"/g, '""')}"`;
    });
    lines.push(vals.join(","));
  });
  downloadFile("adilabad_pc01_modified_plan.csv", lines.join("\n"), "text/csv;charset=utf-8;");
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
