/* ============================================================================
   Product B: EcoAudit ESG — Independent Carbon Accounting & Intelligence SaaS
   Works standalone for universities, factories & enterprises WITHOUT requiring
   EcoSort hardware, with optional EcoSort circular feed linking.
   ============================================================================ */

(function () {
  let apiOnline = false;
  let activeDatasetKey = "ecu_nov_2026";
  let includeEcoSortFeed = true;
  let activeDataset = EcoCore.buildCampusPeriodDataset("ecu_nov_2026");
  let parsedWorkbook = null;
  let pendingUpload = null; // { filename, sheetNames, rawHeaders, rawRows, mapping, validatedPreview }
  let activeRunId = null;

  let eaCharts = { scopeDonut: null, trendLine: null, catBar: null, wasteBar: null, simCompare: null };
  let activeSubTab = "overview";
  let simTimer = null;

  function bi(en, ar) { return window.EcoI18n.bi(en, ar); }
  function fmt(n, d = 0) {
    return Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function switchEcoAuditTab(tabId) {
    activeSubTab = tabId;
    document.querySelectorAll("#workspace-ecoaudit .subnav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll("#workspace-ecoaudit .subview-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `ea-panel-${tabId}`);
    });
    setTimeout(() => {
      Object.values(eaCharts).forEach((c) => c && c.resize());
    }, 45);
  }

  function loadDatasetPreset(presetKey) {
    activeDatasetKey = presetKey;
    if (presetKey === "standalone_factory") {
      activeDataset = EcoCore.buildStandaloneFactoryDataset();
      includeEcoSortFeed = false;
      const chk = document.getElementById("ea-ecosort-toggle");
      if (chk) chk.checked = false;
    } else if (presetKey === "ecu_oct_2026" || presetKey === "ecu_nov_2026") {
      activeDataset = EcoCore.buildCampusPeriodDataset(presetKey);
    }
    syncHeaderControls();
    renderAll();
    window.EcoToast.show(bi(`Loaded dataset: ${activeDataset.institutionEn} (${activeDataset.reportingPeriod})`, `تم تحميل بيانات: ${activeDataset.institutionAr}`), "info");
  }

  function toggleEcoSortFeed(checked) {
    includeEcoSortFeed = !!checked;
    syncHeaderControls();
    renderAll();
    window.EcoToast.show(
      includeEcoSortFeed
        ? bi("EcoSort smart basket diversion feed linked to EcoAudit.", "تم ربط بيانات سلال EcoSort بمحرك EcoAudit.")
        : bi("Standalone EcoAudit mode active (hardware feed detached).", "تم تفعيل وضع EcoAudit المستقل بدون سلال."),
      "info"
    );
  }

  function syncHeaderControls() {
    const instBadge = document.getElementById("ea-inst-display");
    if (instBadge) instBadge.textContent = bi(activeDataset.institutionEn, activeDataset.institutionAr);
    const periodSel = document.getElementById("ea-period-select");
    if (periodSel && periodSel.value !== activeDatasetKey && !activeDataset.isUploaded) {
      periodSel.value = activeDatasetKey;
    }
    const feedChip = document.getElementById("ea-feed-chip");
    if (feedChip) {
      const linked = includeEcoSortFeed && !activeDataset.isUploaded && activeDataset.datasetKey !== "standalone_factory";
      feedChip.className = `badge ${linked ? "badge-measured" : "badge-neutral"}`;
      feedChip.innerHTML = linked
        ? `<i class="fa-solid fa-link"></i> ${bi("EcoSort Feed Linked", "ربط EcoSort مفعّل")}`
        : `<i class="fa-solid fa-building"></i> ${bi("Standalone SaaS Mode", "وضع مستقل (بدون هاردوير)")}`;
    }
    const toggle = document.getElementById("ea-ecosort-toggle");
    if (toggle) toggle.checked = includeEcoSortFeed;
  }

  // ==================== KPI CARDS (SECTION 4) ====================
  function renderKPIs() {
    const el = document.getElementById("ea-kpi-grid");
    if (!el) return;
    const d = activeDataset;
    const total = d.scopes.totalOperational;
    const annualT = (total * 12) / 1000;
    const prev = d.previousOperationalKg;
    const deltaPct = prev ? ((total - prev) / prev) * 100 : null;
    const perCapita = d.population ? annualT / d.population : null;
    const dq = d.dataQuality;

    const cards = [
      {
        label: bi("Total Carbon Footprint", "إجمالي البصمة الكربونية"),
        val: d.isUploaded ? fmt(total / 1000, 2) : fmt(annualT, 1),
        unit: d.isUploaded ? "tCO₂e (uploaded)" : "tCO₂e / yr",
        icon: "fa-globe",
        cls: "sky",
        origin: dq.estimatedCount > 0 ? bi("Mixed Data", "بيانات مختلطة") : bi("Calculated", "محسوب"),
        originCls: "badge-calculated",
        trend: deltaPct !== null ? `${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}% vs ${d.previousPeriodLabel}` : `${fmt(total, 0)} kgCO₂e total`,
        trendCls: deltaPct !== null && deltaPct < 0 ? "kpi-trend-good" : "kpi-trend-info",
        spark: "0,6 14,8 28,9 42,12 56,14",
        stroke: "#0284C7",
      },
      {
        label: bi("Scope 1 Emissions", "انبعاثات النطاق الأول (Scope 1)"),
        val: fmt(d.scopes.scope1, 0),
        unit: "kgCO₂e",
        icon: "fa-fire-flame-simple",
        cls: "amber",
        origin: bi("Measured Fuels", "وقود مقاس"),
        originCls: "badge-measured",
        trend: `${total ? fmt((d.scopes.scope1 / total) * 100, 1) : 0}% ${bi("of total", "من الإجمالي")}`,
        trendCls: "kpi-trend-warn",
        spark: "0,11 14,10 28,12 42,9 56,10",
        stroke: "#D97706",
      },
      {
        label: bi("Scope 2 Emissions", "انبعاثات النطاق الثاني (Scope 2)"),
        val: fmt(d.scopes.scope2, 0),
        unit: "kgCO₂e",
        icon: "fa-bolt",
        cls: "sky",
        origin: bi("Measured Utility", "فواتير كهرباء"),
        originCls: "badge-measured",
        trend: `${total ? fmt((d.scopes.scope2 / total) * 100, 1) : 0}% ${bi("of total", "من الإجمالي")}`,
        trendCls: "kpi-trend-info",
        spark: "0,4 14,5 28,7 42,9 56,11",
        stroke: "#0284C7",
      },
      {
        label: bi("Scope 3 Emissions", "انبعاثات النطاق الثالث (Scope 3)"),
        val: fmt(d.scopes.scope3, 0),
        unit: "kgCO₂e",
        icon: "fa-boxes-packing",
        cls: "",
        origin: d.scopes.scope3 > 0 ? bi("Estimated / Partial", "تقديري / جزئي") : bi("Not Reported", "غير مدرج"),
        originCls: d.scopes.scope3 > 0 ? "badge-estimated" : "badge-neutral",
        trend: `${total ? fmt((d.scopes.scope3 / total) * 100, 1) : 0}% ${bi("of reported scope", "من الإجمالي")}`,
        trendCls: "kpi-trend-info",
        spark: "0,13 14,12 28,13 42,14 56,15",
        stroke: "#059669",
      },
      {
        label: bi("Carbon Intensity / Capita", "كثافة الكربون للفرد"),
        val: perCapita !== null ? perCapita.toFixed(3) : d.traces.length ? fmt(total / d.traces.length / 1000, 2) : "—",
        unit: perCapita !== null ? "tCO₂e / person·yr" : "tCO₂e / activity",
        icon: "fa-users",
        cls: "",
        origin: bi("Calculated", "محسوب"),
        originCls: "badge-calculated",
        trend: perCapita !== null ? `${fmt(d.population)} ${bi("campus population", "طالب وموظف")}` : `${d.traces.length} ${bi("calculated records", "نشاط محتسب")}`,
        trendCls: "kpi-trend-good",
        spark: "0,7 14,9 28,10 42,12 56,13",
        stroke: "#059669",
      },
      {
        label: bi("Data Coverage / Quality", "تغطية وجودة البيانات"),
        val: `${fmt(dq.completenessPct, 1)}%`,
        unit: `${dq.calculatedCount} ${bi("rows", "سجل")}`,
        icon: "fa-shield-halved",
        cls: "",
        origin: dq.missingCount + dq.invalidUnitCount + dq.unsupportedCount > 0 ? bi("Review Req.", "يحتاج مراجعة") : bi("Verified Trail", "سجل موثق"),
        originCls: dq.missingCount + dq.invalidUnitCount + dq.unsupportedCount > 0 ? "badge-estimated" : "badge-measured",
        trend: `${dq.measuredCount} ${bi("measured", "مقاس")} · ${dq.estimatedCount} ${bi("est.", "تقديري")}`,
        trendCls: "kpi-trend-good",
        spark: "0,12 14,10 28,8 42,5 56,3",
        stroke: "#059669",
      },
    ];

    el.innerHTML = cards.map((c) => `
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">${c.label}</span>
          <span class="kpi-icon ${c.cls}"><i class="fa-solid ${c.icon}"></i></span>
        </div>
        <div class="kpi-val-row">
          <span class="kpi-value ltr-num">${c.val}</span>
          <span class="kpi-unit">${c.unit}</span>
        </div>
        <div class="kpi-foot">
          <span class="badge ${c.originCls}">${c.origin}</span>
          <svg class="sparkline" viewBox="0 0 56 20" aria-hidden="true">
            <polyline fill="none" stroke="${c.stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${c.spark}" />
          </svg>
        </div>
        <div class="${c.trendCls}" style="font-size:0.73rem;">${c.trend}</div>
      </div>
    `).join("");

    // Provenance notice bar
    const provEl = document.getElementById("ea-provenance-banner");
    if (provEl) {
      const flagCnt = (d.reviewRows || []).length;
      provEl.className = `info-strip ${flagCnt > 0 ? "amber" : "neutral"}`;
      provEl.innerHTML = `
        <div>
          <strong>${bi("Data Boundary & Verification:", "نطاق البيانات والتوثيق:")}</strong>
          ${d.dataQuality.note}
          ${includeEcoSortFeed && d.avoidedCircularKg > 0 && !d.isUploaded ? ` · <span style="color:var(--emerald-dark);font-weight:700;">EcoSort Separate Avoided Credit: -${fmt(d.avoidedCircularKg, 2)} kgCO₂e/mo</span>` : ""}
        </div>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
          <span class="badge badge-measured">${bi("Measured = Utility/Metered", "مقاس = فواتير/عدادات")}</span>
          <span class="badge badge-calculated">${bi("Calculated = Factor × Qty", "محسوب = معامل × كمية")}</span>
          <span class="badge badge-estimated">${bi("Estimated = Proxy/Assumed", "تقديري = معاملات بديلة")}</span>
        </div>
      `;
    }
  }

  // ==================== 5 ANALYTICS CHARTS & HOTSPOTS (SECTION 5 A–E) ====================
  function renderAnalytics() {
    if (typeof Chart === "undefined") return;
    const d = activeDataset;
    Chart.defaults.color = "#475569";
    Chart.defaults.font.family = window.EcoI18n.getLang() === "ar" ? "'Cairo', sans-serif" : "'Inter', sans-serif";

    // A. Scope 1, 2, 3 Donut
    const sCtx = document.getElementById("ea-scope-donut")?.getContext("2d");
    const sEmpty = document.getElementById("ea-scope-empty");
    if (sCtx) {
      if (eaCharts.scopeDonut) eaCharts.scopeDonut.destroy();
      if (d.scopes.totalOperational <= 0) {
        sEmpty?.classList.remove("hidden");
      } else {
        sEmpty?.classList.add("hidden");
        eaCharts.scopeDonut = new Chart(sCtx, {
          type: "doughnut",
          data: {
            labels: ["Scope 1 (Direct Fuels)", "Scope 2 (Electricity)", "Scope 3 (Value Chain & Waste)"],
            datasets: [{
              data: [d.scopes.scope1, d.scopes.scope2, d.scopes.scope3],
              backgroundColor: ["#D97706", "#0284C7", "#059669"],
              borderColor: "#FFFFFF",
              borderWidth: 2,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "66%",
            plugins: {
              legend: { position: "bottom", labels: { boxWidth: 11, font: { size: 11 } } },
              tooltip: {
                callbacks: {
                  label: (c) => `${c.label}: ${fmt(c.parsed, 1)} kgCO₂e (${fmt((c.parsed / d.scopes.totalOperational) * 100, 1)}%)`,
                },
              },
            },
          },
        });
      }
    }

    // B. Carbon Footprint Trends (Line) — Only show if multi-period dates exist!
    const tCtx = document.getElementById("ea-trend-line")?.getContext("2d");
    const tEmpty = document.getElementById("ea-trend-empty");
    const tBadge = document.getElementById("ea-trend-badge");
    if (tCtx) {
      if (eaCharts.trendLine) eaCharts.trendLine.destroy();
      if (!d.monthlySeries || d.monthlySeries.labels.length < 2) {
        tEmpty?.classList.remove("hidden");
        if (tBadge) tBadge.textContent = bi("Unavailable for single period", "غير متاح لفترة واحدة");
      } else {
        tEmpty?.classList.add("hidden");
        if (tBadge) tBadge.textContent = d.monthlySeries.isModeledHistory ? bi("Modeled Baseline Trend", "سلسلة مرجعية") : bi("Parsed from Upload Dates", "مستخرج من التواريخ");
        const datasets = [{
          label: bi("Current Period Series (kgCO₂e)", "الفترة الحالية (كجم CO₂e)"),
          data: d.monthlySeries.currentKg,
          borderColor: "#0284C7",
          backgroundColor: "rgba(2, 132, 199, 0.08)",
          borderWidth: 2.5,
          tension: 0.3,
          fill: true,
          pointRadius: 4,
        }];
        if (d.monthlySeries.previousYearKg) {
          datasets.push({
            label: bi("Prior Year Baseline", "العام المرجعي السابق"),
            data: d.monthlySeries.previousYearKg,
            borderColor: "#94A3B8",
            borderDash: [5, 5],
            borderWidth: 2,
            tension: 0.3,
            fill: false,
            pointRadius: 3,
          });
        }
        eaCharts.trendLine = new Chart(tCtx, {
          type: "line",
          data: { labels: d.monthlySeries.labels, datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } } },
            scales: {
              y: { beginAtZero: false, grid: { color: "#F1F5F9" } },
              x: { grid: { display: false } },
            },
          },
        });
      }
    }

    // C. Emissions by Category (Horizontal Bar)
    const cCtx = document.getElementById("ea-cat-bar")?.getContext("2d");
    if (cCtx) {
      if (eaCharts.catBar) eaCharts.catBar.destroy();
      const cats = ["Electricity", "Fuel", "Transportation", "Purchased Materials", "Waste"];
      const catLabels = [
        bi("Electricity", "الكهرباء"),
        bi("Fuel", "الوقود الثابت"),
        bi("Transportation", "النقل والأسطول"),
        bi("Purchased Materials", "المواد المشتراة"),
        bi("Waste", "المخلفات"),
      ];
      eaCharts.catBar = new Chart(cCtx, {
        type: "bar",
        data: {
          labels: catLabels,
          datasets: [{
            label: "kgCO₂e",
            data: cats.map((k) => Number((d.categories[k] || 0).toFixed(2))),
            backgroundColor: ["#0284C7", "#D97706", "#0EA5E9", "#64748B", "#059669"],
            borderRadius: 6,
            barThickness: 22,
          }],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { color: "#F1F5F9" } },
            y: { grid: { display: false } },
          },
        },
      });
    }

    // D. Waste & Recycling Impact (Generated vs Recycled vs Diverted)
    const wCtx = document.getElementById("ea-waste-bar")?.getContext("2d");
    const wEmpty = document.getElementById("ea-waste-empty");
    if (wCtx) {
      if (eaCharts.wasteBar) eaCharts.wasteBar.destroy();
      const hasLinkedWaste = d.hasWasteData || (includeEcoSortFeed && !d.isUploaded);
      const effDiverted = includeEcoSortFeed ? d.divertedWasteKg : (d.isUploaded ? d.divertedWasteKg : 0);
      const effLandfill = Math.max(0, d.totalWasteKg - effDiverted);
      if (!hasLinkedWaste || (d.totalWasteKg <= 0 && effDiverted <= 0)) {
        wEmpty?.classList.remove("hidden");
      } else {
        wEmpty?.classList.add("hidden");
        eaCharts.wasteBar = new Chart(wCtx, {
          type: "bar",
          data: {
            labels: [
              bi("Waste Generated", "إجمالي المخلفات"),
              bi("Recycled / Composted", "معاد تدويره"),
              bi("Diverted from Landfill", "محوّل عن المدفن"),
              bi("Landfilled Residual", "مرسل للمدفن"),
            ],
            datasets: [{
              label: bi("Mass (kg / period)", "الوزن (كجم)"),
              data: [d.totalWasteKg, effDiverted, effDiverted, effLandfill],
              backgroundColor: ["#334155", "#059669", "#10B981", "#DC2626"],
              borderRadius: 6,
              barThickness: 32,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { beginAtZero: true, grid: { color: "#F1F5F9" } },
              x: { grid: { display: false } },
            },
          },
        });
      }
    }

    // E. Carbon Hotspots Ranked List
    const hEl = document.getElementById("ea-hotspots-list");
    if (hEl) {
      const { hotspots } = EcoCore.computeHotspotsAndRecs(d, includeEcoSortFeed);
      if (!hotspots.length) {
        hEl.innerHTML = `<div class="empty-state">${bi("No operational emissions calculated yet. Upload activity data to rank hotspots.", "لا توجد انبعاثات محسوبة بعد.")}</div>`;
      } else {
        hEl.innerHTML = hotspots.map((h) => {
          const fillCls = h.severity === "High" ? "high" : h.severity === "Medium" ? "med" : "";
          const badgeCls = h.severity === "High" ? "badge-rejected" : h.severity === "Medium" ? "badge-estimated" : "badge-measured";
          return `
            <div class="hotspot-item" onclick="window.EcoAuditUI.inspectLedgerTrace('${h.id}')">
              <div class="hotspot-top">
                <div style="font-size:0.84rem;font-weight:700;color:var(--ink);">
                  <span style="color:var(--sky-dark);">#${h.rank}</span> ${bi(h.labelEn, h.labelAr)}
                </div>
                <span class="badge ${badgeCls}">${h.severity}</span>
              </div>
              <div class="hotspot-bar-bg"><div class="hotspot-bar-fill ${fillCls}" style="width:${Math.min(100, h.pctOfTotal)}%;"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--muted);">
                <span>${h.scope} · ${h.factorSource}</span>
                <span class="ltr-num"><strong style="color:var(--ink);">${fmt(h.emissionsKg, 1)} kgCO₂e</strong> (${h.pctOfTotal}%)</span>
              </div>
            </div>
          `;
        }).join("");
      }
    }
  }

  // ==================== 11-STAGE EXCEL / CSV UPLOAD WORKFLOW (SECTION 6) ====================
  function setWizardStage(stageNum) {
    for (let i = 1; i <= 5; i++) {
      const el = document.getElementById(`wiz-step-${i}`);
      if (!el) continue;
      el.classList.remove("active", "done");
      if (i < stageNum) el.classList.add("done");
      else if (i === stageNum) el.classList.add("active");
    }
  }

  function downloadSampleTemplate(type) {
    const csv = EcoCore.SAMPLE_TEMPLATES[type] || EcoCore.SAMPLE_TEMPLATES.university;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ecoaudit_${type}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
    window.EcoToast.show(bi(`Downloaded ${type} template CSV`, `تم تنزيل نموذج ${type}`), "success");
  }

  async function handleFileSelected(file) {
    if (!file) return;
    const errBox = document.getElementById("upload-error-box");
    errBox?.classList.add("hidden");

    const name = file.name || "data.csv";
    const isExcel = /\.(xlsx|xls)$/i.test(name);
    const isCsv = /\.csv$/i.test(name);
    if (!isExcel && !isCsv) {
      if (errBox) {
        errBox.textContent = bi(`Unsupported format "${name}". Please upload .xlsx, .xls, or .csv files.`, `صيغة غير مدعومة "${name}". الرجاء رفع ملف Excel أو CSV.`);
        errBox.classList.remove("hidden");
      }
      return;
    }

    try {
      setWizardStage(2);
      let headers = [];
      let rows = [];
      let sheetNames = [];

      if (isExcel) {
        if (typeof XLSX === "undefined") {
          throw new Error(bi("Excel parser (SheetJS) requires an internet connection or local xlsx library. Please export your sheet as .csv or check connectivity.", "مكتبة قراءة Excel (SheetJS) غير متوفرة حالياً (أوفلاين). يمكنك حفظ الملف كـ CSV ورفعه فوراً."));
        }
        const buf = await file.arrayBuffer();
        parsedWorkbook = XLSX.read(buf, { type: "array" });
        sheetNames = parsedWorkbook.SheetNames || [];
        if (!sheetNames.length) throw new Error("Workbook has no sheets.");
        const sheet = parsedWorkbook.Sheets[sheetNames[0]];
        const csvStr = XLSX.utils.sheet_to_csv(sheet);
        const parsed = EcoCore.parseCsvText(csvStr);
        headers = parsed.headers;
        rows = parsed.rows;
      } else {
        parsedWorkbook = null;
        const text = await file.text();
        const parsed = EcoCore.parseCsvText(text);
        headers = parsed.headers;
        rows = parsed.rows;
      }

      const mapping = EcoCore.autoDetectColumnMapping(headers);
      pendingUpload = { filename: name, sheetNames, rawHeaders: headers, rawRows: rows, mapping };
      renderUploadPreviewAndMapping();
      runPreFlightDiagnostics();
      setWizardStage(4);
      document.getElementById("upload-staging-area")?.classList.remove("hidden");
      window.EcoToast.show(bi(`Parsed ${rows.length} rows from ${name}`, `تم قراءة ${rows.length} صف من ${name}`), "success");
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message || String(err);
        errBox.classList.remove("hidden");
      }
      setWizardStage(1);
    }
  }

  function switchExcelSheet(sheetName) {
    if (!parsedWorkbook || !pendingUpload) return;
    const sheet = parsedWorkbook.Sheets[sheetName];
    if (!sheet) return;
    const csvStr = XLSX.utils.sheet_to_csv(sheet);
    const parsed = EcoCore.parseCsvText(csvStr);
    pendingUpload.rawHeaders = parsed.headers;
    pendingUpload.rawRows = parsed.rows;
    pendingUpload.mapping = EcoCore.autoDetectColumnMapping(parsed.headers);
    renderUploadPreviewAndMapping();
    runPreFlightDiagnostics();
  }

  function renderUploadPreviewAndMapping() {
    if (!pendingUpload) return;
    const { filename, sheetNames, rawHeaders, rawRows, mapping } = pendingUpload;

    document.getElementById("upload-file-meta").textContent = `${filename} · ${rawRows.length} ${bi("rows", "صف")} · ${rawHeaders.length} ${bi("columns", "عمود")}`;

    const sheetWrap = document.getElementById("upload-sheet-wrap");
    const sheetSel = document.getElementById("upload-sheet-select");
    if (sheetNames.length > 1 && sheetWrap && sheetSel) {
      sheetWrap.classList.remove("hidden");
      sheetSel.innerHTML = sheetNames.map((s) => `<option value="${s}">${s}</option>`).join("");
    } else if (sheetWrap) {
      sheetWrap.classList.add("hidden");
    }

    // Column mapping selects
    const roles = [
      { key: "date", label: bi("Date / Period Column", "عمود التاريخ / الفترة") },
      { key: "facility", label: bi("Facility / Source Column", "عمود الموقع / الكلية") },
      { key: "activity", label: bi("Activity / Utility / Category *", "عمود النشاط / الفئة *") },
      { key: "quantity", label: bi("Quantity / Usage Value *", "عمود الكمية / الاستهلاك *") },
      { key: "unit", label: bi("Unit (UOM) *", "عمود الوحدة *") },
      { key: "scope", label: bi("Scope (Optional)", "النطاق (اختياري)") },
      { key: "cost", label: bi("Cost / Spend (Optional)", "التكلفة (اختياري)") },
    ];
    const mapGrid = document.getElementById("upload-mapping-grid");
    mapGrid.innerHTML = roles.map((r) => `
      <div class="mapping-field">
        <label for="map-col-${r.key}">${r.label}</label>
        <select id="map-col-${r.key}" class="select-control" style="width:100%;" onchange="window.EcoAuditUI.updateColumnMap('${r.key}', this.value)">
          <option value="">— ${bi("Not Mapped", "غير محدد")} —</option>
          ${rawHeaders.map((h) => `<option value="${h.replace(/"/g, "&quot;")}" ${mapping[r.key] === h ? "selected" : ""}>${h}</option>`).join("")}
        </select>
      </div>
    `).join("");

    // Raw table preview (first 12 rows)
    const headRow = `<tr><th>#</th>${rawHeaders.map((h) => `<th>${h}</th>`).join("")}</tr>`;
    const bodyRows = rawRows.slice(0, 12).map((r) => `<tr><td class="ltr-num">${r.__rowNum}</td>${rawHeaders.map((h) => `<td>${r[h] || "<span style='color:var(--subtle-text)'>(empty)</span>"}</td>`).join("")}</tr>`).join("");
    document.getElementById("upload-preview-thead").innerHTML = headRow;
    document.getElementById("upload-preview-tbody").innerHTML = bodyRows;
  }

  function updateColumnMap(roleKey, colName) {
    if (!pendingUpload) return;
    pendingUpload.mapping[roleKey] = colName;
    runPreFlightDiagnostics();
  }

  function runPreFlightDiagnostics() {
    if (!pendingUpload) return;
    const country = document.getElementById("upload-country-select")?.value || "Egypt";
    const result = EcoCore.validateAndCalculateUpload(pendingUpload.rawRows, pendingUpload.mapping, {
      filename: pendingUpload.filename,
      country,
      institution: document.getElementById("upload-org-input")?.value || pendingUpload.filename.replace(/\.(csv|xlsx|xls)$/i, ""),
    });
    pendingUpload.validatedPreview = result;
    const dq = result.dataQuality;

    document.getElementById("dq-summary-cards").innerHTML = [
      { lbl: bi("Completeness", "اكتمال البيانات"), val: `${dq.completenessPct}%`, cls: "badge-measured" },
      { lbl: bi("Missing / Invalid Values", "قيم ناقصة/خاطئة"), val: dq.missingCount, cls: dq.missingCount ? "badge-rejected" : "badge-neutral" },
      { lbl: bi("Invalid / Incompatible Units", "وحدات غير صالحة"), val: dq.invalidUnitCount, cls: dq.invalidUnitCount ? "badge-rejected" : "badge-neutral" },
      { lbl: bi("Duplicate Signatures", "سجلات مكررة"), val: dq.duplicateCount, cls: dq.duplicateCount ? "badge-estimated" : "badge-neutral" },
      { lbl: bi("Unsupported Categories", "فئات غير مدعومة"), val: dq.unsupportedCount, cls: dq.unsupportedCount ? "badge-estimated" : "badge-neutral" },
      { lbl: bi("Estimated vs Measured", "تقديري مقابل مقاس"), val: `${dq.estimatedCount} Est / ${dq.measuredCount} Meas`, cls: "badge-calculated" },
    ].map((c) => `
      <div style="border:1px solid var(--border);border-radius:10px;padding:0.7rem 0.85rem;background:var(--bg-canvas);">
        <div style="font-size:0.73rem;color:var(--muted);margin-bottom:0.25rem;">${c.lbl}</div>
        <div style="font-size:1.05rem;font-weight:800;color:var(--ink);" class="ltr-num">${c.val}</div>
      </div>
    `).join("");

    const flagBox = document.getElementById("dq-flagged-rows");
    if (!result.reviewRows.length && dq.duplicateCount === 0) {
      flagBox.innerHTML = `<div class="info-strip green"><i class="fa-solid fa-circle-check"></i> ${bi("All rows validated cleanly with zero unit errors or missing fields.", "جميع الصفوف صالحة وخالية من أخطاء الوحدات والقيم.")}</div>`;
    } else {
      const items = (result.diagnostics || []).filter((x) => x.status !== "validated").slice(0, 15);
      flagBox.innerHTML = `
        <div class="info-strip amber" style="margin-bottom:0.6rem;">
          <span><i class="fa-solid fa-triangle-exclamation"></i> <strong>${items.length} ${bi("validation notices detected:", "ملاحظات تدقيق مكتشفة:")}</strong> ${bi("Invalid/unsupported rows are preserved transparently and excluded from emission totals.", "الصفوف غير الصالحة تُحفظ بشفافية ولا تُحذف بصمت ولا تدخل في الحساب.")}</span>
        </div>
        <div class="table-wrap" style="max-height:210px;overflow-y:auto;">
          <table class="data-table">
            <thead><tr><th>Row</th><th>Activity</th><th>Qty / Unit</th><th>Status</th><th>Diagnostic Reason</th></tr></thead>
            <tbody>
              ${items.map((it) => `
                <tr>
                  <td class="ltr-num">#${it.rowNum}</td>
                  <td>${it.actText}</td>
                  <td class="ltr-num">${it.qtyRaw} ${it.unitRaw}</td>
                  <td><span class="badge ${it.status === "rejected" ? "badge-rejected" : "badge-estimated"}">${it.status}</span></td>
                  <td style="font-size:0.77rem;">${it.reason}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  async function confirmAndCalculateImport() {
    if (!pendingUpload || !pendingUpload.validatedPreview) return;
    setWizardStage(5);
    const progWrap = document.getElementById("upload-processing-box");
    const progBar = document.getElementById("upload-proc-bar");
    const progTxt = document.getElementById("upload-proc-text");
    progWrap?.classList.remove("hidden");

    const updateProg = (pct, msg) => {
      if (progBar) progBar.style.width = `${pct}%`;
      if (progTxt) progTxt.textContent = msg;
    };

    try {
      updateProg(25, bi("Validating mapped columns & physical units...", "التحقق من الأعمدة والوحدات..."));
      await new Promise((r) => setTimeout(r, 180));

      // Attempt live FastAPI backend execution if online
      if (apiOnline) {
        updateProg(50, bi("Submitting normalized CSV to EcoAudit Python engine...", "إرسال البيانات لمحرك EcoAudit..."));
        const csvString = EcoCore.buildCanonicalCsvForBackend(pendingUpload.rawRows, pendingUpload.mapping);
        const blob = new Blob([csvString], { type: "text/csv" });
        const formData = new FormData();
        formData.append("file", blob, pendingUpload.filename.replace(/\.(xlsx|xls)$/i, ".csv"));
        const country = document.getElementById("upload-country-select")?.value || "Egypt";
        const res = await fetch(`${EcoCore.API_BASE}/api/runs?provider=mock&year=2024&country=${encodeURIComponent(country === "UK" ? "UK" : "UK")}`, {
          method: "POST",
          body: formData,
        });
        if (res.ok) {
          const created = await res.json();
          activeRunId = created.run_id;
          // Poll briefly until completed
          for (let attempt = 0; attempt < 20; attempt++) {
            await new Promise((r) => setTimeout(r, 250));
            const st = await fetch(`${EcoCore.API_BASE}/api/runs/${activeRunId}/status`).then((r) => r.json());
            updateProg(Math.max(55, st.progress || 75), `${bi("Backend pipeline stage:", "مرحلة السيرفر:")} ${st.stage}`);
            if (st.status === "complete" || st.status === "complete_with_review" || st.status === "failed") break;
          }
        }
      }

      updateProg(90, bi("Recomputing Scope 1/2/3 totals, Hotspots & Audit Ledger...", "حساب النطاقات والبؤر وسجل الأدلة..."));
      await new Promise((r) => setTimeout(r, 160));

      runPreFlightDiagnostics();
      activeDataset = pendingUpload.validatedPreview;
      activeDatasetKey = "uploaded";
      syncHeaderControls();
      renderAll();

      updateProg(100, bi("Import complete — EcoAudit dashboard updated.", "اكتمل الاستيراد وتحديث المنصة بنجاح."));
      window.EcoToast.show(bi(`Imported ${activeDataset.dataQuality.calculatedCount} calculated records from ${pendingUpload.filename}`, `تم استيراد واحتساب ${activeDataset.dataQuality.calculatedCount} سجل بنجاح`), "success");
      setTimeout(() => switchEcoAuditTab("overview"), 650);
    } catch (err) {
      window.EcoToast.show(err.message || "Import processing error", "error");
    }
  }

  function loadSampleDirectly(type) {
    const csv = EcoCore.SAMPLE_TEMPLATES[type] || EcoCore.SAMPLE_TEMPLATES.university;
    const blob = new Blob([csv], { type: "text/csv" });
    const file = new File([blob], `sample_${type}_audit.csv`, { type: "text/csv" });
    handleFileSelected(file);
  }

  // ==================== AI INTELLIGENCE CENTER (SECTION 7) ====================
  function renderRecommendations() {
    const el = document.getElementById("ea-ai-recommendations");
    if (!el) return;
    const { recs } = EcoCore.computeHotspotsAndRecs(activeDataset, includeEcoSortFeed);
    if (!recs.length) {
      el.innerHTML = `<div class="empty-state">${bi("Upload or select an active dataset to generate evidence-backed reduction strategies.", "اختر أو ارفع ملف بيانات لتوليد توصيات مدعومة بالأدلة.")}</div>`;
      return;
    }
    el.innerHTML = recs.map((r) => `
      <article class="rec-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">
          <strong style="font-size:0.9rem;color:var(--ink);">${r.action}</strong>
          <span class="badge ${r.confidence === "High" ? "badge-measured" : "badge-calculated"}">${r.confidence} Confidence</span>
        </div>
        <div style="font-size:0.8rem;color:var(--slate);"><strong>${bi("Problem Identified:", "المشكلة المحددة:")}</strong> ${r.problem}</div>
        <div style="font-size:0.78rem;color:var(--muted);"><strong>${bi("Supporting Evidence:", "الأدلة الداعمة:")}</strong> ${r.evidence}</div>
        <div class="rec-meta-grid">
          <div>
            <div style="color:var(--muted);font-size:0.7rem;">${bi("Potential Cut", "الخفض المحتمل")}</div>
            <div class="ltr-num" style="font-weight:700;color:var(--emerald-dark);">-${fmt(r.potentialReductionKg, 0)} kgCO₂e (${r.potentialPct}%)</div>
          </div>
          <div style="grid-column:span 2;">
            <div style="color:var(--muted);font-size:0.7rem;">${bi("Estimated Financial Impact", "الأثر المالي المقدر")}</div>
            <div style="font-weight:600;color:var(--sky-dark);">${r.financialSavingsText}</div>
          </div>
        </div>
        <div style="font-size:0.73rem;color:var(--muted);border-top:1px solid #F1F5F9;padding-top:0.45rem;">
          <strong>${bi("Assumptions & Limitations:", "الافتراضات والحدود:")}</strong> ${r.assumptions}
        </div>
      </article>
    `).join("");
  }

  async function askAIAnalyst(customQuestion) {
    const input = document.getElementById("ea-ai-question-input");
    const question = (customQuestion || input?.value || "").trim();
    if (!question) return;
    if (!customQuestion && input) input.value = "";

    const feed = document.getElementById("ea-ai-chat-feed");
    feed.insertAdjacentHTML("beforeend", `<div class="ai-msg user"><div style="font-size:0.82rem;font-weight:600;color:var(--ink);">${question}</div></div>`);

    const loadingId = `ai-load-${Date.now()}`;
    feed.insertAdjacentHTML("beforeend", `<div class="ai-msg assistant" id="${loadingId}"><i class="fa-solid fa-spinner fa-spin"></i> ${bi("Retrieving calculation traces & factor evidence...", "جاري تحليل السجلات ومعاملات الكربون...")}</div>`);
    feed.scrollTop = feed.scrollHeight;

    let responseData = null;
    if (apiOnline && !activeDataset.isUploaded && activeDatasetKey !== "standalone_factory") {
      try {
        const res = await fetch(`${EcoCore.API_BASE}/api/campus/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question }),
        });
        if (res.ok) responseData = await res.json();
      } catch (_) {}
    }

    if (!responseData) {
      responseData = EcoCore.answerQuestionOffline(question, activeDataset, includeEcoSortFeed);
    }

    const loadEl = document.getElementById(loadingId);
    if (loadEl) {
      loadEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
          <strong style="font-size:0.86rem;color:var(--sky-dark);"><i class="fa-solid fa-wand-magic-sparkles"></i> ${responseData.title}</strong>
          <span class="badge badge-calculated">${responseData.confidence} Confidence</span>
        </div>
        <p style="font-size:0.83rem;color:var(--ink);line-height:1.55;margin-bottom:0.55rem;">${responseData.answer}</p>
        <div style="font-size:0.75rem;color:var(--slate);background:var(--bg-canvas);border:1px solid var(--border);border-radius:8px;padding:0.55rem 0.7rem;">
          <strong>${bi("Retrieved Evidence:", "الأدلة المسترجعة:")}</strong>
          <ul style="margin:0.25rem 0 0.35rem 1.1rem;">${(responseData.evidence || []).map((e) => `<li>${e}</li>`).join("")}</ul>
          <div style="color:var(--muted);"><strong>${bi("Assumptions / Limits:", "الافتراضات:")}</strong> ${(responseData.assumptions || []).join(" ")} ${responseData.limitations || ""}</div>
        </div>
      `;
    }
    feed.scrollTop = feed.scrollHeight;
  }

  function getLinkedAvoidedTraces() {
    if (!includeEcoSortFeed || activeDataset.isUploaded || activeDataset.datasetKey === "standalone_factory") {
      return [];
    }
    return [
      { id: "AV-METAL", source: "EcoSort Fleet", fileRow: "ECU 26 Bins", ledgerType: "AVOIDED_CREDIT", scope: "Avoided (Separate)", categoryGroup: "Circular Offset", ghgCategory: "EcoSort Resource Recovery", labelEn: "Aluminum Cans Recycled", labelAr: "معادن ألومنيوم (EcoSort)", quantity: 390, unit: "kg", normQty: 390, normUnit: "kg", factorId: "EPA-WARM-ALUMINUM-RECYCLED-KG", factorVal: 10.086, factorUnit: "kgCO2e/kg", factorSource: "US EPA WARM", factorYear: 2024, formula: "390 kg × 10.08600 = -3,933.54 kgCO2e avoided", emissionsKg: 3933.54, assumptions: "Reported outside Scope 1/2/3 inventory per GHG Protocol.", timestamp: "2026-11-30T23:59:00Z" },
      { id: "AV-PAPER", source: "EcoSort Fleet", fileRow: "ECU 26 Bins", ledgerType: "AVOIDED_CREDIT", scope: "Avoided (Separate)", categoryGroup: "Circular Offset", ghgCategory: "EcoSort Resource Recovery", labelEn: "Paper & Cardboard Recycled", labelAr: "ورق وكرتون (EcoSort)", quantity: 520, unit: "kg", normQty: 520, normUnit: "kg", factorId: "EPA-WARM-PAPER-RECYCLED-KG", factorVal: 3.142, factorUnit: "kgCO2e/kg", factorSource: "US EPA WARM", factorYear: 2024, formula: "520 kg × 3.14200 = -1,633.84 kgCO2e avoided", emissionsKg: 1633.84, assumptions: "Reported outside Scope 1/2/3 inventory per GHG Protocol.", timestamp: "2026-11-30T23:59:00Z" },
      { id: "AV-PET", source: "EcoSort Fleet", fileRow: "ECU 26 Bins", ledgerType: "AVOIDED_CREDIT", scope: "Avoided (Separate)", categoryGroup: "Circular Offset", ghgCategory: "EcoSort Resource Recovery", labelEn: "PET Bulk + 3D Filament Upcycling", labelAr: "PET + خيوط 3D (EcoSort)", quantity: 780, unit: "kg", normQty: 780, normUnit: "kg", factorId: "EPA-WARM-PET / ECOSORT-FILAMENT", factorVal: 1.271, factorUnit: "kgCO2e/kg", factorSource: "US EPA WARM + EcoSort LCI", factorYear: 2025, formula: "(702×1.168) + (78×2.200) = -991.54 kgCO2e avoided", emissionsKg: 991.54, assumptions: "Includes filament resin substitution net of local extrusion grid power.", timestamp: "2026-11-30T23:59:00Z" },
      { id: "AV-ORG", source: "EcoSort Fleet", fileRow: "ECU 26 Bins", ledgerType: "AVOIDED_CREDIT", scope: "Avoided (Separate)", categoryGroup: "Circular Offset", ghgCategory: "EcoSort Resource Recovery", labelEn: "Organic Composting", labelAr: "مخلفات عضوية (كمبوست)", quantity: 468, unit: "kg", normQty: 468, normUnit: "kg", factorId: "DEFRA-WARM-ORGANIC-COMPOSTED-KG", factorVal: 0.58, factorUnit: "kgCO2e/kg", factorSource: "UK DEFRA / EPA WARM", factorYear: 2024, formula: "468 kg × 0.58000 = -271.44 kgCO2e avoided", emissionsKg: 271.44, assumptions: "Diverted to campus landscaping aerobic compost.", timestamp: "2026-11-30T23:59:00Z" },
    ];
  }

  // ==================== AUDIT LEDGER (SECTION 8) ====================
  function renderLedger() {
    const tbody = document.getElementById("ea-ledger-tbody");
    const reviewTbody = document.getElementById("ea-review-tbody");
    const reviewWrap = document.getElementById("ea-review-section");
    if (!tbody) return;

    const filterType = document.getElementById("ea-ledger-filter")?.value || "all";
    const searchQ = (document.getElementById("ea-ledger-search")?.value || "").toLowerCase();

    const rows = (activeDataset.traces || []).concat(getLinkedAvoidedTraces());

    const filtered = rows.filter((t) => {
      if (filterType === "op" && t.ledgerType !== "OPERATIONAL_LIABILITY") return false;
      if (filterType === "av" && t.ledgerType !== "AVOIDED_CREDIT") return false;
      if (searchQ && !`${t.labelEn} ${t.labelAr} ${t.factorSource} ${t.scope} ${t.source}`.toLowerCase().includes(searchQ)) return false;
      return true;
    });

    tbody.innerHTML = filtered.length ? filtered.map((t) => {
      const isAv = t.ledgerType === "AVOIDED_CREDIT";
      return `
        <tr>
          <td>
            <span class="badge ${isAv ? "badge-measured" : "badge-calculated"}">${isAv ? bi("Avoided Credit", "وفر دائري") : t.scope}</span>
            <div style="font-size:0.71rem;color:var(--muted);margin-top:2px;">${t.source}</div>
          </td>
          <td>
            <div style="font-weight:700;color:var(--ink);">${bi(t.labelEn, t.labelAr)}</div>
            <div style="font-size:0.73rem;color:var(--muted);">${t.categoryGroup} · ${t.fileRow}</div>
          </td>
          <td class="ltr-num">${fmt(t.quantity, 0)} ${t.unit}</td>
          <td><span class="code-formula">${t.formula}</span></td>
          <td style="font-size:0.77rem;"><strong>${t.factorSource}</strong> (${t.factorYear})</td>
          <td class="ltr-num" style="font-weight:800;color:${isAv ? "var(--emerald-dark)" : "var(--ink)"};">${isAv ? "-" : ""}${fmt(t.emissionsKg, 2)} kg</td>
          <td><button class="btn" style="padding:0.3rem 0.6rem;font-size:0.74rem;" onclick="window.EcoAuditUI.inspectLedgerTrace('${t.id}')"><i class="fa-solid fa-eye"></i> ${bi("Inspect", "تفاصيل")}</button></td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="7"><div class="empty-state">${bi("No ledger records match your search.", "لا توجد سجلات مطابقة.")}</div></td></tr>`;

    // Review / Flagged / Rejected transparency section
    const rev = activeDataset.reviewRows || [];
    if (reviewWrap && reviewTbody) {
      if (rev.length) {
        reviewWrap.classList.remove("hidden");
        reviewTbody.innerHTML = rev.map((r) => `
          <tr>
            <td class="ltr-num">#${r.rowNum}</td>
            <td>${r.actText}</td>
            <td class="ltr-num">${r.qtyRaw} ${r.unitRaw}</td>
            <td><span class="badge ${r.status === "rejected" ? "badge-rejected" : "badge-estimated"}">${r.status}</span></td>
            <td style="font-size:0.77rem;">${r.reason}</td>
          </tr>
        `).join("");
      } else {
        reviewWrap.classList.add("hidden");
      }
    }
  }

  function inspectLedgerTrace(traceId) {
    const rows = (activeDataset.traces || []).concat(getLinkedAvoidedTraces());
    const t = rows.find((x) => x.id === traceId);
    if (!t) return;
    document.getElementById("ea-trace-body").innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0.75rem;margin-bottom:1rem;">
        <div><div style="font-size:0.72rem;color:var(--muted);">1. Data Source</div><strong>${t.source}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">2. File / Record Ref</div><strong>${t.fileRow}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">3. Activity Category</div><strong>${t.scope} · ${t.ghgCategory}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">4. Activity Quantity</div><strong class="ltr-num">${fmt(t.quantity, 2)}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">5. Unit</div><strong>${t.unit} → ${t.normUnit || t.unit}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">6. Emission Factor</div><strong class="ltr-num">${t.factorVal} ${t.factorUnit}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">7. Factor Source</div><strong>${t.factorSource}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">8. Factor Year</div><strong class="ltr-num">${t.factorYear}</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">10. Final Result</div><strong class="ltr-num" style="color:var(--emerald-dark);">${fmt(t.emissionsKg, 2)} kgCO₂e</strong></div>
        <div><div style="font-size:0.72rem;color:var(--muted);">12. Timestamp</div><span class="ltr-num" style="font-size:0.76rem;">${t.timestamp}</span></div>
      </div>
      <div style="margin-bottom:0.8rem;">
        <div style="font-size:0.73rem;color:var(--muted);margin-bottom:0.25rem;">9. Calculation Formula</div>
        <div class="code-formula" style="width:100%;padding:0.55rem;">${t.formula}</div>
      </div>
      <div style="background:var(--bg-canvas);border:1px solid var(--border);border-radius:8px;padding:0.65rem 0.85rem;font-size:0.79rem;">
        <strong>11. Assumptions & Provenance Notes:</strong> ${t.assumptions}
      </div>
    `;
    document.getElementById("ea-trace-modal").classList.add("open");
  }

  // ==================== 6-LEVER SUSTAINABILITY SIMULATOR (SECTION 9) ====================
  function getSimParams() {
    return {
      solarPct: document.getElementById("sim-solar")?.value || 0,
      elecCutPct: document.getElementById("sim-elec-cut")?.value || 0,
      wasteBoostPct: document.getElementById("sim-waste-boost")?.value || 0,
      transportCutPct: document.getElementById("sim-transport-cut")?.value || 0,
      supplierCutPct: document.getElementById("sim-supplier-cut")?.value || 0,
      targetBins: document.getElementById("sim-bins")?.value || 26,
      filamentPct: document.getElementById("sim-filament")?.value || 10,
      investmentEgp: document.getElementById("sim-investment")?.value || "",
    };
  }

  function applySimPreset(preset) {
    const map = {
      pilot: { solarPct: 0, elecCutPct: 5, wasteBoostPct: 0, transportCutPct: 5, supplierCutPct: 0, targetBins: 10, filamentPct: 10 },
      baseline: { solarPct: 0, elecCutPct: 0, wasteBoostPct: 0, transportCutPct: 0, supplierCutPct: 0, targetBins: 26, filamentPct: 10 },
      netzero: { solarPct: 25, elecCutPct: 15, wasteBoostPct: 20, transportCutPct: 25, supplierCutPct: 15, targetBins: 40, filamentPct: 30 },
    }[preset];
    if (!map) return;
    document.getElementById("sim-solar").value = map.solarPct;
    document.getElementById("sim-elec-cut").value = map.elecCutPct;
    document.getElementById("sim-waste-boost").value = map.wasteBoostPct;
    document.getElementById("sim-transport-cut").value = map.transportCutPct;
    document.getElementById("sim-supplier-cut").value = map.supplierCutPct;
    document.getElementById("sim-bins").value = map.targetBins;
    document.getElementById("sim-filament").value = map.filamentPct;
    runSimulator();
  }

  function runSimulator() {
    const p = getSimParams();
    document.getElementById("lbl-sim-solar").textContent = `${p.solarPct}%`;
    document.getElementById("lbl-sim-elec-cut").textContent = `${p.elecCutPct}%`;
    document.getElementById("lbl-sim-waste-boost").textContent = `+${p.wasteBoostPct}%`;
    document.getElementById("lbl-sim-transport-cut").textContent = `${p.transportCutPct}%`;
    document.getElementById("lbl-sim-supplier-cut").textContent = `${p.supplierCutPct}%`;
    document.getElementById("lbl-sim-bins").textContent = `${p.targetBins} ${bi("bins", "سلة")}`;
    document.getElementById("lbl-sim-filament").textContent = `${p.filamentPct}%`;

    const res = EcoCore.simulateLocal(activeDataset, p, includeEcoSortFeed);
    document.getElementById("sim-out-base").textContent = fmt(res.baselineOpMonth, 0);
    document.getElementById("sim-out-proj").textContent = fmt(res.projectedOpMonth, 0);
    document.getElementById("sim-out-cut").textContent = res.opReductionMonth > 0 ? `-${fmt(res.opReductionMonth, 0)} (${res.opReductionPct}%)` : `0 (0%)`;
    document.getElementById("sim-out-sav").textContent = res.hasCalculatedFinancials ? `${fmt(res.monthlyFinancialSavingsEgp)} EGP/mo` : bi("N/A (No Tariff)", "غير متاح");
    document.getElementById("sim-out-inv").textContent = res.investmentEgp > 0 ? `${fmt(res.investmentEgp)} EGP` : bi("Enter CAPEX", "أدخل التكلفة");
    document.getElementById("sim-out-payback").textContent = res.paybackMonths ? `${res.paybackMonths} mo` : "—";

    // Render Baseline vs Projected Bar Chart
    if (typeof Chart !== "undefined") {
      const ctx = document.getElementById("ea-sim-chart")?.getContext("2d");
      if (ctx) {
        if (eaCharts.simCompare) eaCharts.simCompare.destroy();
        eaCharts.simCompare = new Chart(ctx, {
          type: "bar",
          data: {
            labels: [bi("Electricity (Scope 2)", "الكهرباء"), bi("Transport & Fuels", "النقل والوقود"), bi("Materials & Waste", "المواد والمخلفات")],
            datasets: [
              { label: bi("Baseline (kgCO₂e/mo)", "الأساس"), data: [res.breakdown.baselineElec, res.breakdown.baselineTrans, res.breakdown.baselineOther], backgroundColor: "#94A3B8", borderRadius: 5 },
              { label: bi("Projected Scenario (kgCO₂e/mo)", "السيناريو المتوقع"), data: [res.breakdown.projectedElec, res.breakdown.projectedTrans, res.breakdown.projectedOther], backgroundColor: "#059669", borderRadius: 5 },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "top", labels: { boxWidth: 11 } } },
            scales: { y: { beginAtZero: true, grid: { color: "#F1F5F9" } }, x: { grid: { display: false } } },
          },
        });
      }
    }

    // Confirm with live Python Decimal endpoint if baseline ECU active and API online
    if (apiOnline && !activeDataset.isUploaded && activeDatasetKey !== "standalone_factory") {
      clearTimeout(simTimer);
      simTimer = setTimeout(async () => {
        try {
          const resp = await fetch(`${EcoCore.API_BASE}/api/campus/simulate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              target_bins: Number(p.targetBins),
              filament_share_pct: String(p.filamentPct),
              solar_offset_pct: String(p.solarPct),
              grid_efficiency_cut_pct: String(p.elecCutPct),
              waste_recycling_boost_pct: String(p.wasteBoostPct),
              transport_cut_pct: String(p.transportCutPct),
              supplier_shift_pct: String(p.supplierCutPct),
              custom_investment_egp: p.investmentEgp ? String(p.investmentEgp) : null,
              include_ecosort_bins: includeEcoSortFeed,
            }),
          });
          if (resp.ok) {
            const payload = await resp.json();
            const sc = payload.scenario.scope_totals_kgco2e;
            const d = payload.deltas;
            document.getElementById("sim-out-proj").textContent = fmt(sc.total_operational, 0);
            if (d.payback_months) {
              document.getElementById("sim-out-payback").textContent = `${d.payback_months} mo (Py)`;
            }
          }
        } catch (_) {}
      }, 150);
    }
  }

  // ==================== EMISSION FACTORS & GREENMETRIC ====================
  function renderFactorsAndGreenMetric() {
    const tbody = document.getElementById("ea-factors-tbody");
    if (tbody) {
      tbody.innerHTML = Object.values(EcoCore.OPERATIONAL_FACTORS).map((f) => `
        <tr>
          <td><span class="code-formula">${f.id}</span></td>
          <td><strong>${f.scope}</strong> · ${f.categoryGroup}</td>
          <td class="ltr-num"><strong>${f.value}</strong> ${f.unitLabel}</td>
          <td>${f.source} (${f.year})</td>
          <td>${f.country}</td>
          <td><span class="badge ${f.isProxy ? "badge-estimated" : "badge-measured"}">${f.isProxy ? "Proxy Factor" : "Primary Ref"}</span></td>
        </tr>
      `).join("");
    }
  }

  // ==================== ESG REPORT GENERATOR (SECTION 10) ====================
  function renderReportSheet() {
    const d = activeDataset;
    const { hotspots, recs } = EcoCore.computeHotspotsAndRecs(d, includeEcoSortFeed);
    const simSnap = EcoCore.simulateLocal(activeDataset, getSimParams(), includeEcoSortFeed);

    document.getElementById("rep-inst-name").textContent = bi(d.institutionEn, d.institutionAr);
    document.getElementById("rep-period").textContent = `${d.reportingPeriod} · ${bi("Generated", "تاريخ الإنشاء")}: ${new Date().toISOString().slice(0, 10)}`;
    document.getElementById("rep-exec-summary").textContent =
      `Operational GHG inventory for ${d.institutionEn} during ${d.reportingPeriod} totaled ${fmt(d.scopes.totalOperational, 2)} kgCO₂e (` +
      `Scope 1: ${fmt(d.scopes.scope1, 2)}, Scope 2: ${fmt(d.scopes.scope2, 2)}, Scope 3: ${fmt(d.scopes.scope3, 2)}). ` +
      `Primary driver is ${hotspots[0] ? `${hotspots[0].labelEn} (${hotspots[0].pctOfTotal}%)` : "N/A"}. ` +
      `Data completeness stands at ${d.dataQuality.completenessPct}%. ` +
      (includeEcoSortFeed && d.avoidedCircularKg > 0 ? `Tracked separately from Scope 1/2/3, EcoSort hardware diversion avoided ${fmt(d.avoidedCircularKg, 2)} kgCO₂e.` : "");

    document.getElementById("rep-scope-rows").innerHTML = [
      ["Scope 1 (Direct Fuels)", fmt(d.scopes.scope1, 2), d.scopes.totalOperational ? `${fmt((d.scopes.scope1 / d.scopes.totalOperational) * 100, 1)}%` : "0%", "Measured"],
      ["Scope 2 (Grid Electricity)", fmt(d.scopes.scope2, 2), d.scopes.totalOperational ? `${fmt((d.scopes.scope2 / d.scopes.totalOperational) * 100, 1)}%` : "0%", "Measured"],
      ["Scope 3 (Indirect / Waste / Materials)", fmt(d.scopes.scope3, 2), d.scopes.totalOperational ? `${fmt((d.scopes.scope3 / d.scopes.totalOperational) * 100, 1)}%` : "0%", "Partial / Estimated"],
      ["Total Operational Inventory", fmt(d.scopes.totalOperational, 2), "100%", "Deterministic Sum"],
    ].map((r) => `<tr><td><strong>${r[0]}</strong></td><td class="ltr-num">${r[1]} kgCO₂e</td><td class="ltr-num">${r[2]}</td><td><span class="badge badge-neutral">${r[3]}</span></td></tr>`).join("");

    document.getElementById("rep-dq-text").textContent = `${d.dataQuality.note} Missing: ${d.dataQuality.missingCount}, Invalid Units: ${d.dataQuality.invalidUnitCount}, Duplicates: ${d.dataQuality.duplicateCount}, Unsupported: ${d.dataQuality.unsupportedCount}.`;
    document.getElementById("rep-recs-list").innerHTML = recs.map((r) => `<li><strong>${r.action}</strong> — Potential cut: -${fmt(r.potentialReductionKg, 0)} kgCO₂e (${r.potentialPct}%). <em>${r.financialSavingsText}</em></li>`).join("");
    document.getElementById("rep-sim-note").textContent = `Hypothetical Scenario Projection: Reducing from baseline ${fmt(simSnap.baselineOpMonth, 0)} kgCO₂e/mo down to ${fmt(simSnap.projectedOpMonth, 0)} kgCO₂e/mo (-${simSnap.opReductionPct}%). Subject to CAPEX verification and operational deployment.`;
  }

  function exportAuditJson() {
    const blob = new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), dataset: activeDataset, includeEcoSortFeed }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ecoaudit_esg_bundle_${activeDatasetKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    window.EcoToast.show(bi("Exported complete JSON audit trail bundle.", "تم تصدير حزمة التدقيق JSON."), "success");
  }

  // ==================== WIRE DROPZONE & BOOT BRIDGE ====================
  function bindEvents() {
    const dz = document.getElementById("upload-dropzone");
    const fileInp = document.getElementById("upload-file-input");
    if (dz && fileInp && !dz.dataset.bound) {
      dz.dataset.bound = "1";
      dz.addEventListener("click", () => fileInp.click());
      dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        dz.classList.remove("dragover");
        if (e.dataTransfer?.files?.[0]) handleFileSelected(e.dataTransfer.files[0]);
      });
      fileInp.addEventListener("change", (e) => {
        if (e.target.files?.[0]) handleFileSelected(e.target.files[0]);
      });
    }

    document.getElementById("ea-ledger-filter")?.addEventListener("change", renderLedger);
    document.getElementById("ea-ledger-search")?.addEventListener("input", renderLedger);
    document.getElementById("upload-country-select")?.addEventListener("change", runPreFlightDiagnostics);
  }

  function renderAll() {
    syncHeaderControls();
    renderKPIs();
    renderAnalytics();
    renderRecommendations();
    renderLedger();
    runSimulator();
    renderFactorsAndGreenMetric();
    renderReportSheet();
    bindEvents();
  }

  async function init() {
    renderAll();
    // Check live EcoAudit FastAPI health
    const pill = document.getElementById("api-status-pill");
    const pillText = document.getElementById("api-status-text");
    try {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 1400);
      const res = await fetch(`${EcoCore.API_BASE}/api/health`, { signal: ctrl.signal });
      if (res.ok) {
        apiOnline = true;
        pill?.classList.remove("demo");
        pill?.classList.add("online");
        if (pillText) pillText.textContent = window.EcoI18n.t("apiOnline");
        return;
      }
    } catch (_) {}
    apiOnline = false;
    pill?.classList.remove("online");
    pill?.classList.add("demo");
    if (pillText) pillText.textContent = window.EcoI18n.t("apiOffline");
  }

  window.EcoAuditUI = {
    init,
    renderAll,
    switchTab: switchEcoAuditTab,
    loadPreset: loadDatasetPreset,
    toggleEcoSortFeed,
    downloadSampleTemplate,
    loadSampleDirectly,
    switchExcelSheet,
    updateColumnMap,
    confirmAndCalculateImport,
    askAIAnalyst,
    inspectLedgerTrace,
    closeTraceModal: () => document.getElementById("ea-trace-modal")?.classList.remove("open"),
    applySimPreset,
    runSimulator,
    exportAuditJson,
    isApiOnline: () => apiOnline,
    resizeCharts: () => Object.values(eaCharts).forEach((c) => c && c.resize()),
  };
})();
