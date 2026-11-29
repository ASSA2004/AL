import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  Home,
  MessageCircle,
  Send,
  Shield,
  Sparkles,
  Star,
  User,
  Users,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import { TODAY_ISO } from '@/data/seedData';
import * as svc from '@/services/schoolService';
import { getActiveGrantsForUser, hasRole } from '@/services/authService';
import { AppShell, NavItem } from '@/components/shell/AppShell';
import {
  AvatarBadge,
  BottomSheet,
  CircularProgressRing,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
} from '@/components/ui/DesignSystem';
import {
  TeacherAttendanceModule,
  TeacherClassTopicsModule,
  TeacherHomeworkModule,
  TeacherLessonNotesModule,
  TeacherMarksModule,
  TeacherWeeklyTestModule,
} from './TeacherModules';
import {
  InChargeBehaviourModule,
  InChargeCommunityAndMedalsModule,
  Top3LeaderboardCard,
} from './InChargeExtensions';

type TeacherTab = 'home' | 'classes' | 'schedule' | 'community' | 'profile';
type TeacherSubPage =
  | null
  | 'attendance'
  | 'marks'
  | 'homework'
  | 'weekly_tests'
  | 'lesson_notes'
  | 'class_topics'
  | 'behaviour'
  | 'incharge_tools';

