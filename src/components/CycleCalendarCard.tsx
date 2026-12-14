import { useEffect, useMemo, useState } from 'react';
import type { FC } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase'; // <-- Chỉnh đúng đường dẫn file supabase của bạn
import {
  addDays,
  buildMonthCells,
  diffDays,
  formatShortDate,
  getTodayStr,
  predictNextSingleCycle,
  type CycleDailyLog,
  type FlowLevel,
} from '../utils/cycleEngine';

const FLOW_OPTIONS: { value: FlowLevel; label: string }[] = [
  { value: 'spotting', label: 'Lốm đốm' },
  { value: 'light', label: 'Ít' },
  { value: 'medium', label: 'Vừa' },
  { value: 'heavy', label: 'Nhiều' },
];

const MOOD_OPTIONS = [
  'Vui vẻ',
  'Bình yên',
  'Nhạy cảm',
  'Dễ cáu',
  'Buồn',
  'Mệt mỏi',
];

const SYMPTOM_OPTIONS = [
  'Đau bụng dưới',
  'Đau lưng',
  'Căng ngực',
  'Đau đầu',
  'Nổi mụn',
  'Đầy hơi',
  'Thèm ngọt',
  'Khó ngủ',
];

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MAX_AUTO_FILL_SPAN = 12;

