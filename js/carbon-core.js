/* ============================================================================
   EcoSort × EcoAudit — Deterministic Core Data, Calculation & Validation Engine
   Strictly decoupled from DOM presentation. Uses exact GHG Protocol Scope
   separation: Operational GHG (Scope 1/2/3) vs Avoided Circular Credits.
   ============================================================================ */

(function () {
  const API_BASE = "http://127.0.0.1:8000";

  // Unit conversion factors to base dimension units (exact match to ecoaudit/carbon/units.py)
  const UNIT_TO_BASE = {
    kwh: { base: "kWh", factor: 1, dim: "energy" },
    mwh: { base: "kWh", factor: 1000, dim: "energy" },
    kbtu: { base: "kWh", factor: 0.293071, dim: "energy" },
    litre: { base: "litre", factor: 1, dim: "volume" },
    liter: { base: "litre", factor: 1, dim: "volume" },
    liters: { base: "litre", factor: 1, dim: "volume" },
    litres: { base: "litre", factor: 1, dim: "volume" },
    l: { base: "litre", factor: 1, dim: "volume" },
    gallon_us: { base: "litre", factor: 3.785411784, dim: "volume" },
    gallon: { base: "litre", factor: 3.785411784, dim: "volume" },
    gallons: { base: "litre", factor: 3.785411784, dim: "volume" },
    gal: { base: "litre", factor: 3.785411784, dim: "volume" },
    m3: { base: "litre", factor: 1000, dim: "volume" },
    kg: { base: "kg", factor: 1, dim: "mass" },
    kilogram: { base: "kg", factor: 1, dim: "mass" },
    tonne: { base: "kg", factor: 1000, dim: "mass" },
    tonnes: { base: "kg", factor: 1000, dim: "mass" },
    ton: { base: "kg", factor: 1000, dim: "mass" },
    t: { base: "kg", factor: 1000, dim: "mass" },
    km: { base: "km", factor: 1, dim: "distance" },
    mile: { base: "km", factor: 1.609344, dim: "distance" },
    miles: { base: "km", factor: 1.609344, dim: "distance" },
  };

  // Documented emission factor registry (DEFRA 2024 + IEA Egypt Grid 2025 + EPA WARM 2024)
  const OPERATIONAL_FACTORS = {
    grid_electricity_egypt: {
      id: "EGY-2025-ELEC-GRID-KWH",
      activityType: "grid_electricity",
      categoryGroup: "Electricity",
      scope: "Scope 2",
      ghgCategory: "Purchased Electricity",
      value: 0.57,
      perUnit: "kWh",
      dim: "energy",
      unitLabel: "kgCO2e/kWh",
      source: "Ember / IEA Egypt Grid Benchmark",
      year: 2025,
      country: "Egypt",
      isProxy: false,
      costPerUnitEgp: 2.15,
      methodology: "Location-based Scope 2 (Egypt grid generation mix 0.570 kgCO2e/kWh)",
    },
    grid_electricity_uk: {
      id: "DEFRA-2024-ELEC-UK-KWH",
      activityType: "grid_electricity",
      categoryGroup: "Electricity",
      scope: "Scope 2",
      ghgCategory: "Purchased Electricity",
      value: 0.20705,
      perUnit: "kWh",
      dim: "energy",
      unitLabel: "kgCO2e/kWh",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "UK",
      isProxy: false,
      costPerUnitEgp: null,
      methodology: "UK Electricity generation location-based Scope 2 factor",
    },
    natural_gas: {
      id: "DEFRA-2024-NATGAS-KWH",
      activityType: "natural_gas",
      categoryGroup: "Fuel",
      scope: "Scope 1",
      ghgCategory: "Stationary Combustion",
      value: 0.18316,
      perUnit: "kWh",
      dim: "energy",
      unitLabel: "kgCO2e/kWh",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "UK",
      isProxy: false,
      costPerUnitEgp: null,
      methodology: "Natural Gas Net Calorific Value (NCV) stationary combustion",
    },
    diesel_stationary: {
      id: "DEFRA-2024-DIESEL-LITRE",
      activityType: "diesel",
      categoryGroup: "Fuel",
      scope: "Scope 1",
      ghgCategory: "Stationary Combustion",
      value: 2.5121,
      perUnit: "litre",
      dim: "volume",
      unitLabel: "kgCO2e/litre",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "UK",
      isProxy: false,
      costPerUnitEgp: 13.5,
      methodology: "Diesel average biofuel blend for backup generators / boilers",
    },
    diesel_mobile: {
      id: "DEFRA-2024-DIESEL-MOBILE-LITRE",
      activityType: "diesel",
      categoryGroup: "Transportation",
      scope: "Scope 1",
      ghgCategory: "Mobile Combustion",
      value: 2.5121,
      perUnit: "litre",
      dim: "volume",
      unitLabel: "kgCO2e/litre",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "UK",
      isProxy: false,
      costPerUnitEgp: 13.5,
      methodology: "Diesel average biofuel blend for owned campus/fleet vehicles",
    },
    petrol_mobile: {
      id: "DEFRA-2024-PETROL-LITRE",
      activityType: "petrol",
      categoryGroup: "Transportation",
      scope: "Scope 1",
      ghgCategory: "Mobile Combustion",
      value: 2.16802,
      perUnit: "litre",
      dim: "volume",
      unitLabel: "kgCO2e/litre",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "UK",
      isProxy: false,
      costPerUnitEgp: 15.25,
      methodology: "Petrol average biofuel blend for owned vehicles",
    },
    transport_distance_proxy: {
      id: "PROXY-DEFRA-AVG-VEHICLE-KM",
      activityType: "transport_km",
      categoryGroup: "Transportation",
      scope: "Scope 3",
      ghgCategory: "Upstream Transportation & Distribution",
      value: 0.171,
      perUnit: "km",
      dim: "distance",
      unitLabel: "kgCO2e/km",
      source: "UK DESNZ/DEFRA (Distance Proxy)",
      year: 2024,
      country: "Global",
      isProxy: true,
      costPerUnitEgp: null,
      methodology: "PROXY factor for passenger/light logistics road km when fuel litres are unavailable",
    },
    purchased_materials_proxy: {
      id: "PROXY-DEFRA-MIXED-MATERIALS-KG",
      activityType: "purchased_materials",
      categoryGroup: "Purchased Materials",
      scope: "Scope 3",
      ghgCategory: "Purchased Goods & Services",
      value: 1.85,
      perUnit: "kg",
      dim: "mass",
      unitLabel: "kgCO2e/kg",
      source: "UK DEFRA Material Use (Cradle-to-Gate Proxy)",
      year: 2024,
      country: "Global",
      isProxy: true,
      costPerUnitEgp: null,
      methodology: "ESTIMATED PROXY for mixed industrial/office purchased consumables; replace with supplier EPD for audit-grade Scope 3",
    },
    mixed_waste_landfill: {
      id: "DEFRA-2024-WASTE-MIXED-LANDFILL-KG",
      activityType: "mixed_waste_landfill",
      categoryGroup: "Waste",
      scope: "Scope 3",
      ghgCategory: "Waste Generated in Operations",
      value: 0.497,
      perUnit: "kg",
      dim: "mass",
      unitLabel: "kgCO2e/kg",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "Global",
      isProxy: false,
      costPerUnitEgp: null,
      methodology: "GHG Protocol Scope 3 Cat 5: Unsorted municipal/commercial waste to landfill",
    },
    organic_waste_landfill: {
      id: "DEFRA-2024-WASTE-ORGANIC-LANDFILL-KG",
      activityType: "organic_waste_landfill",
      categoryGroup: "Waste",
      scope: "Scope 3",
      ghgCategory: "Waste Generated in Operations",
      value: 0.6,
      perUnit: "kg",
      dim: "mass",
      unitLabel: "kgCO2e/kg",
      source: "UK DESNZ/DEFRA",
      year: 2024,
      country: "Global",
      isProxy: false,
      costPerUnitEgp: null,
      methodology: "GHG Protocol Scope 3 Cat 5: Uncomposted organic waste landfill methane midpoint",
    },
  };

  const AVOIDED_FACTORS = {
    metal: {
      id: "EPA-WARM-ALUMINUM-RECYCLED-KG",
      labelEn: "Aluminum Cans (Recycled)",
      labelAr: "معادن (ألومنيوم)",
      value: 10.086,
      egpPerKg: 100.0,
      itemWeightKg: 0.02,
      source: "US EPA WARM",
      year: 2024,
      methodology: "EPA WARM net recycling vs landfill (-9.15 MTCO2e/short ton)",
    },
    paper: {
      id: "EPA-WARM-PAPER-RECYCLED-KG",
      labelEn: "Paper & Cardboard (Recycled)",
      labelAr: "ورق وكرتون",
      value: 3.142,
      egpPerKg: 8.0,
      itemWeightKg: 0.05,
      source: "US EPA WARM",
      year: 2024,
      methodology: "EPA WARM office paper recycling net benefit",
    },
    plastic: {
      id: "EPA-WARM-PET-RECYCLED-KG",
      labelEn: "PET Plastic (Bulk Recycled)",
      labelAr: "بلاستيك PET (تدوير قياسي)",
      value: 1.168,
      egpPerKg: 25.0,
      itemWeightKg: 0.025,
      source: "US EPA WARM",
      year: 2024,
      methodology: "EPA WARM PET recycling net benefit (~40 bottles/kg)",
    },
    filament_3d: {
      id: "ECOSORT-FILAMENT-UPCYCLED-KG",
      labelEn: "Upcycled PET -> 3D Filament",
      labelAr: "خيوط 3D Filament",
      value: 2.2,
      egpPerKg: 500.0,
      itemWeightKg: 0.025,
      source: "EcoSort LCI + EPA WARM",
      year: 2025,
      methodology: "PET WARM (1.168) + avoided virgin filament resin (~1.85) minus local extrusion (0.82)",
    },
    organic: {
      id: "DEFRA-WARM-ORGANIC-COMPOSTED-KG",
      labelEn: "Organic Waste (Composted)",
      labelAr: "مخلفات عضوية (تسميد)",
      value: 0.58,
      egpPerKg: 2.0,
      itemWeightKg: 0.12,
      source: "UK DEFRA / EPA WARM",
      year: 2024,
      methodology: "Avoided anaerobic landfill methane via campus aerobic composting",
    },
  };

  // ==================== ECOSORT PRODUCT A DATA (SMART BASKET FLEET) ====================
  const ECU_ZONES_SEED = [
    { id: "eng", nameEn: "Faculty of Engineering", nameAr: "كلية الهندسة", bins: 7, mapX: 24, mapY: 28, fill: { plastic: 45, paper: 30, metal: 22, organic: 18 }, accuracy: 96.2, lastEmpty: "2 hours ago", status: "green", plastic: 185, metal: 102, paper: 135, organic: 95, filament: 30 },
    { id: "econ", nameEn: "Economics & Business", nameAr: "كلية الاقتصاد وإدارة الأعمال", bins: 5, mapX: 20, mapY: 66, fill: { plastic: 28, paper: 42, metal: 15, organic: 14 }, accuracy: 95.8, lastEmpty: "3 hours ago", status: "green", plastic: 145, metal: 75, paper: 165, organic: 70, filament: 18 },
    { id: "pharma", nameEn: "Faculty of Pharmacy", nameAr: "كلية الصيدلة", bins: 5, mapX: 50, mapY: 48, fill: { plastic: 60, paper: 52, metal: 20, organic: 25 }, accuracy: 94.9, lastEmpty: "5 hours ago", status: "amber", plastic: 130, metal: 70, paper: 110, organic: 65, filament: 12 },
    { id: "cs", nameEn: "Computers & Cafeteria", nameAr: "الحاسبات والكافيتريا", bins: 5, mapX: 76, mapY: 30, fill: { plastic: 86, paper: 48, metal: 91, organic: 82 }, accuracy: 95.1, lastEmpty: "8 hours ago", status: "red", plastic: 137, metal: 85, paper: 50, organic: 183, filament: 8 },
    { id: "pt", nameEn: "Physical Therapy", nameAr: "كلية العلاج الطبيعي", bins: 4, mapX: 70, mapY: 72, fill: { plastic: 54, paper: 68, metal: 18, organic: 36 }, accuracy: 94.7, lastEmpty: "6 hours ago", status: "amber", plastic: 105, metal: 58, paper: 60, organic: 55, filament: 10 },
  ];

  // Expand 5 zones cleanly into 26 concrete basket telemetry records
  function buildBasketFleet(zones) {
    const fleet = [];
    const prefixes = { eng: "ENG", econ: "ECN", pharma: "PHR", cs: "CSI", pt: "PTH" };
    zones.forEach((z) => {
      const code = prefixes[z.id] || "BIN";
      const baseMaxFill = Math.max(z.fill.plastic, z.fill.paper, z.fill.metal, z.fill.organic);
      for (let i = 1; i <= z.bins; i++) {
        const idxStr = String(i).padStart(2, "0");
        const isMaint = (z.id === "pharma" && i === 5) || (z.id === "pt" && i === 4);
        const offset = ((i * 7) % 19) - 9;
        const fillPct = isMaint ? 12 : Math.max(18, Math.min(96, baseMaxFill - (i > 1 ? 14 : 0) + offset));
        const opStatus = isMaint ? "Maintenance" : fillPct >= 80 ? "Collection Due" : "Online";
        const binKg = ((z.plastic + z.filament + z.metal + z.paper + z.organic) / z.bins);
        fleet.push({
          binId: `ECO-${code}-${idxStr}`,
          zoneId: z.id,
          zoneEn: z.nameEn,
          zoneAr: z.nameAr,
          fillPct: Math.round(fillPct),
          monthlyKg: Number((binKg + (i % 3 === 0 ? 1.5 : -0.8)).toFixed(1)),
          aiConfidence: Number((z.accuracy - (i % 2) * 0.4).toFixed(1)),
          lastSync: i === 1 ? z.lastEmpty : `${2 + i} hours ago`,
          status: opStatus,
        });
      }
    });
    return fleet;
  }

  // ==================== REALISTIC MULTI-PERIOD DATASETS FOR ECOAUDIT ====================
  function buildCampusPeriodDataset(periodKey) {
    const isOct = periodKey === "ecu_oct_2026";
    const elecKwh = isOct ? 194000 : 185000;
    const genDiesel = isOct ? 1350 : 1200;
    const busDiesel = isOct ? 2500 : 2400;
    const carPetrol = isOct ? 950 : 900;
    const natGasKwh = isOct ? 6100 : 6500;
    const totalCampusWasteKg = 4500;
    const divertedWasteKg = isOct ? 1980 : 2158;
    const landfilledKg = totalCampusWasteKg - divertedWasteKg;

    const elecKg = elecKwh * 0.57;
    const genKg = genDiesel * 2.5121;
    const busKg = busDiesel * 2.5121;
    const carKg = carPetrol * 2.16802;
    const gasKg = natGasKwh * 0.18316;
    const wasteKg = landfilledKg * 0.497;

    const s1 = genKg + busKg + carKg + gasKg;
    const s2 = elecKg;
    const s3 = wasteKg;
    const totalOp = s1 + s2 + s3;

    const traces = [
      {
        id: "OP-S2-ELEC",
        source: "ECU Facility Meter",
        fileRow: "Meter #ECU-MAIN-01",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 2",
        categoryGroup: "Electricity",
        ghgCategory: "Purchased Electricity",
        labelEn: "Campus Grid Electricity",
        labelAr: "كهرباء شبكة الحرم الجامعي",
        quantity: elecKwh,
        unit: "kWh",
        normQty: elecKwh,
        normUnit: "kWh",
        factorId: "EGY-2025-ELEC-GRID-KWH",
        factorVal: 0.57,
        factorUnit: "kgCO2e/kWh",
        factorSource: "Ember / IEA Egypt Grid Benchmark",
        factorYear: 2025,
        formula: `${elecKwh.toLocaleString()} kWh × 0.57000 = ${elecKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(elecKg.toFixed(2)),
        assumptions: "Location-based grid factor (Egypt generation mix); metered monthly utility invoice.",
        dataOrigin: "Measured",
        timestamp: isOct ? "2026-10-31T23:59:00Z" : "2026-11-30T23:59:00Z",
      },
      {
        id: "OP-S1-GEN",
        source: "Facilities Fuel Log",
        fileRow: "Log #GEN-BKP",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 1",
        categoryGroup: "Fuel",
        ghgCategory: "Stationary Combustion",
        labelEn: "Backup Diesel Generators",
        labelAr: "مولدات الديزل الاحتياطية",
        quantity: genDiesel,
        unit: "litre",
        normQty: genDiesel,
        normUnit: "litre",
        factorId: "DEFRA-2024-DIESEL-LITRE",
        factorVal: 2.5121,
        factorUnit: "kgCO2e/litre",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: `${genDiesel.toLocaleString()} litre × 2.51210 = ${genKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(genKg.toFixed(2)),
        assumptions: "Average biofuel blend diesel density per DEFRA condensed set.",
        dataOrigin: "Measured",
        timestamp: isOct ? "2026-10-31T23:59:00Z" : "2026-11-30T23:59:00Z",
      },
      {
        id: "OP-S1-BUS",
        source: "Campus Fleet Log",
        fileRow: "Fleet #BUS-DSL",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 1",
        categoryGroup: "Transportation",
        ghgCategory: "Mobile Combustion",
        labelEn: "Campus Shuttle Fleet (Diesel)",
        labelAr: "أتوبيسات الجامعة (ديزل)",
        quantity: busDiesel,
        unit: "litre",
        normQty: busDiesel,
        normUnit: "litre",
        factorId: "DEFRA-2024-DIESEL-MOBILE-LITRE",
        factorVal: 2.5121,
        factorUnit: "kgCO2e/litre",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: `${busDiesel.toLocaleString()} litre × 2.51210 = ${busKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(busKg.toFixed(2)),
        assumptions: "Owned/controlled student & staff shuttle fleet fuel vouchers.",
        dataOrigin: "Measured",
        timestamp: isOct ? "2026-10-31T23:59:00Z" : "2026-11-30T23:59:00Z",
      },
      {
        id: "OP-S1-CAR",
        source: "Campus Fleet Log",
        fileRow: "Fleet #ADM-PET",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 1",
        categoryGroup: "Transportation",
        ghgCategory: "Mobile Combustion",
        labelEn: "Admin Vehicles (Petrol)",
        labelAr: "مركبات الإدارة (بنزين)",
        quantity: carPetrol,
        unit: "litre",
        normQty: carPetrol,
        normUnit: "litre",
        factorId: "DEFRA-2024-PETROL-LITRE",
        factorVal: 2.16802,
        factorUnit: "kgCO2e/litre",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: `${carPetrol.toLocaleString()} litre × 2.16802 = ${carKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(carKg.toFixed(2)),
        assumptions: "Admin & logistics petrol consumption receipts.",
        dataOrigin: "Measured",
        timestamp: isOct ? "2026-10-31T23:59:00Z" : "2026-11-30T23:59:00Z",
      },
      {
        id: "OP-S1-GAS",
        source: "Lab & Cafeteria Gas Meter",
        fileRow: "Meter #NATGAS-01",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 1",
        categoryGroup: "Fuel",
        ghgCategory: "Stationary Combustion",
        labelEn: "Natural Gas (Labs & Cafeterias)",
        labelAr: "غاز طبيعي (كافيتريات ومعامل)",
        quantity: natGasKwh,
        unit: "kWh",
        normQty: natGasKwh,
        normUnit: "kWh",
        factorId: "DEFRA-2024-NATGAS-KWH",
        factorVal: 0.18316,
        factorUnit: "kgCO2e/kWh",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: `${natGasKwh.toLocaleString()} kWh × 0.18316 = ${gasKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(gasKg.toFixed(2)),
        assumptions: "Net Calorific Value (NCV) conversion basis.",
        dataOrigin: "Measured",
        timestamp: isOct ? "2026-10-31T23:59:00Z" : "2026-11-30T23:59:00Z",
      },
      {
        id: "OP-S3-LANDFILL",
        source: "Waste Hauler Manifest",
        fileRow: "Campus Mass Balance",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 3",
        categoryGroup: "Waste",
        ghgCategory: "Waste Generated in Operations",
        labelEn: "Residual Unsorted Waste to Landfill",
        labelAr: "مخلفات متبقية مرسلة للمدفن",
        quantity: landfilledKg,
        unit: "kg",
        normQty: landfilledKg,
        normUnit: "kg",
        factorId: "DEFRA-2024-WASTE-MIXED-LANDFILL-KG",
        factorVal: 0.497,
        factorUnit: "kgCO2e/kg",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: `${landfilledKg.toLocaleString()} kg × 0.49700 = ${wasteKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(wasteKg.toFixed(2)),
        assumptions: "Calculated residual waste = Total Campus Waste (4,500 kg estimate) minus EcoSort sorted diversion.",
        dataOrigin: "Estimated",
        timestamp: isOct ? "2026-10-31T23:59:00Z" : "2026-11-30T23:59:00Z",
      },
    ];

    return {
      datasetKey: periodKey,
      isUploaded: false,
      institutionEn: "Egyptian Chinese University (ECU)",
      institutionAr: "الجامعة المصرية الصينية (ECU)",
      reportingPeriod: isOct ? "Oct 2026 (Baseline Prior)" : "Nov 2026 (Current)",
      previousPeriodLabel: isOct ? "Sep 2026" : "Oct 2026",
      previousOperationalKg: isOct ? 128400 : 124565.65,
      population: 4500,
      hasWasteData: true,
      totalWasteKg: totalCampusWasteKg,
      divertedWasteKg,
      landfilledWasteKg: landfilledKg,
      wasteComposition: { plastic: 702, filament: 78, metal: 390, paper: 520, organic: 468 },
      avoidedCircularKg: isOct ? 6210.4 : 6830.36,
      scopes: {
        scope1: Number(s1.toFixed(2)),
        scope2: Number(s2.toFixed(2)),
        scope3: Number(s3.toFixed(2)),
        totalOperational: Number(totalOp.toFixed(2)),
      },
      categories: {
        Electricity: Number(elecKg.toFixed(2)),
        Fuel: Number((genKg + gasKg).toFixed(2)),
        Transportation: Number((busKg + carKg).toFixed(2)),
        "Purchased Materials": 0,
        Waste: Number(wasteKg.toFixed(2)),
      },
      monthlySeries: {
        labels: ["Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026"],
        currentKg: [131200, 129500, 128400, 124565.65, Number(totalOp.toFixed(2))],
        previousYearKg: [134800, 133100, 132000, 129100, 126900],
        isModeledHistory: true,
      },
      dataQuality: {
        completenessPct: 100,
        measuredCount: 5,
        calculatedCount: 5,
        estimatedCount: 1,
        missingCount: 0,
        invalidUnitCount: 0,
        duplicateCount: 0,
        unsupportedCount: 0,
        note: "5 utility/fuel streams measured; campus total waste volume (4,500 kg) uses facility hauler estimate; Scope 3 Purchased Goods not yet imported.",
      },
      traces,
      reviewRows: [],
    };
  }

  function buildStandaloneFactoryDataset() {
    // Demonstrates EcoAudit working cleanly WITHOUT any EcoSort hardware
    const traces = [
      {
        id: "IND-ELEC-01",
        source: "Factory Main Sub-station",
        fileRow: "Sample Dataset Row 1",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 2",
        categoryGroup: "Electricity",
        ghgCategory: "Purchased Electricity",
        labelEn: "Production Line Grid Electricity",
        labelAr: "كهرباء خطوط الإنتاج",
        quantity: 245000,
        unit: "kWh",
        normQty: 245000,
        normUnit: "kWh",
        factorId: "EGY-2025-ELEC-GRID-KWH",
        factorVal: 0.57,
        factorUnit: "kgCO2e/kWh",
        factorSource: "Ember / IEA Egypt Grid Benchmark",
        factorYear: 2025,
        formula: "245,000 kWh × 0.57000 = 139,650.00 kgCO2e",
        emissionsKg: 139650.0,
        assumptions: "Egypt location-based electricity benchmark.",
        dataOrigin: "Measured",
        timestamp: "2026-11-30T12:00:00Z",
      },
      {
        id: "IND-GAS-02",
        source: "Industrial Boiler Meter",
        fileRow: "Sample Dataset Row 2",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 1",
        categoryGroup: "Fuel",
        ghgCategory: "Stationary Combustion",
        labelEn: "Boiler Natural Gas",
        labelAr: "غاز طبيعي للغلايات",
        quantity: 48000,
        unit: "kWh",
        normQty: 48000,
        normUnit: "kWh",
        factorId: "DEFRA-2024-NATGAS-KWH",
        factorVal: 0.18316,
        factorUnit: "kgCO2e/kWh",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: "48,000 kWh × 0.18316 = 8,791.68 kgCO2e",
        emissionsKg: 8791.68,
        assumptions: "NCV stationary combustion basis.",
        dataOrigin: "Measured",
        timestamp: "2026-11-30T12:00:00Z",
      },
      {
        id: "IND-FLEET-03",
        source: "Logistics Fuel Cards",
        fileRow: "Sample Dataset Row 3",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 1",
        categoryGroup: "Transportation",
        ghgCategory: "Mobile Combustion",
        labelEn: "Delivery Trucks (Diesel)",
        labelAr: "شاحنات التوزيع (ديزل)",
        quantity: 6200,
        unit: "litre",
        normQty: 6200,
        normUnit: "litre",
        factorId: "DEFRA-2024-DIESEL-MOBILE-LITRE",
        factorVal: 2.5121,
        factorUnit: "kgCO2e/litre",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: "6,200 litre × 2.51210 = 15,575.02 kgCO2e",
        emissionsKg: 15575.02,
        assumptions: "Direct company-controlled fleet diesel.",
        dataOrigin: "Measured",
        timestamp: "2026-11-30T12:00:00Z",
      },
      {
        id: "IND-MAT-04",
        source: "ERP Packaging Procurement",
        fileRow: "Sample Dataset Row 4",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 3",
        categoryGroup: "Purchased Materials",
        ghgCategory: "Purchased Goods & Services",
        labelEn: "Purchased Resin & Packaging",
        labelAr: "خامات وتغليف مشتراة",
        quantity: 14500,
        unit: "kg",
        normQty: 14500,
        normUnit: "kg",
        factorId: "PROXY-DEFRA-MIXED-MATERIALS-KG",
        factorVal: 1.85,
        factorUnit: "kgCO2e/kg",
        factorSource: "UK DEFRA Material Use (Proxy)",
        factorYear: 2024,
        formula: "14,500 kg × 1.85000 = 26,825.00 kgCO2e",
        emissionsKg: 26825.0,
        assumptions: "PROXY Factor: mixed material cradle-to-gate factor pending supplier EPDs.",
        dataOrigin: "Estimated",
        timestamp: "2026-11-30T12:00:00Z",
      },
      {
        id: "IND-WST-05",
        source: "Municipal Hauler Manifest",
        fileRow: "Sample Dataset Row 5",
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: "Scope 3",
        categoryGroup: "Waste",
        ghgCategory: "Waste Generated in Operations",
        labelEn: "Mixed Industrial Waste (Landfill)",
        labelAr: "مخلفات صناعية للمدفن",
        quantity: 9200,
        unit: "kg",
        normQty: 9200,
        normUnit: "kg",
        factorId: "DEFRA-2024-WASTE-MIXED-LANDFILL-KG",
        factorVal: 0.497,
        factorUnit: "kgCO2e/kg",
        factorSource: "UK DESNZ/DEFRA",
        factorYear: 2024,
        formula: "9,200 kg × 0.49700 = 4,572.40 kgCO2e",
        emissionsKg: 4572.4,
        assumptions: "Unsorted plant waste without smart sorting hardware.",
        dataOrigin: "Measured",
        timestamp: "2026-11-30T12:00:00Z",
      },
    ];
    const total = 139650 + 8791.68 + 15575.02 + 26825 + 4572.4;
    return {
      datasetKey: "standalone_factory",
      isUploaded: false,
      institutionEn: "Delta Industrial Mfg. Co. (Standalone SaaS — No EcoSort Hardware)",
      institutionAr: "شركة دلتا للتصنيع (EcoAudit مستقل — بدون سلال)",
      reportingPeriod: "Nov 2026 (Monthly)",
      previousPeriodLabel: "Oct 2026",
      previousOperationalKg: 201450.0,
      population: 680,
      hasWasteData: true,
      totalWasteKg: 9200,
      divertedWasteKg: 0,
      landfilledWasteKg: 9200,
      wasteComposition: null,
      avoidedCircularKg: 0,
      scopes: {
        scope1: 24366.7,
        scope2: 139650.0,
        scope3: 31397.4,
        totalOperational: Number(total.toFixed(2)),
      },
      categories: {
        Electricity: 139650.0,
        Fuel: 8791.68,
        Transportation: 15575.02,
        "Purchased Materials": 26825.0,
        Waste: 4572.4,
      },
      monthlySeries: {
        labels: ["Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026"],
        currentKg: [212400, 208900, 204100, 201450, Number(total.toFixed(2))],
        previousYearKg: [218000, 215200, 210400, 207800, 205100],
        isModeledHistory: true,
      },
      dataQuality: {
        completenessPct: 100,
        measuredCount: 4,
        calculatedCount: 4,
        estimatedCount: 1,
        missingCount: 0,
        invalidUnitCount: 0,
        duplicateCount: 0,
        unsupportedCount: 0,
        note: "Standalone corporate dataset (No EcoSort hardware required). Purchased Materials uses proxy cradle-to-gate factor.",
      },
      traces,
      reviewRows: [],
    };
  }

  // ==================== RFC-4180 CSV PARSER & COLUMN MAPPER ====================
  function parseCsvText(csvText) {
    const cleanText = String(csvText || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleanText.length; i++) {
      const ch = cleanText[i];
      if (inQuotes) {
        if (ch === '"' && cleanText[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field.trim());
          field = "";
        } else if (ch === "\n" || ch === "\r") {
          if (ch === "\r" && cleanText[i + 1] === "\n") i++;
          row.push(field.trim());
          if (row.some((cell) => cell !== "")) rows.push(row);
          row = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);

    if (rows.length < 2) {
      throw new Error("File must contain a header row and at least one data row.");
    }
    const headers = rows[0].map((h, idx) => h || `Column_${idx + 1}`);
    const objects = rows.slice(1).map((vals, i) => {
      const obj = { __rowNum: i + 2 };
      headers.forEach((h, cIdx) => {
        obj[h] = vals[cIdx] !== undefined ? String(vals[cIdx]).trim() : "";
      });
      return obj;
    });
    return { headers, rows: objects };
  }

  function autoDetectColumnMapping(headers) {
    const pick = (patterns) => {
      for (const p of patterns) {
        const match = headers.find((h) => p.test(h.toLowerCase()));
        if (match) return match;
      }
      return "";
    };
    return {
      date: pick([/date/, /period/, /month/, /year/, /التاريخ/, /الشهر/]),
      facility: pick([/facility/, /site/, /building/, /faculty/, /dept/, /zone/, /المبنى/, /الكلية/]),
      activity: pick([/utility/, /activity/, /category/, /type/, /source/, /fuel/, /material/, /description/, /النشاط/, /النوع/]),
      quantity: pick([/usage\s*amount/, /quantity/, /qty/, /amount/, /usage/, /volume/, /weight/, /consumption/, /الكمية/, /الاستهلاك/]),
      unit: pick([/uom/, /^unit/, /units/, /measure/, /الوحدة/]),
      scope: pick([/^scope/, /ghg\s*scope/, /النطاق/]),
      cost: pick([/cost/, /spend/, /price/, /egp/, /usd/, /التكلفة/, /السعر/]),
    };
  }

  function resolveActivityToFactor(activityText, rawUnit, countryMode) {
    const txt = (activityText || "").toLowerCase();
    const u = (rawUnit || "").toLowerCase().trim();
    const normUnit = UNIT_TO_BASE[u];

    if (!txt) return { status: "rejected", reason: "Missing activity/utility description." };

    if (/water|sewage/.test(txt)) {
      return { status: "unsupported", reason: "Water/sewage is outside current GHG Scope factor registry." };
    }
    if (/electric|power|grid/.test(txt) && !/gas|diesel|petrol/.test(txt)) {
      const f = countryMode === "UK" ? OPERATIONAL_FACTORS.grid_electricity_uk : OPERATIONAL_FACTORS.grid_electricity_egypt;
      return { status: "validated", factor: f };
    }
    if (/natural\s*gas|natgas|boiler\s*gas|lng/.test(txt)) {
      return { status: "validated", factor: OPERATIONAL_FACTORS.natural_gas };
    }
    if (/diesel/.test(txt)) {
      const isMobile = /fleet|bus|truck|van|vehicle|shuttle|transport|delivery/.test(txt);
      return { status: "validated", factor: isMobile ? OPERATIONAL_FACTORS.diesel_mobile : OPERATIONAL_FACTORS.diesel_stationary };
    }
    if (/petrol|gasoline|unleaded/.test(txt)) {
      return { status: "validated", factor: OPERATIONAL_FACTORS.petrol_mobile };
    }
    if (/fleet|transport|travel|commut|delivery|freight|vehicle/.test(txt)) {
      if (normUnit && normUnit.dim === "distance") {
        return { status: "validated", factor: OPERATIONAL_FACTORS.transport_distance_proxy };
      }
      return { status: "review", reason: "Transportation row missing specific fuel type (petrol/diesel) or distance (km)." };
    }
    if (/material|plastic|paper|steel|resin|packaging|purchase|supply|good/.test(txt)) {
      if (normUnit && normUnit.dim === "mass") {
        return { status: "validated", factor: OPERATIONAL_FACTORS.purchased_materials_proxy };
      }
      return { status: "unsupported", reason: "Purchased material requires mass unit (kg/tonne) for proxy calculation." };
    }
    if (/organic.*waste|food.*waste|compost/.test(txt)) {
      return { status: "validated", factor: OPERATIONAL_FACTORS.organic_waste_landfill };
    }
    if (/waste|landfill|trash|garbage|scrap/.test(txt)) {
      return { status: "validated", factor: OPERATIONAL_FACTORS.mixed_waste_landfill };
    }

    return { status: "unsupported", reason: `Unsupported activity category "${activityText}" (requires manual mapping or factor).` };
  }

  // 11-Stage Pre-Flight Validation & Calculation (NEVER silently drops invalid records)
  function validateAndCalculateUpload(rows, mapping, options = {}) {
    const filename = options.filename || "uploaded_data.csv";
    const countryMode = options.country || "Egypt";
    const institution = options.institution || filename.replace(/\.(csv|xlsx|xls)$/i, "");
    const reportingPeriod = options.reportingPeriod || "Uploaded Period";

    const diagnostics = [];
    const seenFingerprints = new Set();
    let missingCount = 0;
    let invalidUnitCount = 0;
    let duplicateCount = 0;
    let unsupportedCount = 0;
    let proxyCount = 0;
    let measuredCount = 0;

    const scopes = { scope1: 0, scope2: 0, scope3: 0, totalOperational: 0 };
    const categories = { Electricity: 0, Fuel: 0, Transportation: 0, "Purchased Materials": 0, Waste: 0 };
    const monthlyMap = {};
    let totalWasteKg = 0;
    let totalCost = 0;
    let hasCostData = false;

    const traces = [];
    const reviewRows = [];

    rows.forEach((raw, idx) => {
      const rowNum = raw.__rowNum || idx + 2;
      const dateStr = mapping.date ? (raw[mapping.date] || "") : "";
      const facility = mapping.facility ? (raw[mapping.facility] || "Main Facility") : "Main Facility";
      const actText = mapping.activity ? (raw[mapping.activity] || "") : "";
      const qtyRaw = mapping.quantity ? (raw[mapping.quantity] || "") : "";
      const unitRaw = mapping.unit ? (raw[mapping.unit] || "") : "";
      const costRaw = mapping.cost ? (raw[mapping.cost] || "") : "";

      const fp = `${dateStr}|${facility}|${actText}|${qtyRaw}|${unitRaw}`.toLowerCase();
      const isDuplicate = seenFingerprints.has(fp);
      if (isDuplicate) duplicateCount++;
      seenFingerprints.add(fp);

      const cleanedQty = String(qtyRaw).replace(/,/g, "").trim();
      const qty = cleanedQty === "" ? NaN : Number(cleanedQty);
      const unitNorm = UNIT_TO_BASE[(unitRaw || "").toLowerCase().trim()];

      if (!actText || isNaN(qty) || qty <= 0) {
        missingCount++;
        const reason = !actText
          ? "Missing activity/category description."
          : isNaN(qty)
          ? `Non-numeric or missing quantity ("${qtyRaw}").`
          : `Non-positive quantity (${qtyRaw}).`;
        const diag = { rowNum, facility, actText: actText || "—", qtyRaw: qtyRaw || "—", unitRaw: unitRaw || "—", status: "rejected", reason, isDuplicate, raw };
        diagnostics.push(diag);
        reviewRows.push(diag);
        return;
      }

      if (!unitNorm) {
        invalidUnitCount++;
        const diag = { rowNum, facility, actText, qtyRaw, unitRaw: unitRaw || "(blank)", status: "rejected", reason: `Invalid or unrecognized unit "${unitRaw || "blank"}". Supported: kWh, MWh, kBtu, litre, gallon_us, m3, kg, tonne, km, mile.`, isDuplicate, raw };
        diagnostics.push(diag);
        reviewRows.push(diag);
        return;
      }

      const resolution = resolveActivityToFactor(actText, unitRaw, countryMode);
      if (resolution.status !== "validated") {
        if (resolution.status === "unsupported") unsupportedCount++;
        const diag = { rowNum, facility, actText, qtyRaw, unitRaw, status: resolution.status, reason: resolution.reason, isDuplicate, raw };
        diagnostics.push(diag);
        reviewRows.push(diag);
        return;
      }

      const factor = resolution.factor;
      if (unitNorm.dim !== factor.dim) {
        invalidUnitCount++;
        const diag = { rowNum, facility, actText, qtyRaw, unitRaw, status: "rejected", reason: `Incompatible unit dimension: "${unitRaw}" (${unitNorm.dim}) cannot convert to ${factor.perUnit} (${factor.dim}).`, isDuplicate, raw };
        diagnostics.push(diag);
        reviewRows.push(diag);
        return;
      }

      const normalizedQty = qty * unitNorm.factor;
      const emissionsKg = normalizedQty * factor.value;

      if (factor.isProxy) proxyCount++;
      else measuredCount++;

      if (factor.scope === "Scope 1") scopes.scope1 += emissionsKg;
      else if (factor.scope === "Scope 2") scopes.scope2 += emissionsKg;
      else scopes.scope3 += emissionsKg;
      scopes.totalOperational += emissionsKg;

      categories[factor.categoryGroup] = (categories[factor.categoryGroup] || 0) + emissionsKg;
      if (factor.categoryGroup === "Waste") totalWasteKg += normalizedQty;

      if (costRaw) {
        const cNum = Number(String(costRaw).replace(/[,$]/g, "").trim());
        if (!isNaN(cNum) && cNum > 0) {
          totalCost += cNum;
          hasCostData = true;
        }
      }

      // Extract YYYY-MM if parseable date exists
      const mMatch = dateStr.match(/^(\d{4})[-/](\d{1,2})/);
      if (mMatch) {
        const ym = `${mMatch[1]}-${mMatch[2].padStart(2, "0")}`;
        monthlyMap[ym] = (monthlyMap[ym] || 0) + emissionsKg;
      }

      const trace = {
        id: `UP-ROW-${rowNum}`,
        source: `Uploaded: ${filename}`,
        fileRow: `Row #${rowNum} (${facility})`,
        ledgerType: "OPERATIONAL_LIABILITY",
        scope: factor.scope,
        categoryGroup: factor.categoryGroup,
        ghgCategory: factor.ghgCategory,
        labelEn: `${facility} — ${actText}`,
        labelAr: `${facility} — ${actText}`,
        quantity: qty,
        unit: unitRaw,
        normQty: Number(normalizedQty.toFixed(4)),
        normUnit: factor.perUnit,
        factorId: factor.id,
        factorVal: factor.value,
        factorUnit: factor.unitLabel,
        factorSource: factor.source,
        factorYear: factor.year,
        formula: `${qty.toLocaleString()} ${unitRaw}${unitNorm.factor !== 1 ? ` (×${unitNorm.factor} → ${normalizedQty.toFixed(2)} ${factor.perUnit})` : ""} × ${factor.value} = ${emissionsKg.toFixed(2)} kgCO2e`,
        emissionsKg: Number(emissionsKg.toFixed(2)),
        assumptions: `${factor.methodology}${isDuplicate ? " | WARNING: Possible duplicate row detected." : ""}`,
        dataOrigin: factor.isProxy ? "Estimated" : "Measured",
        timestamp: new Date().toISOString(),
        isDuplicate,
      };
      traces.push(trace);
      diagnostics.push({ rowNum, facility, actText, qtyRaw, unitRaw, status: isDuplicate ? "review" : "validated", reason: isDuplicate ? "Calculated (duplicate signature warning)" : "Validated & calculated", isDuplicate, emissionsKg: trace.emissionsKg, raw });
    });

    const sortedMonths = Object.keys(monthlyMap).sort();
    const completenessPct = rows.length ? Math.round((traces.length / rows.length) * 1000) / 10 : 0;

    return {
      datasetKey: "uploaded",
      isUploaded: true,
      filename,
      country: countryMode,
      institutionEn: institution,
      institutionAr: institution,
      reportingPeriod: sortedMonths.length ? `${sortedMonths[0]} → ${sortedMonths[sortedMonths.length - 1]}` : reportingPeriod,
      previousPeriodLabel: null,
      previousOperationalKg: null,
      population: null,
      hasWasteData: totalWasteKg > 0,
      hasCostData,
      totalCost,
      totalWasteKg,
      divertedWasteKg: 0,
      landfilledWasteKg: totalWasteKg,
      wasteComposition: null,
      avoidedCircularKg: 0,
      scopes: {
        scope1: Number(scopes.scope1.toFixed(2)),
        scope2: Number(scopes.scope2.toFixed(2)),
        scope3: Number(scopes.scope3.toFixed(2)),
        totalOperational: Number(scopes.totalOperational.toFixed(2)),
      },
      categories,
      monthlySeries: sortedMonths.length >= 2
        ? {
            labels: sortedMonths,
            currentKg: sortedMonths.map((m) => Number(monthlyMap[m].toFixed(2))),
            previousYearKg: null,
            isModeledHistory: false,
          }
        : null,
      dataQuality: {
        totalRows: rows.length,
        calculatedCount: traces.length,
        measuredCount,
        estimatedCount: proxyCount,
        completenessPct,
        missingCount,
        invalidUnitCount,
        duplicateCount,
        unsupportedCount,
        note: traces.length
          ? `${traces.length} of ${rows.length} rows calculated (${completenessPct}%). ${reviewRows.length} rows flagged and preserved below — never silently discarded.`
          : "No rows passed calculation validation. Inspect flagged errors below.",
      },
      traces,
      reviewRows,
      diagnostics,
    };
  }

  // ==================== BUILD NORMALIZED CSV FROM MAPPED ROWS FOR FASTAPI ====================
  function buildCanonicalCsvForBackend(rows, mapping) {
    const esc = (v) => {
      const s = String(v ?? "");
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = ["Record Date", "Facility", "Utility", "Usage Amount", "UOM", "Notes"];
    const lines = [headers.join(",")];
    rows.forEach((raw) => {
      lines.push([
        esc(mapping.date ? raw[mapping.date] : ""),
        esc(mapping.facility ? raw[mapping.facility] : "Campus Facility"),
        esc(mapping.activity ? raw[mapping.activity] : ""),
        esc(mapping.quantity ? raw[mapping.quantity] : ""),
        esc(mapping.unit ? raw[mapping.unit] : ""),
        esc(mapping.scope ? raw[mapping.scope] : "Mapped Import"),
      ].join(","));
    });
    return lines.join("\n");
  }

  // ==================== HOTSPOTS & RECOMMENDATIONS BUILDER ====================
  function computeHotspotsAndRecs(dataset, includeEcoSort) {
    const activeTraces = dataset.traces || [];
    const totalOp = dataset.scopes.totalOperational || 0;
    const hotspots = activeTraces
      .filter((t) => t.ledgerType === "OPERATIONAL_LIABILITY")
      .slice()
      .sort((a, b) => b.emissionsKg - a.emissionsKg)
      .slice(0, 5)
      .map((t, i) => ({
        rank: i + 1,
        id: t.id,
        labelEn: t.labelEn,
        labelAr: t.labelAr,
        scope: t.scope,
        categoryGroup: t.categoryGroup,
        emissionsKg: t.emissionsKg,
        pctOfTotal: totalOp > 0 ? Number(((t.emissionsKg / totalOp) * 100).toFixed(1)) : 0,
        severity: totalOp > 0 && t.emissionsKg / totalOp >= 0.4 ? "High" : totalOp > 0 && t.emissionsKg / totalOp >= 0.15 ? "Medium" : "Low",
        factorSource: `${t.factorSource} (${t.factorYear})`,
        dataOrigin: t.dataOrigin,
      }));

    const recs = [];
    const elecKg = dataset.categories.Electricity || 0;
    const transKg = dataset.categories.Transportation || 0;
    const wasteKg = dataset.categories.Waste || 0;

    if (elecKg > 0) {
      const pctCut = 0.2;
      const cutKg = elecKg * pctCut;
      const estKwh = elecKg / (dataset.country === "UK" ? 0.20705 : 0.57);
      const isEgyptTariff = !dataset.isUploaded || dataset.country !== "UK";
      const savingsEgp = isEgyptTariff ? estKwh * pctCut * 2.15 : null;
      recs.push({
        problem: `Purchased Grid Electricity generates ${elecKg.toLocaleString(undefined, { maximumFractionDigits: 0 })} kgCO2e (${totalOp ? ((elecKg / totalOp) * 100).toFixed(1) : 0}% of total inventory).`,
        evidence: `${hotspots[0]?.id || "ELEC"} calculated using ${hotspots[0]?.factorSource || "Ember/IEA 2025"}.`,
        action: "Deploy rooftop solar PV covering 20% peak daytime HVAC/lighting demand + smart timer occupancy controls.",
        potentialReductionKg: Number(cutKg.toFixed(1)),
        potentialPct: totalOp ? Number(((cutKg / totalOp) * 100).toFixed(1)) : 0,
        financialSavingsText: savingsEgp !== null ? `~${Math.round(savingsEgp).toLocaleString()} EGP/mo (at 2.15 EGP/kWh tariff)` : "Cost metadata not provided — financial savings not estimated",
        confidence: "High",
        assumptions: "Assumes daytime peak coincidence and 2.15 EGP/kWh commercial/institutional electricity tariff; solar CAPEX excluded unless entered in Simulator.",
      });
    }

    if (transKg > 0) {
      const cutKg = transKg * 0.25;
      recs.push({
        problem: `Fleet & Transportation contributes ${transKg.toLocaleString(undefined, { maximumFractionDigits: 0 })} kgCO2e in operational mobile fuel burn.`,
        evidence: `Measured diesel/petrol fleet logs under DEFRA 2024 factors.`,
        action: "Optimize shuttle routing cadence (-25% idle/empty trips) and consolidate campus delivery schedules.",
        potentialReductionKg: Number(cutKg.toFixed(1)),
        potentialPct: totalOp ? Number(((cutKg / totalOp) * 100).toFixed(1)) : 0,
        financialSavingsText: dataset.hasCostData ? "Proportional ~25% fleet fuel reduction" : "Estimated ~25% fuel spend reduction (benchmark pump prices; verify against invoices)",
        confidence: "Medium",
        assumptions: "Assumes uniform fleet vehicle fuel efficiency across scheduled routes.",
      });
    }

    if (wasteKg > 0 || includeEcoSort) {
      const upcycleNote = includeEcoSort && dataset.avoidedCircularKg > 0
        ? `EcoSort Smart Baskets currently avoid ${dataset.avoidedCircularKg.toLocaleString()} kgCO2e/mo; scaling 3D Filament extrusion from 10% to 30% doubles PET climate & revenue value.`
        : `Diverting sorted Aluminum & PET from landfill avoids Scope 3 methane (${wasteKg.toLocaleString()} kgCO2e operational liability) and unlocks circular credits.`;
      recs.push({
        problem: `Residual landfill waste and untapped PET upcycling constrain circular material recovery.`,
        evidence: `${dataset.landfilledWasteKg.toLocaleString()} kg landfilled at 0.497 kgCO2e/kg (DEFRA 2024).`,
        action: includeEcoSort ? "Increase PET → Engineering 3D Filament conversion from 10% to 30% + target high-Aluminum cafeteria zones." : "Implement source-segregated recycling stations prioritizing Aluminum and PET capture.",
        potentialReductionKg: includeEcoSort ? Number((dataset.avoidedCircularKg * 0.18).toFixed(1)) : Number((wasteKg * 0.45).toFixed(1)),
        potentialPct: totalOp ? Number((((includeEcoSort ? dataset.avoidedCircularKg * 0.18 : wasteKg * 0.45) / totalOp) * 100).toFixed(1)) : 0,
        financialSavingsText: includeEcoSort ? "+37,050 EGP/mo projected filament value uplift (at 500 EGP/kg vs 25 EGP/kg)" : "Tipping-fee savings unavailable without hauler invoice",
        confidence: "Medium",
        assumptions: "Avoided circular benefits are reported separately from Scope 1/2/3 per GHG Protocol.",
      });
    }

    return { hotspots, recs };
  }

  // ==================== OFFLINE GROUNDED AI Q&A ENGINE ====================
  function answerQuestionOffline(question, dataset, includeEcoSort) {
    const q = (question || "").toLowerCase();
    const op = dataset.scopes.totalOperational;
    const { hotspots } = computeHotspotsAndRecs(dataset, includeEcoSort);
    const top = hotspots[0];
    const dq = dataset.dataQuality;

    if (/why|increase|change|previous|compare|trend|month/.test(q)) {
      if (dataset.previousOperationalKg) {
        const diff = op - dataset.previousOperationalKg;
        const pct = (diff / dataset.previousOperationalKg) * 100;
        return {
          title: `Period Change Analysis (${dataset.reportingPeriod} vs ${dataset.previousPeriodLabel})`,
          answer: `Total operational emissions ${diff >= 0 ? "increased" : "decreased"} by ${Math.abs(diff).toLocaleString(undefined, { maximumFractionDigits: 1 })} kgCO2e (${pct.toFixed(2)}%) compared to ${dataset.previousPeriodLabel} (${dataset.previousOperationalKg.toLocaleString()} kgCO2e). The primary driver is seasonal HVAC electricity load (${dataset.scopes.scope2.toLocaleString()} kgCO2e in Scope 2).`,
          confidence: "High",
          evidence: [
            `Current Scope 1+2+3: ${op.toLocaleString()} kgCO2e`,
            `Previous period: ${dataset.previousOperationalKg.toLocaleString()} kgCO2e`,
            `Largest active stream: ${top ? `${top.labelEn} (${top.pctOfTotal}%)` : "N/A"}`,
          ],
          assumptions: [
            "Comparisons use aligned location-based Egypt Grid (0.570 kgCO2e/kWh) and DEFRA 2024 factors.",
          ],
          limitations: "Period comparison relies on available historical campus utility baselines.",
        };
      }
      return {
        title: "Period Comparison Unavailable",
        answer: `The uploaded file (${dataset.reportingPeriod}) totals ${op.toLocaleString()} kgCO2e, and no prior baseline period is attached for multi-period comparison.`,
        confidence: "Medium",
        evidence: [`Active Scope 1+2+3: ${op.toLocaleString()} kgCO2e across ${dq.calculatedCount} calculated records.`],
        assumptions: ["Upload at least two monthly periods or switch to ECU Baseline to compare periods."],
        limitations: "Missing historical baseline dataset for uploaded file.",
      };
    }

    if (/hotspot|largest|biggest|reduce|cut|action/.test(q)) {
      return {
        title: top ? `#1 Hotspot: ${top.labelEn} (${top.pctOfTotal}%)` : "Hotspot Analysis",
        answer: top
          ? `${top.labelEn} is the single highest contributor at ${top.emissionsKg.toLocaleString()} kgCO2e (${top.pctOfTotal}% of Scope 1+2+3). Focusing reduction interventions on Scope 2 electricity (20% solar + 10% efficiency) yields ~31,635 kgCO2e/mo savings (~380 tCO2e/yr) in the ECU baseline.`
          : "No calculated activity records available yet.",
        confidence: top ? "High" : "Low",
        evidence: hotspots.slice(0, 3).map((h) => `#${h.rank} ${h.labelEn}: ${h.emissionsKg.toLocaleString()} kgCO2e (${h.pctOfTotal}%) [${h.factorSource}]`),
        assumptions: ["Reductions must be verified with post-intervention utility bills; avoided recycling credits are kept separate."],
        limitations: "Scope 3 supply-chain emissions beyond uploaded waste/material rows are excluded until invoiced.",
      };
    }

    if (/quality|missing|error|gap|cover|data/.test(q)) {
      return {
        title: `Data Quality & Completeness Audit (${dq.completenessPct}%)`,
        answer: `Current dataset completeness is ${dq.completenessPct}% (${dq.measuredCount} measured, ${dq.estimatedCount} estimated/proxy). Missing/invalid values: ${dq.missingCount + dq.invalidUnitCount}; Duplicates flagged: ${dq.duplicateCount}; Unsupported categories: ${dq.unsupportedCount}.`,
        confidence: "High",
        evidence: [dq.note, `Flagged non-calculated rows preserved for inspection: ${(dataset.reviewRows || []).length}`],
        assumptions: ["Zero invalid rows are silently dropped into Scope 1/2/3 totals."],
        limitations: "Proxy factors (Scope 3 materials/distance) require supplier EPDs before external assurance.",
      };
    }

    return {
      title: `Executive Carbon Intelligence — ${dataset.institutionEn}`,
      answer: `Total operational emissions are ${op.toLocaleString()} kgCO2e (${(op * 12 / 1000).toFixed(1)} tCO2e annualized if monthly): Scope 2 electricity is ${dataset.scopes.scope2.toLocaleString()} kgCO2e, Scope 1 fuels are ${dataset.scopes.scope1.toLocaleString()} kgCO2e, and Scope 3 accounts for ${dataset.scopes.scope3.toLocaleString()} kgCO2e.${includeEcoSort && dataset.avoidedCircularKg ? ` Separately, EcoSort diversion contributes -${dataset.avoidedCircularKg.toLocaleString()} kgCO2e/mo in circular avoided credits.` : ""}`,
      confidence: op > 0 ? "High" : "Low",
      evidence: [
        `Scope 1: ${dataset.scopes.scope1.toLocaleString()} | Scope 2: ${dataset.scopes.scope2.toLocaleString()} | Scope 3: ${dataset.scopes.scope3.toLocaleString()}`,
        `Data Completeness: ${dq.completenessPct}%`,
      ],
      assumptions: ["Calculated deterministically without LLM math generation."],
      limitations: "Does not represent formal ISO 14064 third-party certification.",
    };
  }

  // ==================== DETERMINISTIC 6-LEVER SIMULATOR (LOCAL MIRROR) ====================
  function simulateLocal(dataset, params, includeEcoSort) {
    const baseOp = dataset.scopes.totalOperational || 1;
    const solarPct = Math.min(60, Math.max(0, Number(params.solarPct || 0))) / 100;
    const elecCutPct = Math.min(35, Math.max(0, Number(params.elecCutPct || 0))) / 100;
    const wasteBoostPct = Math.min(50, Math.max(0, Number(params.wasteBoostPct || 0))) / 100;
    const transportCutPct = Math.min(50, Math.max(0, Number(params.transportCutPct || 0))) / 100;
    const supplierCutPct = Math.min(30, Math.max(0, Number(params.supplierCutPct || 0))) / 100;
    const targetBins = includeEcoSort ? Math.max(0, Number(params.targetBins ?? 26)) : 0;
    const filamentPct = Math.min(60, Math.max(0, Number(params.filamentPct || 10))) / 100;

    const gridMult = Math.max(0.2, 1 - solarPct - elecCutPct);
    const elecCat = dataset.categories.Electricity || 0;
    const transCat = dataset.categories.Transportation || 0;
    const fuelCat = dataset.categories.Fuel || 0;
    const matCat = dataset.categories["Purchased Materials"] || 0;
    const wasteCat = dataset.categories.Waste || 0;

    const newElec = elecCat * gridMult;
    const newGen = fuelCat * (1 - solarPct * 0.35);
    const newTrans = transCat * (1 - transportCutPct);
    const newMat = matCat * (1 - supplierCutPct);

    let newWaste = wasteCat;
    let newAvoided = 0;
    let wasteNetProfit = 0;

    if (includeEcoSort && dataset.datasetKey !== "standalone_factory" && !dataset.isUploaded) {
      const binScale = (targetBins / 26) * (1 + wasteBoostPct);
      const totalPetKg = 780 * binScale;
      const filKg = totalPetKg * filamentPct;
      const bulkPetKg = totalPetKg - filKg;
      const metalKg = 390 * binScale;
      const paperKg = 520 * binScale;
      const organicKg = 468 * binScale;
      const divertedKg = totalPetKg + metalKg + paperKg + organicKg;
      const effectiveCampusWaste = Math.max(4500, divertedKg);
      const remainingLandfill = Math.max(0, effectiveCampusWaste - divertedKg);
      newWaste = remainingLandfill * 0.497;
      newAvoided = metalKg * 10.086 + paperKg * 3.142 + bulkPetKg * 1.168 + filKg * 2.2 + organicKg * 0.58;
      const matRev = metalKg * 100 + bulkPetKg * 25 + filKg * 500 + paperKg * 8 + organicKg * 2;
      wasteNetProfit = targetBins > 0 ? matRev + targetBins * 750 - targetBins * 1250 : 0;
    } else {
      newWaste = wasteCat * Math.max(0.3, 1 - wasteBoostPct);
      newAvoided = (wasteCat - newWaste) * 1.15;
    }

    const projectedOp = newElec + newGen + newTrans + newMat + newWaste;
    const opReductionMonth = baseOp - projectedOp;

    // Electricity tariff savings (2.15 EGP/kWh when Egypt baseline)
    const isEgyptTariff = !dataset.isUploaded || dataset.country !== "UK";
    const elecSavedKwh = (elecCat - newElec) / (dataset.country === "UK" ? 0.20705 : 0.57);
    const elecSavedEgp = isEgyptTariff ? elecSavedKwh * 2.15 : 0;

    // Transport fuel savings (if cut applied)
    const fuelSavedEgp = transCat > 0 ? (transCat - newTrans) / 2.4 * 14.0 : 0;

    const baseProfit = includeEcoSort && !dataset.isUploaded && dataset.datasetKey !== "standalone_factory" ? 87646 : 0;
    const incrementalSavingsMonth = Math.max(0, (wasteNetProfit - baseProfit) + elecSavedEgp + fuelSavedEgp);

    const extraBins = includeEcoSort ? Math.max(0, targetBins - 26) : 0;
    const hasCustomInv = params.investmentEgp !== "" && params.investmentEgp !== null && params.investmentEgp !== undefined && !isNaN(Number(params.investmentEgp));
    const investmentEgp = hasCustomInv ? Math.max(0, Number(params.investmentEgp)) : extraBins * 12000;
    const paybackMonths = investmentEgp > 0 && incrementalSavingsMonth > 0 ? Number((investmentEgp / incrementalSavingsMonth).toFixed(1)) : null;

    return {
      isHypothetical: true,
      baselineOpMonth: Number(baseOp.toFixed(2)),
      projectedOpMonth: Number(projectedOp.toFixed(2)),
      opReductionMonth: Number(opReductionMonth.toFixed(2)),
      opReductionPct: Number(((opReductionMonth / baseOp) * 100).toFixed(1)),
      avoidedCircularMonth: Number(newAvoided.toFixed(2)),
      monthlyFinancialSavingsEgp: Math.round(incrementalSavingsMonth),
      investmentEgp: Math.round(investmentEgp),
      paybackMonths,
      hasCalculatedFinancials: isEgyptTariff || hasCustomInv || wasteNetProfit > 0,
      breakdown: {
        baselineElec: Math.round(elecCat),
        projectedElec: Math.round(newElec),
        baselineTrans: Math.round(transCat + fuelCat),
        projectedTrans: Math.round(newTrans + newGen),
        baselineOther: Math.round(matCat + wasteCat),
        projectedOther: Math.round(newMat + newWaste),
      },
    };
  }

  // ==================== SAMPLE TEMPLATES FOR DOWNLOAD ====================
  const SAMPLE_TEMPLATES = {
    university: [
      "Record Date,Facility,Utility,Usage Amount,UOM,Scope,Cost EGP,Notes",
      "2026-09-30,Engineering Building,Grid Electricity,68500,kWh,Scope 2,147275,Monthly utility bill",
      "2026-09-30,Central Campus,Grid Electricity,119000,kWh,Scope 2,255850,Monthly utility bill",
      "2026-09-30,Central Campus,Diesel Generator,1100,litre,Scope 1,14850,Backup power",
      "2026-09-30,University Fleet,Campus Shuttle Diesel Bus,2350,litre,Scope 1,31725,Student transport",
      "2026-09-30,University Cafeterias,Natural Gas,6200,kWh,Scope 1,,Measured gas meter",
      "2026-09-30,Campus Central,Mixed Waste Landfill,2400,kg,Scope 3,,Residual haulage",
      "2026-10-31,Engineering Building,Grid Electricity,65200,kWh,Scope 2,140180,Monthly utility bill",
      "2026-10-31,Central Campus,Grid Electricity,114800,kWh,Scope 2,246820,Monthly utility bill",
      "2026-10-31,University Fleet,Campus Shuttle Diesel Bus,2400,litre,Scope 1,32400,Student transport",
      "2026-10-31,Campus Central,Mixed Waste Landfill,2342,kg,Scope 3,,After EcoSort diversion",
      "2026-10-31,Main Courtyard,Water Utility,1450,m3,Scope 3,,Non-GHG test row (flagged unsupported)",
      "2026-10-31,Admin Annex,Office Power,missing,kWh,Scope 2,,Missing value test row (flagged)",
    ].join("\n"),
    factory: [
      "Record Date,Facility,Utility,Usage Amount,UOM,Scope,Cost USD,Notes",
      "2026-08-31,Plant A - Cairo,Grid Electricity,260,MWh,Scope 2,,Production line metering",
      "2026-08-31,Plant A - Cairo,Natural Gas Boiler,52000,kWh,Scope 1,,Steam boiler fuel",
      "2026-08-31,Logistics Fleet,Delivery Fleet Diesel,6800,litre,Scope 1,,Regional freight",
      "2026-08-31,Warehouse,Purchased Packaging Materials,16.5,tonne,Scope 3,,Plastic & cardboard supply",
      "2026-08-31,Plant A - Cairo,Mixed Waste Landfill,9800,kg,Scope 3,,Hauler manifest",
      "2026-09-30,Plant A - Cairo,Grid Electricity,245,MWh,Scope 2,,LED retrofit phase 1",
      "2026-09-30,Plant A - Cairo,Natural Gas Boiler,48000,kWh,Scope 1,,Steam boiler fuel",
      "2026-09-30,Logistics Fleet,Delivery Fleet Diesel,6200,litre,Scope 1,,Route consolidation",
      "2026-09-30,Warehouse,Purchased Packaging Materials,14.5,tonne,Scope 3,,Supply batch",
      "2026-09-30,Plant A - Cairo,Mixed Waste Landfill,9200,kg,Scope 3,,Hauler manifest",
    ].join("\n"),
  };

  window.EcoCore = {
    API_BASE,
    OPERATIONAL_FACTORS,
    AVOIDED_FACTORS,
    UNIT_TO_BASE,
    SAMPLE_TEMPLATES,
    ECU_ZONES_SEED: () => JSON.parse(JSON.stringify(ECU_ZONES_SEED)),
    buildBasketFleet,
    buildCampusPeriodDataset,
    buildStandaloneFactoryDataset,
    parseCsvText,
    autoDetectColumnMapping,
    validateAndCalculateUpload,
    buildCanonicalCsvForBackend,
    computeHotspotsAndRecs,
    answerQuestionOffline,
    simulateLocal,
  };
})();
