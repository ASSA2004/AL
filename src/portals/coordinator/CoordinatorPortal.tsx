import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  FileText,
  Home,
  Megaphone,
  MessageSquarePlus,
  MoreHorizontal,
  Plus,
  RefreshCw,
  UserCheck,
  Users,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import { TODAY_ISO } from '@/data/seedData';
import * as svc from '@/services/schoolService';
import { PeriodSlot } from '@/types/domain';
import { AppShell, NavItem } from '@/components/shell/AppShell';
import {
  AvatarBadge,
  BottomSheet,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
} from '@/components/ui/DesignSystem';

type CoordTab = 'home' | 'classes' | 'staff' | 'timetable' | 'more';
type CoordMorePage = null | 'exams' | 'circulars' | 'calendar' | 'remarks';

export const CoordinatorPortal: React.FC = () => {
  const { db, actor, mutate, notify } = useSchool();
  const [activeTab, setActiveTab] = useState<CoordTab>('home');
  const [morePage, setMorePage] = useState<CoordMorePage>(null);

  // Substitute Bottom Sheet state
  const [subTargetSlot, setSubTargetSlot] = useState<PeriodSlot | null>(null);
  const [selectedStaffDetailId, setSelectedStaffDetailId] = useState<string | null>(null);

  // Timetable management state
  const [ttMode, setTtMode] = useState<'class' | 'teacher' | 'student'>('class');
  const [ttClassId, setTtClassId] = useState('cls-7-a');
  const [ttTeacherId, setTtTeacherId] = useState('teacher-karthik');
  const [ttStudentId, setTtStudentId] = useState('stu-aarav');
  const [editingSlot, setEditingSlot] = useState<PeriodSlot | null>(null);
  const [editSubjectId, setEditSubjectId] = useState('sub-mat');
  const [editTeacherId, setEditTeacherId] = useState('teacher-karthik');

  // Class teacher assignment state
  const [selectedClassForAssign, setSelectedClassForAssign] = useState('cls-7-a');
  const [assignSubId, setAssignSubId] = useState('sub-mat');
  const [assignTeacherId, setAssignTeacherId] = useState('teacher-karthik');

  // More: Circular / Event / Exam / Remark forms
  const [circTitle, setCircTitle] = useState('');
  const [circAudience, setCircAudience] = useState<'teachers' | 'students' | 'all'>('students');
  const [circDesc, setCircDesc] = useState('');
  const [calKind, setCalKind] = useState<'event' | 'holiday'>('event');
  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState('2026-12-08');
  const [remarkTargetId, setRemarkTargetId] = useState('stu-aarav');
  const [remarkText, setRemarkText] = useState('');
  const [examSubjectId, setExamSubjectId] = useState('sub-mat');
  const [examDate, setExamDate] = useState('2026-12-22');

  const todayDayOfWeek = svc.getDayOfWeekFromIso(TODAY_ISO);
  const absentTodayRecords = db.staffAttendance.filter(
    (sa) => sa.date === TODAY_ISO && (sa.status === 'absent' || sa.status === 'on_leave')
  );
  const absentIds = new Set(absentTodayRecords.map((a) => a.staffId));

  // Uncovered periods for absent teachers today
  const affectedSlots = db.timetableSlots.filter(
    (slot) => slot.dayOfWeek === todayDayOfWeek && absentIds.has(slot.teacherId)
  );
  const uncoveredSlots = affectedSlots.filter(
    (slot) =>
      !db.substitutes.some(
        (sub) =>
          sub.date === TODAY_ISO &&
          sub.classId === slot.classId &&
          sub.periodNumber === slot.periodNumber
      )
  );

  const availableSubstitutesForSheet = useMemo(() => {
    if (!subTargetSlot) return [];
    return svc.getAvailableSubstitutesForPeriod(
      db,
      TODAY_ISO,
      subTargetSlot.periodNumber,
      subTargetSlot.subjectId
    );
  }, [db, subTargetSlot]);

  const scopedClasses = useMemo(() => {
    if (!actor.coordinatorClassIds || actor.coordinatorClassIds.length === 0) return db.classes;
    return db.classes.filter((c) => actor.coordinatorClassIds?.includes(c.id));
  }, [db.classes, actor.coordinatorClassIds]);

  const navItems: NavItem[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'classes', label: 'Classes', icon: <Users className="w-5 h-5" /> },
    { id: 'staff', label: 'Staff', icon: <UserCheck className="w-5 h-5" />, badge: uncoveredSlots.length },
    { id: 'timetable', label: 'Timetable', icon: <Clock className="w-5 h-5" /> },
    { id: 'more', label: 'More', icon: <MoreHorizontal className="w-5 h-5" /> },
  ];

  const handleTabChange = (tab: string) => {
    setMorePage(null);
    setActiveTab(tab as CoordTab);
  };

  const title = morePage
    ? morePage === 'exams'
      ? 'Examination Timetable'
      : morePage === 'circulars'
        ? 'Create Circulars'
        : morePage === 'calendar'
          ? 'Academic Calendar & Events'
          : 'Remarks & Teacher Reminders'
    : activeTab === 'home'
      ? 'Coordinator Dashboard'
      : activeTab === 'classes'
        ? 'Class & Subject Assignment'
        : activeTab === 'staff'
          ? 'Staff & Substitutions'
          : activeTab === 'timetable'
            ? 'Timetable Manager'
            : 'Coordinator Tools';

  return (
    <AppShell
      title={title}
      subtitle={`${actor.name} • Academic Coordinator`}
      canGoBack={Boolean(morePage)}
      onBack={() => setMorePage(null)}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      {/* MORE SUBPAGES */}
      {morePage === 'exams' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 space-y-2.5 text-xs">
            <h4 className="font-bold text-[#221F1E]">Add Exam Timetable Entry (Class VII-A)</h4>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={examSubjectId}
                onChange={(e) => setExamSubjectId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
              >
                {db.subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                mutate(
                  (draft, actorId) =>
                    svc.addExamScheduleItem(draft, actorId, {
                      examName: 'Half-Yearly Exam 2026',
                      classId: 'cls-7-a',
                      subjectId: examSubjectId,
                      date: examDate,
                      startTime: '09:30',
                      endTime: '12:00',
                      invigilatorId: 'teacher-karthik',
                      instructions: 'Bring stationery and ID card.',
                      status: 'pending',
                    }),
                  'Exam timetable entry submitted for Principal approval!'
                )
              }
              className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
            >
              Add to Exam Timetable
            </button>
          </SurfaceCard>

          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {db.examSchedules.map((ex) => {
              const sub = db.subjects.find((s) => s.id === ex.subjectId);
              const inv = db.users.find((u) => u.id === ex.invigilatorId);
              return (
                <div key={ex.id} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold">{sub?.name} ({ex.examName})</p>
                    <p className="text-[11px] text-[#726A66]">{ex.date} • {ex.startTime}–{ex.endTime} • Inv: {inv?.name}</p>
                  </div>
                  <StatusChip label={ex.status} tone={ex.status === 'published' ? 'green' : 'amber'} />
                </div>
              );
            })}
          </SurfaceCard>
        </div>
      )}

      {morePage === 'circulars' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 space-y-3 text-xs">
            <h4 className="font-bold text-[#221F1E]">Draft & Submit Circular</h4>
            <input
              type="text"
              value={circTitle}
              onChange={(e) => setCircTitle(e.target.value)}
              placeholder="Circular title..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
            <SegmentedTabs
              tabs={[
                { id: 'teachers', label: 'Teachers' },
                { id: 'students', label: 'Students' },
                { id: 'all', label: 'Both' },
              ]}
              activeId={circAudience}
              onChange={(id) => setCircAudience(id as typeof circAudience)}
            />
            <textarea
              rows={3}
              value={circDesc}
              onChange={(e) => setCircDesc(e.target.value)}
              placeholder="Circular message..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (!circTitle.trim() || !circDesc.trim()) return;
                mutate(
                  (draft, actorId) =>
                    svc.createEventOrCircular(draft, actorId, {
                      kind: 'circular',
                      title: circTitle,
                      description: circDesc,
                      date: TODAY_ISO,
                      audience: circAudience,
                    }),
                  'Circular submitted for Principal approval!'
                );
                setCircTitle('');
                setCircDesc('');
              }}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
            >
              Submit Circular for Approval
            </button>
          </SurfaceCard>

          <div className="space-y-2">
            {db.eventsAndCirculars
              .filter((e) => e.kind === 'circular')
              .map((c) => (
                <SurfaceCard key={c.id} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold">{c.title}</p>
                    <p className="text-[11px] text-[#726A66]">Audience: {c.audience} • {c.date}</p>
                  </div>
                  <StatusChip
                    label={c.status}
                    tone={c.status === 'published' ? 'green' : c.status === 'pending' ? 'amber' : 'red'}
                  />
                </SurfaceCard>
              ))}
          </div>
        </div>
      )}

      {morePage === 'calendar' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 space-y-3 text-xs">
            <h4 className="font-bold text-[#221F1E]">Add Event / Holiday / Leave Announcement</h4>
            <SegmentedTabs
              tabs={[
                { id: 'event', label: 'School Event' },
                { id: 'holiday', label: 'Holiday' },
              ]}
              activeId={calKind}
              onChange={(id) => setCalKind(id as 'event' | 'holiday')}
            />
            <input
              type="text"
              value={calTitle}
              onChange={(e) => setCalTitle(e.target.value)}
              placeholder="Title (e.g. Science Exhibition)"
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
            <input
              type="date"
              value={calDate}
              onChange={(e) => setCalDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (!calTitle.trim()) return;
                mutate(
                  (draft, actorId) =>
                    svc.createEventOrCircular(draft, actorId, {
                      kind: calKind,
                      title: calTitle,
                      description: `${calKind === 'holiday' ? 'School Holiday' : 'School Event'} scheduled on ${calDate}.`,
                      date: calDate,
                      audience: 'all',
                    }),
                  'Calendar item submitted for Principal approval!'
                );
                setCalTitle('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
            >
              Submit Calendar Update
            </button>
          </SurfaceCard>
        </div>
      )}

      {morePage === 'remarks' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 space-y-3 text-xs">
            <h4 className="font-bold text-[#221F1E]">Add Student Remark</h4>
            <select
              value={remarkTargetId}
              onChange={(e) => setRemarkTargetId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
            >
              {db.students.filter((s) => s.status === 'active').map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <textarea
              rows={2}
              value={remarkText}
              onChange={(e) => setRemarkText(e.target.value)}
              placeholder="Enter observation or remark..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (!remarkText.trim()) return;
                mutate((draft) => {
                  const stu = draft.students.find((s) => s.id === remarkTargetId);
                  if (!stu) return;
                  draft.remarks.unshift({
                    id: `rem-${Date.now()}`,
                    schoolId: draft.config.id,
                    classId: stu.classId,
                    studentId: stu.id,
                    authorId: actor.id,
                    authorName: actor.name,
                    authorRole: 'Academic Coordinator',
                    text: remarkText.trim(),
                    createdAt: new Date().toISOString(),
                  });
                }, 'Remark recorded!');
                setRemarkText('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
            >
              Save Remark
            </button>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 1: HOME */}
      {!morePage && activeTab === 'home' && (
        <div className="space-y-4">
          <SurfaceCard tone="peach" className="p-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#221F1E]">
                Hello, {actor.name}! 👋
              </h2>
              <p className="text-xs text-[#726A66]">
                {TODAY_ISO} • {uncoveredSlots.length} uncovered periods need substitute
              </p>
            </div>
            <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} size="lg" />
          </SurfaceCard>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <SurfaceCard
              onClick={() => setActiveTab('staff')}
              className="p-3 bg-[#FEECEE] border-[#F8CBD0]"
            >
              <p className="text-xl font-extrabold text-[#C82834]">{absentTodayRecords.length}</p>
              <p className="text-[11px] font-semibold text-[#5C5552]">Teachers Absent</p>
            </SurfaceCard>
            <SurfaceCard
              onClick={() => setActiveTab('staff')}
              tone="lavender"
              className="p-3"
            >
              <p className="text-xl font-extrabold text-[#7050E8]">{uncoveredSlots.length}</p>
              <p className="text-[11px] font-semibold text-[#5C5552]">Uncovered Periods</p>
            </SurfaceCard>
            <SurfaceCard
              onClick={() => setActiveTab('timetable')}
              tone="green"
              className="p-3"
            >
              <p className="text-xl font-extrabold text-[#1F7A44]">{db.substitutes.length}</p>
              <p className="text-[11px] font-semibold text-[#5C5552]">Assigned Subs</p>
            </SurfaceCard>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Substitute', icon: <RefreshCw className="w-5 h-5 text-[#DC3F4A]" />, bg: 'bg-[#FEECEE]', onClick: () => setActiveTab('staff') },
              { label: 'Timetable', icon: <Clock className="w-5 h-5 text-[#7050E8]" />, bg: 'bg-[#F1EDFD]', onClick: () => setActiveTab('timetable') },
              { label: 'Assign', icon: <Users className="w-5 h-5 text-[#2E9E5B]" />, bg: 'bg-[#E9F7EF]', onClick: () => setActiveTab('classes') },
              { label: 'Circulars', icon: <Megaphone className="w-5 h-5 text-[#D98A16]" />, bg: 'bg-[#FEF5E4]', onClick: () => { setActiveTab('more'); setMorePage('circulars'); } },
            ].map((qa) => (
              <button
                key={qa.label}
                type="button"
                onClick={qa.onClick}
                className="p-2.5 rounded-2xl bg-white border border-[#EAE3D8] flex flex-col items-center gap-1.5"
              >
                <div className={`w-9 h-9 rounded-xl ${qa.bg} flex items-center justify-center`}>{qa.icon}</div>
                <span className="text-[10px] font-bold text-[#221F1E]">{qa.label}</span>
              </button>
            ))}
          </div>

          {/* Action Required: Uncovered Periods */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#221F1E]">Action Required</h3>
            {uncoveredSlots.length === 0 ? (
              <SurfaceCard tone="green" className="p-4 flex items-center gap-2.5 text-xs font-bold text-[#1F7A44]">
                <CheckCircle2 className="w-5 h-5" />
                <span>All absent teacher periods are covered today!</span>
              </SurfaceCard>
            ) : (
              uncoveredSlots.map((slot) => {
                const cls = db.classes.find((c) => c.id === slot.classId);
                const sub = db.subjects.find((s) => s.id === slot.subjectId);
                const orig = db.users.find((u) => u.id === slot.teacherId);
                return (
                  <SurfaceCard key={slot.id} className="p-3.5 bg-[#FFF7F8] border-[#F8CBD0] flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#DC3F4A]" />
                        <span className="text-xs font-extrabold text-[#C82834]">
                          {cls?.displayName} • Period {slot.periodNumber} ({slot.startTime})
                        </span>
                      </div>
                      <p className="text-xs text-[#221F1E] mt-0.5">
                        {sub?.name} • {orig?.name} (Absent)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTargetSlot(slot)}
                      className="px-3 py-2 rounded-xl bg-[#7050E8] text-white text-xs font-bold shrink-0"
                    >
                      Assign Sub
                    </button>
                  </SurfaceCard>
                );
              })
            )}
          </div>

          {/* Teacher Compliance Reminder Card */}
          <SurfaceCard className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#221F1E]">Lesson Notes & Attendance Check</p>
              <p className="text-[11px] text-[#726A66]">
                1 pending afternoon attendance reminder for Class VII-B
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                mutate((draft) => {
                  draft.notifications.unshift({
                    id: `not-${Date.now()}`,
                    schoolId: draft.config.id,
                    userId: 'teacher-karthik',
                    title: 'Coordinator Reminder',
                    body: 'Please submit afternoon attendance & lesson notes before 4:00 PM.',
                    category: 'reminder',
                    createdAt: new Date().toISOString(),
                    read: false,
                  });
                }, 'Reminder sent to teacher!')
              }
              className="px-3 py-2 rounded-xl bg-[#F1EDFD] text-[#7050E8] text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" /> Remind
            </button>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 2: CLASSES & TEACHER ASSIGNMENT */}
      {!morePage && activeTab === 'classes' && (
        <div className="space-y-4">
          <select
            value={selectedClassForAssign}
            onChange={(e) => setSelectedClassForAssign(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
          >
            {scopedClasses.map((c) => (
              <option key={c.id} value={c.id}>{c.displayName} ({c.totalStrength} Students)</option>
            ))}
          </select>

          <SurfaceCard className="p-4 space-y-3 text-xs">
            <h4 className="font-bold text-[#221F1E]">Assign Subject Teacher</h4>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={assignSubId}
                onChange={(e) => setAssignSubId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
              >
                {db.subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select
                value={assignTeacherId}
                onChange={(e) => setAssignTeacherId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
              >
                {db.users
                  .filter((u) => u.roles.includes('teacher') && u.status === 'active')
                  .map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                mutate((draft) => {
                  const t = draft.users.find((u) => u.id === assignTeacherId);
                  if (!t) return;
                  if (!t.assignedClassIds.includes(selectedClassForAssign)) {
                    t.assignedClassIds.push(selectedClassForAssign);
                  }
                  if (!t.assignedSubjectIds.includes(assignSubId)) {
                    t.assignedSubjectIds.push(assignSubId);
                  }
                }, 'Teacher assignment updated!')
              }
              className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
            >
              Update Subject Assignment
            </button>
          </SurfaceCard>

          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {db.subjects.map((sub) => {
              const assigned = db.users.find(
                (u) => u.assignedClassIds.includes(selectedClassForAssign) && u.assignedSubjectIds.includes(sub.id)
              );
              return (
                <div
                  key={sub.id}
                  onClick={() => {
                    const assigned = db.users.find(
                      (u) => u.assignedClassIds.includes(selectedClassForAssign) && u.assignedSubjectIds.includes(sub.id)
                    );
                    if (assigned) setSelectedStaffDetailId(assigned.id);
                  }}
                  className="p-3.5 flex items-center justify-between text-xs cursor-pointer hover:bg-[#FAF7F2]"
                >
                  <span className="font-bold">{sub.name}</span>
                  <span className="text-[#726A66]">{assigned?.name ?? 'Unassigned'}</span>
                </div>
              );
            })}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 3: STAFF & SUBSTITUTE MANAGEMENT */}
      {!morePage && activeTab === 'staff' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 space-y-2.5">
            <h4 className="text-xs font-bold text-[#221F1E]">Absent Staff Today ({TODAY_ISO})</h4>
            {absentTodayRecords.map((rec) => {
              const teacher = db.users.find((u) => u.id === rec.staffId);
              const myAffected = affectedSlots.filter((s) => s.teacherId === rec.staffId);
              return (
                <div key={rec.id} className="p-3 rounded-xl bg-[#FEECEE] border border-[#F8CBD0] space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#221F1E]">{teacher?.name}</p>
                      <p className="text-[11px] text-[#726A66]">{rec.leaveReason}</p>
                    </div>
                    <StatusChip label="Absent" tone="red" />
                  </div>
                  <div className="space-y-1.5">
                    {myAffected.map((slot) => {
                      const cls = db.classes.find((c) => c.id === slot.classId);
                      const sub = db.subjects.find((s) => s.id === slot.subjectId);
                      const assignedSub = db.substitutes.find(
                        (sb) =>
                          sb.date === TODAY_ISO &&
                          sb.classId === slot.classId &&
                          sb.periodNumber === slot.periodNumber
                      );
                      const subTeacher = assignedSub
                        ? db.users.find((u) => u.id === assignedSub.substituteTeacherId)
                        : undefined;
                      return (
                        <div
                          key={slot.id}
                          className="p-2.5 rounded-xl bg-white border border-[#EAE3D8] flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-bold">
                              {cls?.displayName} • P{slot.periodNumber} ({slot.startTime})
                            </p>
                            <p className="text-[11px] text-[#726A66]">
                              {sub?.name} {subTeacher ? `→ Covered by ${subTeacher.name}` : '• Uncovered'}
                            </p>
                          </div>
                          {subTeacher ? (
                            <StatusChip label="Covered" tone="green" />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSubTargetSlot(slot)}
                              className="px-3 py-1.5 rounded-xl bg-[#7050E8] text-white font-bold"
                            >
                              Assign
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </SurfaceCard>

          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {db.users
              .filter((u) => u.roles.includes('teacher') && u.status === 'active')
              .map((t) => {
                const isAbsent = absentIds.has(t.id);
                const extraCount = db.substitutes.filter((sb) => sb.substituteTeacherId === t.id).length;
                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedStaffDetailId(t.id)}
                    className="p-3.5 flex items-center justify-between text-xs cursor-pointer hover:bg-[#FAF7F2]"
                  >
                    <div className="flex items-center gap-2.5">
                      <AvatarBadge initials={t.avatarInitials} color={t.avatarColor} size="sm" />
                      <div>
                        <p className="font-bold">{t.name}</p>
                        <p className="text-[11px] text-[#726A66]">
                          {t.designation} {extraCount > 0 ? `• +${extraCount} extra sub` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusChip label={isAbsent ? 'Absent' : 'Available'} tone={isAbsent ? 'red' : 'green'} />
                  </div>
                );
              })}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 4: TIMETABLE (Class / Teacher / Student + Conflict Detection) */}
      {!morePage && activeTab === 'timetable' && (
        <div className="space-y-4">
          <SegmentedTabs
            tabs={[
              { id: 'class', label: 'Class' },
              { id: 'teacher', label: 'Teacher' },
              { id: 'student', label: 'Student' },
            ]}
            activeId={ttMode}
            onChange={(id) => setTtMode(id as typeof ttMode)}
          />

          {ttMode === 'class' && (
            <select
              value={ttClassId}
              onChange={(e) => setTtClassId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.displayName}</option>
              ))}
            </select>
          )}
          {ttMode === 'teacher' && (
            <select
              value={ttTeacherId}
              onChange={(e) => setTtTeacherId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
            >
              {db.users.filter((u) => u.roles.includes('teacher')).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          {ttMode === 'student' && (
            <select
              value={ttStudentId}
              onChange={(e) => setTtStudentId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
            >
              {db.students.filter((s) => s.status === 'active').map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}

          {(() => {
            const studentObj = db.students.find((s) => s.id === ttStudentId);
            const slots = db.timetableSlots
              .filter((s) => {
                if (s.dayOfWeek !== 'Fri') return false;
                if (ttMode === 'class') return s.classId === ttClassId;
                if (ttMode === 'teacher') return s.teacherId === ttTeacherId;
                return s.classId === studentObj?.classId;
              })
              .sort((a, b) => a.periodNumber - b.periodNumber);

            return (
              <div className="space-y-2.5">
                {slots.map((slot) => {
                  const cls = db.classes.find((c) => c.id === slot.classId);
                  const sub = db.subjects.find((s) => s.id === slot.subjectId);
                  const t = db.users.find((u) => u.id === slot.teacherId);
                  return (
                    <SurfaceCard key={slot.id} className="p-3.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#F1EDFD] text-[#7050E8] font-extrabold flex items-center justify-center">
                          P{slot.periodNumber}
                        </div>
                        <div>
                          <p className="font-bold">{sub?.name} • {cls?.displayName}</p>
                          <p className="text-[11px] text-[#726A66]">{t?.name} • {slot.startTime}–{slot.endTime}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSlot(slot);
                          setEditSubjectId(slot.subjectId);
                          setEditTeacherId(slot.teacherId);
                        }}
                        className="p-2 rounded-xl bg-[#F4EFE6] text-[#221F1E]"
                        aria-label="Edit timetable slot"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </SurfaceCard>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 5: MORE */}
      {!morePage && activeTab === 'more' && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { id: 'exams' as const, title: 'Exam Timetables', desc: 'Schedule subjects & invigilators', icon: <ClipboardList className="w-5 h-5 text-[#7050E8]" /> },
            { id: 'circulars' as const, title: 'Circulars', desc: 'Teachers, Students or Both', icon: <Megaphone className="w-5 h-5 text-[#E06B3C]" /> },
            { id: 'calendar' as const, title: 'Calendar & Leave', desc: 'Events, Holidays & Leave updates', icon: <Calendar className="w-5 h-5 text-[#2E9E5B]" /> },
            { id: 'remarks' as const, title: 'Remarks', desc: 'Student & class observations', icon: <MessageSquarePlus className="w-5 h-5 text-[#D98A16]" /> },
          ].map((card) => (
            <SurfaceCard key={card.id} onClick={() => setMorePage(card.id)} className="p-4 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] flex items-center justify-center">
                {card.icon}
              </div>
              <h4 className="text-sm font-bold text-[#221F1E]">{card.title}</h4>
              <p className="text-[11px] text-[#726A66]">{card.desc}</p>
            </SurfaceCard>
          ))}
        </div>
      )}

      {/* Animated Bottom Sheet: Available Substitute Teachers (Derived from live schedule & attendance!) */}
      <BottomSheet
        open={Boolean(subTargetSlot)}
        onClose={() => setSubTargetSlot(null)}
        title="Assign Available Substitute"
        subtitle={
          subTargetSlot
            ? `${db.classes.find((c) => c.id === subTargetSlot.classId)?.displayName} • Period ${subTargetSlot.periodNumber} (${subTargetSlot.startTime})`
            : ''
        }
      >
        {subTargetSlot && (
          <div className="space-y-2.5">
            {availableSubstitutesForSheet.map(({ teacher, qualified, freePeriods }) => (
              <div
                key={teacher.id}
                className="p-3.5 rounded-2xl bg-white border border-[#EAE3D8] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5">
                  <AvatarBadge initials={teacher.avatarInitials} color={teacher.avatarColor} size="sm" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-[#221F1E]">{teacher.name}</p>
                      {qualified && <StatusChip label="Subject Qualified" tone="green" />}
                    </div>
                    <p className="text-[11px] text-[#726A66]">
                      Free periods: {freePeriods.map((p) => `P${p}`).join(', ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res = mutate(
                      (draft, actorId) =>
                        svc.assignSubstituteTeacher(draft, actorId, {
                          date: TODAY_ISO,
                          periodNumber: subTargetSlot.periodNumber,
                          classId: subTargetSlot.classId,
                          subjectId: subTargetSlot.subjectId,
                          originalTeacherId: subTargetSlot.teacherId,
                          substituteTeacherId: teacher.id,
                        }),
                      `Assigned ${teacher.name} as substitute!`
                    );
                    if (res) setSubTargetSlot(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#7050E8] text-white text-xs font-bold shrink-0"
                >
                  Assign
                </button>
              </div>
            ))}
          </div>
        )}
      </BottomSheet>

      {/* Edit Timetable Slot with Conflict Validation Bottom Sheet */}
      <BottomSheet
        open={Boolean(editingSlot)}
        onClose={() => setEditingSlot(null)}
        title="Edit Timetable Period"
      >
        {editingSlot && (
          <div className="space-y-3 text-xs">
            <select
              value={editSubjectId}
              onChange={(e) => setEditSubjectId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={editTeacherId}
              onChange={(e) => setEditTeacherId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.users.filter((u) => u.roles.includes('teacher')).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const res = mutate(
                  (draft, actorId) =>
                    svc.updateTimetableSlotWithConflictCheck(draft, actorId, {
                      classId: editingSlot.classId,
                      dayOfWeek: editingSlot.dayOfWeek,
                      periodNumber: editingSlot.periodNumber,
                      subjectId: editSubjectId,
                      teacherId: editTeacherId,
                    }),
                  'Timetable updated without conflicts!'
                );
                if (res) setEditingSlot(null);
              }}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
            >
              Validate & Save Slot
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Staff Detail Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedStaffDetailId)}
        onClose={() => setSelectedStaffDetailId(null)}
        title="Staff Profile"
      >
        {selectedStaffDetailId && (() => {
          const st = db.users.find((u) => u.id === selectedStaffDetailId);
          if (!st) return null;
          const subs = db.subjects.filter((s) => st.assignedSubjectIds.includes(s.id)).map((s) => s.name);
          const qual = db.subjects.filter((s) => st.qualifiedSubjectIds.includes(s.id)).map((s) => s.name);
          const classes = db.classes.filter((c) => st.assignedClassIds.includes(c.id)).map((c) => c.displayName);
          const extraCount = db.substitutes.filter((sb) => sb.substituteTeacherId === st.id).length;
          return (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <AvatarBadge initials={st.avatarInitials} color={st.avatarColor} size="lg" />
                <div>
                  <h4 className="text-base font-extrabold">{st.name}</h4>
                  <p className="text-[#726A66]">{st.designation} • {st.employeeId}</p>
                  <StatusChip label={absentIds.has(st.id) ? 'Absent Today' : 'Present Today'} tone={absentIds.has(st.id) ? 'red' : 'green'} />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#EAE3D8] space-y-1.5">
                <p><strong>Assigned Subjects:</strong> {subs.join(', ') || 'None'}</p>
                <p><strong>Qualified Subjects:</strong> {qual.join(', ') || 'None'}</p>
                <p><strong>Assigned Classes:</strong> {classes.join(', ') || 'None'}</p>
                <p><strong>Extra Substitute Classes:</strong> {extraCount}</p>
              </div>
            </div>
          );
        })()}
      </BottomSheet>
    </AppShell>
  );
};