export const TeacherPortal: React.FC = () => {
  const { db, actor, mutate, notify } = useSchool();
  const isInCharge = hasRole(actor, 'class_in_charge') && Boolean(actor.inChargeClassId);

  const [activeTab, setActiveTab] = useState<TeacherTab>('home');
  const [subPage, setSubPage] = useState<TeacherSubPage>(null);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    actor.inChargeClassId || actor.assignedClassIds[0] || 'cls-7-a'
  );
  const [classDetailTab, setClassDetailTab] = useState<'overview' | 'students' | 'staff'>('overview');
  const [scheduleMode, setScheduleMode] = useState<'mine' | 'my_class'>('mine');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState(TODAY_ISO);
  const [periodNoteTarget, setPeriodNoteTarget] = useState<{
    classId: string;
    subjectId: string;
    periodNumber: number;
  } | null>(null);
  const [periodTopicDraft, setPeriodTopicDraft] = useState('');
  const [periodSummaryDraft, setPeriodSummaryDraft] = useState('');
  const [periodAttachmentDraft, setPeriodAttachmentDraft] = useState('');

  const weekDays = useMemo(() => {
    const baseMonday = new Date('2026-11-23T00:00:00');
    baseMonday.setDate(baseMonday.getDate() + weekOffset * 7);
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return dayNames.map((name, idx) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + idx);
      const iso = d.toISOString().slice(0, 10);
      return { iso, dayName: name, dayNum: d.getDate(), isToday: iso === TODAY_ISO };
    });
  }, [weekOffset]);
  const [selectedStudentProfileId, setSelectedStudentProfileId] = useState<string | null>(null);
  const [selectedStaffDetailId, setSelectedStaffDetailId] = useState<string | null>(null);
  const [communityClassId, setCommunityClassId] = useState(
    actor.inChargeClassId || actor.assignedClassIds[0] || 'cls-7-a'
  );
  const [chatText, setChatText] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const activeGrants = useMemo(() => getActiveGrantsForUser(db, actor.id), [db, actor.id]);

  const myClasses = useMemo(() => {
    const ids = new Set([...actor.assignedClassIds]);
    if (actor.inChargeClassId) ids.add(actor.inChargeClassId);
    return db.classes.filter((c) => ids.has(c.id));
  }, [db.classes, actor.assignedClassIds, actor.inChargeClassId]);

  const activeClass = myClasses.find((c) => c.id === selectedClassId) ?? myClasses[0];

  const dayOfWeek = svc.getDayOfWeekFromIso(selectedDate);
  const mySubstituteAssignments = db.substitutes.filter(
    (s) => s.date === selectedDate && s.substituteTeacherId === actor.id
  );

  // Merge regular periods and assigned substitute periods in exact period order (P1, P2, P3...)
  const myTodaySlots = useMemo(() => {
    const regular = db.timetableSlots
      .filter((s) => s.dayOfWeek === dayOfWeek && s.teacherId === actor.id)
      .map((slot) => ({ slot, isSubstitute: false, originalTeacherName: undefined as string | undefined }));

    const subSlots = mySubstituteAssignments.map((sub) => {
      const base = db.timetableSlots.find(
        (s) => s.dayOfWeek === dayOfWeek && s.classId === sub.classId && s.periodNumber === sub.periodNumber
      );
      const orig = db.users.find((u) => u.id === sub.originalTeacherId);
      return {
        slot: base ?? {
          id: sub.id,
          schoolId: sub.schoolId,
          classId: sub.classId,
          dayOfWeek,
          periodNumber: sub.periodNumber,
          startTime: '09:00',
          endTime: '09:45',
          subjectId: sub.subjectId,
          teacherId: actor.id,
          room: db.classes.find((c) => c.id === sub.classId)?.room ?? '',
          session: (sub.periodNumber <= 5 ? 'morning' : 'afternoon') as 'morning' | 'afternoon',
        },
        isSubstitute: true,
        originalTeacherName: orig?.name,
      };
    });

    return [...regular, ...subSlots].sort((a, b) => a.slot.periodNumber - b.slot.periodNumber);
  }, [db.timetableSlots, db.users, db.classes, dayOfWeek, actor.id, mySubstituteAssignments]);

  const myClassFullSlots = actor.inChargeClassId
    ? db.timetableSlots
        .filter((s) => s.dayOfWeek === dayOfWeek && s.classId === actor.inChargeClassId)
        .sort((a, b) => a.periodNumber - b.periodNumber)
    : [];

  const navItems: NavItem[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'classes', label: isInCharge ? 'My Class' : 'My Classes', icon: <Users className="w-5 h-5" /> },
    { id: 'schedule', label: 'Schedule', icon: <Calendar className="w-5 h-5" /> },
    { id: 'community', label: 'Community', icon: <MessageCircle className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
  ];

  const handleTabChange = (tab: string) => {
    setSubPage(null);
    setActiveTab(tab as TeacherTab);
  };

  const title = subPage
    ? subPage === 'attendance'
      ? 'Student Attendance'
      : subPage === 'marks'
        ? 'Marks Entry & Review'
        : subPage === 'homework'
          ? 'Homework Management'
          : subPage === 'weekly_tests'
            ? 'Weekly Tests & Assessments'
          : subPage === 'lesson_notes'
            ? 'Subject Notes & Files'
            : subPage === 'class_topics'
              ? 'Today in Class'
              : subPage === 'behaviour'
                ? 'Behaviour Marks'
                : 'Class Tools & Medals'
    : activeTab === 'home'
      ? isInCharge
        ? 'In-Charge Teacher Dashboard'
        : 'Teacher Dashboard'
      : activeTab === 'classes'
        ? activeClass?.displayName ?? 'My Classes'
        : activeTab === 'schedule'
          ? 'Timetable & Period Notes'
          : activeTab === 'community'
            ? 'Class Community'
            : 'Staff Profile';

  const myStaffAttendance = db.staffAttendance.find(
    (sa) => sa.staffId === actor.id && sa.date === TODAY_ISO
  );

  return (
    <AppShell
      title={title}
      subtitle={`${actor.name} • ${isInCharge ? 'Teacher + Class In-Charge' : actor.designation}`}
      canGoBack={Boolean(subPage)}
      onBack={() => setSubPage(null)}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      {subPage === 'attendance' && <TeacherAttendanceModule initialClassId={activeClass?.id} />}
      {subPage === 'marks' && <TeacherMarksModule initialClassId={activeClass?.id} />}
      {subPage === 'homework' && <TeacherHomeworkModule />}
      {subPage === 'weekly_tests' && <TeacherWeeklyTestModule />}
      {subPage === 'lesson_notes' && <TeacherLessonNotesModule />}
      {subPage === 'class_topics' && <TeacherClassTopicsModule />}
      {subPage === 'behaviour' && isInCharge && actor.inChargeClassId && (
        <InChargeBehaviourModule classId={actor.inChargeClassId} />
      )}
      {subPage === 'incharge_tools' && isInCharge && actor.inChargeClassId && (
        <InChargeCommunityAndMedalsModule classId={actor.inChargeClassId} />
      )}

      {/* TAB 1: TEACHER HOME (plus additive Class In-Charge cards when authorized) */}
      {!subPage && activeTab === 'home' && (
        <div className="space-y-4">
          <SurfaceCard tone="peach" className="p-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#221F1E]">
                Good Morning, {actor.name}! 👋
              </h2>
              <p className="text-xs text-[#726A66] mt-0.5">
                {isInCharge
                  ? `Class In-Charge: ${db.classes.find((c) => c.id === actor.inChargeClassId)?.displayName} • ${myTodaySlots.length} periods today`
                  : `${myTodaySlots.length} teaching periods today`}
              </p>
              {activeGrants.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {activeGrants.map((g) => (
                    <StatusChip
                      key={g.id}
                      label={`Delegated: ${g.permissionKey.replace(/_/g, ' ')}`}
                      tone="purple"
                    />
                  ))}
                </div>
              )}
            </div>
            <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} size="lg" />
          </SurfaceCard>

          {/* Additive Class In-Charge Overview Strip */}
          {isInCharge && actor.inChargeClassId && (
            <div className="grid grid-cols-3 gap-2.5">
              <SurfaceCard onClick={() => setSubPage('attendance')} className="p-3 flex flex-col items-center text-center">
                <CircularProgressRing percent={92} size={58} strokeWidth={6} color="#2E9E5B" />
                <span className="text-[11px] font-bold mt-1.5">Class Attendance</span>
              </SurfaceCard>
              <SurfaceCard onClick={() => setSubPage('marks')} className="p-3 flex flex-col items-center text-center">
                <CircularProgressRing percent={87} size={58} strokeWidth={6} color="#7050E8" />
                <span className="text-[11px] font-bold mt-1.5">Class Marks</span>
              </SurfaceCard>
              <SurfaceCard onClick={() => setSubPage('behaviour')} className="p-3 flex flex-col items-center text-center">
                <CircularProgressRing percent={94} size={58} strokeWidth={6} color="#D98A16" />
                <span className="text-[11px] font-bold mt-1.5">Behaviour</span>
              </SurfaceCard>
            </div>
          )}

          {/* Quick Actions */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#221F1E]">Classroom Actions</h3>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Attendance', icon: <ClipboardCheck className="w-5 h-5 text-[#2E9E5B]" />, bg: 'bg-[#E9F7EF]', onClick: () => setSubPage('attendance') },
                { label: 'Enter Marks', icon: <GraduationCap className="w-5 h-5 text-[#7050E8]" />, bg: 'bg-[#F1EDFD]', onClick: () => setSubPage('marks') },
                { label: 'Homework', icon: <BookOpen className="w-5 h-5 text-[#D98A16]" />, bg: 'bg-[#FEF5E4]', onClick: () => setSubPage('homework') },
                { label: 'Weekly Tests', icon: <Sparkles className="w-5 h-5 text-[#7050E8]" />, bg: 'bg-[#F1EDFD]', onClick: () => setSubPage('weekly_tests') },
                { label: 'Subject Notes', icon: <FileText className="w-5 h-5 text-[#E06B3C]" />, bg: 'bg-[#FFF1E8]', onClick: () => setSubPage('lesson_notes') },
                { label: 'Class Topics', icon: <Calendar className="w-5 h-5 text-[#3B82F6]" />, bg: 'bg-[#EFF6FF]', onClick: () => setSubPage('class_topics') },
              ].map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={qa.onClick}
                  className="p-3 rounded-2xl bg-white border border-[#EAE3D8] flex flex-col items-center gap-1.5 hover:border-[#7050E8]/40 active:scale-95 transition-all"
                >
                  <div className={`w-10 h-10 rounded-xl ${qa.bg} flex items-center justify-center`}>
                    {qa.icon}
                  </div>
                  <span className="text-[11px] font-bold text-[#221F1E] text-center">{qa.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Class In-Charge Tools */}
          {isInCharge && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#4933A8]">Class In-Charge Duties</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <SurfaceCard
                  onClick={() => setSubPage('behaviour')}
                  tone="lavender"
                  className="p-3.5 flex items-center gap-2.5"
                >
                  <Star className="w-5 h-5 text-[#D98A16]" />
                  <div>
                    <p className="text-xs font-bold text-[#221F1E]">Behaviour & Activity</p>
                    <p className="text-[10px] text-[#726A66]">Neatness, Punctuality, Remarks</p>
                  </div>
                </SurfaceCard>
                <SurfaceCard
                  onClick={() => setSubPage('incharge_tools')}
                  tone="lavender"
                  className="p-3.5 flex items-center gap-2.5"
                >
                  <Award className="w-5 h-5 text-[#7050E8]" />
                  <div>
                    <p className="text-xs font-bold text-[#221F1E]">Medals & Community</p>
                    <p className="text-[10px] text-[#726A66]">Weekly Top 3 & Circulars</p>
                  </div>
                </SurfaceCard>
              </div>
            </div>
          )}

          {/* Today's Teaching Periods (Substitutes appear inline in period order) */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#221F1E]">Today’s Schedule</h3>
            {myTodaySlots.map(({ slot, isSubstitute, originalTeacherName }) => {
              const cls = db.classes.find((c) => c.id === slot.classId);
              const sub = db.subjects.find((s) => s.id === slot.subjectId);
              const subOut = !isSubstitute
                ? db.substitutes.find(
                    (sb) =>
                      sb.date === selectedDate &&
                      sb.classId === slot.classId &&
                      sb.periodNumber === slot.periodNumber
                  )
                : undefined;
              const subTeacher = subOut
                ? db.users.find((u) => u.id === subOut.substituteTeacherId)
                : undefined;

              return (
                <SurfaceCard
                  key={`${slot.id}-${isSubstitute ? 'sub' : 'reg'}`}
                  onClick={() => setSubPage('class_topics')}
                  className={`p-3.5 flex items-center justify-between ${
                    isSubstitute || subOut ? 'border-[#DC3F4A] bg-[#FFF7F8]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl font-extrabold text-xs flex items-center justify-center ${
                        isSubstitute || subOut
                          ? 'bg-[#FEECEE] text-[#C82834]'
                          : 'bg-[#F1EDFD] text-[#7050E8]'
                      }`}
                    >
                      P{slot.periodNumber}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#221F1E]">
                        {cls?.displayName} • {sub?.name}
                      </p>
                      <p className="text-[11px] text-[#726A66]">
                        {slot.startTime}–{slot.endTime} • {slot.room}
                        {isSubstitute && originalTeacherName ? ` • Covering ${originalTeacherName}` : ''}
                        {subTeacher ? ` • Covered by ${subTeacher.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <StatusChip
                    label={isSubstitute ? 'Substitute' : subOut ? 'Covered' : 'Add Topic'}
                    tone={isSubstitute || subOut ? 'red' : 'purple'}
                  />
                </SurfaceCard>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MY CLASSES */}
      {!subPage && activeTab === 'classes' && activeClass && (
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {myClasses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedClassId(c.id)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap border ${
                  activeClass.id === c.id
                    ? 'bg-[#7050E8] text-white border-[#7050E8]'
                    : 'bg-white text-[#5C5552] border-[#EAE3D8]'
                }`}
              >
                {c.displayName} {c.id === actor.inChargeClassId ? '★ In-Charge' : ''}
              </button>
            ))}
          </div>

          <SegmentedTabs
            variant="underline"
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'students', label: 'Students' },
              { id: 'staff', label: 'Staff' },
            ]}
            activeId={classDetailTab}
            onChange={(id) => setClassDetailTab(id as typeof classDetailTab)}
          />

          {classDetailTab === 'overview' && (
            <div className="space-y-3">
              <SurfaceCard className="p-4 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold">{activeClass.displayName}</h3>
                  <p className="text-xs text-[#726A66]">
                    {activeClass.room} • {activeClass.totalStrength} Students
                  </p>
                </div>
                <StatusChip
                  label={activeClass.id === actor.inChargeClassId ? 'Class In-Charge' : 'Subject Teacher'}
                  tone="purple"
                />
              </SurfaceCard>
              <Top3LeaderboardCard
                classId={activeClass.id}
                canShareToCommunity={activeClass.id === actor.inChargeClassId || actor.assignedClassIds.includes(activeClass.id)}
              />
            </div>
          )}

          {classDetailTab === 'students' && (
            <div className="space-y-2.5">
              {db.students
                .filter((s) => s.classId === activeClass.id && s.status === 'active')
                .sort((a, b) => a.rollNumber - b.rollNumber)
                .map((stu) => {
                  const att = svc.computeStudentAttendancePercentage(db, stu.id);
                  const acad = svc.computeStudentAcademicAverage(db, stu.id);
                  const disc = svc.computeStudentDisciplineScore(db, stu.id);
                  return (
                    <SurfaceCard
                      key={stu.id}
                      onClick={() => setSelectedStudentProfileId(stu.id)}
                      className="p-3.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge initials={stu.name.slice(0, 2).toUpperCase()} color="#7050E8" size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#221F1E] truncate">
                            #{stu.rollNumber} {stu.name}
                          </p>
                          <p className="text-[10px] text-[#726A66]">
                            Marks: {acad}% • Att: {att}% • Disc: {disc}%
                          </p>
                        </div>
                      </div>
                      <StatusChip label={stu.categoryTier.toUpperCase()} tone={stu.categoryTier === 'top' ? 'green' : stu.categoryTier === 'middle' ? 'purple' : 'amber'} />
                    </SurfaceCard>
                  );
                })}
            </div>
          )}

          {classDetailTab === 'staff' && (
            <div className="space-y-2.5">
              {db.users
                .filter((u) => u.assignedClassIds.includes(activeClass.id) || u.id === activeClass.inChargeTeacherId)
                .map((u) => (
                  <SurfaceCard
                    key={u.id}
                    onClick={() => setSelectedStaffDetailId(u.id)}
                    className="p-3.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarBadge initials={u.avatarInitials} color={u.avatarColor} size="sm" />
                      <div>
                        <p className="text-xs font-bold">{u.name}</p>
                        <p className="text-[11px] text-[#726A66]">{u.designation}</p>
                      </div>
                    </div>
                    {u.id === activeClass.inChargeTeacherId && <StatusChip label="In-Charge" tone="purple" />}
                  </SurfaceCard>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SCHEDULE */}
      {!subPage && activeTab === 'schedule' && (
        <div className="space-y-4">
          {isInCharge && (
            <SegmentedTabs
              tabs={[
                { id: 'mine', label: 'My Schedule' },
                { id: 'my_class', label: 'My In-Charge Class' },
              ]}
              activeId={scheduleMode}
              onChange={(id) => setScheduleMode(id as 'mine' | 'my_class')}
            />
          )}

          {/* Full Mon–Sat All-Day Week Selector */}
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

          <div className="space-y-2.5">
            {(scheduleMode === 'my_class' && isInCharge
              ? myClassFullSlots.map((slot) => ({ slot, isSubstitute: false, originalTeacherName: undefined as string | undefined }))
              : myTodaySlots
            ).map(({ slot, isSubstitute, originalTeacherName }) => {
              const cls = db.classes.find((c) => c.id === slot.classId);
              const sub = db.subjects.find((s) => s.id === slot.subjectId);
              const subAssigned = db.substitutes.find(
                (sb) =>
                  sb.date === selectedDate &&
                  sb.classId === slot.classId &&
                  sb.periodNumber === slot.periodNumber
              );
              const effectiveTeacher = db.users.find(
                (u) => u.id === (subAssigned?.substituteTeacherId ?? slot.teacherId)
              );
              const existingNote = db.dailyTopics.find(
                (t) =>
                  t.classId === slot.classId &&
                  t.date === selectedDate &&
                  t.periodNumber === slot.periodNumber
              );

              const openNoteEditor = () => {
                setPeriodNoteTarget({
                  classId: slot.classId,
                  subjectId: slot.subjectId,
                  periodNumber: slot.periodNumber,
                });
                setPeriodTopicDraft(existingNote?.topicTaught ?? '');
                setPeriodSummaryDraft(existingNote?.summary ?? '');
                setPeriodAttachmentDraft(existingNote?.attachments[0] ?? '');
              };

              return (
                <SurfaceCard
                  key={`${slot.id}-${isSubstitute ? 'sub' : 'reg'}`}
                  onClick={openNoteEditor}
                  className={`p-3.5 space-y-2 ${
                    subAssigned || isSubstitute ? 'border-[#DC3F4A] bg-[#FFF7F8]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl font-extrabold text-xs flex items-center justify-center ${
                          subAssigned || isSubstitute
                            ? 'bg-[#FEECEE] text-[#C82834]'
                            : 'bg-[#F1EDFD] text-[#7050E8]'
                        }`}
                      >
                        P{slot.periodNumber}
                      </div>
                      <div>
                        <p className="text-xs font-bold">
                          {cls?.displayName} • {sub?.name}
                        </p>
                        <p className="text-[11px] text-[#726A66]">
                          {effectiveTeacher?.name} • {slot.startTime}–{slot.endTime}
                          {isSubstitute && originalTeacherName ? ` (Sub for ${originalTeacherName})` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusChip
                      label={
                        isSubstitute
                          ? 'Substitute'
                          : subAssigned
                            ? 'Substituted'
                            : existingNote
                              ? 'Notes Added'
                              : '+ Add Notes'
                      }
                      tone={subAssigned || isSubstitute ? 'red' : existingNote ? 'green' : 'purple'}
                    />
                  </div>
                  {existingNote && (
                    <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs">
                      <p className="font-bold text-[#221F1E]">{existingNote.topicTaught}</p>
                      <p className="text-[#5C5552] mt-0.5">{existingNote.summary}</p>
                    </div>
                  )}
                </SurfaceCard>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: COMMUNITY */}
      {!subPage && activeTab === 'community' && (
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {myClasses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCommunityClassId(c.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                  communityClassId === c.id
                    ? 'bg-[#7050E8] text-white border-[#7050E8]'
                    : 'bg-white border-[#EAE3D8]'
                }`}
              >
                {c.displayName}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {db.communityMessages
              .filter((m) => m.classId === communityClassId && !m.removed)
              .map((m) => (
                <SurfaceCard key={m.id} className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">{m.authorName}</span>
                    <StatusChip
                      label={m.visibleToParents ? 'Visible to Parents' : 'Staff Only'}
                      tone={m.visibleToParents ? 'green' : 'neutral'}
                    />
                  </div>
                  <p className="text-xs text-[#221F1E]">{m.text}</p>
                </SurfaceCard>
              ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Post update to class community..."
              className="flex-1 px-3.5 py-2.5 rounded-2xl bg-white border border-[#EAE3D8] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!chatText.trim()) return;
                mutate(
                  (draft, actorId) =>
                    svc.postCommunityMessage(draft, actorId, {
                      classId: communityClassId,
                      text: chatText,
                      visibleToParents: true,
                    }),
                  'Posted to Class Community'
                );
                setChatText('');
              }}
              className="px-4 py-2.5 rounded-2xl bg-[#7050E8] text-white text-xs font-bold"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: PROFILE (Own Staff Attendance + Leave + Delegated Permissions) */}
      {!subPage && activeTab === 'profile' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 flex items-center gap-3.5">
            <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} size="lg" />
            <div>
              <h3 className="text-base font-extrabold">{actor.name}</h3>
              <p className="text-xs text-[#726A66]">
                {actor.employeeId} • {actor.designation}
              </p>
              <StatusChip
                label={myStaffAttendance?.status === 'absent' ? 'On Leave Today' : 'Staff Attendance: Present'}
                tone={myStaffAttendance?.status === 'absent' ? 'red' : 'green'}
              />
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#7050E8]" />
              <h4 className="font-bold text-[#221F1E]">Principal-Delegated Permissions ({activeGrants.length})</h4>
            </div>
            {activeGrants.length === 0 ? (
              <p className="text-[#726A66]">Standard Teacher permissions active.</p>
            ) : (
              activeGrants.map((g) => (
                <div key={g.id} className="p-2.5 rounded-xl bg-[#F4F0FD] border border-[#DCD3FA]">
                  <p className="font-bold text-[#4933A8]">{g.permissionKey.replace(/_/g, ' ')}</p>
                  <p className="text-[11px] text-[#5C5552]">Scope: {g.scopeType.replace(/_/g, ' ')}</p>
                </div>
              ))
            )}
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-2.5 text-xs">
            <h4 className="font-bold text-[#221F1E]">Submit Leave Request</h4>
            <input
              type="text"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Reason & date for leave request..."
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (!leaveReason.trim()) return;
                notify('Leave request submitted to Coordinator & Principal for review.', 'info');
                setLeaveReason('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
            >
              Request Leave
            </button>
          </SurfaceCard>
        </div>
      )}

      <BottomSheet
        open={Boolean(selectedStudentProfileId)}
        onClose={() => setSelectedStudentProfileId(null)}
        title="Student Profile"
      >
        {selectedStudentProfileId && (() => {
          try {
            const { student } = svc.getStudentProfileForActor(db, actor.id, selectedStudentProfileId);
            return (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-3">
                  <AvatarBadge initials={student.name.slice(0, 2).toUpperCase()} color="#7050E8" size="lg" />
                  <div>
                    <h4 className="text-base font-extrabold">{student.name}</h4>
                    <p className="text-[#726A66]">Roll #{student.rollNumber} • Adm: {student.admissionNo}</p>
                    <StatusChip label={`${student.categoryTier.toUpperCase()} Tier`} tone="purple" />
                  </div>
                </div>

                {student.transport && (
                  <div className="p-3 rounded-xl bg-[#F4F0FD] border border-[#DCD3FA]">
                    <p className="font-bold text-[#4933A8]">Transport Details</p>
                    <p className="text-[#5C5552] mt-0.5">
                      {student.transport.required
                        ? `${student.transport.type} • ${student.transport.vehicleNo} (${student.transport.pickupStop})`
                        : student.transport.type}
                    </p>
                  </div>
                )}

                {student.parentPhonePrivate && (
                  <div className="p-3 rounded-xl bg-[#E9F7EF] border border-[#C6EBD5] space-y-1">
                    <p className="font-bold text-[#1F7A44]">Parent: {student.parentName}</p>
                    <p className="text-[#221F1E]">Contact: {student.parentPhonePrivate}</p>
                    <p className="text-[11px] text-[#5C5552]">Address: {student.address} • DOB: {student.dob}</p>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                    <p className="font-extrabold text-[#7050E8]">{svc.computeStudentAcademicAverage(db, student.id)}%</p>
                    <p className="text-[10px] text-[#726A66]">Academic</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                    <p className="font-extrabold text-[#2E9E5B]">{svc.computeStudentAttendancePercentage(db, student.id)}%</p>
                    <p className="text-[10px] text-[#726A66]">Attendance</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                    <p className="font-extrabold text-[#D98A16]">{svc.computeStudentDisciplineScore(db, student.id)}%</p>
                    <p className="text-[10px] text-[#726A66]">Behaviour</p>
                  </div>
                </div>
              </div>
            );
          } catch (e) {
            return <p className="text-xs text-[#C82834]">{(e as Error).message}</p>;
          }
        })()}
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
          const classes = db.classes.filter((c) => st.assignedClassIds.includes(c.id)).map((c) => c.displayName);
          return (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <AvatarBadge initials={st.avatarInitials} color={st.avatarColor} size="lg" />
                <div>
                  <h4 className="text-base font-extrabold">{st.name}</h4>
                  <p className="text-[#726A66]">{st.designation} • {st.employeeId}</p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#EAE3D8] space-y-1.5">
                <p><strong>Subjects:</strong> {subs.join(', ') || 'General'}</p>
                <p><strong>Assigned Classes:</strong> {classes.join(', ') || 'None'}</p>
                {st.inChargeClassId && (
                  <p><strong>Class In-Charge:</strong> {db.classes.find((c) => c.id === st.inChargeClassId)?.displayName}</p>
                )}
                {st.schoolExtension && <p><strong>School Desk:</strong> {st.schoolExtension}</p>}
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* Period Notes (Taught Today) Bottom Sheet */}
      <BottomSheet
        open={Boolean(periodNoteTarget)}
        onClose={() => setPeriodNoteTarget(null)}
        title="Period Notes (Taught Today)"
        subtitle={
          periodNoteTarget
            ? `${db.classes.find((c) => c.id === periodNoteTarget.classId)?.displayName} • ${db.subjects.find((s) => s.id === periodNoteTarget.subjectId)?.name} • P${periodNoteTarget.periodNumber} (${selectedDate})`
            : ''
        }
      >
        {periodNoteTarget && (
          <div className="space-y-3 text-xs">
            <input
              type="text"
              value={periodTopicDraft}
              onChange={(e) => setPeriodTopicDraft(e.target.value)}
              placeholder="Topic taught today..."
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <textarea
              rows={3}
              value={periodSummaryDraft}
              onChange={(e) => setPeriodSummaryDraft(e.target.value)}
              placeholder="Notes for parents & students..."
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <input
              type="text"
              value={periodAttachmentDraft}
              onChange={(e) => setPeriodAttachmentDraft(e.target.value)}
              placeholder="Optional attachment (e.g. Board_Summary.pdf)"
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (!periodTopicDraft.trim()) return;
                const res = mutate(
                  (draft, actorId) =>
                    svc.addDailyClassTopic(draft, actorId, {
                      classId: periodNoteTarget.classId,
                      subjectId: periodNoteTarget.subjectId,
                      date: selectedDate,
                      periodNumber: periodNoteTarget.periodNumber,
                      topicTaught: periodTopicDraft,
                      summary: periodSummaryDraft.trim() || periodTopicDraft.trim(),
                      attachments: periodAttachmentDraft.trim() ? [periodAttachmentDraft.trim()] : [],
                    }),
                  'Class notes published & parents notified!'
                );
                if (res) setPeriodNoteTarget(null);
              }}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
            >
              Publish Notes to Schedule & Notify Parents
            </button>
          </div>
        )}
      </BottomSheet>
    </AppShell>
  );
};
