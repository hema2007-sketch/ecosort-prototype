/* ============================================================================
   EcoSort × EcoAudit — Bilingual Dictionary & Direction Helper (EN / AR)
   ============================================================================ */

(function () {
  const STRINGS = {
    en: {
      ecosystemTag: "Integrated Environmental Intelligence Ecosystem",
      swEcoSort: "EcoSort — Smart Basket Monitoring",
      swEcoAudit: "EcoAudit ESG — Carbon Intelligence",
      tierPro: "SaaS Pro",
      apiOnline: "EcoAudit API Live (:8000)",
      apiOffline: "Verified Offline Engine",
      langToggle: "عربي",
      profileRole: "Sustainability Admin",

      // EcoSort Navigation
      esTitle: "EcoSort — Autonomous Smart Basket Control Center",
      esSubtitle: "Real-time sorting hardware telemetry, campus material recovery & diversion tracking",
      esTabOverview: "Overview & Campus Map",
      esTabFleet: "Basket Fleet Telemetry",
      esTabRecovery: "Material Recovery & 3D Lab",
      esSimDrop: "Simulate Basket Drop",
      esAllZones: "All Campus Zones",

      // EcoAudit Navigation
      eaTitle: "EcoAudit ESG — Carbon Accounting & Sustainability Intelligence",
      eaSubtitle: "Independent Scope 1, 2 & 3 carbon accounting, Excel/CSV auditing & ESG reporting",
      eaTabOverview: "Overview & Analytics",
      eaTabUpload: "Upload Excel / CSV",
      eaTabAI: "AI Intelligence Center",
      eaTabLedger: "Audit Ledger",
      eaTabSim: "Sustainability Simulator",
      eaTabFactors: "Factors & GreenMetric",
      eaTabReports: "ESG Report Generator",
      eaUploadBtn: "Upload Data",
      eaExportBtn: "Export PDF Report",
      eaFeedOn: "EcoSort Feed: Linked",
      eaFeedOff: "Standalone Mode (No Hardware)",
    },
    ar: {
      ecosystemTag: "منظومة الذكاء البيئي المتكاملة — الإدارة والأثر الكربوني",
      swEcoSort: "EcoSort — مراقبة السلال الذكية",
      swEcoAudit: "EcoAudit ESG — الذكاء الكربوني",
      tierPro: "SaaS Pro",
      apiOnline: "محرك EcoAudit متصل (:8000)",
      apiOffline: "وضع المحرك المحلي الموثّق",
      langToggle: "EN",
      profileRole: "مدير الاستدامة",

      // EcoSort Navigation
      esTitle: "EcoSort — مركز التحكم بالسلال الذكية وإدارة المخلفات",
      esSubtitle: "مراقبة لحظية للسلال الذكية، دقة الفرز بالذكاء الاصطناعي، ومعدلات استرداد المواد",
      esTabOverview: "نظرة عامة وخريطة الحرم",
      esTabFleet: "أسطول السلال (26 سلة)",
      esTabRecovery: "استرداد المواد ومعمل الـ 3D",
      esSimDrop: "محاكاة إيداع قطعة",
      esAllZones: "كل كليات الحرم",

      // EcoAudit Navigation
      eaTitle: "EcoAudit ESG — منصة المحاسبة والذكاء الكربوني المؤسسي",
      eaSubtitle: "منصة مستقلة لحساب Scope 1 و 2 و 3 وتحليل ملفات Excel / CSV وإعداد تقارير الاستدامة",
      eaTabOverview: "لوحة التحليلات والمؤشرات",
      eaTabUpload: "رفع ملفات Excel / CSV",
      eaTabAI: "مركز ذكاء الاستدامة (AI)",
      eaTabLedger: "سجل التدقيق العلمي",
      eaTabSim: "محاكي القرارات",
      eaTabFactors: "معاملات الانبعاثات و GreenMetric",
      eaTabReports: "مولد تقارير ESG",
      eaUploadBtn: "رفع بيانات",
      eaExportBtn: "تصدير تقرير PDF",
      eaFeedOn: "ربط بيانات EcoSort: مفعّل",
      eaFeedOff: "وضع مستقل (بدون هاردوير)",
    },
  };

  let currentLang = "en";
  try {
    const paramLang = new URLSearchParams(window.location.search).get("lang");
    const savedLang = localStorage.getItem("eco_lang");
    if (paramLang === "ar" || paramLang === "en") currentLang = paramLang;
    else if (savedLang === "ar" || savedLang === "en") currentLang = savedLang;
  } catch (_) {}

  function applyDomLang(lang) {
    currentLang = lang === "ar" ? "ar" : "en";
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("eco_lang", currentLang); } catch (_) {}

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (STRINGS[currentLang][key]) {
        el.textContent = STRINGS[currentLang][key];
      }
    });
  }

  window.EcoI18n = {
    getLang: () => currentLang,
    t: (key) => (STRINGS[currentLang] && STRINGS[currentLang][key]) || STRINGS.en[key] || key,
    bi: (enText, arText) => (currentLang === "ar" ? (arText || enText) : enText),
    setLang: (lang) => {
      applyDomLang(lang);
      if (typeof window.onEcosystemLangChange === "function") {
        window.onEcosystemLangChange(currentLang);
      }
    },
    toggleLang: () => window.EcoI18n.setLang(currentLang === "en" ? "ar" : "en"),
    init: () => applyDomLang(currentLang),
  };
})();
