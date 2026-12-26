import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Locale = 'id' | 'en';

const LANG_STORAGE_KEY = 'rulstream-lang';

function readInitialLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (stored === 'id' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'id';
}

export interface TranslationDictionary {
  skipToContent: string;
  nav: {
    pagesLabel: string;
    summary: string;
    unitDetail: string;
    about: string;
    noActiveUnits: string;
    footerMeta: string;
    sidebarAria: string;
    compactNavAria: string;
    mainNavAria: string;
    openMenu: string;
    closeMenu: string;
    collapseSidebar: string;
    expandSidebar: string;
    selectUnitDetail: string;
  };
  header: {
    titleAbout: string;
    titleSummary: string;
    titleUnitDetail: (id: string) => string;
    toLightTheme: string;
    toDarkTheme: string;
    lightThemeTitle: string;
    darkThemeTitle: string;
    switchLanguageAria: string;
    switchLanguageTitle: string;
    notificationsOnAria: string;
    notificationsOffAria: string;
    notificationsOnTitle: string;
    notificationsOffTitle: string;
    notificationBellAria: (unread: number) => string;
    notificationBellTitle: string;
  };
  runSelect: {
    ariaLabel: string;
    placeholder: string;
    latest: (shortId: string) => string;
  };
  connection: {
    connected: string;
    disconnected: string;
    stale: (seconds: number) => string;
  };
  hero: {
    sectionAria: string;
    mostUrgent: (unitId: number) => string;
    fleetStatus: string;
    cyclesLeft: string;
    waitingFirst30: string;
    waitingFirst30Desc: string;
    detailBtn: string;
    needsAction: string;
    nextCritical: string;
    noOtherUnit: string;
    totalActive: string;
    unitWord: string;
    warmingUpLower: string;
    normalLower: string;
    distributionAria: (c: number, w: number, n: number, wu: number) => string;
  };
  health: {
    title: string;
    p95Inference: string;
    targetInference: string;
    p95E2e: string;
    targetE2e: string;
    rejected1h: string;
    invalidPayloads: string;
    secShort: string;
  };
  unitTable: {
    sectionAria: string;
    title: string;
    showingOf: (shown: number, total: number) => string;
    filterAria: string;
    filterAll: string;
    colUnit: string;
    colStatus: string;
    colRul: string;
    colMeter: string;
    colCycle: string;
    warmingUpCycle: (cycle: number) => string;
    noUnitsInFilter: string;
  };
  alertList: {
    sectionAria: string;
    title: string;
    highestLevel: string;
    empty: string;
    rulAtOpen: (rul: string) => string;
    newAlertAnnounce: (unitId: number, level: string) => string;
    escalatedAlertAnnounce: (unitId: number) => string;
  };
  unitDetail: {
    backToSummary: string;
    latestRulPrediction: string;
    summaryRulAria: string;
    unitAlertAria: string;
    rulAtOpenLabel: string;
    latestRulLabel: string;
    invalidUnitParam: (raw: string) => string;
  };
  maintenance: {
    sectionAria: string;
    title: string;
    subtitle: string;
    priorityCritical: string;
    priorityWarning: string;
    priorityNormal: string;
    priorityWarming: string;
    headlineCritical: string;
    headlineWarning: string;
    headlineNormal: string;
    headlineWarming: string;
    lifecycleLabel: string;
    zoneNormal: string;
    zoneWarning: string;
    zoneCritical: string;
    warmupProgress: (cycle: number) => string;
    velocityLabel: string;
    velocityUnit: string;
    velocityUnavailable: string;
    paceFast: string;
    paceModerate: string;
    paceSteady: string;
    paceInsufficient: string;
    boundaryLabel: string;
    boundaryToWarning: (cycles: string) => string;
    boundaryToCritical: (cycles: string) => string;
    boundaryToZero: (cycles: string) => string;
    boundaryWarming: string;
    alertSpanLabel: string;
    alertSpanValue: (cycles: number) => string;
    alertSpanRange: (first: number, last: number, drop: string) => string;
    alertSpanNone: string;
    alertSpanNoneNote: string;
    actionsTitle: string;
    actionsCritical: readonly string[];
    actionsWarning: readonly string[];
    actionsNormal: readonly string[];
    actionsWarming: readonly string[];
  };
  notifications: {
    regionAria: string;
    popoverTitle: string;
    popoverAria: string;
    popoverEmpty: string;
    soundOn: string;
    soundOff: string;
    soundToggleAria: (enabled: boolean) => string;
    markAllRead: string;
    viewAllSummary: string;
    newWarningTitle: (unitId: number) => string;
    newCriticalTitle: (unitId: number) => string;
    escalatedCriticalTitle: (unitId: number) => string;
    summaryLine: (rul: string, cycle: number) => string;
    actionHintCritical: string;
    actionHintWarning: string;
    inspectUnitBtn: (unitId: number) => string;
    dismissAria: string;
  };
  rulChart: {
    title: string;
    latestSummary: (rul: string, cycle: number) => string;
    noPrediction: string;
    srSummary: (rul: string, cycle: number) => string;
    srEmpty: (cycle: number) => string;
    warmingUpHint: (cycle: number) => string;
    emptyData: string;
    modelLimit: string;
  };
  sensorChart: {
    title: string;
    maxSelectHint: (selected: number, max: number) => string;
    selectAria: string;
    pickAtLeastOne: string;
    noReadings: string;
    srSummary: (label: string, value: string, cycle: number) => string;
    srEmpty: (label: string) => string;
  };
  states: {
    loadingSummary: string;
    loadingDetail: string;
    emptyTitle: string;
    emptyDesc: string;
    unitNotFoundTitle: string;
    unitNotFoundDesc: string;
    invalidParamTitle: string;
    resetFilter: string;
    dbUnavailableTitle: string;
    dbUnavailableDesc: string;
    retry: string;
  };
  mockBar: {
    title: string;
    hint: string;
    live: string;
    empty: string;
    sseDisconnected: string;
    invalid422: string;
    dbDown: string;
    unit404: string;
    reset: string;
  };
  about: {
    heroAria: string;
    eyebrow: string;
    headline: string;
    descriptionPrefix: string;
    descriptionMiddle: string;
    descriptionSuffix: string;
    openSummaryBtn: string;
    openGuideBtn: string;
    heroStat1Value: string;
    heroStat1Label: string;
    heroStat2Value: string;
    heroStat2Label: string;
    heroStat3Value: string;
    heroStat3Label: string;
    turbofanCaption: string;
    turbofanBadge: string;
    turbofanSensorsTitle: string;
    turbofanBypassFlow: string;
    turbofanCoreFlow: string;
    turbofanWearUp: string;
    turbofanWearDown: string;
    turbofanRulLabel: string;
    archTitle: string;
    archSubtitle: string;
    archHint: string;
    archLegendTelemetry: string;
    archLegendPrediction: string;
    archLegendServe: string;
    stepPrefix: string;
    steps: ReadonlyArray<{
      id: string;
      step: string;
      shortTitle: string;
      title: string;
      protocol: string;
      detail: string;
    }>;
    riskTitle: string;
    riskCritical: string;
    riskWarning: string;
    riskNormal: string;
    riskWarming: string;
    glossaryTitle: string;
    glossary: ReadonlyArray<{ term: string; desc: string }>;
    benchmarkTitle: string;
    benchmarkSubtitle: string;
    modelWinnerBadge: string;
    modelChallengerBadge: string;
    metricRmseLabel: string;
    metricNasaLabel: string;
    metricNasaHint: string;
    slaTitle: string;
    benchmarks: ReadonlyArray<{ label: string; value: string; note: string }>;
    stackTitle: string;
    stack: ReadonlyArray<{ layer: string; items: string }>;
  };
  welcome: {
    dialogAria: string;
    titlePrefix: string;
    titleBrand: string;
    subtitle: string;
    closeAria: string;
    stepCounter: (current: number, total: number) => string;
    backBtn: string;
    nextBtn: string;
    startBtn: string;
    pages: ReadonlyArray<{
      items: ReadonlyArray<{ title: string; desc: string }>;
      calloutTitle: string;
      calloutBody: string;
    }>;
  };
}

