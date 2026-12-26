import type { Locale } from './i18n';

export interface SensorMeta {
  id: string;
  code: string;
  unit: string;
  wearDirection: 'up' | 'down';
  shortName: Readonly<Record<Locale, string>>;
  name: Readonly<Record<Locale, string>>;
  hint: Readonly<Record<Locale, string>>;
}

export const SENSOR_CATALOG: Readonly<Record<string, SensorMeta>> = {
  s_2: {
    id: 's_2',
    code: 'T24',
    unit: '°R',
    wearDirection: 'up',
    shortName: { id: 'Suhu LPC', en: 'LPC Temp' },
    name: { id: 'Suhu Outlet Kompresor LPC', en: 'LPC Outlet Temperature' },
    hint: {
      id: 'Kenaikan suhu menandakan kompresor tekanan rendah mulai aus.',
      en: 'Rising temperature indicates low-pressure compressor wear.',
    },
  },
  s_3: {
    id: 's_3',
    code: 'T30',
    unit: '°R',
    wearDirection: 'up',
    shortName: { id: 'Suhu HPC', en: 'HPC Temp' },
    name: { id: 'Suhu Outlet Kompresor HPC', en: 'HPC Outlet Temperature' },
    hint: {
      id: 'Suhu tinggi menunjukkan kerja ekstra pada kompresor tekanan tinggi.',
      en: 'Higher temperature signals extra load on the high-pressure compressor.',
    },
  },
  s_4: {
    id: 's_4',
    code: 'T50',
    unit: '°R',
    wearDirection: 'up',
    shortName: { id: 'Suhu Turbin LPT', en: 'LPT Temp' },
    name: { id: 'Suhu Outlet Turbin (LPT)', en: 'LPT Outlet Temperature' },
    hint: {
      id: 'Kenaikan suhu bertahap menandakan efisiensi turbin menurun.',
      en: 'Gradual temperature rise indicates declining turbine efficiency.',
    },
  },
  s_7: {
    id: 's_7',
    code: 'P30',
    unit: 'psia',
    wearDirection: 'down',
    shortName: { id: 'Tekanan HPC', en: 'HPC Pressure' },
    name: { id: 'Tekanan Total Outlet HPC', en: 'HPC Total Outlet Pressure' },
    hint: {
      id: 'Penurunan tekanan menunjukkan kebocoran atau penurunan kompresi.',
      en: 'Dropping pressure indicates compression loss or wear.',
    },
  },
  s_8: {
    id: 's_8',
    code: 'Nf',
    unit: 'rpm',
    wearDirection: 'up',
    shortName: { id: 'Putaran Kipas', en: 'Fan Speed' },
    name: { id: 'Kecepatan Putaran Kipas', en: 'Physical Fan Speed' },
    hint: {
      id: 'Kenaikan putaran membantu mengompensasi penurunan daya dorong.',
      en: 'Higher fan speed compensates for declining thrust efficiency.',
    },
  },
  s_9: {
    id: 's_9',
    code: 'Nc',
    unit: 'rpm',
    wearDirection: 'up',
    shortName: { id: 'Putaran Inti', en: 'Core Speed' },
    name: { id: 'Kecepatan Inti Mesin', en: 'Physical Core Speed' },
    hint: {
      id: 'Perubahan putaran inti menandakan pergeseran beban poros utama.',
      en: 'Core speed shift signals changing load on the main shaft.',
    },
  },
  s_11: {
    id: 's_11',
    code: 'Ps30',
    unit: 'psia',
    wearDirection: 'up',
    shortName: { id: 'Tekanan Statis HPC', en: 'HPC Static Press.' },
    name: { id: 'Tekanan Statis Outlet HPC', en: 'HPC Outlet Static Pressure' },
    hint: {
      id: 'Tekanan statis naik seiring keausan bilah kompresor.',
      en: 'Static pressure rises as compressor blades degrade.',
    },
  },
  s_12: {
    id: 's_12',
    code: 'phi',
    unit: 'pps/psi',
    wearDirection: 'down',
    shortName: { id: 'Rasio Bahan Bakar', en: 'Fuel Flow Ratio' },
    name: { id: 'Rasio Aliran Bahan Bakar', en: 'Fuel Flow to Ps30 Ratio' },
    hint: {
      id: 'Rasio turun saat performa kompresor mulai melemah.',
      en: 'Ratio drops as high-pressure compressor efficiency declines.',
    },
  },
  s_13: {
    id: 's_13',
    code: 'NRf',
    unit: 'rpm',
    wearDirection: 'up',
    shortName: { id: 'Kipas Terkoreksi', en: 'Corr. Fan Speed' },
    name: { id: 'Kecepatan Kipas Terkoreksi', en: 'Corrected Fan Speed' },
    hint: {
      id: 'Kenaikan nilai terkoreksi mengindikasikan kompensasi keausan kipas.',
      en: 'Rising corrected speed indicates fan degradation compensation.',
    },
  },
  s_14: {
    id: 's_14',
    code: 'NRc',
    unit: 'rpm',
    wearDirection: 'up',
    shortName: { id: 'Inti Terkoreksi', en: 'Corr. Core Speed' },
    name: { id: 'Kecepatan Inti Terkoreksi', en: 'Corrected Core Speed' },
    hint: {
      id: 'Pergeseran putaran inti terkoreksi mencerminkan keausan rotor.',
      en: 'Drift in corrected core speed reflects internal rotor wear.',
    },
  },
  s_15: {
    id: 's_15',
    code: 'BPR',
    unit: 'ratio',
    wearDirection: 'up',
    shortName: { id: 'Rasio Bypass', en: 'Bypass Ratio' },
    name: { id: 'Rasio Bypass Udara', en: 'Bypass Ratio' },
    hint: {
      id: 'Rasio bypass naik ketika aliran udara inti mesin berkurang.',
      en: 'Bypass ratio increases as core airflow efficiency drops.',
    },
  },
  s_17: {
    id: 's_17',
    code: 'htBleed',
    unit: 'idx',
    wearDirection: 'up',
    shortName: { id: 'Entalpi Bleed', en: 'Bleed Enthalpy' },
    name: { id: 'Entalpi Udara Bleed', en: 'Bleed Enthalpy' },
    hint: {
      id: 'Kenaikan entalpi menandakan suhu udara ekstraksi makin tinggi.',
      en: 'Rising enthalpy reflects hotter extraction air under wear.',
    },
  },
  s_20: {
    id: 's_20',
    code: 'W31',
    unit: 'lbm/s',
    wearDirection: 'down',
    shortName: { id: 'Pendingin HPT', en: 'HPT Coolant' },
    name: { id: 'Aliran Pendingin Turbin HPT', en: 'HPT Coolant Bleed' },
    hint: {
      id: 'Penurunan aliran pendingin meningkatkan risiko panas pada HPT.',
      en: 'Lower coolant bleed raises thermal stress on the high-pressure turbine.',
    },
  },
  s_21: {
    id: 's_21',
    code: 'W32',
    unit: 'lbm/s',
    wearDirection: 'down',
    shortName: { id: 'Pendingin LPT', en: 'LPT Coolant' },
    name: { id: 'Aliran Pendingin Turbin LPT', en: 'LPT Coolant Bleed' },
    hint: {
      id: 'Penurunan aliran pendingin menandakan kapasitas pendinginan melemah.',
      en: 'Declining coolant bleed signals reduced cooling margin in the LPT.',
    },
  },
};

export const INFORMATIVE_SENSORS: readonly SensorMeta[] = Object.values(SENSOR_CATALOG);

// Per DESIGN.md section 5: Default sensors s_4, s_11, s_12 (max 4 selectable)
export const DEFAULT_SENSORS: readonly string[] = ['s_4', 's_11', 's_12'];
export const MAX_SELECTED_SENSORS = 4;

export function getSensorMeta(sensorId: string): SensorMeta | undefined {
  return SENSOR_CATALOG[sensorId];
}

export function formatSensorLabel(sensorId: string, locale: Locale = 'id'): string {
  const meta = SENSOR_CATALOG[sensorId];
  return meta ? `${meta.name[locale]} (${sensorId})` : sensorId;
}
