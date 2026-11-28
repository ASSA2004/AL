import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  FileText,
  Lock,
  Paperclip,
  Plus,
  Printer,
  Upload,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import { TODAY_ISO } from '@/data/seedData';
import * as svc from '@/services/schoolService';
import { hasPermission, hasRole } from '@/services/authService';
import {
  AssessmentQuestion,
  AttendanceStatusCode,
  CategoryTier,
  ExamType,
} from '@/types/domain';
import {
  AvatarBadge,
  BottomSheet,
  CircularProgressRing,
  EmptyState,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
} from '@/components/ui/DesignSystem';

export const TeacherAttendanceModule: React.FC<{ initialClassId?: string }> = ({
  initialClassId,
}) => {
  const { db, actor, mutate } = useSchool();
  const [tab, setTab] = useState<'today' | 'overall'>('today');
  const [session, setSession] = useState<'morning' | 'afternoon'>('morning');

  const authorizedClasses = useMemo(
    () =>
      db.classes.filter((c) =>
        hasPermission(db, actor, 'manage_student_attendance', { classId: c.id })
      ),
    [db, actor]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || authorizedClasses[0]?.id || 'cls-7-a'
  );
  const classStudents = db.students.filter(
    (s) => s.classId === selectedClassId && s.status === 'active'
  );

  const existingSession = db.attendanceSessions.find(
    (s) =>
      s.classId === selectedClassId &&
      s.date === TODAY_ISO &&
      s.session === session &&
      s.approvalStatus !== 'declined'
  );

  const [draftEntries, setDraftEntries] = useState<Record<string, AttendanceStatusCode>>({});
  const [calendarStudentId, setCalendarStudentId] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<'2026-11' | '2026-10' | '2026-09'>('2026-11');
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string | null>('2026-11-26');

  const effectiveEntries = useMemo(() => {
    const map: Record<string, AttendanceStatusCode> = {};
    for (const st of classStudents) {
      map[st.id] = existingSession?.entries[st.id] ?? draftEntries[st.id] ?? 'P';
    }
    return map;
  }, [classStudents, existingSession, draftEntries]);

  const counts = useMemo(() => {
    const vals = Object.values(effectiveEntries);
    return {
      present: vals.filter((v) => v === 'P').length,
      absent: vals.filter((v) => v === 'A').length,
      late: vals.filter((v) => v === 'L').length,
    };
  }, [effectiveEntries]);

  const handleSubmit = () => {
    mutate(
      (draft, actorId) =>
        svc.submitAttendanceSession(draft, actorId, {
          classId: selectedClassId,
          date: TODAY_ISO,
          session,
          entries: effectiveEntries,
        }),
      `${session === 'morning' ? 'Morning' : 'Afternoon'} attendance submitted & locked!`
    );
  };

  return (
    <div className="space-y-4">
      <SegmentedTabs
        tabs={[
          { id: 'today', label: 'Today Attendance' },
          { id: 'overall', label: 'Overall History' },
        ]}
        activeId={tab}
        onChange={(id) => setTab(id as 'today' | 'overall')}
      />

      {/* Class Selector Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {authorizedClasses.map((cls) => (
          <button
            key={cls.id}
            type="button"
            onClick={() => setSelectedClassId(cls.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
              selectedClassId === cls.id
                ? 'bg-[#7050E8] text-white border-[#7050E8]'
                : 'bg-white text-[#5C5552] border-[#EAE3D8]'
            }`}
          >
            {cls.displayName}
          </button>
        ))}
      </div>

      {tab === 'today' ? (
        <>
          <SegmentedTabs
            tabs={[
              { id: 'morning', label: 'Morning Session (9:00 AM)' },
              { id: 'afternoon', label: 'Afternoon Session (1:30 PM)' },
            ]}
            activeId={session}
            onChange={(id) => setSession(id as 'morning' | 'afternoon')}
          />

          <SurfaceCard
            tone={existingSession?.isLocked ? 'lavender' : 'green'}
            className="p-3.5 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              {existingSession?.isLocked ? (
                <Lock className="w-4 h-4 text-[#7050E8]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#2E9E5B]" />
              )}
              <div>
                <p className="text-xs font-bold text-[#221F1E]">
                  {existingSession?.isLocked
                    ? `Session Locked (${existingSession.approvalStatus.replace('_', ' ')})`
                    : 'Attendance Open'}
                </p>
                <p className="text-[11px] text-[#5C5552]">
                  {existingSession?.isLocked
                    ? `Submitted by ${existingSession.submittedByName}`
                    : 'Morning & afternoon sessions'}
                </p>
              </div>
            </div>
            <StatusChip
              label={existingSession?.isLocked ? 'Locked' : 'Open'}
              tone={existingSession?.isLocked ? 'purple' : 'green'}
            />
          </SurfaceCard>

          <div className="grid grid-cols-3 gap-2 text-center">
            <SurfaceCard tone="green" className="p-2.5">
              <p className="text-lg font-extrabold text-[#1F7A44]">{counts.present}</p>
              <p className="text-[11px] text-[#5C5552]">Present</p>
            </SurfaceCard>
            <SurfaceCard className="p-2.5 bg-[#FEECEE] border-[#F8CBD0]">
              <p className="text-lg font-extrabold text-[#C82834]">{counts.absent}</p>
              <p className="text-[11px] text-[#5C5552]">Absent</p>
            </SurfaceCard>
            <SurfaceCard tone="peach" className="p-2.5">
              <p className="text-lg font-extrabold text-[#B26B09]">{counts.late}</p>
              <p className="text-[11px] text-[#5C5552]">Late</p>
            </SurfaceCard>
          </div>

          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {classStudents.map((stu) => {
              const code = effectiveEntries[stu.id];
              return (
                <div key={stu.id} className="p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge initials={stu.name.slice(0, 2).toUpperCase()} color="#7050E8" size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#221F1E] truncate">{stu.name}</p>
                      <p className="text-[10px] text-[#726A66]">Roll #{stu.rollNumber}</p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {(['P', 'A', 'L'] as AttendanceStatusCode[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(existingSession?.isLocked)}
                        onClick={() =>
                          setDraftEntries((prev) => ({ ...prev, [stu.id]: opt }))
                        }
                        className={`w-8 h-8 rounded-xl text-xs font-extrabold border transition-all ${
                          code === opt
                            ? opt === 'P'
                              ? 'bg-[#2E9E5B] text-white border-[#2E9E5B]'
                              : opt === 'A'
                                ? 'bg-[#DC3F4A] text-white border-[#DC3F4A]'
                                : 'bg-[#D98A16] text-white border-[#D98A16]'
                            : 'bg-[#FAF7F2] text-[#5C5552] border-[#EAE3D8]'
                        } disabled:opacity-70`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </SurfaceCard>

          {!existingSession?.isLocked && (
            <button
              type="button"
              onClick={handleSubmit}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white text-sm font-bold shadow-md active:scale-[0.99]"
            >
              Submit {session === 'morning' ? 'Morning' : 'Afternoon'} Attendance
            </button>
          )}
        </>
      ) : (
        <div className="space-y-3">
          {/* Class-wide Overall Attendance Summary */}
          {(() => {
            const avgClassAtt =
              classStudents.length > 0
                ? Math.round(
                    classStudents.reduce(
                      (sum, s) => sum + svc.computeStudentAttendancePercentage(db, s.id),
                      0
                    ) / classStudents.length
                  )
                : 100;
            return (
              <SurfaceCard className="p-4 flex items-center justify-between gap-4">
                <CircularProgressRing
                  percent={avgClassAtt}
                  size={72}
                  strokeWidth={6}
                  color="#2E9E5B"
                  trackColor="#E5F4EB"
                />
                <div className="flex-1">
                  <p className="text-sm font-bold text-[#221F1E]">
                    {db.classes.find((c) => c.id === selectedClassId)?.displayName} Overall Attendance
                  </p>
                  <p className="text-xs text-[#726A66] mt-0.5">
                    {classStudents.length} students • Tap Calendar on any student for daily AM/PM records
                  </p>
                </div>
              </SurfaceCard>
            );
          })()}

          {/* Naked Percentage + Calendar CTA per student */}
          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {classStudents.map((stu) => {
              const pct = svc.computeStudentAttendancePercentage(db, stu.id);
              const pctColor =
                pct >= 85 ? 'text-[#1F7A44]' : pct >= 70 ? 'text-[#B26B09]' : 'text-[#C82834]';
              return (
                <div key={stu.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge initials={stu.name.slice(0, 2).toUpperCase()} color="#7050E8" size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#221F1E] truncate">{stu.name}</p>
                      <p className="text-[11px] text-[#726A66]">Roll #{stu.rollNumber}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`text-sm font-extrabold ${pctColor}`}>{pct}%</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCalendarStudentId(stu.id);
                        setCalendarSelectedDate('2026-11-26');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#F1EDFD] text-[#7050E8] text-xs font-bold flex items-center gap-1"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Calendar</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </SurfaceCard>

          <BottomSheet
            open={Boolean(calendarStudentId)}
            onClose={() => setCalendarStudentId(null)}
            title={
              calendarStudentId
                ? `${db.students.find((s) => s.id === calendarStudentId)?.name ?? 'Student'} • Attendance Calendar`
                : 'Attendance Calendar'
            }
          >
            {calendarStudentId && (() => {
              const monthMeta = {
                '2026-11': { label: 'November 2026', days: 30, startOffset: 0 },
                '2026-10': { label: 'October 2026', days: 31, startOffset: 4 },
                '2026-09': { label: 'September 2026', days: 30, startOffset: 2 },
              }[calendarMonth];

              const sessList = db.attendanceSessions.filter(
                (s) =>
                  s.classId === selectedClassId &&
                  s.approvalStatus !== 'declined' &&
                  s.date.startsWith(calendarMonth) &&
                  s.entries[calendarStudentId] !== undefined
              );

              const dayMap: Record<
                string,
                { am?: string; pm?: string; dayStatus: 'present' | 'absent' | 'half' | 'holiday' }
              > = {};
              for (let d = 1; d <= monthMeta.days; d++) {
                const iso = `${calendarMonth}-${String(d).padStart(2, '0')}`;
                const am = sessList.find((s) => s.date === iso && s.session === 'morning')?.entries[calendarStudentId];
                const pm = sessList.find((s) => s.date === iso && s.session === 'afternoon')?.entries[calendarStudentId];
                if (!am && !pm) dayMap[iso] = { dayStatus: 'holiday' };
                else {
                  const amOk = am === 'P' || am === 'L';
                  const pmOk = pm === 'P' || pm === 'L';
                  if (amOk && (!pm || pmOk)) dayMap[iso] = { am, pm, dayStatus: 'present' };
                  else if (!amOk && (!pm || !pmOk)) dayMap[iso] = { am, pm, dayStatus: 'absent' };
                  else dayMap[iso] = { am, pm, dayStatus: 'half' };
                }
              }

              const detail = calendarSelectedDate ? dayMap[calendarSelectedDate] : undefined;

              return (
                <div className="space-y-3">
                  <SegmentedTabs
                    tabs={[
                      { id: '2026-11', label: 'Nov' },
                      { id: '2026-10', label: 'Oct' },
                      { id: '2026-09', label: 'Sep' },
                    ]}
                    activeId={calendarMonth}
                    onChange={(id) => {
                      setCalendarMonth(id as typeof calendarMonth);
                      setCalendarSelectedDate(null);
                    }}
                  />

                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#726A66]">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: monthMeta.startOffset }).map((_, i) => (
                      <div key={`p-${i}`} />
                    ))}
                    {Array.from({ length: monthMeta.days }).map((_, idx) => {
                      const day = idx + 1;
                      const iso = `${calendarMonth}-${String(day).padStart(2, '0')}`;
                      const rec = dayMap[iso];
                      const cls =
                        rec?.dayStatus === 'present'
                          ? 'bg-[#E9F7EF] text-[#1F7A44] border-[#BBE5CB]'
                          : rec?.dayStatus === 'absent'
                            ? 'bg-[#FEECEE] text-[#C82834] border-[#F6C0C6]'
                            : rec?.dayStatus === 'half'
                              ? 'bg-[#FEF5E4] text-[#B26B09] border-[#F5D69E]'
                              : 'bg-[#F4EFE6]/70 text-[#726A66] border-transparent';
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => setCalendarSelectedDate(iso)}
                          className={`h-9 rounded-xl border text-xs font-bold flex flex-col items-center justify-center ${cls} ${
                            calendarSelectedDate === iso ? 'ring-2 ring-[#7050E8]' : ''
                          }`}
                        >
                          <span>{day}</span>
                          <span className="text-[8px] leading-none">
                            {rec?.dayStatus === 'present'
                              ? 'P'
                              : rec?.dayStatus === 'absent'
                                ? 'A'
                                : rec?.dayStatus === 'half'
                                  ? '½'
                                  : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {calendarSelectedDate && detail && detail.dayStatus !== 'holiday' && (
                    <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                        <p className="text-[11px] text-[#726A66]">Morning</p>
                        <p className="font-bold">{detail.am ?? '—'}</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                        <p className="text-[11px] text-[#726A66]">Afternoon</p>
                        <p className="font-bold">{detail.pm ?? '—'}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </BottomSheet>
        </div>
      )}
    </div>
  );
};

export const TeacherMarksModule: React.FC<{ initialClassId?: string }> = ({ initialClassId }) => {
  const { db, actor, mutate } = useSchool();
  const isInCharge = hasRole(actor, 'class_in_charge');
  const [viewMode, setViewMode] = useState<'entry' | 'class_overview'>('entry');

  const assignedClasses = db.classes.filter(
    (c) => actor.assignedClassIds.includes(c.id) || hasRole(actor, 'principal')
  );
  const [classId, setClassId] = useState(initialClassId || assignedClasses[0]?.id || 'cls-7-a');

  const assignedSubjects = db.subjects.filter(
    (s) => actor.assignedSubjectIds.includes(s.id) || hasRole(actor, 'principal')
  );
  const [subjectId, setSubjectId] = useState(assignedSubjects[0]?.id || 'sub-mat');
  const [examType, setExamType] = useState<ExamType>('Quarterly');
  const [maxMarks, setMaxMarks] = useState(100);
  const [localMarks, setLocalMarks] = useState<Record<string, number>>({});

  const students = db.students.filter((s) => s.classId === classId && s.status === 'active');

  const effectiveMarks = useMemo(() => {
    const map: Record<string, number> = {};
    for (const stu of students) {
      const existing = db.examMarks.find(
        (m) =>
          m.classId === classId &&
          m.subjectId === subjectId &&
          m.studentId === stu.id &&
          m.examType === examType
      );
      map[stu.id] = localMarks[stu.id] ?? existing?.obtainedMarks ?? 0;
    }
    return map;
  }, [students, db.examMarks, classId, subjectId, examType, localMarks]);

  const summary = useMemo(() => {
    const vals = students.map((s) => ({ stu: s, score: effectiveMarks[s.id] ?? 0 }));
    if (vals.length === 0) return null;
    const avg = Math.round(vals.reduce((sum, v) => sum + v.score, 0) / vals.length);
    const passThreshold = Math.round(maxMarks * 0.35);
    const passCount = vals.filter((v) => v.score >= passThreshold).length;
    const sorted = [...vals].sort((a, b) => b.score - a.score);
    return {
      avg,
      passCount,
      failCount: vals.length - passCount,
      highest: sorted[0],
      lowest: sorted[sorted.length - 1],
    };
  }, [students, effectiveMarks, maxMarks]);

  const handleSave = (publish: boolean) => {
    mutate(
      (draft, actorId) =>
        svc.saveExamMarks(draft, actorId, {
          classId,
          subjectId,
          examType,
          maxMarks,
          entries: students.map((s) => ({
            studentId: s.id,
            obtainedMarks: effectiveMarks[s.id] ?? 0,
          })),
          publish,
        }),
      publish ? 'Marks published for approval!' : 'Marks draft saved!'
    );
  };

  return (
    <div className="space-y-4">
      {isInCharge && actor.inChargeClassId === classId && (
        <SegmentedTabs
          tabs={[
            { id: 'entry', label: 'My Subject Marks Entry' },
            { id: 'class_overview', label: 'All Subjects Overview (In-Charge)' },
          ]}
          activeId={viewMode}
          onChange={(id) => setViewMode(id as 'entry' | 'class_overview')}
        />
      )}

      {viewMode === 'entry' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Select class"
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setLocalMarks({});
              }}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
            >
              {assignedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.displayName}</option>
              ))}
            </select>

            <select
              aria-label="Select subject"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setLocalMarks({});
              }}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
            >
              {assignedSubjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['Unit Test', 'Quarterly', 'Half-Yearly', 'Annual'] as ExamType[]).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  setExamType(ex);
                  setMaxMarks(ex === 'Unit Test' ? 50 : 100);
                  setLocalMarks({});
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
                  examType === ex
                    ? 'bg-[#7050E8] text-white border-[#7050E8]'
                    : 'bg-white text-[#5C5552] border-[#EAE3D8]'
                }`}
              >
                {ex}
              </button>
            ))}
          </div>

          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {students.map((stu) => (
              <div key={stu.id} className="p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#221F1E]">{stu.name}</p>
                  <p className="text-[10px] text-[#726A66]">Roll #{stu.rollNumber}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={maxMarks}
                    aria-label={`Marks for ${stu.name}`}
                    value={effectiveMarks[stu.id] ?? 0}
                    onChange={(e) =>
                      setLocalMarks((prev) => ({
                        ...prev,
                        [stu.id]: Math.max(0, Math.min(maxMarks, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-16 px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-center text-xs font-extrabold"
                  />
                  <span className="text-xs text-[#726A66]">/ {maxMarks}</span>
                </div>
              </div>
            ))}
          </SurfaceCard>

          {summary && (
            <SurfaceCard tone="lavender" className="p-4 grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <p className="text-[#726A66]">Class Average</p>
                <p className="text-base font-extrabold text-[#4933A8]">{summary.avg} / {maxMarks}</p>
              </div>
              <div>
                <p className="text-[#726A66]">Pass / Fail</p>
                <p className="text-base font-extrabold text-[#1F7A44]">
                  {summary.passCount} Pass • <span className="text-[#C82834]">{summary.failCount} Fail</span>
                </p>
              </div>
              <div>
                <p className="text-[#726A66]">Highest</p>
                <p className="font-bold">{summary.highest.stu.name} ({summary.highest.score})</p>
              </div>
              <div>
                <p className="text-[#726A66]">Lowest</p>
                <p className="font-bold">{summary.lowest.stu.name} ({summary.lowest.score})</p>
              </div>
            </SurfaceCard>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="py-3 rounded-2xl bg-white border border-[#EAE3D8] text-xs font-bold text-[#221F1E]"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="py-3 rounded-2xl bg-[#7050E8] text-white text-xs font-bold shadow-sm"
            >
              Publish Marks
            </button>
          </div>
        </>
      ) : (
        /* Class In-Charge View-Only All-Subjects Overview */
        <div className="space-y-3">
          <StatusChip label="View-Only for Other Teachers' Subjects" tone="purple" />
          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {students.map((stu) => {
              const subMarks = db.subjects.map((sub) => {
                const m = db.examMarks.find(
                  (x) => x.studentId === stu.id && x.subjectId === sub.id && x.examType === examType
                );
                return { sub, m };
              });
              const total = subMarks.reduce((s, r) => s + (r.m?.obtainedMarks ?? 0), 0);
              const max = subMarks.reduce((s, r) => s + (r.m?.maxMarks ?? 100), 0);
              return (
                <div key={stu.id} className="p-3.5 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[#221F1E]">{stu.name}</span>
                    <span className="text-xs font-extrabold text-[#7050E8]">{total} / {max}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {subMarks.map(({ sub, m }) => (
                      <span
                        key={sub.id}
                        className="px-2 py-0.5 rounded-lg bg-[#FAF7F2] border border-[#EAE3D8] text-[10px]"
                      >
                        {sub.shortName}: <strong>{m ? m.obtainedMarks : '—'}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </SurfaceCard>
        </div>
      )}
    </div>
  );
};

export const TeacherHomeworkModule: React.FC = () => {
  const { db, actor, mutate } = useSchool();
  const isInCharge = hasRole(actor, 'class_in_charge');
  const [section, setSection] = useState<'mine' | 'class_all'>('mine');
  const [showCreate, setShowCreate] = useState(false);

  const [classId, setClassId] = useState(actor.assignedClassIds[0] ?? 'cls-7-a');
  const [subjectId, setSubjectId] = useState(actor.assignedSubjectIds[0] ?? 'sub-mat');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('2026-11-30');
  const [allowAppSubmission, setAllowAppSubmission] = useState(true);
  const [submissionMode, setSubmissionMode] = useState<'done_only' | 'file_and_done'>('file_and_done');
  const [shareToCommunity, setShareToCommunity] = useState(true);

  const myHomework = db.homework.filter((h) => h.teacherId === actor.id || actor.assignedClassIds.includes(h.classId));
  const inChargeAll = actor.inChargeClassId
    ? db.homework.filter((h) => h.classId === actor.inChargeClassId)
    : [];

  const list = section === 'class_all' && isInCharge ? inChargeAll : myHomework;

  const handleCreate = () => {
    if (!title.trim() || !description.trim()) return;
    const res = mutate(
      (draft, actorId) =>
        svc.createHomework(draft, actorId, {
          classId,
          subjectId,
          title,
          description,
          dueDate,
          allowAppSubmission,
          submissionMode: allowAppSubmission ? submissionMode : 'disabled',
          shareToCommunity,
        }),
      'Homework assigned!'
    );
    if (res) {
      setShowCreate(false);
      setTitle('');
      setDescription('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        {isInCharge ? (
          <SegmentedTabs
            tabs={[
              { id: 'mine', label: 'My Assigned' },
              { id: 'class_all', label: 'Class Tracking' },
            ]}
            activeId={section}
            onChange={(id) => setSection(id as 'mine' | 'class_all')}
          />
        ) : (
          <h3 className="text-sm font-bold text-[#221F1E]">Assigned Homework</h3>
        )}
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-3.5 py-2 rounded-xl bg-[#7050E8] text-white text-xs font-bold flex items-center gap-1 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Create
        </button>
      </div>

      <div className="space-y-3">
        {list.map((hw) => {
          const cls = db.classes.find((c) => c.id === hw.classId);
          const sub = db.subjects.find((s) => s.id === hw.subjectId);
          const subs = Object.values(hw.submissions);
          const doneCount = subs.filter((s) => s.status === 'done' || s.status === 'submitted').length;

          return (
            <SurfaceCard key={hw.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-[#7050E8]">
                    {cls?.displayName} • {sub?.name}
                  </p>
                  <h4 className="text-sm font-bold text-[#221F1E]">{hw.title}</h4>
                </div>
                <StatusChip
                  label={hw.allowAppSubmission ? 'App Submission On' : 'App Submission Off'}
                  tone={hw.allowAppSubmission ? 'green' : 'red'}
                />
              </div>
              <p className="text-xs text-[#5C5552]">{hw.description}</p>
              <div className="flex items-center justify-between pt-2 border-t border-[#EAE3D8] text-[11px] text-[#726A66]">
                <span>Due: {hw.dueDate}</span>
                <span className="font-bold text-[#221F1E]">
                  {doneCount} / {Math.max(subs.length, 1)} completed
                </span>
              </div>
            </SurfaceCard>
          );
        })}
      </div>

      <BottomSheet
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Homework"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.classes
                .filter((c) => actor.assignedClassIds.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>{c.displayName}</option>
                ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.subjects
                .filter((s) => actor.assignedSubjectIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Homework title..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Clear student & parent instructions..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <div>
            <label className="font-semibold text-[#726A66] block mb-1">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
            />
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#EAE3D8]">
            <span className="font-bold">Enable App Submission</span>
            <input
              type="checkbox"
              checked={allowAppSubmission}
              onChange={(e) => setAllowAppSubmission(e.target.checked)}
            />
          </label>

          {allowAppSubmission && (
            <select
              value={submissionMode}
              onChange={(e) => setSubmissionMode(e.target.value as typeof submissionMode)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-semibold"
            >
              <option value="file_and_done">File Upload + Mark Done</option>
              <option value="done_only">Mark Done Only (No upload)</option>
            </select>
          )}

          <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#EAE3D8]">
            <span className="font-bold">Share to Class Community</span>
            <input
              type="checkbox"
              checked={shareToCommunity}
              onChange={(e) => setShareToCommunity(e.target.checked)}
            />
          </label>

          <button
            type="button"
            onClick={handleCreate}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
          >
            Assign Homework
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export const TeacherWeeklyTestModule: React.FC = () => {
  const { db, actor, mutate } = useSchool();
  const [showCreate, setShowCreate] = useState(false);
  const [printedEntryId, setPrintedEntryId] = useState<string | null>(null);
  const [printedScores, setPrintedScores] = useState<Record<string, number>>({});

  const [classId, setClassId] = useState(actor.assignedClassIds[0] ?? 'cls-7-a');
  const [subjectId, setSubjectId] = useState(actor.assignedSubjectIds[0] ?? 'sub-mat');
  const [title, setTitle] = useState('');
  const [noteTitle, setNoteTitle] = useState('Fractions & Decimals (Notes)');
  const [deliveryMode, setDeliveryMode] = useState<'online' | 'printed'>('online');
  const [targetTier, setTargetTier] = useState<'all' | CategoryTier>('all');
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [qPrompt, setQPrompt] = useState('');
  const [qOptA, setQOptA] = useState('Option A');
  const [qOptB, setQOptB] = useState('Option B');
  const [qCorrect, setQCorrect] = useState('Option A');

  const relevantTests = db.assessments.filter(
    (t) =>
      hasRole(actor, 'principal') ||
      t.teacherId === actor.id ||
      actor.assignedClassIds.includes(t.classId)
  );

  const handleCreate = () => {
    if (!title.trim()) return;
    const questions: AssessmentQuestion[] =
      deliveryMode === 'online'
        ? [
            {
              id: `q-${Date.now()}`,
              type: 'mcq',
              prompt: qPrompt.trim() || 'Sample note-based check question',
              options: [qOptA, qOptB],
              correctAnswer: qCorrect,
              marks: 10,
            },
          ]
        : [];

    const res = mutate(
      (draft, actorId) =>
        svc.createAssessment(draft, actorId, {
          classId,
          subjectId,
          kind: 'weekly_test',
          deliveryMode,
          title,
          instructions: `Based on ${noteTitle}.`,
          basedOnNoteTitle: noteTitle,
          targetTier,
          deadline: '2026-11-30T18:00',
          durationMinutes: 20,
          inAppEnabled: deliveryMode === 'online' ? inAppEnabled : false,
          allowLateSubmission: false,
          questions,
          totalMarksOverride: 20,
          shareToCommunity: true,
        }),
      'Weekly test published!'
    );
    if (res) {
      setShowCreate(false);
      setTitle('');
      setQPrompt('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#221F1E]">Weekly Tests & Assessments</h3>
          <p className="text-[11px] text-[#726A66]">Online & printed tests</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-3.5 py-2 rounded-xl bg-[#7050E8] text-white text-xs font-bold flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Create Test
        </button>
      </div>

      <div className="space-y-3">
        {relevantTests.map((t) => {
          const cls = db.classes.find((c) => c.id === t.classId);
          const sub = db.subjects.find((s) => s.id === t.subjectId);
          const attemptCount = Object.keys(t.attempts).length;
          return (
            <SurfaceCard key={t.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-[#7050E8]">
                    {cls?.displayName} • {sub?.name} • Tier: {t.targetTier.toUpperCase()}
                  </span>
                  <h4 className="text-sm font-bold text-[#221F1E]">{t.title}</h4>
                </div>
                <StatusChip
                  label={
                    t.deliveryMode === 'printed'
                      ? 'Printed Paper'
                      : t.inAppEnabled
                        ? 'In-App Enabled'
                        : 'In-App Disabled'
                  }
                  tone={t.inAppEnabled ? 'green' : 'purple'}
                />
              </div>
              <p className="text-xs text-[#726A66]">Source Notes: {t.basedOnNoteTitle}</p>
              <div className="flex items-center justify-between pt-2 border-t border-[#EAE3D8] text-xs">
                <span>
                  {t.deliveryMode === 'printed'
                    ? `${Object.keys(t.printedMarks ?? {}).length} totals entered`
                    : `${attemptCount} student attempts`}
                </span>
                {t.deliveryMode === 'printed' ? (
                  <button
                    type="button"
                    onClick={() => setPrintedEntryId(t.id)}
                    className="px-3 py-1.5 rounded-xl bg-[#F1EDFD] text-[#7050E8] font-bold flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> Enter Total Marks
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      mutate((draft) => {
                        const item = draft.assessments.find((x) => x.id === t.id);
                        if (item) item.inAppEnabled = !item.inAppEnabled;
                      }, `In-app test ${t.inAppEnabled ? 'disabled' : 'enabled'}`)
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#F4EFE6] text-[#221F1E] font-bold"
                  >
                    {t.inAppEnabled ? 'Disable In-App' : 'Enable In-App'}
                  </button>
                )}
              </div>
            </SurfaceCard>
          );
        })}
      </div>

      <BottomSheet
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Weekly Test"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.classes
                .filter((c) => actor.assignedClassIds.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>{c.displayName}</option>
                ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.subjects
                .filter((s) => actor.assignedSubjectIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Weekly Test title (e.g. Week 5 – Fractions)"
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <input
            type="text"
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="Based on lesson notes..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />

          <SegmentedTabs
            tabs={[
              { id: 'online', label: 'Online (In-App)' },
              { id: 'printed', label: 'Printed Paper (Total Only)' },
            ]}
            activeId={deliveryMode}
            onChange={(id) => setDeliveryMode(id as 'online' | 'printed')}
          />

          <div className="grid grid-cols-4 gap-1.5">
            {(['all', 'top', 'middle', 'low'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTargetTier(tier)}
                className={`py-2 rounded-xl font-bold border ${
                  targetTier === tier
                    ? 'bg-[#7050E8] text-white border-[#7050E8]'
                    : 'bg-white border-[#EAE3D8]'
                }`}
              >
                {tier.toUpperCase()}
              </button>
            ))}
          </div>

          {deliveryMode === 'online' && (
            <>
              <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#EAE3D8]">
                <span className="font-bold">Allow In-App Student Attempt</span>
                <input
                  type="checkbox"
                  checked={inAppEnabled}
                  onChange={(e) => setInAppEnabled(e.target.checked)}
                />
              </label>
              <input
                type="text"
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                placeholder="Question 1 prompt..."
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={qOptA}
                  onChange={(e) => setQOptA(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
                />
                <input
                  type="text"
                  value={qOptB}
                  onChange={(e) => setQOptB(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
                />
              </div>
              <select
                value={qCorrect}
                onChange={(e) => setQCorrect(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
              >
                <option value={qOptA}>Correct: {qOptA}</option>
                <option value={qOptB}>Correct: {qOptB}</option>
              </select>
            </>
          )}

          <button
            type="button"
            onClick={handleCreate}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
          >
            Publish Weekly Test
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(printedEntryId)}
        onClose={() => setPrintedEntryId(null)}
        title="Enter Printed Test Marks"
        subtitle="Total marks per student"
      >
        {printedEntryId && (() => {
          const test = db.assessments.find((x) => x.id === printedEntryId);
          if (!test) return null;
          const students = db.students.filter((s) => s.classId === test.classId && s.status === 'active');
          return (
            <div className="space-y-3">
              {students.map((stu) => (
                <div key={stu.id} className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs">
                  <span className="font-bold">{stu.name}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={test.totalMarks}
                      value={printedScores[stu.id] ?? test.printedMarks?.[stu.id] ?? 0}
                      onChange={(e) =>
                        setPrintedScores((p) => ({
                          ...p,
                          [stu.id]: Math.min(test.totalMarks, Math.max(0, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-lg bg-[#FAF7F2] border border-[#EAE3D8] text-center font-bold"
                    />
                    <span className="text-[#726A66]">/ {test.totalMarks}</span>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  const payload: Record<string, number> = {};
                  students.forEach((s) => {
                    payload[s.id] = printedScores[s.id] ?? test.printedMarks?.[s.id] ?? 0;
                  });
                  mutate(
                    (draft, actorId) => svc.enterPrintedTestMarks(draft, actorId, test.id, payload),
                    'Printed test totals saved & tiers updated!'
                  );
                  setPrintedEntryId(null);
                }}
                className="w-full py-3 rounded-2xl bg-[#7050E8] text-white text-xs font-bold"
              >
                Save Printed Marks
              </button>
            </div>
          );
        })()}
      </BottomSheet>
    </div>
  );
};

export const TeacherLessonNotesModule: React.FC = () => {
  const { db, actor, mutate } = useSchool();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [attachTargetId, setAttachTargetId] = useState<string | null>(null);
  const [attachFileName, setAttachFileName] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const myLessons = db.lessonPlans.filter(
    (l) =>
      hasRole(actor, 'principal') ||
      (actor.assignedClassIds.includes(l.classId) && actor.assignedSubjectIds.includes(l.subjectId))
  );

  return (
    <div className="space-y-3">
      {myLessons.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="No subject notes assigned"
          description="Subject notes and study attachments appear here."
        />
      ) : (
        myLessons.map((l) => {
          const cls = db.classes.find((c) => c.id === l.classId);
          const sub = db.subjects.find((s) => s.id === l.subjectId);
          return (
            <SurfaceCard key={l.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-[#7050E8]">
                    {cls?.displayName} • {sub?.name} • Lesson {l.lessonNumber}
                  </span>
                  <h4 className="text-sm font-bold text-[#221F1E]">{l.title}</h4>
                </div>
                <StatusChip
                  label={l.unlockedForParents ? 'Published' : 'Locked'}
                  tone={l.unlockedForParents ? 'green' : 'neutral'}
                  icon={l.unlockedForParents ? undefined : <Lock className="w-3 h-3" />}
                />
              </div>
              <p className="text-xs text-[#5C5552]">{l.notesContent}</p>

              {/* Sample & Uploaded Note Attachments */}
              {l.attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {l.attachments.map((att) => (
                    <button
                      key={att}
                      type="button"
                      onClick={() => setPreviewAttachment(att)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F1EDFD] text-[#4933A8] text-[11px] font-semibold"
                    >
                      <Paperclip className="w-3 h-3" />
                      <span>{att}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EAE3D8]">
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(l.id);
                    setNoteDraft(l.notesContent);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#F4EFE6] text-xs font-bold text-[#221F1E]"
                >
                  Edit Notes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttachTargetId(l.id);
                    setAttachFileName('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#F1EDFD] text-xs font-bold text-[#7050E8] flex items-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" /> Attach File
                </button>
                {l.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() =>
                      mutate(
                        (draft, actorId) => svc.markLessonCompletedAndUnlock(draft, actorId, l.id),
                        'Lesson published to parents!'
                      )
                    }
                    className="ml-auto px-3.5 py-1.5 rounded-xl bg-[#7050E8] text-white text-xs font-bold"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            </SurfaceCard>
          );
        })
      )}

      <BottomSheet
        open={Boolean(editingNoteId)}
        onClose={() => setEditingNoteId(null)}
        title="Edit Subject Notes"
      >
        <div className="space-y-3">
          <textarea
            rows={4}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            className="w-full p-3 rounded-xl bg-white border border-[#EAE3D8] text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!editingNoteId) return;
              mutate(
                (draft, actorId) => svc.markLessonCompletedAndUnlock(draft, actorId, editingNoteId, noteDraft),
                'Lesson notes published!'
              );
              setEditingNoteId(null);
            }}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white text-xs font-bold"
          >
            Save & Publish Notes
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(attachTargetId)}
        onClose={() => setAttachTargetId(null)}
        title="Attach Study File"
      >
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={attachFileName}
            onChange={(e) => setAttachFileName(e.target.value)}
            placeholder="e.g. Ch3_Linear_Equations_Worksheet.pdf"
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <div className="flex flex-wrap gap-1.5">
            {['Worksheet_Practice.pdf', 'Formula_Sheet.pdf', 'Chapter_Diagram.png'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setAttachFileName(sample)}
                className="px-2.5 py-1 rounded-lg bg-[#F4EFE6] text-[11px] font-semibold"
              >
                + {sample}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!attachTargetId || !attachFileName.trim()) return;
              mutate(
                (draft, actorId) => svc.attachFileToLessonNote(draft, actorId, attachTargetId, attachFileName),
                'File attached to lesson notes!'
              );
              setAttachTargetId(null);
            }}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
          >
            Attach to Notes
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(previewAttachment)}
        onClose={() => setPreviewAttachment(null)}
        title={previewAttachment ?? 'Attachment Preview'}
      >
        <div className="p-4 rounded-2xl bg-white border border-[#EAE3D8] space-y-2 text-xs">
          <p className="font-bold flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#7050E8]" />
            {previewAttachment}
          </p>
          <p className="text-[#5C5552]">
            Sample PDF / diagram attachment shared with students and parents for this lesson.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
};

export const TeacherClassTopicsModule: React.FC = () => {
  const { db, actor, mutate } = useSchool();
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [classId, setClassId] = useState(actor.assignedClassIds[0] ?? 'cls-7-a');
  const [subjectId, setSubjectId] = useState(actor.assignedSubjectIds[0] ?? 'sub-mat');
  const [periodNumber, setPeriodNumber] = useState(2);
  const [topicTaught, setTopicTaught] = useState('');
  const [summary, setSummary] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  // Quick Homework from Taught Topic
  const [hwFromTopic, setHwFromTopic] = useState<{
    classId: string;
    subjectId: string;
    topicTaught: string;
  } | null>(null);
  const [hwDesc, setHwDesc] = useState('');
  const [hwDue, setHwDue] = useState('2026-11-30');
  const [hwAppSub, setHwAppSub] = useState(true);

  const visibleTopics = db.dailyTopics.filter(
    (t) =>
      hasRole(actor, 'principal') ||
      t.classId === actor.inChargeClassId ||
      actor.assignedClassIds.includes(t.classId)
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#221F1E]">Class Topics Taught Today</h3>
          <p className="text-[11px] text-[#726A66]">Daily period logs & linked homework</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddTopic(true)}
          className="px-3.5 py-2 rounded-xl bg-[#7050E8] text-white text-xs font-bold flex items-center gap-1 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Add Topic
        </button>
      </div>

      {visibleTopics.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="No topics logged today"
          description="Record what was taught in class today."
        />
      ) : (
        <div className="space-y-3">
          {visibleTopics.map((topic) => {
            const cls = db.classes.find((c) => c.id === topic.classId);
            const sub = db.subjects.find((s) => s.id === topic.subjectId);
            return (
              <SurfaceCard key={topic.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#7050E8]">
                    {cls?.displayName} • {sub?.name} • Period {topic.periodNumber}
                  </span>
                  <span className="text-[#726A66]">{topic.date}</span>
                </div>
                <h4 className="text-sm font-bold text-[#221F1E]">{topic.topicTaught}</h4>
                <p className="text-xs text-[#5C5552]">{topic.summary}</p>
                {topic.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {topic.attachments.map((att) => (
                      <span
                        key={att}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EDFD] text-[#4933A8] text-[11px] font-semibold"
                      >
                        <Paperclip className="w-3 h-3" /> {att}
                      </span>
                    ))}
                  </div>
                )}
                <div className="pt-2 border-t border-[#EAE3D8] flex items-center justify-between">
                  <span className="text-[11px] text-[#726A66]">{topic.teacherName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setHwFromTopic({
                        classId: topic.classId,
                        subjectId: topic.subjectId,
                        topicTaught: topic.topicTaught,
                      });
                      setHwDesc(`Practice questions on: ${topic.topicTaught}`);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#FEF5E4] text-[#9A4E22] text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Homework
                  </button>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={showAddTopic}
        onClose={() => setShowAddTopic(false)}
        title="Add Today’s Taught Topic"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.classes
                .filter((c) => actor.assignedClassIds.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>{c.displayName}</option>
                ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.subjects
                .filter((s) => actor.assignedSubjectIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>
            <select
              value={periodNumber}
              onChange={(e) => setPeriodNumber(Number(e.target.value))}
              className="px-2.5 py-2 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                <option key={p} value={p}>Period {p}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={topicTaught}
            onChange={(e) => setTopicTaught(e.target.value)}
            placeholder="Topic taught today..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Brief class summary..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <input
            type="text"
            value={attachmentName}
            onChange={(e) => setAttachmentName(e.target.value)}
            placeholder="Optional file (e.g. Board_Notes.jpg)"
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <button
            type="button"
            onClick={() => {
              if (!topicTaught.trim()) return;
              const res = mutate(
                (draft, actorId) =>
                  svc.addDailyClassTopic(draft, actorId, {
                    classId,
                    subjectId,
                    date: TODAY_ISO,
                    periodNumber,
                    topicTaught,
                    summary: summary || topicTaught,
                    attachments: attachmentName.trim() ? [attachmentName.trim()] : [],
                  }),
                'Class topic saved!'
              );
              if (res) {
                setShowAddTopic(false);
                setTopicTaught('');
                setSummary('');
                setAttachmentName('');
              }
            }}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
          >
            Save Topic
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(hwFromTopic)}
        onClose={() => setHwFromTopic(null)}
        title="Add Homework from Topic"
        subtitle={hwFromTopic?.topicTaught}
      >
        {hwFromTopic && (
          <div className="space-y-3 text-xs">
            <textarea
              rows={3}
              value={hwDesc}
              onChange={(e) => setHwDesc(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <input
              type="date"
              value={hwDue}
              onChange={(e) => setHwDue(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#EAE3D8]">
              <span className="font-bold">Enable App Submission</span>
              <input
                type="checkbox"
                checked={hwAppSub}
                onChange={(e) => setHwAppSub(e.target.checked)}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                mutate(
                  (draft, actorId) =>
                    svc.createHomework(draft, actorId, {
                      classId: hwFromTopic.classId,
                      subjectId: hwFromTopic.subjectId,
                      title: `HW: ${hwFromTopic.topicTaught}`,
                      description: hwDesc,
                      dueDate: hwDue,
                      allowAppSubmission: hwAppSub,
                      submissionMode: hwAppSub ? 'file_and_done' : 'disabled',
                      shareToCommunity: true,
                    }),
                  'Homework assigned from class topic!'
                );
                setHwFromTopic(null);
              }}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
            >
              Assign Homework
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
