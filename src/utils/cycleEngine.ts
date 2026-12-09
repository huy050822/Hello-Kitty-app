export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';

export interface CycleDailyLog {
  log_date: string; // YYYY-MM-DD
  is_period: boolean;
  flow_level: FlowLevel;
  moods: string[];
  symptoms: string[];
  discharge: string;
  note: string;
}

export interface DetectedCycle {
  start_date: string;
  end_date: string;
  length_days: number;
}

export interface DateRange {
  start: string;
  end: string;
}

export interface NextCyclePrediction {
  avgCycleLength: number;
  avgPeriodLength: number;
  isCurrentCycleOngoing: boolean;
  currentPredictedStart: string | null;
  currentPredictedEnd: string | null;
  nextPeriodStart: string | null;
  nextPeriodEnd: string | null;
  ovulationDate: string | null;
  fertileStart: string | null;
  fertileEnd: string | null;
  daysUntilNext: number | null;
  predictedPeriodRanges: DateRange[];
  ovulationDates: string[];
  fertileRanges: DateRange[];
}

export interface DayCellStatus {
  dateStr: string;
  isToday: boolean;
  isActualPeriod: boolean;
  isPredictedPeriod: boolean;
  isOvulation: boolean;
  isFertile: boolean;
  hasSymptomLog: boolean;
}

/**
 * Tham số dựa trên các nghiên cứu đã công bố:
 * 1. Bull et al. (2019, npj Digital Medicine - 612,613 chu kỳ):
 *    Chu kỳ trung bình thực tế = 29.3 ngày.
 * 2. Li et al. (2022, JAMIA - >2 triệu chu kỳ):
 *    Mô hình hậu nghiệm Bayes Poisson-Gamma kết hợp tiên nghiệm quần thể,
 *    tự nhận diện tháng bỏ quên (skip-tracking) và giảm trọng số nhiễu (ốm/stress).
 * 3. McIntosh et al. (1980, Fertility and Sterility) + hiệu chỉnh đỉnh LH -> rụng trứng (~1 ngày):
 *    Pha hoàng thể = round(0.233 * cycleLength + 7.561 - 1.0), giới hạn sinh lý [10, 16].
 */