const ID_DICT: TranslationDictionary = {
  skipToContent: 'Lompat ke konten utama',
  nav: {
    pagesLabel: 'Halaman',
    summary: 'Ringkasan',
    unitDetail: 'Detail Unit',
    about: 'Tentang Project',
    noActiveUnits: 'Belum ada unit aktif.',
    footerMeta: 'NASA C-MAPSS FD001 (Read-only)',
    sidebarAria: 'Sidebar navigasi',
    compactNavAria: 'Navigasi ringkas',
    mainNavAria: 'Navigasi utama',
    openMenu: 'Buka menu navigasi',
    closeMenu: 'Tutup menu navigasi',
    collapseSidebar: 'Tutup sidebar',
    expandSidebar: 'Perluas sidebar',
    selectUnitDetail: 'Pilih Detail Unit',
  },
  header: {
    titleAbout: 'Tentang Project',
    titleSummary: 'Ringkasan Armada',
    titleUnitDetail: (id) => `Detail Unit ${id}`,
    toLightTheme: 'Ubah ke tema terang',
    toDarkTheme: 'Ubah ke tema gelap',
    lightThemeTitle: 'Tema terang',
    darkThemeTitle: 'Tema gelap',
    switchLanguageAria: 'Ubah bahasa ke English',
    switchLanguageTitle: 'Ganti bahasa (ID / EN)',
    notificationsOnAria: 'Notifikasi & suara alert aktif. Klik untuk menonaktifkan',
    notificationsOffAria: 'Notifikasi & suara alert nonaktif. Klik untuk mengaktifkan',
    notificationsOnTitle: 'Notifikasi alert aktif (dengan suara)',
    notificationsOffTitle: 'Notifikasi alert nonaktif',
    notificationBellAria: (unread) =>
      unread > 0 ? `Buka notifikasi (${unread} belum dibaca)` : 'Buka notifikasi',
    notificationBellTitle: 'Notifikasi alert',
  },
  runSelect: {
    ariaLabel: 'Pilih Run',
    placeholder: 'Belum ada run',
    latest: (shortId) => `Terbaru (${shortId})`,
  },
  connection: {
    connected: 'Terhubung',
    disconnected: 'Terputus',
    stale: (seconds) => `Data terakhir ${seconds} dtk lalu`,
  },
  hero: {
    sectionAria: 'Ringkasan Unit Paling Mendesak',
    mostUrgent: (unitId) => `Unit ${unitId} paling mendesak`,
    fleetStatus: 'Status armada saat ini',
    cyclesLeft: 'cycle tersisa',
    waitingFirst30: 'Menunggu 30 cycle pertama',
    waitingFirst30Desc: 'Prediksi RUL tampil otomatis setelah window 30 reading terkumpul.',
    detailBtn: 'Detail',
    needsAction: 'Perlu tindakan',
    nextCritical: 'Kritis berikutnya',
    noOtherUnit: 'Belum ada unit lain',
    totalActive: 'Total aktif',
    unitWord: 'unit',
    warmingUpLower: 'warming up',
    normalLower: 'normal',
    distributionAria: (c, w, n, wu) =>
      `Distribusi status: ${c} Critical, ${w} Warning, ${n} Normal, ${wu} Warming up`,
  },
  health: {
    title: 'Kesehatan sistem',
    p95Inference: 'p95 inferensi',
    targetInference: 'Target < 10 ms',
    p95E2e: 'p95 end-to-end',
    targetE2e: 'Target < 3 dtk',
    rejected1h: 'Ditolak (1 jam)',
    invalidPayloads: 'Payload tidak valid',
    secShort: 'dtk',
  },
  unitTable: {
    sectionAria: 'Daftar Unit',
    title: 'Unit',
    showingOf: (shown, total) => `${shown} dari ${total}`,
    filterAria: 'Filter status unit',
    filterAll: 'Semua',
    colUnit: 'Unit',
    colStatus: 'Status',
    colRul: 'RUL',
    colMeter: 'Meter',
    colCycle: 'Cycle',
    warmingUpCycle: (cycle) => `Warming up (Cycle ${cycle})`,
    noUnitsInFilter: 'Tidak ada unit pada filter ini.',
  },
  alertList: {
    sectionAria: 'Daftar Alert',
    title: 'Alert',
    highestLevel: 'Level tertinggi',
    empty: 'Belum ada alert pada run ini.',
    rulAtOpen: (rul) => `RUL saat dibuka ${rul}`,
    newAlertAnnounce: (unitId, level) => `Alert baru: Unit ${unitId} masuk ${level}`,
    escalatedAlertAnnounce: (unitId) => `Alert meningkat: Unit ${unitId} menjadi CRITICAL`,
  },
  unitDetail: {
    backToSummary: 'Ringkasan',
    latestRulPrediction: 'Prediksi RUL terbaru',
    summaryRulAria: 'Ringkasan RUL Unit',
    unitAlertAria: 'Alert Unit',
    rulAtOpenLabel: 'RUL saat dibuka',
    latestRulLabel: 'RUL terbaru',
    invalidUnitParam: (raw) =>
      `Parameter unit_id "${raw}" tidak valid. Gunakan bilangan bulat positif.`,
  },
  maintenance: {
    sectionAria: 'Panduan Maintenance dan Siklus Hidup Unit',
    title: 'Panduan Maintenance',
    subtitle: 'Analisis otomatis dari tren RUL & alert aktif',
    priorityCritical: 'Prioritas 1: Segera',
    priorityWarning: 'Prioritas 2: Terjadwal',
    priorityNormal: 'Operasi Sehat',
    priorityWarming: 'Kalibrasi Awal',
    headlineCritical: 'Jadwalkan shutdown & inspeksi segera',
    headlineWarning: 'Masukkan ke jadwal preventive maintenance berikutnya',
    headlineNormal: 'Kondisi stabil, lanjutkan pemantauan berkala',
    headlineWarming: 'Mengumpulkan 30 cycle pertama untuk estimasi RUL',
    lifecycleLabel: 'Posisi Siklus Hidup Mesin (125 hingga 0 cycle)',
    zoneNormal: 'Normal (125–50)',
    zoneWarning: 'Jadwalkan PM (50–20)',
    zoneCritical: 'Inspeksi (20–0)',
    warmupProgress: (cycle) => `Window kalibrasi: cycle ${cycle} dari 30`,
    velocityLabel: 'Laju degradasi (10 cycle terakhir)',
    velocityUnit: '/ cycle',
    velocityUnavailable: 'Menunggu data tren',
    paceFast: 'Menurun cepat',
    paceModerate: 'Menurun sedang',
    paceSteady: 'Relatif stabil',
    paceInsufficient: 'Data awal',
    boundaryLabel: 'Margin ke batas berikutnya',
    boundaryToWarning: (cycles) => `${cycles} cycle menuju Warning (50)`,
    boundaryToCritical: (cycles) => `${cycles} cycle menuju Critical (20)`,
    boundaryToZero: (cycles) => `Sisa ${cycles} cycle sebelum batas 0`,
    boundaryWarming: 'Tersedia setelah cycle ke-30',
    alertSpanLabel: 'Durasi di zona alert',
    alertSpanValue: (cycles) => `${cycles} cycle`,
    alertSpanRange: (first, last, drop) => `Cycle ${first}–${last} (RUL ${drop} cycle)`,
    alertSpanNone: '0 cycle',
    alertSpanNoneNote: 'Belum ada insiden alert pada run ini',
    actionsTitle: 'Langkah yang disarankan untuk tim maintenance',
    actionsCritical: [
      'Jadwalkan penghentian mesin (planned shutdown) sebelum estimasi RUL mencapai 0 cycle.',
      'Prioritaskan inspeksi fisik pada Tekanan Statis HPC (s_11) dan Suhu Outlet Turbin LPT (s_4).',
      'Siapkan suku cadang pengganti dan verifikasi deviasi grafik sensor di bawah sebelum eksekusi.',
    ],
    actionsWarning: [
      'Masukkan unit ini ke antrean Preventive Maintenance (PM) sebelum RUL turun melewati batas Critical (20).',
      'Pantau lonjakan suhu & rasio bahan bakar (s_4, s_11, s_12) untuk mendeteksi percepatan keausan.',
      'Pastikan ketersediaan suku cadang serta jadwal teknisi pada slot perawatan berikutnya.',
    ],
    actionsNormal: [
      'Mesin beroperasi dalam batas aman, belum memerlukan intervensi maintenance saat ini.',
      'Lanjutkan pemantauan otomatis; sistem akan memberi notifikasi begitu RUL melewati ambang Warning (50).',
      'Gunakan grafik sensor di bawah sebagai referensi baseline operasi normal unit ini.',
    ],
    actionsWarming: [
      'Tunggu hingga 30 cycle pertama terkumpul agar model ONNX dapat membentuk fitur rolling window.',
      'Pastikan aliran data sensor pada grafik di bawah masuk secara kontinyu tanpa gap besar.',
      'Rekomendasi maintenance akan otomatis muncul segera setelah prediksi RUL pertama tersedia.',
    ],
  },
  notifications: {
    regionAria: 'Notifikasi alert real-time',
    popoverTitle: 'Notifikasi',
    popoverAria: 'Daftar notifikasi alert',
    popoverEmpty: 'Belum ada notifikasi alert pada run ini.',
    soundOn: 'Suara Aktif',
    soundOff: 'Suara Mati',
    soundToggleAria: (enabled) =>
      enabled ? 'Matikan suara & popup alert' : 'Aktifkan suara & popup alert',
    markAllRead: 'Tandai dibaca',
    viewAllSummary: 'Lihat ringkasan',
    newWarningTitle: (unitId) => `WARNING - Unit ${unitId}`,
    newCriticalTitle: (unitId) => `CRITICAL - Unit ${unitId}`,
    escalatedCriticalTitle: (unitId) => `ESKALASI CRITICAL - Unit ${unitId}`,
    summaryLine: (rul, cycle) => `Sisa ${rul} cycle pada Cycle ${cycle}`,
    actionHintCritical: 'Segera jadwalkan shutdown & inspeksi mesin.',
    actionHintWarning: 'Masukkan ke jadwal preventive maintenance.',
    inspectUnitBtn: (unitId) => `Buka Unit ${unitId}`,
    dismissAria: 'Tutup notifikasi',
  },
  rulChart: {
    title: 'Tren RUL',
    latestSummary: (rul, cycle) => `Terbaru ${rul} cycle pada cycle ${cycle}`,
    noPrediction: 'Belum ada prediksi',
    srSummary: (rul, cycle) => `Grafik tren RUL. Nilai terbaru ${rul} cycle pada cycle ${cycle}.`,
    srEmpty: (cycle) => `Grafik tren RUL belum tersedia. Unit berada pada cycle ${cycle}.`,
    warmingUpHint: (cycle) =>
      `Warming up (Cycle ${cycle}). Prediksi RUL tampil setelah 30 cycle terkumpul.`,
    emptyData: 'Belum ada data prediksi RUL untuk unit ini.',
    modelLimit: 'batas model',
  },
  sensorChart: {
    title: 'Sensor',
    maxSelectHint: (selected, max) => `pilih maks. ${max} (${selected}/${max})`,
    selectAria: 'Pilih sensor',
    pickAtLeastOne: 'Pilih minimal satu sensor di atas.',
    noReadings: 'Belum ada reading.',
    srSummary: (label, value, cycle) =>
      `Grafik sensor ${label}. Nilai terbaru ${value} pada cycle ${cycle}.`,
    srEmpty: (label) => `Grafik sensor ${label} belum memiliki data.`,
  },
  states: {
    loadingSummary: 'Memuat ringkasan',
    loadingDetail: 'Memuat detail unit',
    emptyTitle: 'Belum ada data. Jalankan simulator untuk mulai.',
    emptyDesc:
      'Dashboard akan menampilkan status unit, prediksi RUL, dan alert secara otomatis begitu data telemetry masuk.',
    unitNotFoundTitle: 'Unit tidak ditemukan',
    unitNotFoundDesc: 'Unit yang diminta tidak tersedia pada run ini.',
    invalidParamTitle: 'Parameter tidak valid',
    resetFilter: 'Reset filter',
    dbUnavailableTitle: 'Database tidak tersedia.',
    dbUnavailableDesc: 'Gagal memuat data dari server. Periksa layanan database lalu coba lagi.',
    retry: 'Coba lagi',
  },
  mockBar: {
    title: 'Mode Simulasi',
    hint: 'Uji state DESIGN.md bagian 9 sebelum FastAPI aktif:',
    live: 'Live',
    empty: 'Kosong',
    sseDisconnected: 'SSE Terputus',
    invalid422: '422 Filter',
    dbDown: '503 DB Mati',
    unit404: '404 Unit',
    reset: 'Reset',
  },
  about: {
    heroAria: 'Pengenalan RULStream',
    eyebrow: 'Real-Time IoT Predictive Maintenance Engine - NASA C-MAPSS FD001',
    headline: 'Pantau degradasi mesin secara real-time sebelum unplanned downtime terjadi.',
    descriptionPrefix:
      'RULStream membaca data sensor yang di-replay dari NASA C-MAPSS FD001, memprediksi',
    descriptionMiddle: 'Remaining Useful Life',
    descriptionSuffix:
      '(RUL) tiap unit pada setiap cycle baru menggunakan ONNX Runtime, mencatat alert otomatis saat melewati ambang batas, lalu menampilkannya secara langsung di dashboard web.',
    openSummaryBtn: 'Buka Ringkasan Live',
    openGuideBtn: 'Panduan Singkat',
    heroStat1Value: '100 Unit',
    heroStat1Label: 'Mesin turbofan FD001',
    heroStat2Value: '14 Sensor',
    heroStat2Label: 'Fitur aktif terpilih',
    heroStat3Value: '0.15 ms',
    heroStat3Label: 'p95 inferensi ONNX',
    turbofanCaption: 'Skema sensor aktif pada mesin turbofan NASA C-MAPSS',
    turbofanBadge: '30-Cycle Window',
    turbofanSensorsTitle: 'Titik sensor yang dipantau model',
    turbofanBypassFlow: 'Aliran bypass (udara dingin)',
    turbofanCoreFlow: 'Aliran inti (makin panas)',
    turbofanWearUp: 'Naik saat aus',
    turbofanWearDown: 'Turun saat aus',
    turbofanRulLabel: 'Estimasi degradasi RUL (125 hingga 0 cycle)',
    archTitle: 'Alur Arsitektur End-to-End',
    archSubtitle: 'Klik salah satu komponen untuk melihat perannya di pipeline streaming',
    archHint: 'Data sensor mengalir paralel dari broker MQTT ke penyimpanan time-series dan inferensi ONNX',
    archLegendTelemetry: 'Aliran telemetri sensor',
    archLegendPrediction: 'Prediksi RUL dan alert',
    archLegendServe: 'Disajikan ke dashboard',
    stepPrefix: 'Tahap',
    steps: [
      {
        id: 'simulator',
        step: '01',
        shortTitle: 'Simulator',
        title: 'Simulator FD001',
        protocol: 'JSON / MQTT QoS 1',
        detail: 'Memutar ulang data sensor mesin uji secara paralel per unit dengan run_id unik di setiap sesi.',
      },
      {
        id: 'mqtt',
        step: '02',
        shortTitle: 'Mosquitto',
        title: 'Broker MQTT Mosquitto',
        protocol: 'Port 1883 / Topic Telemetry',
        detail: 'Menjadi tulang punggung streaming QoS 1 pada topik rulstream/telemetry/{unit_id} agar producer dan consumer terpisah.',
      },
      {
        id: 'ingestion',
        step: '03',
        shortTitle: 'Ingestion',
        title: 'Layanan Ingestion',
        protocol: 'Pydantic v2 / Batched Write',
        detail: 'Memvalidasi seluruh 21 sensor agar angka selalu finite, mencatat payload rusak ke ingest_rejected, dan menyimpan data valid secara batch.',
      },
      {
        id: 'inference',
        step: '04',
        shortTitle: 'ONNX Worker',
        title: 'Worker Inferensi ONNX',
        protocol: 'Window 30 Cycle / CPU',
        detail: 'Membangun 42 fitur rolling dari 14 sensor aktif, menjalankan model XGBoost ONNX, lalu mencatat alert non-flapping ke PostgreSQL.',
      },
      {
        id: 'storage',
        step: '05',
        shortTitle: 'Influx & PG',
        title: 'InfluxDB 2.7 dan PostgreSQL 16',
        protocol: 'Time-Series + Relational',
        detail: 'InfluxDB menyimpan jejak sensor dan prediksi RUL berkecepatan tinggi, sementara PostgreSQL menyimpan versi model dan insiden alert.',
      },
      {
        id: 'web',
        step: '06',
        shortTitle: 'API + Web',
        title: 'FastAPI, SSE, dan Dashboard Web',
        protocol: 'REST { data, error } + SSE',
        detail: 'Menyajikan endpoint read-only dan stream SSE tiap 1 detik melalui Nginx agar tampilan dan notifikasi alert bergerak real-time.',
      },
    ],
    riskTitle: 'Aturan Risk Level',
    riskCritical: 'RUL <= 20 cycle (Shutdown dan inspeksi segera)',
    riskWarning: '20 < RUL <= 50 cycle (Jadwalkan preventive maintenance)',
    riskNormal: 'RUL > 50 cycle (Operasi aman dan terpantau)',
    riskWarming: 'Reading < 30 cycle (Kalibrasi window awal)',
    glossaryTitle: 'Glosarium Domain',
    glossary: [
      { term: 'Unit', desc: 'Satu mesin turbofan, diidentifikasi dengan unit_id.' },
      { term: 'Cycle', desc: 'Satuan waktu operasi di dataset NASA C-MAPSS (bukan jam atau hari).' },
      { term: 'Window', desc: '30 reading berurutan terakhir dari satu unit untuk satu inferensi.' },
      { term: 'RUL', desc: 'Remaining Useful Life, yaitu perkiraan sisa cycle sebelum unit gagal.' },
      {
        term: 'Alert',
        desc: 'Satu insiden unik per (run_id, unit_id) saat masuk Warning atau Critical; level tidak pernah diturunkan agar tidak flapping.',
      },
    ],
    benchmarkTitle: 'Hasil Evaluasi Model dan SLA Terukur',
    benchmarkSubtitle: 'Diukur pada 100 unit test set FD001 (batas RUL 125) dan uji beban 10 unit paralel',
    modelWinnerBadge: 'Aktif di Produksi',
    modelChallengerBadge: 'Model Pembanding',
    metricRmseLabel: 'Test RMSE (target <= 20 cycle)',
    metricNasaLabel: 'Test NASA Score',
    metricNasaHint: 'Semakin kecil semakin baik (prediksi telat dihukum lebih berat)',
    slaTitle: 'Performa Streaming Terukur (10 Unit Paralel)',
    benchmarks: [
      { label: 'p95 Inferensi ONNX', value: '0.15 ms', note: 'Target di bawah 10 ms per window' },
      { label: 'p95 End-to-End', value: '38.5 ms', note: 'Target di bawah 3 detik hingga tersimpan' },
      { label: 'Keutuhan Data', value: '100%', note: '1.506/1.506 reading valid tanpa data hilang' },
      { label: 'Pembaruan UI', value: '< 2 dtk', note: 'Stream SSE otomatis tanpa reload halaman' },
    ],
    stackTitle: 'Tech Stack Utama',
    stack: [
      {
        layer: 'Machine Learning',
        items: 'Python 3.12, XGBoost (model aktif), PyTorch 1D-CNN (pembanding), ONNX Runtime CPU',
      },
      {
        layer: 'Streaming dan Storage',
        items: 'Eclipse Mosquitto 2.0 (paho-mqtt), InfluxDB 2.7, PostgreSQL 16 dengan SQLAlchemy 2 dan Alembic',
      },
      {
        layer: 'Backend API',
        items: 'FastAPI read-only, Pydantic v2, Server-Sent Events (SSE), format respons { data, error }',
      },
      {
        layer: 'Frontend dan Infra',
        items: 'Vite, React 19, TypeScript strict, TanStack Query, Recharts, Docker Compose dan Nginx',
      },
    ],
  },
  welcome: {
    dialogAria: 'Panduan singkat cara menggunakan RULStream',
    titlePrefix: 'Cara Menggunakan',
    titleBrand: 'RULStream',
    subtitle: 'Dashboard pemantauan sisa umur mesin turbofan secara real-time.',
    closeAria: 'Tutup panduan',
    stepCounter: (current, total) => `${current} dari ${total}`,
    backBtn: 'Kembali',
    nextBtn: 'Berikutnya',
    startBtn: 'Mulai Pantau',
    pages: [
      {
        items: [
          {
            title: '1. Pantau seluruh mesin di Ringkasan',
            desc: 'Lihat mesin yang paling mendesak, distribusi status armada (Critical, Warning, Normal), serta latensi sistem secara langsung.',
          },
          {
            title: '2. Buka Detail Unit untuk panduan maintenance',
            desc: 'Klik unit mana saja untuk membaca posisi siklus hidup, laju degradasi RUL, langkah inspeksi, dan grafik sensor lengkap dengan satuannya.',
          },
        ],
        calloutTitle: '100% Real-Time dan Read-Only',
        calloutBody:
          'Prediksi RUL dihitung di ONNX Runtime (< 1 ms) dan langsung mengalir ke browser lewat SSE tanpa perlu refresh halaman.',
      },
      {
        items: [
          {
            title: '3. Uji aliran sensor dengan Simulator FD001',
            desc: 'Jalankan simulator untuk mengirim data mesin uji ke broker MQTT. Dashboard otomatis mendeteksi sesi run baru yang masuk.',
          },
          {
            title: '4. Notifikasi alert dan lonceng di bar atas',
            desc: 'Saat mesin masuk Warning (<= 50) atau naik ke Critical (<= 20), popup dan suara peringatan muncul otomatis serta tercatat di ikon lonceng.',
          },
        ],
        calloutTitle: 'Tips Cepat Navigasi',
        calloutBody:
          'Kamu bisa mengganti bahasa (ID / EN), tema gelap atau terang, mematikan suara alert di lonceng, dan meninjau riwayat run sebelumnya kapan saja.',
      },
    ],
  },
};

