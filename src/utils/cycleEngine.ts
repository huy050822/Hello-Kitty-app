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

const DEFAULT_CYCLE_LENGTH = 28;
const DEFAULT_PERIOD_LENGTH = 5;
const LUTEAL_DAYS = 14;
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
 * Tính toàn bộ mốc dự đoán ràng buộc giữa các tháng:
 * - Giữ lại rụng trứng & thụ thai cho mọi tháng đã nhập
 * - Dự đoán phần ngày còn lại của kỳ đang diễn ra (nếu chưa dừng)
 * - Nếu tháng liền sau chưa nhập -> dự đoán kỳ tới + rụng trứng + thụ thai cho tháng đó (tối đa 1 tháng kế tiếp)
 * - Nếu tháng liền sau đã nhập -> giữ nguyên dữ liệu đã nhập, không ghi đè
 */
export function predictNextSingleCycle(logs: CycleDailyLog[]): NextCyclePrediction {
  const cycles = groupPeriodDaysIntoCycles(logs);
  const todayStr = getTodayStr();

  if (cycles.length === 0) {
    return {
      avgCycleLength: DEFAULT_CYCLE_LENGTH,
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
  // (cho phép cả trường hợp chấm trước 1 ngày như 10/12 khi hôm nay là 09/12)
  const daysSinceLastMarked = diffDays(lastCycle.end_date, todayStr);
  const isCurrentCycleOngoing =
    lastCycle.start_date <= todayStr && daysSinceLastMarked <= 1;

  // 1. Độ dài chu kỳ trung bình (lọc ngoại lệ 18..60 ngày, tối đa 6 khoảng gần nhất)
  const gaps: number[] = [];
  for (let i = 1; i < cycles.length; i++) {
    const gap = diffDays(cycles[i - 1].start_date, cycles[i].start_date);
    if (gap >= 18 && gap <= 60) gaps.push(gap);
  }
  const recentGaps = gaps.slice(-6);
  const avgCycleLength =
    recentGaps.length > 0
      ? Math.round(recentGaps.reduce((a, b) => a + b, 0) / recentGaps.length)
      : DEFAULT_CYCLE_LENGTH;

  // 2. Số ngày hành kinh trung bình (không lấy kỳ đang diễn ra làm giảm trung bình)
  const completedCycles = isCurrentCycleOngoing ? cycles.slice(0, -1) : cycles;
  const completedLengths = completedCycles
    .map((c) => c.length_days)
    .filter((len) => len >= 2 && len <= 12)
    .slice(-6);

  let avgPeriodLength: number;
  if (completedLengths.length > 0) {
    const priorAvg = Math.round(
      completedLengths.reduce((a, b) => a + b, 0) / completedLengths.length
    );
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

  // 4. Duyệt từng chu kỳ đã nhập để giữ lại lịch sử & tạo dự đoán ràng buộc
  for (let i = 0; i < cycles.length; i++) {
    const curr = cycles[i];
    const next = i < cycles.length - 1 ? cycles[i + 1] : null;
    const gapToNext = next ? diffDays(curr.start_date, next.start_date) : null;
    const hasAdjacentNext = gapToNext !== null && gapToNext <= MAX_ADJACENT_CYCLE_GAP;

    if (hasAdjacentNext && next) {
      // Tháng sau đã điền -> giữ nguyên kỳ sau, chỉ gắn rụng trứng & thụ thai cho chu kỳ hiện tại
      const ovu = addDays(next.start_date, -LUTEAL_DAYS);
      if (ovu > curr.start_date) {
        ovulationDates.push(ovu);
        fertileRanges.push({
          start: addDays(ovu, -5),
          end: addDays(ovu, 1),
        });
      }
    } else {
      // Tháng liền sau chưa điền (hoặc đây là chu kỳ mới nhất) -> dự đoán cho tháng kế tiếp
      const pStart = addDays(curr.start_date, avgCycleLength);
      const pEnd = addDays(pStart, avgPeriodLength - 1);

      // Không đè lên kỳ đã nhập ở các tháng xa hơn (nếu có)
      const collidesWithFuture = !!next && pEnd >= next.start_date;
      if (!collidesWithFuture) {
        predictedPeriodRanges.push({ start: pStart, end: pEnd });
      }

      // Rụng trứng & thụ thai của chính chu kỳ curr
      const ovuCurr = addDays(pStart, -LUTEAL_DAYS);
      if (!next || ovuCurr < next.start_date) {
        ovulationDates.push(ovuCurr);
        fertileRanges.push({
          start: addDays(ovuCurr, -5),
          end: addDays(ovuCurr, 1),
        });
      }

      // Rụng trứng & thụ thai cho tháng dự đoán kế tiếp (pStart)
      const pNextStart = addDays(pStart, avgCycleLength);
      const ovuNext = addDays(pNextStart, -LUTEAL_DAYS);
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

  // 5. Thông số tóm tắt cho dòng tiêu đề (dựa trên chu kỳ mới nhất)
  const nextPeriodStart = addDays(lastCycle.start_date, avgCycleLength);
  const nextPeriodEnd = addDays(nextPeriodStart, avgPeriodLength - 1);
  const ovulationDate = addDays(nextPeriodStart, -LUTEAL_DAYS);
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