const POPULATION_MEAN_CYCLE = 29.3;
const PRIOR_CYCLE_STRENGTH = 1.2; // Trọng số tiên nghiệm quần thể (giảm dần nhanh khi có nhiều kỳ thực tế)
const DEFAULT_PERIOD_LENGTH = 5;
const RECENCY_DECAY = 0.85; // Chu kỳ càng gần trọng số càng cao
const MAX_ADJACENT_CYCLE_GAP = 45;

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayStr(): string {
  return formatLocalDate(new Date());
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

export function diffDays(fromStr: string, toStr: string): number {
  return Math.round(
    (parseLocalDate(toStr).getTime() - parseLocalDate(fromStr).getTime()) / 86400000
  );
}

export function formatShortDate(dateStr: string | null): string {
  if (!dateStr) return '--/--';
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

function getMedian(values: number[]): number {
  if (values.length === 0) return POPULATION_MEAN_CYCLE;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Ước lượng độ dài pha hoàng thể theo công thức hồi quy McIntosh et al. (1980)
 * đã hiệu chỉnh 1 ngày trễ từ đỉnh LH đến thời điểm rụng trứng thực tế.
 */
export function estimateLutealDays(cycleLength: number): number {
  const lhToNextPeriod = 0.233 * cycleLength + 7.561;
  const ovulationToNextPeriod = Math.round(lhToNextPeriod - 1.0);
  return Math.max(10, Math.min(16, ovulationToNextPeriod));
}

/**
 * Ước lượng độ dài chu kỳ cá nhân theo mô hình Bayes Poisson-Gamma (Li et al., 2022)
 * - Tự phát hiện khoảng trống do quên ghi (skip-tracking: 2 hoặc 3 chu kỳ gộp lại)
 * - Tự giảm trọng số các chu kỳ ngoại lệ (trễ bất thường do ốm, stress, thuốc)
 * - Ưu tiên dữ liệu gần nhất theo suy giảm mũ (exponential recency decay)
 */
function estimateBayesianCycleLength(cycles: DetectedCycle[]): {
  expectedLength: number;
  posteriorStd: number;
} {
  if (cycles.length < 2) {
    return {
      expectedLength: Math.round(POPULATION_MEAN_CYCLE),
      posteriorStd: 2.6,
    };
  }

  const rawGaps: number[] = [];
  for (let i = 1; i < cycles.length; i++) {
    rawGaps.push(diffDays(cycles[i - 1].start_date, cycles[i].start_date));
  }

  // Bước 1: Tìm mức nền ban đầu (median các chu kỳ bình thường 18..45 ngày)
  const normalGaps = rawGaps.filter((g) => g >= 18 && g <= 45);
  const baseline = normalGaps.length > 0 ? getMedian(normalGaps) : POPULATION_MEAN_CYCLE;

  // Bước 2: Phân tách chu kỳ đơn vs. chu kỳ bị quên ghi (skip imputation)
  const observations: { length: number; baseWeight: number; ageFromLatest: number }[] = [];
  const total = rawGaps.length;

  for (let i = 0; i < total; i++) {
    const gap = rawGaps[i];
    const age = total - 1 - i; // 0 là chu kỳ gần nhất

    if (gap >= 18 && gap <= 45) {
      observations.push({ length: gap, baseWeight: 1.0, ageFromLatest: age });
    } else if (gap > 45 && gap <= 120) {
      // Kiểm tra xem có phải người dùng quên nhập 1-2 tháng (bội số của baseline)
      const k = Math.round(gap / baseline);
      const imputed = gap / k;
      if (k >= 2 && k <= 3 && imputed >= 21 && imputed <= 38) {
        observations.push({ length: imputed, baseWeight: 0.35, ageFromLatest: age });
      }
    }
  }

  if (observations.length === 0) {
    return {
      expectedLength: Math.round(POPULATION_MEAN_CYCLE),
      posteriorStd: 2.6,
    };
  }

  // Bước 3: Tính MAD (Median Absolute Deviation) để tự động hạ trọng số tháng bị trễ do ốm/stress
  const obsLengths = observations.map((o) => o.length);
  const med = getMedian(obsLengths);
  const absDevs = obsLengths.map((l) => Math.abs(l - med));
  const madScale = Math.max(2.2, getMedian(absDevs) * 1.4826);

  // Bước 4: Cập nhật hậu nghiệm Gamma-Poisson: alpha_post = alpha_0 + sum(w_i * x_i), beta_post = beta_0 + sum(w_i)
  let alpha = PRIOR_CYCLE_STRENGTH * POPULATION_MEAN_CYCLE;
  let beta = PRIOR_CYCLE_STRENGTH;

  for (const obs of observations) {
    const recencyW = Math.pow(RECENCY_DECAY, obs.ageFromLatest);
    const deviation = Math.abs(obs.length - med);
    const outlierW =
      deviation <= 1.5 * madScale
        ? 1.0
        : Math.pow((1.5 * madScale) / deviation, 2);

    const finalWeight = obs.baseWeight * recencyW * outlierW;
    alpha += finalWeight * obs.length;
    beta += finalWeight;
  }

  const posteriorMean = alpha / beta;
  const posteriorStd = Math.max(1.5, Math.min(4.5, madScale));

  return {
    expectedLength: Math.round(posteriorMean),
    posteriorStd,
  };
}

/**
 * Gom các ngày hành kinh cách nhau <= 2 ngày thành cùng 1 chu kỳ
 */
export function groupPeriodDaysIntoCycles(logs: CycleDailyLog[]): DetectedCycle[] {
  const periodDates = logs
    .filter((l) => l.is_period || l.flow_level !== 'none')
    .map((l) => l.log_date)
    .sort();

  if (periodDates.length === 0) return [];

  const groups: DetectedCycle[] = [];
  let start = periodDates[0];
  let end = periodDates[0];

  for (let i = 1; i < periodDates.length; i++) {
    const curr = periodDates[i];
    if (diffDays(end, curr) <= 2) {
      end = curr;
    } else {
      groups.push({
        start_date: start,
        end_date: end,
        length_days: diffDays(start, end) + 1,
      });
      start = curr;
      end = curr;
    }
  }

  groups.push({
    start_date: start,
    end_date: end,
    length_days: diffDays(start, end) + 1,
  });

  return groups;
}

/**
 * Dự đoán ràng buộc giữa các tháng theo mô hình Bayes (Li et al. 2022) + McIntosh (1980) + Bull (2019)
 */
export function predictNextSingleCycle(logs: CycleDailyLog[]): NextCyclePrediction {
  const cycles = groupPeriodDaysIntoCycles(logs);
  const todayStr = getTodayStr();

  if (cycles.length === 0) {
    return {
      avgCycleLength: Math.round(POPULATION_MEAN_CYCLE),
      avgPeriodLength: DEFAULT_PERIOD_LENGTH,
      isCurrentCycleOngoing: false,
      currentPredictedStart: null,
      currentPredictedEnd: null,
      nextPeriodStart: null,
      nextPeriodEnd: null,
      ovulationDate: null,
      fertileStart: null,
      fertileEnd: null,
      daysUntilNext: null,
      predictedPeriodRanges: [],
      ovulationDates: [],
      fertileRanges: [],
    };
  }

  const lastCycle = cycles[cycles.length - 1];

  // Đang trong kỳ nếu đã bắt đầu (<= hôm nay) và ngày chấm cuối chưa qua quá 1 ngày
  const daysSinceLastMarked = diffDays(lastCycle.end_date, todayStr);
  const isCurrentCycleOngoing =
    lastCycle.start_date <= todayStr && daysSinceLastMarked <= 1;

  // 1. Ước lượng độ dài chu kỳ theo Bayes
  const { expectedLength: avgCycleLength } = estimateBayesianCycleLength(cycles);

  // 2. Ước lượng số ngày hành kinh có trọng số ưu tiên các kỳ gần nhất (không tính kỳ đang diễn ra)
  const completedCycles = isCurrentCycleOngoing ? cycles.slice(0, -1) : cycles;
  const completedLengths = completedCycles
    .map((c) => c.length_days)
    .filter((len) => len >= 2 && len <= 12)
    .slice(-6);

  let avgPeriodLength: number;
  if (completedLengths.length > 0) {
    let wSum = 0;
    let vSum = 0;
    const n = completedLengths.length;
    for (let i = 0; i < n; i++) {
      const w = Math.pow(RECENCY_DECAY, n - 1 - i);
      wSum += w;
      vSum += w * completedLengths[i];
    }
    const priorAvg = Math.round(vSum / wSum);
    avgPeriodLength = isCurrentCycleOngoing
      ? Math.max(priorAvg, lastCycle.length_days)
      : priorAvg;
  } else {
    avgPeriodLength = isCurrentCycleOngoing
      ? Math.max(DEFAULT_PERIOD_LENGTH, lastCycle.length_days)
      : Math.min(12, Math.max(2, lastCycle.length_days));
  }

  const predictedPeriodRanges: DateRange[] = [];
  const ovulationDates: string[] = [];
  const fertileRanges: DateRange[] = [];

  // 3. Dự đoán các ngày còn lại của kỳ đang diễn ra
  let currentPredictedStart: string | null = null;
  let currentPredictedEnd: string | null = null;
  if (isCurrentCycleOngoing) {
    const expectedCurrentEnd = addDays(lastCycle.start_date, avgPeriodLength - 1);
    if (expectedCurrentEnd > lastCycle.end_date) {
      currentPredictedStart = addDays(lastCycle.end_date, 1);
      currentPredictedEnd = expectedCurrentEnd;
      predictedPeriodRanges.push({
        start: currentPredictedStart,
        end: currentPredictedEnd,
      });
    }
  }

  // 4. Ràng buộc dự đoán giữa các tháng
  for (let i = 0; i < cycles.length; i++) {
    const curr = cycles[i];
    const next = i < cycles.length - 1 ? cycles[i + 1] : null;
    const gapToNext = next ? diffDays(curr.start_date, next.start_date) : null;
    const hasAdjacentNext = gapToNext !== null && gapToNext <= MAX_ADJACENT_CYCLE_GAP;

    if (hasAdjacentNext && next && gapToNext !== null) {
      // Tháng liền sau đã nhập -> giữ nguyên dữ liệu đã nhập, tính rụng trứng theo đúng độ dài thực tế của tháng đó
      const lutealActual = estimateLutealDays(gapToNext);
      const ovu = addDays(next.start_date, -lutealActual);
      if (ovu > curr.start_date) {
        ovulationDates.push(ovu);
        fertileRanges.push({
          start: addDays(ovu, -5),
          end: addDays(ovu, 1),
        });
      }
    } else {
      // Tháng liền sau chưa nhập -> dự đoán đúng 1 kỳ kế tiếp + rụng trứng + thụ thai
      const lutealPredicted = estimateLutealDays(avgCycleLength);
      const pStart = addDays(curr.start_date, avgCycleLength);
      const pEnd = addDays(pStart, avgPeriodLength - 1);

      const collidesWithFuture = !!next && pEnd >= next.start_date;
      if (!collidesWithFuture) {
        predictedPeriodRanges.push({ start: pStart, end: pEnd });
      }

      // Rụng trứng & cửa sổ thụ thai của chính chu kỳ curr
      const ovuCurr = addDays(pStart, -lutealPredicted);
      if (!next || ovuCurr < next.start_date) {
        ovulationDates.push(ovuCurr);
        fertileRanges.push({
          start: addDays(ovuCurr, -5),
          end: addDays(ovuCurr, 1),
        });
      }

      // Rụng trứng & cửa sổ thụ thai của tháng dự đoán kế tiếp
      const pNextStart = addDays(pStart, avgCycleLength);
      const ovuNext = addDays(pNextStart, -lutealPredicted);
      const fertileNextStart = addDays(ovuNext, -5);
      const fertileNextEnd = addDays(ovuNext, 1);

      if (!collidesWithFuture && (!next || fertileNextEnd < next.start_date)) {
        ovulationDates.push(ovuNext);
        fertileRanges.push({
          start: fertileNextStart,
          end: fertileNextEnd,
        });
      }
    }
  }

  // 5. Thông số tóm tắt trên tiêu đề lịch (dựa trên chu kỳ mới nhất)
  const lutealLatest = estimateLutealDays(avgCycleLength);
  const nextPeriodStart = addDays(lastCycle.start_date, avgCycleLength);
  const nextPeriodEnd = addDays(nextPeriodStart, avgPeriodLength - 1);
  const ovulationDate = addDays(nextPeriodStart, -lutealLatest);
  const fertileStart = addDays(ovulationDate, -5);
  const fertileEnd = addDays(ovulationDate, 1);
  const daysUntilNext = diffDays(todayStr, nextPeriodStart);

  return {
    avgCycleLength,
    avgPeriodLength,
    isCurrentCycleOngoing,
    currentPredictedStart,
    currentPredictedEnd,
    nextPeriodStart,
    nextPeriodEnd,
    ovulationDate,
    fertileStart,
    fertileEnd,
    daysUntilNext,
    predictedPeriodRanges,
    ovulationDates,
    fertileRanges,
  };
}

/**
 * Xác định trạng thái từng ô ngày trong tháng đang xem
 */
export function buildMonthCells(
  year: number,
  month: number, // 0..11
  logsMap: Record<string, CycleDailyLog>,
  prediction: NextCyclePrediction
): Record<string, DayCellStatus> {
  const todayStr = getTodayStr();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const map: Record<string, DayCellStatus> = {};

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatLocalDate(new Date(year, month, day));
    const log = logsMap[dateStr];
    const isActualPeriod = !!(log && (log.is_period || log.flow_level !== 'none'));

    const isPredictedPeriod =
      !isActualPeriod &&
      prediction.predictedPeriodRanges.some(
        (r) => dateStr >= r.start && dateStr <= r.end
      );

    const isOvulation =
      !isActualPeriod &&
      !isPredictedPeriod &&
      prediction.ovulationDates.includes(dateStr);

    const isFertile =
      !isActualPeriod &&
      !isPredictedPeriod &&
      !isOvulation &&
      prediction.fertileRanges.some((r) => dateStr >= r.start && dateStr <= r.end);

    const hasSymptomLog =
      !!log &&
      (log.moods.length > 0 ||
        log.symptoms.length > 0 ||
        log.discharge !== 'none' ||
        log.note.trim().length > 0);

    map[dateStr] = {
      dateStr,
      isToday: dateStr === todayStr,
      isActualPeriod,
      isPredictedPeriod,
      isOvulation,
      isFertile,
      hasSymptomLog,
    };
  }

  return map;
}