export const CycleCalendarCard: FC = () => {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [logs, setLogs] = useState<CycleDailyLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Chế độ chỉnh sửa kỳ kinh + mốc chọn khoảng liên tục
  const [isEditingPeriods, setIsEditingPeriods] = useState(false);
  const [draftPeriodDates, setDraftPeriodDates] = useState<Set<string>>(new Set());
  const [rangeAnchor, setRangeAnchor] = useState<string | null>(null);

  // Popup cập nhật triệu chứng (chỉ mở cho ngày đã đánh dấu tới tháng)
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [draftLog, setDraftLog] = useState<CycleDailyLog>({
    log_date: getTodayStr(),
    is_period: true,
    flow_level: 'medium',
    moods: [],
    symptoms: [],
    discharge: 'none',
    note: '',
  });

  const loadLogs = async () => {
    if (!supabase) {
      setErrorMessage('Supabase chưa được cấu hình; không thể tải lịch chu kỳ.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');
    try {
      const { data, error } = await supabase
        .from('cycle_daily_logs')
        .select('log_date, is_period, flow_level, moods, symptoms, discharge, note')
        .order('log_date', { ascending: true });
      if (error) throw error;
      setLogs(
        (data ?? []).map((row) => ({
          log_date: row.log_date,
          is_period: !!row.is_period,
          flow_level: (row.flow_level || 'none') as FlowLevel,
          moods: row.moods || [],
          symptoms: row.symptoms || [],
          discharge: row.discharge || 'none',
          note: row.note || '',
        }))
      );
    } catch (error) {
      console.error('Lỗi tải lịch chu kỳ:', error);
      setErrorMessage('Không thể tải lịch chu kỳ. Hãy kiểm tra bảng cycle_daily_logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const logsMap = useMemo(() => {
    const m: Record<string, CycleDailyLog> = {};
    for (const l of logs) m[l.log_date] = l;
    return m;
  }, [logs]);

  const savedPeriodDates = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) {
      if (l.is_period || l.flow_level !== 'none') set.add(l.log_date);
    }
    return set;
  }, [logs]);

  const prediction = useMemo(() => predictNextSingleCycle(logs), [logs]);

  const cellsMap = useMemo(
    () => buildMonthCells(viewYear, viewMonth, logsMap, prediction),
    [viewYear, viewMonth, logsMap, prediction]
  );
  // ===== Bật / Tắt chế độ Chỉnh sửa ngày hành kinh =====

  const startEditingPeriods = () => {
    setDraftPeriodDates(new Set(savedPeriodDates));
    setRangeAnchor(null);
    setIsEditingPeriods(true);
  };

  const cancelEditingPeriods = () => {
    setIsEditingPeriods(false);
    setDraftPeriodDates(new Set());
    setRangeAnchor(null);
  };

  const toggleDateInEditMode = (dateStr: string) => {
    // 1. Nếu ô đã được chọn -> bỏ chọn đúng ô đó và xóa mốc nối khoảng
    if (draftPeriodDates.has(dateStr)) {
      setDraftPeriodDates((prev) => {
        const next = new Set(prev);
        next.delete(dateStr);
        return next;
      });
      setRangeAnchor(null);
      return;
    }

    // 2. Nếu ô chưa chọn và đang có mốc gần đó (trong vòng 12 ngày) -> tự điền liền mạch cả khoảng
    if (rangeAnchor && draftPeriodDates.has(rangeAnchor)) {
      const gap = Math.abs(diffDays(rangeAnchor, dateStr));
      if (gap >= 1 && gap <= MAX_AUTO_FILL_SPAN) {
        const start = rangeAnchor < dateStr ? rangeAnchor : dateStr;
        setDraftPeriodDates((prev) => {
          const next = new Set(prev);
          for (let i = 0; i <= gap; i++) {
            next.add(addDays(start, i));
          }
          return next;
        });
        setRangeAnchor(null);
        return;
      }
    }

    // 3. Chưa có mốc hoặc chọn sang kỳ tháng khác -> đánh dấu ngày này làm mốc bắt đầu
    setDraftPeriodDates((prev) => {
      const next = new Set(prev);
      next.add(dateStr);
      return next;
    });
    setRangeAnchor(dateStr);
  };

  const saveEditedPeriods = async () => {
    if (!supabase) {
      setErrorMessage('Supabase chưa được cấu hình; không thể lưu thay đổi.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    try {
      const toAdd: string[] = [];
      const toRemove: string[] = [];

      draftPeriodDates.forEach((d) => {
        if (!savedPeriodDates.has(d)) toAdd.push(d);
      });
      savedPeriodDates.forEach((d) => {
        if (!draftPeriodDates.has(d)) toRemove.push(d);
      });

      const nowIso = new Date().toISOString();

      if (toAdd.length > 0) {
        const rows = toAdd.map((dateStr) => {
          const existing = logsMap[dateStr];
          return {
            log_date: dateStr,
            is_period: true,
            flow_level:
              existing?.flow_level && existing.flow_level !== 'none'
                ? existing.flow_level
                : 'medium',
            moods: existing?.moods || [],
            symptoms: existing?.symptoms || [],
            discharge: existing?.discharge || 'none',
            note: existing?.note || '',
            updated_at: nowIso,
          };
        });
        const { error } = await supabase
          .from('cycle_daily_logs')
          .upsert(rows, { onConflict: 'log_date' });
        if (error) throw error;
      }

      if (toRemove.length > 0) {
        for (const dateStr of toRemove) {
          const existing = logsMap[dateStr];
          const hasOtherData =
            !!existing &&
            (existing.moods.length > 0 ||
              existing.symptoms.length > 0 ||
              existing.discharge !== 'none' ||
              existing.note.trim().length > 0);

          const result = hasOtherData
            ? await supabase
                .from('cycle_daily_logs')
                .update({
                  is_period: false,
                  flow_level: 'none',
                  updated_at: nowIso,
                })
                .eq('log_date', dateStr)
            : await supabase
                .from('cycle_daily_logs')
                .delete()
                .eq('log_date', dateStr);
          if (result.error) throw result.error;
        }
      }

      await loadLogs();
      setIsEditingPeriods(false);
      setRangeAnchor(null);
    } catch (error) {
      console.error('Lỗi lưu thay đổi ngày hành kinh:', error);
      setErrorMessage('Không thể lưu thay đổi ngày hành kinh. Hãy thử lại.');
    } finally {
      setSaving(false);
    }
  };

  // ===== Bấm vào 1 ô ngày =====

  const handleDayClick = (dateStr: string) => {
    if (isEditingPeriods) {
      toggleDateInEditMode(dateStr);
      return;
    }

    // Chỉ mở popup cập nhật đối với các ngày đã đánh dấu hành kinh
    if (!savedPeriodDates.has(dateStr)) return;

    const existing = logsMap[dateStr];
    setDraftLog(
      existing
        ? {
            ...existing,
            is_period: true,
            flow_level: existing.flow_level === 'none' ? 'medium' : existing.flow_level,
          }
        : {
            log_date: dateStr,
            is_period: true,
            flow_level: 'medium',
            moods: [],
            symptoms: [],
            discharge: 'none',
            note: '',
          }
    );
    setSelectedDate(dateStr);
  };

  const toggleTag = (field: 'moods' | 'symptoms', val: string) => {
    setDraftLog((prev) => ({
      ...prev,
      [field]: prev[field].includes(val)
        ? prev[field].filter((x) => x !== val)
        : [...prev[field], val],
    }));
  };

  const saveDailySymptoms = async () => {
    if (!selectedDate || !supabase) return;
    setSaving(true);
    setErrorMessage('');
    try {
      const { error } = await supabase.from('cycle_daily_logs').upsert(
        {
          ...draftLog,
          log_date: selectedDate,
          is_period: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'log_date' }
      );
      if (error) throw error;
      await loadLogs();
      setSelectedDate(null);
    } catch (error) {
      console.error('Lỗi lưu triệu chứng chu kỳ:', error);
      setErrorMessage('Không thể lưu thông tin ngày này. Hãy thử lại.');
    } finally {
      setSaving(false);
    }
  };

  // ===== Điều hướng tháng =====

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const blanks = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  };

  return (
    <div
      className="cycle-calendar-widget"
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '24px',
        padding: '16px',
        border: '1px solid #fce7f3',
        boxShadow: '0 4px 16px rgba(244, 114, 182, 0.08)',
      }}
    >
      {errorMessage && (
        <p
          role="status"
          style={{
            margin: '0 0 12px',
            padding: '9px 10px',
            border: '1px solid #f1d9e3',
            borderRadius: '12px',
            backgroundColor: '#fff7fa',
            color: '#a45f7d',
            fontSize: '11px',
          }}
        >
          {errorMessage}
        </p>
      )}
      {/* Header lịch */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '12px',
        }}
      >
        <button
          type="button"
          onClick={prevMonth}
          style={{
            padding: '6px 14px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: '#fff0f5',
            color: '#bd5e82',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 10px #d9789d20',
          }}
        >
          Trước
        </button>


        <button
          type="button"
          onClick={nextMonth}
          style={{
            padding: '6px 14px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: '#fff0f5',
            color: '#bd5e82',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 10px #d9789d20',
          }}
        >
          Sau
        </button>
      </div>

      {/* Thanh nút Chỉnh sửa / Lưu & Hủy */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: '8px',
          marginBottom: '12px',
        }}
      >
        {!isEditingPeriods ? (
          <button
            type="button"
            onClick={startEditingPeriods}
            style={{
              padding: '7px 16px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: '#d9789d',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 6px 14px #d9789d35',
            }}
          >
            Chỉnh sửa
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={cancelEditingPeriods}
              disabled={saving}
              style={{
                padding: '7px 16px',
                borderRadius: '999px',
                border: '1px solid #f3c5d5',
                backgroundColor: '#fff0f5',
                color: '#bd5e82',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 4px 10px #d9789d20',
              }}
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={saveEditedPeriods}
              disabled={saving}
              style={{
                padding: '7px 18px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: '#d9789d',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                opacity: saving ? 0.6 : 1,
                boxShadow: '0 6px 14px #d9789d35',
              }}
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </>
        )}
      </div>

      {/* Tiêu đề thứ */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          textAlign: 'center',
          fontSize: '11px',
          fontWeight: 600,
          color: '#a88995',
          marginBottom: '6px',
        }}
      >
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      {/* Lưới ngày */}
      {loading ? (
        <div style={{ padding: '32px 0', textAlign: 'center', fontSize: '12px', color: '#ec4899' }}>
          Đang tải lịch...
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '6px',
          }}
        >
          {Array.from({ length: blanks }).map((_, i) => (
            <div key={`b-${i}`} />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const st = cellsMap[dateStr];

            const isPeriodCell = isEditingPeriods
              ? draftPeriodDates.has(dateStr)
              : !!st?.isActualPeriod;

            const isClickable = isEditingPeriods || isPeriodCell;

            // Thứ tự ưu tiên rõ ràng: Kỳ kinh -> Dự đoán -> Rụng trứng (tím) -> Thụ thai (xanh)
            let bg = '#faf6f8';
            let color = '#6b4c57';
            let border = '1.5px solid transparent';
            let fontWeight = 500;

            if (isPeriodCell) {
              bg = '#f43f5e';
              color = '#ffffff';
              fontWeight = 700;
            } else if (!isEditingPeriods && st?.isPredictedPeriod) {
              bg = '#fff1f2';
              color = '#e11d48';
              border = '1.5px dashed #fb7185';
              fontWeight = 700;
            } else if (!isEditingPeriods && st?.isOvulation) {
              bg = '#9333ea';
              color = '#ffffff';
              border = '1.5px solid #7e22ce';
              fontWeight = 700;
            } else if (!isEditingPeriods && st?.isFertile) {
              bg = '#e0f2fe';
              color = '#0369a1';
              border = '1.5px dashed #38bdf8';
              fontWeight = 600;
            }

            const ringShadow =
              isEditingPeriods && rangeAnchor === dateStr
                ? '0 0 0 2px #9f1239'
                : st?.isToday
                ? '0 0 0 2px #f43f5e'
                : 'none';

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => handleDayClick(dateStr)}
                style={{
                  position: 'relative',
                  height: 'clamp(40px, 5vw, 56px)',
                  borderRadius: '12px',
                  backgroundColor: bg,
                  color,
                  border,
                  fontWeight,
                  fontSize: '13px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isClickable ? 'pointer' : 'default',
                  boxShadow: ringShadow,
                  outline: 'none',
                }}
              >
                <span>{day}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Chú thích 4 màu */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'nowrap',
          justifyContent: 'space-between',
          gap: '4px',
          overflowX: 'auto',
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid #fce7f3',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 6px',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            backgroundColor: '#ffe4e6',
            color: '#be123c',
            border: '1px solid #fda4af',
          }}
        >
          <i
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: '#f43f5e',
              display: 'inline-block',
            }}
          />
          Kỳ kinh
        </span>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 6px',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            backgroundColor: '#fff1f2',
            color: '#e11d48',
            border: '1.5px dashed #fb7185',
          }}
        >
          <i
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: '#ffe4e6',
              border: '1.5px dashed #e11d48',
              display: 'inline-block',
            }}
          />
          Dự đoán
        </span>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 6px',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            backgroundColor: '#f3e8ff',
            color: '#7e22ce',
            border: '1px solid #d8b4fe',
          }}
        >
          <i
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: '#9333ea',
              display: 'inline-block',
            }}
          />
          Rụng trứng
        </span>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 6px',
            borderRadius: '999px',
            fontSize: '10px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            backgroundColor: '#e0f2fe',
            color: '#0369a1',
            border: '1.5px dashed #38bdf8',
          }}
        >
          <i
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: '#bae6fd',
              border: '1.5px dashed #0284c7',
              display: 'inline-block',
            }}
          />
          Thụ thai
        </span>
      </div>

      
      {/* Popup cập nhật triệu chứng (không icon, chỉ mở cho ngày hành kinh) */}
      {selectedDate &&
        createPortal(
        <div
          className="cycle-symptom-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            backgroundColor: 'rgba(0, 0, 0, 0.4)',
          }}
        >
          <div
            className="cycle-symptom-modal"
            style={{
              width: '100%',
              maxWidth: '420px',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              overflow: 'hidden',
              backgroundColor: '#ffffff',
              borderTopLeftRadius: '24px',
              borderTopRightRadius: '24px',
              padding: '20px 20px calc(20px + env(safe-area-inset-bottom))',
              boxShadow: '0 -8px 30px rgba(0,0,0,0.15)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <div>
                <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#6b4c57' }}>
                  Ngày hành kinh {formatShortDate(selectedDate)}
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#a88995' }}>
                  Cập nhật tình trạng hôm nay
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  border: 'none',
                  backgroundColor: '#fff0f5',
                  color: '#bd5e82',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px #d9789d20',
                }}
              >
                Đóng
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                flex: '1 1 auto',
                minHeight: 0,
                overflowY: 'auto',
                overscrollBehavior: 'contain',
              }}
            >
              {/* Lượng kinh */}
              <div>
                <p style={{ margin: '0 0 6px', fontSize: '12px', fontWeight: 700, color: '#6b4c57' }}>
                  Lượng kinh nguyệt
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                  {FLOW_OPTIONS.map((opt) => {
                    const active = draftLog.flow_level === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDraftLog((p) => ({ ...p, flow_level: opt.value }))}
                        style={{
                          padding: '9px 4px',
                          borderRadius: '12px',
                          border: active ? '1.5px solid #d9789d' : '1px solid #f3c5d5',
                          backgroundColor: active ? '#fce8ef' : '#fff8fa',
                          color: active ? '#bd5e82' : '#7d5c68',
                          fontSize: '12px',
                          fontWeight: active ? 700 : 500,
                          cursor: 'pointer',
                          boxShadow: active ? '0 4px 10px #d9789d20' : 'none',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tâm trạng */}
              <div>
                <p style={{ margin: '0 0 6px', fontSize: '12px', fontWeight: 700, color: '#6b4c57' }}>
                  Tâm trạng
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {MOOD_OPTIONS.map((m) => {
                    const active = draftLog.moods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleTag('moods', m)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '999px',
                          border: 'none',
                          backgroundColor: active ? '#d9789d' : '#fff0f5',
                          color: active ? '#ffffff' : '#bd5e82',
                          fontSize: '12px',
                          fontWeight: active ? 600 : 500,
                          cursor: 'pointer',
                          boxShadow: active ? '0 4px 10px #d9789d35' : 'none',
                        }}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Triệu chứng */}
              <div>
                <p style={{ margin: '0 0 6px', fontSize: '12px', fontWeight: 700, color: '#6b4c57' }}>
                  Triệu chứng
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {SYMPTOM_OPTIONS.map((s) => {
                    const active = draftLog.symptoms.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleTag('symptoms', s)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '999px',
                          border: 'none',
                          backgroundColor: active ? '#d9789d' : '#fff0f5',
                          color: active ? '#ffffff' : '#bd5e82',
                          fontSize: '12px',
                          fontWeight: active ? 600 : 500,
                          cursor: 'pointer',
                          boxShadow: active ? '0 4px 10px #d9789d35' : 'none',
                        }}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ghi chú */}
              <textarea
                rows={2}
                value={draftLog.note}
                onChange={(e) => setDraftLog((p) => ({ ...p, note: e.target.value }))}
                placeholder="Ghi chú nhỏ cho hôm nay..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  borderRadius: '14px',
                  border: '1px solid #fbcfe8',
                  backgroundColor: '#fff9fb',
                  padding: '10px 12px',
                  fontSize: '12px',
                  outline: 'none',
                }}
              />

            </div>
            <button
              type="button"
              onClick={saveDailySymptoms}
              disabled={saving}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '16px',
                border: 'none',
                backgroundColor: '#d9789d',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                opacity: saving ? 0.6 : 1,
                boxShadow: '0 6px 14px #d9789d35',
                flexShrink: 0,
              }}
            >
              {saving ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </div>
        </div>,
        document.body
        )}
    </div>
  );
};

export default CycleCalendarCard;