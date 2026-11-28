import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Paperclip,
  Play,
  Unlock,
  Upload,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import * as svc from '@/services/schoolService';
import { AssessmentTest, HomeworkItem, Student } from '@/types/domain';
import {
  BottomSheet,
  CircularProgressRing,
  EmptyState,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
} from '@/components/ui/DesignSystem';

export const ParentAttendanceView: React.FC<{ child: Student }> = ({ child }) => {
  const { db } = useSchool();
  const [selectedMonth, setSelectedMonth] = useState('2026-11');
  const [selectedDate, setSelectedDate] = useState<string | null>('2026-11-26');

  const months = [
    { id: '2026-11', label: 'November 2026', days: 30, startOffset: 0 }, // Nov 1 2026 is Sunday
    { id: '2026-10', label: 'October 2026', days: 31, startOffset: 4 },
    { id: '2026-09', label: 'September 2026', days: 30, startOffset: 2 },
  ];
  const currentMonth = months.find((m) => m.id === selectedMonth) ?? months[0];

  const sessionsForChild = useMemo(
    () =>
      db.attendanceSessions.filter(
        (s) =>
          s.classId === child.classId &&
          s.approvalStatus !== 'declined' &&
          s.date.startsWith(selectedMonth) &&
          s.entries[child.id] !== undefined
      ),
    [db.attendanceSessions, child.classId, child.id, selectedMonth]
  );

  // Build day-by-day summary combining morning + afternoon sessions
  const dayRecords = useMemo(() => {
    const map: Record<string, { am?: string; pm?: string; dayStatus: 'present' | 'absent' | 'half' | 'holiday' }> = {};
    for (let d = 1; d <= currentMonth.days; d++) {
      const iso = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      const am = sessionsForChild.find((s) => s.date === iso && s.session === 'morning')?.entries[child.id];
      const pm = sessionsForChild.find((s) => s.date === iso && s.session === 'afternoon')?.entries[child.id];
      if (!am && !pm) {
        map[iso] = { dayStatus: 'holiday' };
      } else {
        const amOk = am === 'P' || am === 'L';
        const pmOk = pm === 'P' || pm === 'L';
        if (amOk && (!pm || pmOk)) map[iso] = { am, pm, dayStatus: 'present' };
        else if (!amOk && (!pm || !pmOk)) map[iso] = { am, pm, dayStatus: 'absent' };
        else map[iso] = { am, pm, dayStatus: 'half' };
      }
    }
    return map;
  }, [sessionsForChild, currentMonth.days, selectedMonth, child.id]);

  const stats = useMemo(() => {
    const vals = Object.values(dayRecords);
    const present = vals.filter((v) => v.dayStatus === 'present').length;
    const absent = vals.filter((v) => v.dayStatus === 'absent').length;
    const half = vals.filter((v) => v.dayStatus === 'half').length;
    const working = present + absent + half;
    const pct = working > 0 ? Math.round(((present + half * 0.5) / working) * 100) : 100;
    return { present, absent, half, working, pct };
  }, [dayRecords]);

  const selectedDayDetail = selectedDate ? dayRecords[selectedDate] : undefined;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <SegmentedTabs
          tabs={months.map((m) => ({ id: m.id, label: m.label.split(' ')[0] }))}
          activeId={selectedMonth}
          onChange={(id) => {
            setSelectedMonth(id);
            setSelectedDate(null);
          }}
        />
      </div>

      <SurfaceCard className="p-4 flex items-center justify-between gap-4">
        <CircularProgressRing
          percent={stats.pct}
          size={88}
          color="#2E9E5B"
          trackColor="#E5F4EB"
          sublabel="Overall"
        />
        <div className="flex-1 grid grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded-xl bg-[#E9F7EF] text-[#1F7A44]">
            <p className="font-bold text-base">{stats.present}</p>
            <p className="text-[11px]">Present Days</p>
          </div>
          <div className="p-2 rounded-xl bg-[#FEECEE] text-[#C82834]">
            <p className="font-bold text-base">{stats.absent}</p>
            <p className="text-[11px]">Absent Days</p>
          </div>
          <div className="p-2 rounded-xl bg-[#FEF5E4] text-[#B26B09]">
            <p className="font-bold text-base">{stats.half}</p>
            <p className="text-[11px]">Half Days</p>
          </div>
          <div className="p-2 rounded-xl bg-[#F4EFE6] text-[#5C5552]">
            <p className="font-bold text-base">{stats.working}</p>
            <p className="text-[11px]">Working Days</p>
          </div>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#221F1E]">{currentMonth.label}</h3>
          <span className="text-[11px] text-[#726A66]">Tap a date for AM/PM details</span>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#726A66]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: currentMonth.startOffset }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {Array.from({ length: currentMonth.days }).map((_, idx) => {
            const dayNum = idx + 1;
            const iso = `${selectedMonth}-${String(dayNum).padStart(2, '0')}`;
            const rec = dayRecords[iso];
            const isSelected = selectedDate === iso;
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
                onClick={() => setSelectedDate(iso)}
                className={`h-9 rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-all ${cls} ${
                  isSelected ? 'ring-2 ring-[#7050E8] ring-offset-1' : ''
                }`}
              >
                <span>{dayNum}</span>
                <span className="text-[8px] leading-none opacity-80">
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

        <div className="flex flex-wrap gap-3 pt-2 border-t border-[#EAE3D8] text-[11px]">
          <StatusChip label="Present" tone="green" />
          <StatusChip label="Absent" tone="red" />
          <StatusChip label="Half-Day" tone="amber" />
          <StatusChip label="Holiday / No School" tone="neutral" />
        </div>
      </SurfaceCard>

      {selectedDate && selectedDayDetail && (
        <SurfaceCard tone="lavender" className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-[#4933A8]">Date Details: {selectedDate}</h4>
            <StatusChip
              label={
                selectedDayDetail.dayStatus === 'present'
                  ? 'Full Day Present'
                  : selectedDayDetail.dayStatus === 'absent'
                    ? 'Absent'
                    : selectedDayDetail.dayStatus === 'half'
                      ? 'Half Day'
                      : 'Holiday / No School'
              }
              tone={
                selectedDayDetail.dayStatus === 'present'
                  ? 'green'
                  : selectedDayDetail.dayStatus === 'absent'
                    ? 'red'
                    : selectedDayDetail.dayStatus === 'half'
                      ? 'amber'
                      : 'neutral'
              }
            />
          </div>
          {selectedDayDetail.dayStatus !== 'holiday' && (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                <p className="text-[11px] text-[#726A66]">Morning Session (9:00 AM)</p>
                <p className="font-bold mt-0.5">
                  {selectedDayDetail.am === 'P'
                    ? 'Present (P)'
                    : selectedDayDetail.am === 'L'
                      ? 'Late (L)'
                      : 'Absent (A)'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                <p className="text-[11px] text-[#726A66]">Afternoon Session (1:30 PM)</p>
                <p className="font-bold mt-0.5">
                  {selectedDayDetail.pm === 'P'
                    ? 'Present (P)'
                    : selectedDayDetail.pm === 'L'
                      ? 'Late (L)'
                      : selectedDayDetail.pm === 'A'
                        ? 'Absent (A)'
                        : 'Not Recorded'}
                </p>
              </div>
            </div>
          )}
        </SurfaceCard>
      )}
    </div>
  );
};

export const ParentHomeworkView: React.FC<{ child: Student }> = ({ child }) => {
  const { db, mutate } = useSchool();
  const [filter, setFilter] = useState<'active' | 'completed' | 'pending'>('active');
  const [activeHw, setActiveHw] = useState<HomeworkItem | null>(null);
  const [fileName, setFileName] = useState('');
  const [note, setNote] = useState('');

  const classHomework = db.homework.filter((h) => h.classId === child.classId);
  const filtered = classHomework.filter((h) => {
    const sub = h.submissions[child.id];
    const done = sub?.status === 'done' || sub?.status === 'submitted';
    if (filter === 'completed') return done;
    if (filter === 'pending') return !done;
    return h.status === 'active' || !done;
  });

  const handleSubmit = (mode: 'done' | 'submitted') => {
    if (!activeHw) return;
    const res = mutate(
      (draft, actorId) =>
        svc.submitHomeworkAsParent(draft, actorId, activeHw.id, child.id, {
          mode,
          fileName: mode === 'submitted' ? fileName || `${child.name.split(' ')[0]}_homework.pdf` : undefined,
          note: note.trim() || undefined,
        }),
      mode === 'submitted' ? 'Homework uploaded & submitted!' : 'Homework marked as Done!'
    );
    if (res) {
      setActiveHw(null);
      setFileName('');
      setNote('');
    }
  };

  return (
    <div className="space-y-4">
      <SegmentedTabs
        tabs={[
          { id: 'active', label: 'Active' },
          { id: 'pending', label: 'Pending' },
          { id: 'completed', label: 'Completed' },
        ]}
        activeId={filter}
        onChange={(id) => setFilter(id as typeof filter)}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="No homework in this list"
          description={`All ${filter} assignments for ${child.name} are up to date.`}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((hw) => {
            const sub = db.subjects.find((s) => s.id === hw.subjectId);
            const submission = hw.submissions[child.id];
            const isDone = submission?.status === 'done' || submission?.status === 'submitted';
            const linkedLesson = hw.lessonId
              ? db.lessonPlans.find((l) => l.id === hw.lessonId)
              : undefined;

            return (
              <SurfaceCard key={hw.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold text-white mb-1"
                      style={{ backgroundColor: sub?.color ?? '#7050E8' }}
                    >
                      {sub?.name}
                    </span>
                    <h4 className="text-sm font-bold text-[#221F1E]">{hw.title}</h4>
                  </div>
                  <StatusChip
                    label={isDone ? (submission?.status === 'submitted' ? 'Submitted' : 'Done') : `Due ${hw.dueDate}`}
                    tone={isDone ? 'green' : 'amber'}
                  />
                </div>

                <p className="text-xs text-[#5C5552] leading-relaxed">{hw.description}</p>

                {linkedLesson && (
                  <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-[11px] flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#7050E8]" />
                    <span>Related Lesson: <strong>{linkedLesson.title}</strong></span>
                  </div>
                )}

                {hw.attachmentName && (
                  <div className="text-xs text-[#7050E8] font-medium flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{hw.attachmentName}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-[#EAE3D8] flex items-center justify-between gap-2">
                  {!hw.allowAppSubmission ? (
                    <span className="text-[11px] font-semibold text-[#726A66]">
                      Submit in classroom
                    </span>
                  ) : isDone ? (
                    <span className="text-xs font-semibold text-[#1F7A44] flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {submission?.fileName ? `Uploaded: ${submission.fileName}` : 'Completed by parent'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveHw(hw)}
                      className="ml-auto px-4 py-2 rounded-xl bg-[#7050E8] text-white text-xs font-bold active:scale-95"
                    >
                      {hw.submissionMode === 'done_only' ? 'Mark Done' : 'Submit Homework'}
                    </button>
                  )}
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={Boolean(activeHw)}
        onClose={() => setActiveHw(null)}
        title="Submit Homework"
        subtitle={activeHw?.title}
      >
        {activeHw && (
          <div className="space-y-4">
            {activeHw.submissionMode === 'file_and_done' && (
              <div className="p-4 rounded-2xl border-2 border-dashed border-[#7050E8]/40 bg-[#F4F0FD] text-center space-y-2">
                <Upload className="w-7 h-7 text-[#7050E8] mx-auto" />
                <p className="text-xs font-bold text-[#221F1E]">Upload your child’s work (PDF, Image or Document)</p>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="e.g. aarav_fractions_page1.jpg"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#DCD3FA] text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleSubmit('submitted')}
                  className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white text-xs font-bold"
                >
                  Upload & Submit Work
                </button>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#5C5552] block">Optional Parent Note</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Completed at home under supervision"
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => handleSubmit('done')}
              className="w-full py-3 rounded-xl bg-[#2E9E5B] text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              Mark as Completed (Done)
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

export const ParentLessonsView: React.FC<{ child: Student }> = ({ child }) => {
  const { db } = useSchool();
  const [notesTab, setNotesTab] = useState<'subject_notes' | 'class_topics'>('subject_notes');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [previewFile, setPreviewFile] = useState<string | null>(null);

  const lessons = db.lessonPlans
    .filter((l) => l.classId === child.classId && (selectedSubject === 'all' || l.subjectId === selectedSubject))
    .sort((a, b) => a.lessonNumber - b.lessonNumber);

  const dailyTopics = db.dailyTopics.filter(
    (t) => t.classId === child.classId && (selectedSubject === 'all' || t.subjectId === selectedSubject)
  );

  const unlockedCount = lessons.filter((l) => l.unlockedForParents).length;
  const pct = lessons.length > 0 ? Math.round((unlockedCount / lessons.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <SegmentedTabs
        tabs={[
          { id: 'subject_notes', label: 'Subject Notes' },
          { id: 'class_topics', label: 'Today in Class' },
        ]}
        activeId={notesTab}
        onChange={(id) => setNotesTab(id as 'subject_notes' | 'class_topics')}
      />

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedSubject('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
            selectedSubject === 'all'
              ? 'bg-[#7050E8] text-white border-[#7050E8]'
              : 'bg-white text-[#5C5552] border-[#EAE3D8]'
          }`}
        >
          All Subjects
        </button>
        {db.subjects.map((sub) => (
          <button
            key={sub.id}
            type="button"
            onClick={() => setSelectedSubject(sub.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
              selectedSubject === sub.id
                ? 'bg-[#7050E8] text-white border-[#7050E8]'
                : 'bg-white text-[#5C5552] border-[#EAE3D8]'
            }`}
          >
            {sub.shortName}
          </button>
        ))}
      </div>

      {notesTab === 'subject_notes' ? (
        <>
          <SurfaceCard tone="lavender" className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#4933A8]">Lesson Progress</p>
              <p className="text-[11px] text-[#5C5552] mt-0.5">
                {unlockedCount} of {lessons.length} lessons completed
              </p>
            </div>
            <span className="text-lg font-extrabold text-[#7050E8]">{pct}%</span>
          </SurfaceCard>

          {lessons.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="No subject notes yet"
              description="Notes appear here once your child’s teacher shares them."
            />
          ) : (
            <div className="space-y-3">
              {lessons.map((l) => {
                const sub = db.subjects.find((s) => s.id === l.subjectId);
                const isUnlocked = l.unlockedForParents && l.notesPublished;
                return (
                  <SurfaceCard key={l.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-[#7050E8]">
                          {sub?.name} • Lesson {l.lessonNumber}
                        </span>
                        <h4 className="text-sm font-bold text-[#221F1E] mt-0.5">{l.title}</h4>
                      </div>
                      <StatusChip
                        label={l.status === 'completed' ? 'Completed' : isUnlocked ? 'In Progress' : 'Locked'}
                        tone={l.status === 'completed' ? 'green' : isUnlocked ? 'purple' : 'neutral'}
                        icon={isUnlocked ? undefined : <Lock className="w-3 h-3" />}
                      />
                    </div>

                    {isUnlocked ? (
                      <>
                        <p className="text-xs text-[#5C5552] bg-[#FAF7F2] p-3 rounded-xl border border-[#EAE3D8]">
                          {l.notesContent}
                        </p>
                        {l.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {l.attachments.map((att) => (
                              <button
                                key={att}
                                type="button"
                                onClick={() => setPreviewFile(att)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1EDFD] text-[#4933A8] text-[11px] font-semibold hover:bg-[#E4DCFC]"
                              >
                                <Paperclip className="w-3 h-3" />
                                {att}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-[#726A66]">Upcoming lesson</p>
                    )}
                  </SurfaceCard>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3">
          {dailyTopics.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-6 h-6" />}
              title="No class topics recorded today"
              description="Topics covered in each period appear here."
            />
          ) : (
            dailyTopics.map((topic) => {
              const sub = db.subjects.find((s) => s.id === topic.subjectId);
              return (
                <SurfaceCard key={topic.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#7050E8]">
                      {sub?.name} • Period {topic.periodNumber}
                    </span>
                    <span className="text-[#726A66]">{topic.date}</span>
                  </div>
                  <h4 className="text-sm font-bold text-[#221F1E]">{topic.topicTaught}</h4>
                  <p className="text-xs text-[#5C5552]">{topic.summary}</p>
                  <p className="text-[11px] text-[#726A66]">By {topic.teacherName}</p>
                  {topic.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {topic.attachments.map((att) => (
                        <button
                          key={att}
                          type="button"
                          onClick={() => setPreviewFile(att)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EDFD] text-[#4933A8] text-[11px] font-semibold"
                        >
                          <Paperclip className="w-3 h-3" />
                          {att}
                        </button>
                      ))}
                    </div>
                  )}
                </SurfaceCard>
              );
            })
          )}
        </div>
      )}

      <BottomSheet
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile ?? 'Attachment'}
        subtitle="Class study material"
      >
        <div className="p-4 rounded-2xl bg-white border border-[#EAE3D8] space-y-2 text-xs">
          <p className="font-bold text-[#221F1E] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#7050E8]" />
            {previewFile}
          </p>
          <p className="text-[#5C5552] leading-relaxed">
            Sample study sheet attached by your child’s subject teacher for revision and practice.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
};

export const ParentWeeklyTestPlayer: React.FC<{
  test: AssessmentTest;
  child: Student;
  onClose: () => void;
}> = ({ test, child, onClose }) => {
  const { mutate } = useSchool();
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const existingAttempt = test.attempts[child.id];

  const handleSubmit = () => {
    const res = mutate(
      (draft, actorId) => svc.attemptAssessmentAsParent(draft, actorId, test.id, child.id, answers),
      'Weekly test submitted!'
    );
    if (res) onClose();
  };

  return (
    <div className="space-y-4">
      <SurfaceCard tone="lavender" className="p-4 space-y-1">
        <p className="text-xs font-bold text-[#4933A8]">Based on: {test.basedOnNoteTitle}</p>
        <p className="text-xs text-[#5C5552]">{test.instructions}</p>
        <div className="flex gap-3 pt-1 text-[11px] font-semibold text-[#726A66]">
          <span>Duration: {test.durationMinutes} mins</span>
          <span>Total Marks: {test.totalMarks}</span>
        </div>
      </SurfaceCard>

      {existingAttempt ? (
        <SurfaceCard tone="green" className="p-4 space-y-2">
          <h4 className="text-sm font-bold text-[#1F7A44]">Test Submitted</h4>
          <p className="text-xs text-[#221F1E]">
            Auto-graded score: <strong>{existingAttempt.autoScore} / {existingAttempt.maxMarks}</strong> ({existingAttempt.gradingStatus.replace('_', ' ')})
          </p>
        </SurfaceCard>
      ) : (
        <div className="space-y-3">
          {test.questions.map((q, idx) => (
            <SurfaceCard key={q.id} className="p-4 space-y-2.5">
              <div className="flex justify-between gap-2">
                <span className="text-xs font-bold text-[#7050E8]">
                  Q{idx + 1} • {q.type.replace('_', ' ').toUpperCase()}
                </span>
                <span className="text-xs font-semibold text-[#726A66]">{q.marks} marks</span>
              </div>
              <p className="text-sm font-semibold text-[#221F1E]">{q.prompt}</p>

              {q.type === 'mcq' && q.options && (
                <div className="space-y-2">
                  {q.options.map((opt) => (
                    <label
                      key={opt}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                        answers[q.id] === opt
                          ? 'bg-[#F1EDFD] border-[#7050E8] text-[#4933A8]'
                          : 'bg-[#FAF7F2] border-[#EAE3D8]'
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        value={opt}
                        checked={answers[q.id] === opt}
                        onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              {q.type === 'fill_blank' && (
                <input
                  type="text"
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                  placeholder="Type your exact answer..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs"
                />
              )}

              {q.type === 'qa' && (
                <textarea
                  rows={3}
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                  placeholder="Write your short answer..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs"
                />
              )}
            </SurfaceCard>
          ))}

          <button
            type="button"
            onClick={handleSubmit}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md"
          >
            <Play className="w-4 h-4" />
            Submit Weekly Test
          </button>
        </div>
      )}
    </div>
  );
};

export const ParentScheduleView: React.FC<{ child: Student }> = ({ child }) => {
  const { db } = useSchool();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState('2026-11-27');
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  // Build full 6-day Mon–Sat week around Monday 2026-11-23 + weekOffset * 7
  const weekDays = useMemo(() => {
    const baseMonday = new Date('2026-11-23T00:00:00');
    baseMonday.setDate(baseMonday.getDate() + weekOffset * 7);
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return dayNames.map((name, idx) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + idx);
      const iso = d.toISOString().slice(0, 10);
      return { iso, dayName: name, dayNum: d.getDate(), isToday: iso === '2026-11-27' };
    });
  }, [weekOffset]);

  const dayOfWeek = svc.getDayOfWeekFromIso(selectedDate);
  const slots = db.timetableSlots
    .filter((s) => s.classId === child.classId && s.dayOfWeek === dayOfWeek)
    .sort((a, b) => a.periodNumber - b.periodNumber);

  return (
    <div className="space-y-4">
      {/* Week Header + Full Mon–Sat Day Selector */}
      <SurfaceCard className="p-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => {
              const next = weekOffset - 1;
              setWeekOffset(next);
              const d = new Date('2026-11-23T00:00:00');
              d.setDate(d.getDate() + next * 7);
              setSelectedDate(d.toISOString().slice(0, 10));
            }}
            className="px-2.5 py-1 rounded-xl bg-[#F4EFE6] font-bold text-[#221F1E]"
          >
            ← Prev Week
          </button>
          <span className="font-extrabold text-[#221F1E]">
            {weekDays[0].iso.slice(5)} – {weekDays[5].iso.slice(5)}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = weekOffset + 1;
              setWeekOffset(next);
              const d = new Date('2026-11-23T00:00:00');
              d.setDate(d.getDate() + next * 7);
              setSelectedDate(d.toISOString().slice(0, 10));
            }}
            className="px-2.5 py-1 rounded-xl bg-[#F4EFE6] font-bold text-[#221F1E]"
          >
            Next Week →
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {weekDays.map((d) => {
            const active = selectedDate === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDate(d.iso)}
                className={`py-2 rounded-xl text-center border transition-all ${
                  active
                    ? 'bg-[#7050E8] text-white border-[#7050E8]'
                    : d.isToday
                      ? 'bg-[#F1EDFD] text-[#4933A8] border-[#DCD3FA]'
                      : 'bg-[#FAF7F2] text-[#5C5552] border-[#EAE3D8]'
                }`}
              >
                <p className="text-[10px] font-semibold leading-none">{d.dayName}</p>
                <p className="text-xs font-extrabold mt-1 leading-none">{d.dayNum}</p>
              </button>
            );
          })}
        </div>
      </SurfaceCard>

      {slots.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-6 h-6" />}
          title="No periods scheduled"
          description="Holiday or no timetable slots for this day."
        />
      ) : (
        <div className="space-y-2.5">
          {slots.map((slot) => {
            const sub = db.subjects.find((s) => s.id === slot.subjectId);
            const subAssignment = db.substitutes.find(
              (sb) =>
                sb.date === selectedDate &&
                sb.classId === child.classId &&
                sb.periodNumber === slot.periodNumber
            );
            const effectiveTeacher = db.users.find(
              (u) => u.id === (subAssignment?.substituteTeacherId ?? slot.teacherId)
            );
            const taughtNote = db.dailyTopics.find(
              (t) =>
                t.classId === child.classId &&
                t.date === selectedDate &&
                t.periodNumber === slot.periodNumber
            );

            return (
              <SurfaceCard
                key={slot.id}
                className={`p-3.5 space-y-2 ${
                  subAssignment ? 'border-[#DC3F4A] bg-[#FFF7F8]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-extrabold ${
                        subAssignment
                          ? 'bg-[#FEECEE] text-[#C82834]'
                          : 'bg-[#F1EDFD] text-[#7050E8]'
                      }`}
                    >
                      P{slot.periodNumber}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#221F1E]">{sub?.name}</p>
                      <p className="text-[11px] text-[#726A66]">
                        {effectiveTeacher?.name} • {slot.room}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-[#221F1E] flex items-center gap-1 justify-end">
                      <Clock className="w-3 h-3 text-[#726A66]" />
                      {slot.startTime}–{slot.endTime}
                    </p>
                    {subAssignment && <StatusChip label="Substitute" tone="red" />}
                  </div>
                </div>

                {taughtNote && (
                  <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#7050E8]">Taught Today</span>
                      <span className="text-[10px] text-[#726A66]">{taughtNote.teacherName}</span>
                    </div>
                    <p className="font-bold text-[#221F1E]">{taughtNote.topicTaught}</p>
                    <p className="text-[#5C5552]">{taughtNote.summary}</p>
                    {taughtNote.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {taughtNote.attachments.map((att) => (
                          <button
                            key={att}
                            type="button"
                            onClick={() => setPreviewAttachment(att)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EDFD] text-[#4933A8] text-[11px] font-semibold"
                          >
                            <Paperclip className="w-3 h-3" /> {att}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </SurfaceCard>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={Boolean(previewAttachment)}
        onClose={() => setPreviewAttachment(null)}
        title={previewAttachment ?? 'Attachment'}
      >
        <div className="p-4 rounded-2xl bg-white border border-[#EAE3D8] space-y-2 text-xs">
          <p className="font-bold flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#7050E8]" />
            {previewAttachment}
          </p>
          <p className="text-[#5C5552]">Class notes file shared by your child’s teacher.</p>
        </div>
      </BottomSheet>
    </div>
  );
};
