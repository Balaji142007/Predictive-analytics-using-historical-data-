import { DataPoint, HistoricalDataset } from '../types/analytics';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildMonthlySeries(
  startYear: number,
  startMonth: number,
  values: number[],
  notes: Record<number, string> = {}
): DataPoint[] {
  return values.map((value, idx) => {
    const totalMonths = startYear * 12 + (startMonth - 1) + idx;
    const year = Math.floor(totalMonths / 12);
    const month = totalMonths % 12;
    const mm = String(month + 1).padStart(2, '0');
    return {
      id: `pt-${year}-${mm}`,
      date: `${year}-${mm}`,
      label: `${MONTHS[month]} ${String(year).slice(2)}`,
      value,
      note: notes[idx],
    };
  });
}

function buildWeeklySeries(
  startYear: number,
  values: number[],
  notes: Record<number, string> = {}
): DataPoint[] {
  return values.map((value, idx) => {
    const weekNum = (idx % 52) + 1;
    const year = startYear + Math.floor(idx / 52);
    const ww = String(weekNum).padStart(2, '0');
    return {
      id: `pt-${year}-W${ww}`,
      date: `${year}-W${ww}`,
      label: `W${ww} '${String(year).slice(2)}`,
      value,
      note: notes[idx],
    };
  });
}

export const SAMPLE_DATASETS: HistoricalDataset[] = [
  {
    id: 'retail-revenue',
    name: 'Northwind Retail Revenue',
    category: 'Commercial Revenue',
    description: '48 months of omni-channel retail revenue exhibiting steady organic growth, Q4 holiday seasonality, and historical promotional spikes.',
    unit: 'USD (thousands)',
    unitPrefix: '$',
    unitSuffix: 'k',
    frequency: 'monthly',
    seasonLength: 12,
    points: buildMonthlySeries(
      2022,
      11,
      [
        // Nov 22 - Oct 23
        412, 518, 308, 322, 358, 374, 396, 410, 405, 424, 398, 436,
        // Nov 23 - Oct 24
        486, 594, 348, 362, 404, 421, 442, 468, 459, 478, 445, 488,
        // Nov 24 - Oct 25 (contains anomaly in May 25 supply outage and Dec 24 record promo)
        548, 698, 392, 412, 456, 476, 425, 524, 515, 538, 504, 552,
        // Nov 25 - Oct 26
        618, 756, 442, 464, 512, 536, 564, 592, 581, 608, 568, 622,
      ],
      {
        13: 'Q4 holiday campaign peak',
        25: 'Record holiday bundle launch',
        30: 'Regional fulfillment outage',
        37: 'Expanded loyalty tier rollout',
      }
    ),
  },
  {
    id: 'grid-energy-load',
    name: 'Regional Grid Load',
    category: 'Energy & Utilities',
    description: '48 months of regional megawatt-hour electricity consumption featuring bimodal summer cooling and winter heating cycles.',
    unit: 'GWh',
    unitSuffix: ' GWh',
    frequency: 'monthly',
    seasonLength: 12,
    points: buildMonthlySeries(
      2022,
      11,
      [
        // Nov 22 - Oct 23
        842, 965, 1020, 948, 860, 792, 815, 920, 1068, 1094, 938, 824,
        // Nov 23 - Oct 24
        868, 992, 1048, 974, 886, 812, 840, 954, 1112, 1138, 966, 848,
        // Nov 24 - Oct 25 (August heatwave spike)
        894, 1024, 1078, 998, 912, 836, 868, 988, 1148, 1265, 996, 874,
        // Nov 25 - Oct 26
        924, 1056, 1114, 1032, 942, 862, 895, 1022, 1190, 1218, 1034, 906,
      ],
      {
        33: '14-day summer heatwave peak load',
        45: 'New commercial data center online',
      }
    ),
  },
  {
    id: 'saas-arr',
    name: 'Enterprise Cloud ARR',
    category: 'SaaS Metrics',
    description: '36 months of net Annual Recurring Revenue across mid-market and enterprise tiers with strong Q4 procurement acceleration.',
    unit: 'USD (millions)',
    unitPrefix: '$',
    unitSuffix: 'M',
    frequency: 'monthly',
    seasonLength: 12,
    points: buildMonthlySeries(
      2023,
      11,
      [
        // Nov 23 - Oct 24
        14.2, 15.8, 16.1, 16.5, 17.4, 17.9, 18.6, 19.8, 20.2, 20.9, 22.1, 22.8,
        // Nov 24 - Oct 25
        23.9, 26.4, 26.9, 27.6, 29.1, 29.8, 30.9, 32.8, 33.4, 34.5, 36.2, 37.1,
        // Nov 25 - Oct 26 (March 26 large enterprise churn dip)
        38.8, 42.5, 43.2, 44.1, 43.0, 46.8, 48.2, 50.9, 51.8, 53.4, 55.9, 57.4,
      ],
      {
        13: 'Annual enterprise renewal surge',
        28: 'Legacy account consolidation churn',
        34: 'Multi-year platform tier expansion',
      }
    ),
  },
  {
    id: 'warehouse-units',
    name: 'Fulfillment Order Volume',
    category: 'Supply Chain',
    description: '52 weeks of fulfillment center shipment volume showing quarterly restock cadences and recurring promotional bursts.',
    unit: 'Orders (thousands)',
    unitSuffix: 'k',
    frequency: 'weekly',
    seasonLength: 13,
    points: buildWeeklySeries(
      2025,
      [
        // Q1 (13 wks)
        28.4, 29.1, 30.5, 31.2, 30.8, 32.0, 33.4, 32.9, 31.6, 33.1, 34.2, 35.8, 37.5,
        // Q2 (13 wks)
        30.2, 31.0, 32.4, 33.1, 32.6, 34.2, 35.8, 35.1, 33.9, 35.4, 36.8, 38.4, 40.6,
        // Q3 (13 wks - week 33 carrier strike dip)
        32.5, 33.2, 34.8, 35.6, 35.0, 36.8, 29.4, 37.9, 36.5, 38.2, 39.6, 41.4, 43.8,
        // Q4 (13 wks - week 48 Black Friday spike)
        35.1, 36.0, 37.6, 38.5, 38.2, 40.1, 42.4, 41.8, 52.6, 43.2, 44.8, 46.9, 49.4,
      ],
      {
        32: 'Regional carrier disruption',
        47: 'Peak seasonal flash sale volume',
      }
    ),
  },
];