const EN_DICT: TranslationDictionary = {
  skipToContent: 'Skip to main content',
  nav: {
    pagesLabel: 'Pages',
    summary: 'Overview',
    unitDetail: 'Unit Detail',
    about: 'About Project',
    noActiveUnits: 'No active units yet.',
    footerMeta: 'NASA C-MAPSS FD001 (Read-only)',
    sidebarAria: 'Sidebar navigasi',
    compactNavAria: 'Navigasi ringkas',
    mainNavAria: 'Main navigation',
    openMenu: 'Open navigation menu',
    closeMenu: 'Close navigation menu',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    selectUnitDetail: 'Select Unit Detail',
  },
  header: {
    titleAbout: 'About Project',
    titleSummary: 'Fleet Overview',
    titleUnitDetail: (id) => `Unit ${id} Detail`,
    toLightTheme: 'Switch to light theme',
    toDarkTheme: 'Switch to dark theme',
    lightThemeTitle: 'Light theme',
    darkThemeTitle: 'Dark theme',
    switchLanguageAria: 'Switch language to Bahasa Indonesia',
    switchLanguageTitle: 'Switch language (ID / EN)',
    notificationsOnAria: 'Alert notifications and sound enabled. Click to mute',
    notificationsOffAria: 'Alert notifications and sound muted. Click to enable',
    notificationsOnTitle: 'Alert notifications ON (with sound)',
    notificationsOffTitle: 'Alert notifications OFF',
    notificationBellAria: (unread) =>
      unread > 0 ? `Open notifications (${unread} unread)` : 'Open notifications',
    notificationBellTitle: 'Alert notifications',
  },
  runSelect: {
    ariaLabel: 'Select Run',
    placeholder: 'No runs yet',
    latest: (shortId) => `Latest (${shortId})`,
  },
  connection: {
    connected: 'Connected',
    disconnected: 'Disconnected',
    stale: (seconds) => `Last event ${seconds}s ago`,
  },
  hero: {
    sectionAria: 'Most Urgent Unit Summary',
    mostUrgent: (unitId) => `Unit ${unitId} most urgent`,
    fleetStatus: 'Current fleet status',
    cyclesLeft: 'cycles remaining',
    waitingFirst30: 'Waiting for first 30 cycles',
    waitingFirst30Desc: 'RUL predictions appear automatically once 30 readings are collected.',
    detailBtn: 'Detail',
    needsAction: 'Needs attention',
    nextCritical: 'Next critical',
    noOtherUnit: 'No other unit yet',
    totalActive: 'Total active',
    unitWord: 'units',
    warmingUpLower: 'warming up',
    normalLower: 'normal',
    distributionAria: (c, w, n, wu) =>
      `Status distribution: ${c} Critical, ${w} Warning, ${n} Normal, ${wu} Warming up`,
  },
  health: {
    title: 'System health',
    p95Inference: 'p95 inference',
    targetInference: 'Target < 10 ms',
    p95E2e: 'p95 end-to-end',
    targetE2e: 'Target < 3 s',
    rejected1h: 'Rejected (1h)',
    invalidPayloads: 'Invalid payloads',
    secShort: 's',
  },
  unitTable: {
    sectionAria: 'Unit List',
    title: 'Units',
    showingOf: (shown, total) => `${shown} of ${total}`,
    filterAria: 'Filter unit status',
    filterAll: 'All',
    colUnit: 'Unit',
    colStatus: 'Status',
    colRul: 'RUL',
    colMeter: 'Meter',
    colCycle: 'Cycle',
    warmingUpCycle: (cycle) => `Warming up (Cycle ${cycle})`,
    noUnitsInFilter: 'No units match this filter.',
  },
  alertList: {
    sectionAria: 'Alert List',
    title: 'Alerts',
    highestLevel: 'Highest level',
    empty: 'No alerts in this run yet.',
    rulAtOpen: (rul) => `RUL at open ${rul}`,
    newAlertAnnounce: (unitId, level) => `New alert: Unit ${unitId} entered ${level}`,
    escalatedAlertAnnounce: (unitId) => `Alert escalated: Unit ${unitId} reached CRITICAL`,
  },
  unitDetail: {
    backToSummary: 'Overview',
    latestRulPrediction: 'Latest RUL prediction',
    summaryRulAria: 'Unit RUL Summary',
    unitAlertAria: 'Unit Alert',
    rulAtOpenLabel: 'RUL at open',
    latestRulLabel: 'Latest RUL',
    invalidUnitParam: (raw) =>
      `Invalid unit_id parameter "${raw}". Please provide a positive integer.`,
  },
  maintenance: {
    sectionAria: 'Maintenance Guidance and Engine Lifecycle',
    title: 'Maintenance Guidance',
    subtitle: 'Derived automatically from live RUL trend & active alert',
    priorityCritical: 'Priority 1: Immediate',
    priorityWarning: 'Priority 2: Scheduled',
    priorityNormal: 'Healthy Operation',
    priorityWarming: 'Initial Calibration',
    headlineCritical: 'Schedule immediate shutdown & inspection',
    headlineWarning: 'Queue for next preventive maintenance window',
    headlineNormal: 'Stable condition, continue routine monitoring',
    headlineWarming: 'Collecting first 30 cycles for RUL estimation',
    lifecycleLabel: 'Engine Lifecycle Position (125 to 0 cycles)',
    zoneNormal: 'Normal (125–50)',
    zoneWarning: 'Plan PM (50–20)',
    zoneCritical: 'Inspect (20–0)',
    warmupProgress: (cycle) => `Calibration window: cycle ${cycle} of 30`,
    velocityLabel: 'Degradation rate (last 10 cycles)',
    velocityUnit: '/ cycle',
    velocityUnavailable: 'Waiting for trend',
    paceFast: 'Dropping fast',
    paceModerate: 'Moderate decline',
    paceSteady: 'Relatively steady',
    paceInsufficient: 'Early data',
    boundaryLabel: 'Margin to next threshold',
    boundaryToWarning: (cycles) => `${cycles} cycles to Warning (50)`,
    boundaryToCritical: (cycles) => `${cycles} cycles to Critical (20)`,
    boundaryToZero: (cycles) => `${cycles} cycles remaining before 0`,
    boundaryWarming: 'Available after cycle 30',
    alertSpanLabel: 'Time in alert zone',
    alertSpanValue: (cycles) => `${cycles} cycles`,
    alertSpanRange: (first, last, drop) => `Cycles ${first}–${last} (RUL ${drop} cycles)`,
    alertSpanNone: '0 cycles',
    alertSpanNoneNote: 'No alert incidents recorded in this run',
    actionsTitle: 'Recommended steps for maintenance crew',
    actionsCritical: [
      'Schedule a planned shutdown and overhaul before estimated RUL reaches 0 cycles.',
      'Prioritize physical inspection of HPC Static Pressure (s_11) and LPT Outlet Temperature (s_4).',
      'Stage replacement parts and verify sensor drift curves below before taking the engine offline.',
    ],
    actionsWarning: [
      'Add this unit to the upcoming Preventive Maintenance (PM) queue before RUL crosses Critical (20).',
      'Monitor temperature and fuel ratio trends (s_4, s_11, s_12) for accelerating wear.',
      'Confirm spare-part availability and technician slot ahead of the next maintenance window.',
    ],
    actionsNormal: [
      'Engine is operating safely within normal margins, no maintenance intervention needed now.',
      'Keep automated monitoring active; the dashboard will alert once RUL drops below Warning (50).',
      'Use the sensor plots below as this unit’s healthy operating baseline.',
    ],
    actionsWarming: [
      'Wait for the first 30 cycles so the ONNX model can assemble a complete rolling feature window.',
      'Verify incoming sensor telemetry below arrives continuously without large cycle gaps.',
      'Maintenance recommendations will appear automatically as soon as the first RUL estimate is ready.',
    ],
  },
  notifications: {
    regionAria: 'Real-time alert notifications',
    popoverTitle: 'Notifications',
    popoverAria: 'Alert notification center',
    popoverEmpty: 'No alert notifications in this run yet.',
    soundOn: 'Sound On',
    soundOff: 'Muted',
    soundToggleAria: (enabled) =>
      enabled ? 'Mute alert sounds & popups' : 'Enable alert sounds & popups',
    markAllRead: 'Mark all read',
    viewAllSummary: 'View overview',
    newWarningTitle: (unitId) => `WARNING - Unit ${unitId}`,
    newCriticalTitle: (unitId) => `CRITICAL - Unit ${unitId}`,
    escalatedCriticalTitle: (unitId) => `CRITICAL ESCALATION - Unit ${unitId}`,
    summaryLine: (rul, cycle) => `${rul} cycles left at Cycle ${cycle}`,
    actionHintCritical: 'Schedule immediate shutdown & inspection.',
    actionHintWarning: 'Queue for preventive maintenance.',
    inspectUnitBtn: (unitId) => `Open Unit ${unitId}`,
    dismissAria: 'Dismiss notification',
  },
  rulChart: {
    title: 'RUL Trend',
    latestSummary: (rul, cycle) => `Latest ${rul} cycles at cycle ${cycle}`,
    noPrediction: 'No prediction yet',
    srSummary: (rul, cycle) => `RUL trend chart. Latest value ${rul} cycles at cycle ${cycle}.`,
    srEmpty: (cycle) => `RUL trend chart unavailable. Unit is currently at cycle ${cycle}.`,
    warmingUpHint: (cycle) =>
      `Warming up (Cycle ${cycle}). RUL predictions start once 30 cycles are collected.`,
    emptyData: 'No RUL prediction data available for this unit.',
    modelLimit: 'model cap',
  },
  sensorChart: {
    title: 'Sensors',
    maxSelectHint: (selected, max) => `select up to ${max} (${selected}/${max})`,
    selectAria: 'Select sensors',
    pickAtLeastOne: 'Select at least one sensor above.',
    noReadings: 'No readings yet.',
    srSummary: (label, value, cycle) =>
      `Sensor ${label} chart. Latest value ${value} at cycle ${cycle}.`,
    srEmpty: (label) => `Sensor ${label} chart has no data yet.`,
  },
  states: {
    loadingSummary: 'Loading overview',
    loadingDetail: 'Loading unit detail',
    emptyTitle: 'No data yet. Start the simulator to begin.',
    emptyDesc:
      'The dashboard will display unit statuses, RUL predictions, and alerts automatically as telemetry arrives.',
    unitNotFoundTitle: 'Unit not found',
    unitNotFoundDesc: 'The requested unit does not exist in this run.',
    invalidParamTitle: 'Invalid parameter',
    resetFilter: 'Reset filter',
    dbUnavailableTitle: 'Database unavailable.',
    dbUnavailableDesc: 'Failed to load data from server. Check database services and try again.',
    retry: 'Try again',
  },
  mockBar: {
    title: 'Simulation Mode',
    hint: 'Test DESIGN.md section 9 states before FastAPI is live:',
    live: 'Live',
    empty: 'Empty',
    sseDisconnected: 'SSE Dropped',
    invalid422: '422 Filter',
    dbDown: '503 DB Down',
    unit404: '404 Unit',
    reset: 'Reset',
  },
  about: {
    heroAria: 'About RULStream',
    eyebrow: 'Real-Time IoT Predictive Maintenance Engine - NASA C-MAPSS FD001',
    headline: 'Monitor engine degradation in real time before unplanned downtime occurs.',
    descriptionPrefix:
      'RULStream ingests replayed sensor streams from NASA C-MAPSS FD001, predicts',
    descriptionMiddle: 'Remaining Useful Life',
    descriptionSuffix:
      '(RUL) for each unit on every new cycle using ONNX Runtime, records non-flapping alerts when thresholds are crossed, and streams live updates to this web dashboard.',
    openSummaryBtn: 'Open Live Overview',
    openGuideBtn: 'Quick Guide',
    heroStat1Value: '100 Units',
    heroStat1Label: 'FD001 turbofan fleet',
    heroStat2Value: '14 Sensors',
    heroStat2Label: 'Selected informative signals',
    heroStat3Value: '0.15 ms',
    heroStat3Label: 'ONNX p95 inference',
    turbofanCaption: 'Active sensor probes mapped across the NASA C-MAPSS turbofan engine',
    turbofanBadge: '30-Cycle Window',
    turbofanSensorsTitle: 'Sensor probes tracked by the model',
    turbofanBypassFlow: 'Bypass flow (cool air)',
    turbofanCoreFlow: 'Core flow (heating up)',
    turbofanWearUp: 'Rises with wear',
    turbofanWearDown: 'Drops with wear',
    turbofanRulLabel: 'Estimated RUL degradation curve (125 to 0 cycles)',
    archTitle: 'End-to-End Architecture Flow',
    archSubtitle: 'Select any stage to inspect its role in the real-time pipeline',
    archHint: 'Sensor telemetry fans out from MQTT to time-series ingestion and ONNX inference in parallel',
    archLegendTelemetry: 'Sensor telemetry stream',
    archLegendPrediction: 'RUL predictions and alerts',
    archLegendServe: 'Served to the dashboard',
    stepPrefix: 'Stage',
    steps: [
      {
        id: 'simulator',
        step: '01',
        shortTitle: 'Simulator',
        title: 'FD001 Simulator',
        protocol: 'JSON / MQTT QoS 1',
        detail: 'Replays test engine telemetry concurrently per unit with a unique run_id for every session.',
      },
      {
        id: 'mqtt',
        step: '02',
        shortTitle: 'Mosquitto',
        title: 'Mosquitto MQTT Broker',
        protocol: 'Port 1883 / Telemetry Topic',
        detail: 'Decouples producers and consumers over QoS 1 on topic rulstream/telemetry/{unit_id}.',
      },
      {
        id: 'ingestion',
        step: '03',
        shortTitle: 'Ingestion',
        title: 'Ingestion Service',
        protocol: 'Pydantic v2 / Batched Write',
        detail: 'Validates all 21 sensors for finite values, records malformed payloads to ingest_rejected, and batch-writes valid points.',
      },
      {
        id: 'inference',
        step: '04',
        shortTitle: 'ONNX Worker',
        title: 'ONNX Inference Worker',
        protocol: '30-Cycle Window / CPU',
        detail: 'Computes 42 rolling features across 14 sensors, runs the XGBoost ONNX model, and upserts non-flapping alerts into PostgreSQL.',
      },
      {
        id: 'storage',
        step: '05',
        shortTitle: 'Influx & PG',
        title: 'InfluxDB 2.7 and PostgreSQL 16',
        protocol: 'Time-Series + Relational',
        detail: 'InfluxDB stores high-frequency sensor readings and RUL predictions, while PostgreSQL tracks model versions and alert incidents.',
      },
      {
        id: 'web',
        step: '06',
        shortTitle: 'API + Web',
        title: 'FastAPI, SSE, and Web Dashboard',
        protocol: 'REST { data, error } + SSE',
        detail: 'Serves read-only endpoints and 1-second SSE streams behind Nginx for live charts and alert notifications.',
      },
    ],
    riskTitle: 'Risk Level Policy',
    riskCritical: 'RUL <= 20 cycles (Schedule immediate shutdown & inspection)',
    riskWarning: '20 < RUL <= 50 cycles (Queue for preventive maintenance)',
    riskNormal: 'RUL > 50 cycles (Healthy operation)',
    riskWarming: 'Readings < 30 cycles (Initial window calibration)',
    glossaryTitle: 'Domain Glossary',
    glossary: [
      { term: 'Unit', desc: 'A single turbofan engine, identified by unit_id.' },
      { term: 'Cycle', desc: 'Operational time unit in NASA C-MAPSS (not hours or days).' },
      { term: 'Window', desc: 'The latest 30 consecutive readings from one unit for inference.' },
      { term: 'RUL', desc: 'Remaining Useful Life, the estimated cycles left before failure.' },
      {
        term: 'Alert',
        desc: 'One unique incident per (run_id, unit_id) upon entering Warning or Critical; level never downgrades to prevent flapping.',
      },
    ],
    benchmarkTitle: 'Measured Model Evaluation and SLA Benchmarks',
    benchmarkSubtitle: 'Evaluated on 100 FD001 test units (RUL cap 125) and a 10-unit parallel stress test',
    modelWinnerBadge: 'Active in Production',
    modelChallengerBadge: 'Challenger Model',
    metricRmseLabel: 'Test RMSE (target <= 20 cycles)',
    metricNasaLabel: 'Test NASA Score',
    metricNasaHint: 'Lower is better (late predictions are penalized more heavily)',
    slaTitle: 'Measured Streaming Performance (10 Parallel Units)',
    benchmarks: [
      { label: 'p95 ONNX Inference', value: '0.15 ms', note: 'Target under 10 ms per window' },
      { label: 'p95 End-to-End', value: '38.5 ms', note: 'Target under 3 s to persistence' },
      { label: 'Data Integrity', value: '100%', note: '1,506/1,506 valid readings delivered' },
      { label: 'UI Refresh', value: '< 2 s', note: 'Live SSE updates without page reload' },
    ],
    stackTitle: 'Core Tech Stack',
    stack: [
      {
        layer: 'Machine Learning',
        items: 'Python 3.12, XGBoost (production model), PyTorch 1D-CNN (challenger), ONNX Runtime CPU',
      },
      {
        layer: 'Streaming and Storage',
        items: 'Eclipse Mosquitto 2.0 (paho-mqtt), InfluxDB 2.7, PostgreSQL 16 with SQLAlchemy 2 and Alembic',
      },
      {
        layer: 'Backend API',
        items: 'Read-only FastAPI, Pydantic v2, Server-Sent Events (SSE), { data, error } response envelope',
      },
      {
        layer: 'Frontend and Infra',
        items: 'Vite, React 19, TypeScript strict, TanStack Query, Recharts, Docker Compose and Nginx',
      },
    ],
  },
  welcome: {
    dialogAria: 'Quick guide on how to use RULStream',
    titlePrefix: 'How to Use',
    titleBrand: 'RULStream',
    subtitle: 'A real-time predictive maintenance console for turbofan engines.',
    closeAria: 'Close guide',
    stepCounter: (current, total) => `${current} of ${total}`,
    backBtn: 'Back',
    nextBtn: 'Next',
    startBtn: 'Start Monitoring',
    pages: [
      {
        items: [
          {
            title: '1. Monitor your fleet in Overview',
            desc: 'Track the most urgent engine, fleet status distribution (Critical, Warning, Normal), and live inference latency at a glance.',
          },
          {
            title: '2. Open any Unit Detail for maintenance guidance',
            desc: 'Inspect engine lifecycle position, RUL degradation rate, concrete maintenance steps, and sensor plots with units and explanations.',
          },
        ],
        calloutTitle: '100% Real-Time and Read-Only',
        calloutBody:
          'ONNX Runtime computes RUL predictions in under 1 ms per window and streams them to your browser over SSE without reloading.',
      },
      {
        items: [
          {
            title: '3. Trigger live telemetry with the FD001 Simulator',
            desc: 'Run the simulator to stream sensor readings through MQTT. The dashboard detects new runs automatically and draws degradation live.',
          },
          {
            title: '4. Live alert popups and header bell center',
            desc: 'When an engine crosses Warning (<= 50) or escalates to Critical (<= 20), a popup and chime appear and stay archived under the bell icon.',
          },
        ],
        calloutTitle: 'Quick Navigation Tips',
        calloutBody:
          'Switch language (ID / EN), toggle dark or light theme, mute alert sounds inside the bell popover, or review past runs anytime from the top bar.',
      },
    ],
  },
};

const DICTIONARIES: Record<Locale, TranslationDictionary> = {
  id: ID_DICT,
  en: EN_DICT,
};

interface I18nContextValue {
  locale: Locale;
  t: TranslationDictionary;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, locale);
    } catch {
      // Ignore storage access errors
    }
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      t: DICTIONARIES[locale],
      setLocale,
      toggleLocale: () => setLocale((prev) => (prev === 'id' ? 'en' : 'id')),
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
