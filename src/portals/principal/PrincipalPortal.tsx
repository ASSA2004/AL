import React, { useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  GraduationCap,
  Home,
  KeyRound,
  Megaphone,
  MoreHorizontal,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import { TODAY_ISO } from '@/data/seedData';
import * as svc from '@/services/schoolService';
import { RoleType } from '@/types/domain';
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
  PrincipalDataControlModule,
  PrincipalPermissionsModule,
  PrincipalSettingsAndArchiveModule,
} from './PrincipalModules';
import { Top3LeaderboardCard } from '@/portals/teacher/InChargeExtensions';

type PrincipalTab = 'home' | 'classes' | 'students' | 'staff' | 'more';
type PrincipalSubPage =
  | null
  | 'approvals'
  | 'permissions'
  | 'data_control'
  | 'reports'
  | 'settings';

export const PrincipalPortal: React.FC = () => {
  const { db, actor, mutate, notify } = useSchool();
  const [activeTab, setActiveTab] = useState<PrincipalTab>('home');
  const [subPage, setSubPage] = useState<PrincipalSubPage>(null);
  const [activityFilter, setActivityFilter] = useState<'all' | 'exceptions'>('exceptions');

  // Students management
  const [studentFilter, setStudentFilter] = useState<'all' | 'top' | 'middle' | 'low'>('all');
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [stuName, setStuName] = useState('');
  const [stuAdm, setStuAdm] = useState('CPS-2026-401');
  const [stuClassId, setStuClassId] = useState('cls-7-a');
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentPhone, setStuParentPhone] = useState('+91 98400 00000');
  const [stuTransportReq, setStuTransportReq] = useState(false);
  const [stuVehicle, setStuVehicle] = useState('Van 2');
  const [stuStop, setStuStop] = useState('Main Gate');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  // Staff management
  const [staffSubTab, setStaffSubTab] = useState<'directory' | 'permissions'>('directory');
  const [permissionTeacherId, setPermissionTeacherId] = useState<string>('teacher-karthik');
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [selectedStaffDetailId, setSelectedStaffDetailId] = useState<string | null>(null);

  // Classes & All-student Academic/Discipline view
  const [selectedClassId, setSelectedClassId] = useState<string>('cls-7-a');
  const [classListMode, setClassListMode] = useState<'all' | 'top3'>('all');

  // Principal Fairness Reply & Quick Overwrite
  const [replyTarget, setReplyTarget] = useState<{
    teacherId: string;
    studentId?: string;
    classId?: string;
    approvalId?: string;
    title: string;
  } | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [quickOverrideStudentId, setQuickOverrideStudentId] = useState<string | null>(null);
  const [quickOvType, setQuickOvType] = useState<'marks' | 'discipline' | 'attendance'>('marks');
  const [quickOvSubjectId, setQuickOvSubjectId] = useState('sub-mat');
  const [quickOvValue, setQuickOvValue] = useState('90');
  const [quickOvReason, setQuickOvReason] = useState('');

  // Announcements
  const [showAnnounceSheet, setShowAnnounceSheet] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annDesc, setAnnDesc] = useState('');

  const pendingApprovals = db.approvals.filter((a) => a.status === 'pending');
  const activeStudents = db.students.filter((s) => s.status === 'active');
  const activeStaff = db.users.filter((u) => !u.roles.includes('parent') && u.status === 'active');

  const navItems: NavItem[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" />, badge: pendingApprovals.length },
    { id: 'classes', label: 'Classes', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'students', label: 'Students', icon: <Users className="w-5 h-5" /> },
    { id: 'staff', label: 'Staff', icon: <UserCheck className="w-5 h-5" /> },
    { id: 'more', label: 'More', icon: <MoreHorizontal className="w-5 h-5" /> },
  ];

  const handleTabChange = (tab: string) => {
    setSubPage(null);
    setActiveTab(tab as PrincipalTab);
  };

  const title = subPage
    ? subPage === 'approvals'
      ? 'Pending Approvals'
      : subPage === 'permissions'
        ? 'Teacher Permission Delegation'
        : subPage === 'data_control'
          ? 'Data Control & Overrides'
          : subPage === 'reports'
            ? 'School Reports & Analytics'
            : 'Settings & Archive'
    : activeTab === 'home'
      ? 'Principal Dashboard'
      : activeTab === 'classes'
        ? 'All Classes'
        : activeTab === 'students'
          ? 'Students Directory'
          : activeTab === 'staff'
            ? 'Staff & Permissions'
            : 'Governance & Settings';

  const categoryCounts = useMemo(
    () => ({
      top: activeStudents.filter((s) => s.categoryTier === 'top').length,
      middle: activeStudents.filter((s) => s.categoryTier === 'middle').length,
      low: activeStudents.filter((s) => s.categoryTier === 'low').length,
    }),
    [activeStudents]
  );

  const exceptionItems = useMemo(() => {
    const items: { id: string; title: string; detail: string; targetTeacherId?: string }[] = [];
    const todaySlots = db.timetableSlots.filter((s) => s.dayOfWeek === svc.getDayOfWeekFromIso(TODAY_ISO));
    const morningAttSubmitted = new Set(
      db.attendanceSessions
        .filter((s) => s.date === TODAY_ISO && s.session === 'morning')
        .map((s) => s.classId)
    );
    db.classes.slice(0, 4).forEach((c) => {
      if (!morningAttSubmitted.has(c.id)) {
        items.push({
          id: `miss-att-${c.id}`,
          title: `${c.displayName} Morning Attendance Pending`,
          detail: 'Not yet submitted today',
          targetTeacherId: c.inChargeTeacherId,
        });
      }
    });
    const unlockedLessons = db.lessonPlans.filter((l) => l.status !== 'completed');
    if (unlockedLessons.length > 0) {
      items.push({
        id: 'lp-behind',
        title: `${unlockedLessons.length} Lessons In Progress / Pending Completion`,
        detail: 'Check sequential portion progress',
        targetTeacherId: unlockedLessons[0].teacherId,
      });
    }
    if (todaySlots.length > 0 && db.substitutes.length === 0) {
      items.push({
        id: 'sub-pending',
        title: 'Substitute Assignments Needed (Mrs. Latha Absent)',
        detail: 'Coordinate uncovered periods for VII-A, VII-B, VIII-A',
        targetTeacherId: 'coordinator-aravind',
      });
    }
    return items;
  }, [db]);

  return (
    <AppShell
      title={title}
      subtitle={`${actor.name} • ${db.config.name}`}
      canGoBack={Boolean(subPage)}
      onBack={() => setSubPage(null)}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      {subPage === 'permissions' && <PrincipalPermissionsModule initialTeacherId={permissionTeacherId} />}
      {subPage === 'data_control' && <PrincipalDataControlModule />}
      {subPage === 'settings' && <PrincipalSettingsAndArchiveModule />}

      {subPage === 'approvals' && (
        <div className="space-y-3">
          {pendingApprovals.length === 0 ? (
            <SurfaceCard tone="green" className="p-5 text-center text-xs font-bold text-[#1F7A44]">
              All approval requests are up to date!
            </SurfaceCard>
          ) : (
            pendingApprovals.map((app) => (
              <SurfaceCard key={app.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <StatusChip label={app.category.replace('_', ' ').toUpperCase()} tone="purple" />
                    <h4 className="text-sm font-bold text-[#221F1E] mt-1">{app.title}</h4>
                    <p className="text-[11px] text-[#726A66]">{app.subtitle}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]">
                    <p className="text-[10px] text-[#726A66]">Original</p>
                    <p className="font-semibold">{app.originalValue}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F4F0FD] border border-[#DCD3FA]">
                    <p className="text-[10px] text-[#4933A8]">Proposed</p>
                    <p className="font-semibold text-[#221F1E]">{app.proposedValue}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      mutate(
                        (draft, actorId) =>
                          svc.decideApprovalRequest(draft, actorId, app.id, 'declined', 'Declined by Principal'),
                        'Request declined (original retained)'
                      )
                    }
                    className="py-2 rounded-xl bg-[#FEECEE] text-[#C82834] font-bold flex items-center justify-center gap-1"
                  >
                    <X className="w-4 h-4" /> Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget({
                        teacherId: app.submittedById,
                        studentId: app.studentId,
                        classId: app.classId,
                        approvalId: app.id,
                        title: `Reply to ${app.submittedByName}`,
                      });
                      setReplyMessage('');
                    }}
                    className="py-2 rounded-xl bg-[#F1EDFD] text-[#7050E8] font-bold flex items-center justify-center gap-1"
                  >
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      mutate(
                        (draft, actorId) =>
                          svc.decideApprovalRequest(draft, actorId, app.id, 'approved', 'Approved by Principal'),
                        'Request approved & applied!'
                      )
                    }
                    className="py-2 rounded-xl bg-[#2E9E5B] text-white font-bold flex items-center justify-center gap-1"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                </div>
              </SurfaceCard>
            ))
          )}
        </div>
      )}

      {subPage === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <SurfaceCard tone="lavender" className="p-4 text-center">
              <p className="text-2xl font-extrabold text-[#7050E8]">89%</p>
              <p className="text-xs font-bold mt-1">School Academic Avg</p>
            </SurfaceCard>
            <SurfaceCard tone="green" className="p-4 text-center">
              <p className="text-2xl font-extrabold text-[#1F7A44]">94%</p>
              <p className="text-xs font-bold mt-1">Monthly Attendance</p>
            </SurfaceCard>
          </div>

          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
          >
            {db.classes.map((c) => (
              <option key={c.id} value={c.id}>{c.displayName} — All Students Academic & Discipline</option>
            ))}
          </select>

          <SurfaceCard className="divide-y divide-[#EAE3D8]">
            {db.students
              .filter((s) => s.classId === selectedClassId && s.status === 'active')
              .sort((a, b) => a.rollNumber - b.rollNumber)
              .map((stu) => {
                const acad = svc.computeStudentAcademicAverage(db, stu.id);
                const disc = svc.computeStudentDisciplineScore(db, stu.id);
                const att = svc.computeStudentAttendancePercentage(db, stu.id);
                const cls = db.classes.find((c) => c.id === stu.classId);
                return (
                  <div key={stu.id} className="p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setSelectedStudentId(stu.id)}
                        className="text-left"
                      >
                        <p className="font-bold text-[#221F1E]">#{stu.rollNumber} {stu.name}</p>
                        <p className="text-[11px] text-[#726A66]">
                          Academic: <strong>{acad}%</strong> • Discipline: <strong>{disc}%</strong> • Att: {att}%
                        </p>
                      </button>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setQuickOverrideStudentId(stu.id);
                            setQuickOvReason('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#FEECEE] text-[#C82834] font-bold"
                        >
                          Overwrite
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget({
                              teacherId: cls?.inChargeTeacherId ?? 'incharge-priya',
                              studentId: stu.id,
                              classId: stu.classId,
                              title: `Review ${stu.name}`,
                            });
                            setReplyMessage('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#F1EDFD] text-[#7050E8] font-bold"
                        >
                          Reply Teacher
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 1: PRINCIPAL HOME DASHBOARD */}
      {!subPage && activeTab === 'home' && (
        <div className="space-y-4">
          <SurfaceCard tone="peach" className="p-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#221F1E]">
                Good Morning, Principal Sir 👋
              </h2>
              <p className="text-xs text-[#726A66]">
                Academic Year: {db.config.academicYear} ({db.config.termLabel})
              </p>
            </div>
            <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} size="lg" />
          </SurfaceCard>

          {/* 4 School KPIs */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <SurfaceCard className="p-2.5">
              <p className="text-base font-extrabold text-[#7050E8]">{db.config.approxTotalStudents}</p>
              <p className="text-[10px] font-semibold text-[#726A66]">Students</p>
            </SurfaceCard>
            <SurfaceCard className="p-2.5">
              <p className="text-base font-extrabold text-[#2E9E5B]">{db.config.approxTotalTeachers}</p>
              <p className="text-[10px] font-semibold text-[#726A66]">Teachers</p>
            </SurfaceCard>
            <SurfaceCard className="p-2.5">
              <p className="text-base font-extrabold text-[#D98A16]">{db.classes.length}</p>
              <p className="text-[10px] font-semibold text-[#726A66]">Classes</p>
            </SurfaceCard>
            <SurfaceCard className="p-2.5">
              <p className="text-base font-extrabold text-[#DC3F4A]">{pendingApprovals.length}</p>
              <p className="text-[10px] font-semibold text-[#726A66]">Approvals</p>
            </SurfaceCard>
          </div>

          {/* Today's School-Wide Attendance Overview */}
          <SurfaceCard className="p-4 flex items-center justify-between gap-4">
            <CircularProgressRing percent={94} size={82} color="#2E9E5B" trackColor="#E5F4EB" />
            <div className="flex-1 space-y-1.5 text-xs">
              <h4 className="font-bold text-[#221F1E]">Today’s School Overview</h4>
              <div className="flex justify-between">
                <span className="text-[#1F7A44] font-semibold">● Present</span>
                <strong>376</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#C82834] font-semibold">● Absent</span>
                <strong>18</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#B26B09] font-semibold">● Half Day</span>
                <strong>6</strong>
              </div>
            </div>
          </SurfaceCard>

          {/* Quick Access */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Approvals', icon: <ClipboardCheck className="w-5 h-5 text-[#7050E8]" />, onClick: () => setSubPage('approvals') },
              { label: 'Permissions', icon: <KeyRound className="w-5 h-5 text-[#2E9E5B]" />, onClick: () => setSubPage('permissions') },
              { label: 'Override', icon: <ShieldAlert className="w-5 h-5 text-[#DC3F4A]" />, onClick: () => setSubPage('data_control') },
              { label: 'Announce', icon: <Megaphone className="w-5 h-5 text-[#D98A16]" />, onClick: () => setShowAnnounceSheet(true) },
            ].map((qa) => (
              <button
                key={qa.label}
                type="button"
                onClick={qa.onClick}
                className="p-2.5 rounded-2xl bg-white border border-[#EAE3D8] flex flex-col items-center gap-1.5"
              >
                <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] flex items-center justify-center">{qa.icon}</div>
                <span className="text-[10px] font-bold text-[#221F1E]">{qa.label}</span>
              </button>
            ))}
          </div>

          {/* Pending Approvals Preview */}
          {pendingApprovals.length > 0 && (
            <SurfaceCard tone="lavender" className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-[#4933A8]">
                  Pending Approvals ({pendingApprovals.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setSubPage('approvals')}
                  className="text-xs font-bold text-[#7050E8]"
                >
                  Review All →
                </button>
              </div>
              {pendingApprovals.slice(0, 2).map((a) => (
                <div
                  key={a.id}
                  onClick={() => setSubPage('approvals')}
                  className="p-2.5 rounded-xl bg-white border border-[#EAE3D8] flex items-center justify-between text-xs cursor-pointer"
                >
                  <span className="font-bold truncate">{a.title}</span>
                  <StatusChip label="Review" tone="amber" />
                </div>
              ))}
            </SurfaceCard>
          )}

          {/* Activity & Exceptions Log (Conflict C02 resolution: toggle All vs Exceptions) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#221F1E]">School Monitoring Log</h3>
              <SegmentedTabs
                tabs={[
                  { id: 'exceptions', label: 'Attention Needed' },
                  { id: 'all', label: 'All Logs' },
                ]}
                activeId={activityFilter}
                onChange={(id) => setActivityFilter(id as 'all' | 'exceptions')}
              />
            </div>

            {activityFilter === 'exceptions' ? (
              exceptionItems.map((ex) => (
                <SurfaceCard key={ex.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-[#221F1E]">{ex.title}</p>
                    <p className="text-[11px] text-[#726A66]">{ex.detail}</p>
                  </div>
                  {ex.targetTeacherId && (
                    <button
                      type="button"
                      onClick={() =>
                        mutate((draft) => {
                          draft.notifications.unshift({
                            id: `not-${Date.now()}`,
                            schoolId: draft.config.id,
                            userId: ex.targetTeacherId!,
                            title: 'Principal Reminder',
                            body: ex.title,
                            category: 'reminder',
                            createdAt: new Date().toISOString(),
                            read: false,
                          });
                        }, 'Reminder sent to staff!')
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-[#F1EDFD] text-[#7050E8] font-bold shrink-0"
                    >
                      Remind
                    </button>
                  )}
                </SurfaceCard>
              ))
            ) : (
              db.auditLogs.slice(0, 5).map((log) => (
                <SurfaceCard key={log.id} className="p-3 text-xs">
                  <p className="font-bold">{log.action} • {log.actorName}</p>
                  <p className="text-[11px] text-[#726A66]">{log.newValue}</p>
                </SurfaceCard>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ALL CLASSES */}
      {!subPage && activeTab === 'classes' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {db.classes.map((cls) => {
              const inc = db.users.find((u) => u.id === cls.inChargeTeacherId);
              const selected = cls.id === selectedClassId;
              return (
                <SurfaceCard
                  key={cls.id}
                  onClick={() => setSelectedClassId(cls.id)}
                  tone={selected ? 'lavender' : 'white'}
                  className="p-3.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="text-sm font-extrabold text-[#221F1E]">{cls.displayName}</p>
                    <p className="text-[11px] text-[#726A66]">
                      {cls.totalStrength} Students • In-Charge: {inc?.name ?? 'TBD'}
                    </p>
                  </div>
                  <StatusChip label={cls.room} tone={selected ? 'purple' : 'neutral'} />
                </SurfaceCard>
              );
            })}
          </div>
          <SegmentedTabs
            tabs={[
              { id: 'all', label: 'All Students Marks & Discipline' },
              { id: 'top3', label: 'Top 3 Summary' },
            ]}
            activeId={classListMode}
            onChange={(id) => setClassListMode(id as 'all' | 'top3')}
          />

          {classListMode === 'top3' ? (
            <Top3LeaderboardCard classId={selectedClassId} />
          ) : (
            <SurfaceCard className="divide-y divide-[#EAE3D8]">
              {db.students
                .filter((s) => s.classId === selectedClassId && s.status === 'active')
                .sort((a, b) => a.rollNumber - b.rollNumber)
                .map((stu) => {
                  const acad = svc.computeStudentAcademicAverage(db, stu.id);
                  const disc = svc.computeStudentDisciplineScore(db, stu.id);
                  const att = svc.computeStudentAttendancePercentage(db, stu.id);
                  const cls = db.classes.find((c) => c.id === stu.classId);
                  const latestAct = [...db.activityScores]
                    .reverse()
                    .find((a) => a.studentId === stu.id && a.status === 'submitted');
                  return (
                    <div key={stu.id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(stu.id)}
                          className="text-left"
                        >
                          <p className="font-bold text-[#221F1E]">
                            #{stu.rollNumber} {stu.name}
                          </p>
                          <p className="text-[11px] text-[#726A66]">
                            Academic: <strong className="text-[#7050E8]">{acad}%</strong> • Discipline:{' '}
                            <strong className="text-[#D98A16]">{disc}%</strong> • Att: {att}%
                          </p>
                        </button>
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setQuickOverrideStudentId(stu.id);
                              setQuickOvReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#FEECEE] text-[#C82834] font-bold"
                          >
                            Overwrite
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget({
                                teacherId: cls?.inChargeTeacherId ?? 'incharge-priya',
                                studentId: stu.id,
                                classId: stu.classId,
                                title: `Review ${stu.name}`,
                              });
                              setReplyMessage('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#F1EDFD] text-[#7050E8] font-bold"
                          >
                            Reply
                          </button>
                        </div>
                      </div>
                      {latestAct && (
                        <p className="text-[10px] text-[#726A66]">
                          Habits (out of {db.config.activityScaleMax}): Neat {latestAct.neatness} • Punct {latestAct.punctuality} • Snacks {latestAct.healthySnacks} • Lunch {latestAct.lunchDiscipline} • Behaviour {latestAct.goodBehaviour}
                        </p>
                      )}
                    </div>
                  );
                })}
            </SurfaceCard>
          )}
        </div>
      )}

      {/* TAB 3: STUDENTS (Register, Filter, Category, Archive — NO permanent delete!) */}
      {!subPage && activeTab === 'students' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-3 gap-2 flex-1 text-center text-xs">
              <SurfaceCard tone="green" className="p-2">
                <p className="font-extrabold text-[#1F7A44]">{categoryCounts.top}</p>
                <p className="text-[10px]">Top</p>
              </SurfaceCard>
              <SurfaceCard tone="lavender" className="p-2">
                <p className="font-extrabold text-[#7050E8]">{categoryCounts.middle}</p>
                <p className="text-[10px]">Middle</p>
              </SurfaceCard>
              <SurfaceCard tone="peach" className="p-2">
                <p className="font-extrabold text-[#B26B09]">{categoryCounts.low}</p>
                <p className="text-[10px]">Low</p>
              </SurfaceCard>
            </div>
            <button
              type="button"
              onClick={() => setShowAddStudent(true)}
              className="px-3.5 py-3 rounded-2xl bg-[#7050E8] text-white text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <UserPlus className="w-4 h-4" /> Register
            </button>
          </div>

          <SegmentedTabs
            tabs={[
              { id: 'all', label: 'All' },
              { id: 'top', label: 'Top' },
              { id: 'middle', label: 'Middle' },
              { id: 'low', label: 'Low' },
            ]}
            activeId={studentFilter}
            onChange={(id) => setStudentFilter(id as typeof studentFilter)}
          />

          <div className="space-y-2.5">
            {activeStudents
              .filter((s) => studentFilter === 'all' || s.categoryTier === studentFilter)
              .map((stu) => {
                const cls = db.classes.find((c) => c.id === stu.classId);
                return (
                  <SurfaceCard
                    key={stu.id}
                    onClick={() => setSelectedStudentId(stu.id)}
                    className="p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <AvatarBadge initials={stu.name.slice(0, 2).toUpperCase()} color="#7050E8" size="sm" />
                      <div>
                        <p className="text-xs font-bold text-[#221F1E]">{stu.name}</p>
                        <p className="text-[11px] text-[#726A66]">
                          {cls?.displayName} • Roll #{stu.rollNumber} • {stu.categoryTier.toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <StatusChip label="View" tone="purple" />
                  </SurfaceCard>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 4: STAFF & INDIVIDUAL PERMISSIONS */}
      {!subPage && activeTab === 'staff' && (
        <div className="space-y-4">
          <SegmentedTabs
            tabs={[
              { id: 'directory', label: 'Staff & Role Assignment' },
              { id: 'permissions', label: 'Manage Permissions' },
            ]}
            activeId={staffSubTab}
            onChange={(id) => setStaffSubTab(id as 'directory' | 'permissions')}
          />

          {staffSubTab === 'directory' ? (
            <div className="space-y-2.5">
              {activeStaff.map((u) => (
                <SurfaceCard
                  key={u.id}
                  onClick={() => setSelectedStaffDetailId(u.id)}
                  className="p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge initials={u.avatarInitials} color={u.avatarColor} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#221F1E] truncate">{u.name}</p>
                      <p className="text-[11px] text-[#726A66] truncate">
                        {u.designation} • Roles: {u.roles.join(', ')}
                      </p>
                    </div>
                  </div>
                  {!u.roles.includes('principal') && (
                    <div className="flex gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setPermissionTeacherId(u.id);
                          setStaffSubTab('permissions');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#F1EDFD] text-[#7050E8] text-[11px] font-bold"
                      >
                        Permissions
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStaffId(u.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#F4EFE6] text-[#221F1E] text-[11px] font-bold"
                      >
                        Roles
                      </button>
                    </div>
                  )}
                </SurfaceCard>
              ))}
            </div>
          ) : (
            <PrincipalPermissionsModule initialTeacherId={permissionTeacherId} />
          )}
        </div>
      )}

      {/* TAB 5: MORE (Governance, Overrides, Reports, Settings) */}
      {!subPage && activeTab === 'more' && (
        <div className="grid grid-cols-2 gap-3">
          {[
            { id: 'approvals' as const, title: `Approvals (${pendingApprovals.length})`, desc: 'Review pending submissions', icon: <ClipboardCheck className="w-5 h-5 text-[#7050E8]" /> },
            { id: 'permissions' as const, title: 'Permissions', desc: 'Target teacher delegation', icon: <KeyRound className="w-5 h-5 text-[#2E9E5B]" /> },
            { id: 'data_control' as const, title: 'Data Control', desc: 'Override records & Audit log', icon: <ShieldAlert className="w-5 h-5 text-[#DC3F4A]" /> },
            { id: 'reports' as const, title: 'Reports', desc: 'Academic & attendance insights', icon: <BarChart3 className="w-5 h-5 text-[#3B82F6]" /> },
            { id: 'settings' as const, title: 'Settings & Archive', desc: 'Timings, rules & restore', icon: <Settings className="w-5 h-5 text-[#D98A16]" /> },
          ].map((c) => (
            <SurfaceCard key={c.id} onClick={() => setSubPage(c.id)} className="p-4 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] flex items-center justify-center">{c.icon}</div>
              <h4 className="text-sm font-bold text-[#221F1E]">{c.title}</h4>
              <p className="text-[11px] text-[#726A66]">{c.desc}</p>
            </SurfaceCard>
          ))}
        </div>
      )}

      {/* Student Full Profile, Parent Card, Overwrite & Archive Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedStudentId)}
        onClose={() => setSelectedStudentId(null)}
        title="Student & Parent Profile"
      >
        {selectedStudentId && (() => {
          const stu = db.students.find((s) => s.id === selectedStudentId);
          if (!stu) return null;
          const cls = db.classes.find((c) => c.id === stu.classId);
          const acad = svc.computeStudentAcademicAverage(db, stu.id);
          const disc = svc.computeStudentDisciplineScore(db, stu.id);
          const att = svc.computeStudentAttendancePercentage(db, stu.id);
          const siblings = db.students.filter((s) => s.parentId === stu.parentId && s.status === 'active');

          return (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-base font-extrabold">{stu.name}</h4>
                  <p className="text-[#726A66]">
                    {cls?.displayName} • Roll #{stu.rollNumber} • Adm: {stu.admissionNo}
                  </p>
                  <p className="text-[#726A66]">DOB: {stu.dob} • {stu.address}</p>
                </div>
                <StatusChip label={`${stu.categoryTier.toUpperCase()} Tier`} tone="purple" />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                  <p className="font-extrabold text-[#7050E8]">{acad}%</p>
                  <p className="text-[10px] text-[#726A66]">Academic</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                  <p className="font-extrabold text-[#D98A16]">{disc}%</p>
                  <p className="text-[10px] text-[#726A66]">Discipline</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-[#EAE3D8]">
                  <p className="font-extrabold text-[#2E9E5B]">{att}%</p>
                  <p className="text-[10px] text-[#726A66]">Attendance</p>
                </div>
              </div>

              {/* Subject-wise Marks */}
              <div className="p-3 rounded-xl bg-white border border-[#EAE3D8] space-y-1.5">
                <p className="font-bold">Quarterly Subject Marks</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {db.subjects.map((sub) => {
                    const mk = db.examMarks.find(
                      (m) => m.studentId === stu.id && m.subjectId === sub.id && m.examType === 'Quarterly'
                    );
                    return (
                      <div key={sub.id} className="flex justify-between px-2 py-1 rounded-lg bg-[#FAF7F2]">
                        <span>{sub.shortName}</span>
                        <strong>{mk ? `${mk.obtainedMarks}/${mk.maxMarks}` : '—'}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Parent Detail Card */}
              <div className="p-3 rounded-xl bg-[#E9F7EF] border border-[#C6EBD5] space-y-1">
                <p className="font-bold text-[#1F7A44]">Parent: {stu.parentName}</p>
                <p className="text-[#221F1E]">Phone: {stu.parentPhonePrivate}</p>
                <p className="text-[11px] text-[#5C5552]">
                  Linked Students: {siblings.map((x) => x.name).join(', ')}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]">
                <p className="font-bold">Transport</p>
                <p className="text-[#5C5552]">
                  {stu.transport.required
                    ? `${stu.transport.type} (${stu.transport.vehicleNo}) • ${stu.transport.pickupStop}`
                    : stu.transport.type}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuickOverrideStudentId(stu.id);
                    setQuickOvReason('');
                    setSelectedStudentId(null);
                  }}
                  className="py-2.5 rounded-xl bg-[#F1EDFD] text-[#7050E8] font-bold"
                >
                  Overwrite Record
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTarget({
                      teacherId: cls?.inChargeTeacherId ?? 'incharge-priya',
                      studentId: stu.id,
                      classId: stu.classId,
                      title: `Review ${stu.name}`,
                    });
                    setReplyMessage('');
                    setSelectedStudentId(null);
                  }}
                  className="py-2.5 rounded-xl bg-[#FEF5E4] text-[#9A4E22] font-bold"
                >
                  Reply Teacher
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  mutate(
                    (draft, actorId) =>
                      svc.archiveOrRestoreStudent(draft, actorId, stu.id, 'archived', 'Archived by Principal'),
                    `${stu.name} moved to Archive`
                  );
                  setSelectedStudentId(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[#FEECEE] text-[#C82834] font-bold flex items-center justify-center gap-1.5"
              >
                <Archive className="w-4 h-4" /> Archive Student
              </button>
            </div>
          );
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
          const grants = db.permissionGrants.filter((g) => g.teacherId === st.id && g.status === 'active');
          return (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <AvatarBadge initials={st.avatarInitials} color={st.avatarColor} size="lg" />
                <div>
                  <h4 className="text-base font-extrabold">{st.name}</h4>
                  <p className="text-[#726A66]">{st.designation} • {st.employeeId}</p>
                  <p className="text-[#726A66]">{st.email}</p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#EAE3D8] space-y-1.5">
                <p><strong>Roles:</strong> {st.roles.join(', ')}</p>
                <p><strong>Assigned Subjects:</strong> {subs.join(', ') || 'None'}</p>
                <p><strong>Assigned Classes:</strong> {classes.join(', ') || 'None'}</p>
                <p><strong>Active Delegated Permissions:</strong> {grants.length}</p>
              </div>
              {!st.roles.includes('principal') && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPermissionTeacherId(st.id);
                      setStaffSubTab('permissions');
                      setActiveTab('staff');
                      setSelectedStaffDetailId(null);
                    }}
                    className="py-2.5 rounded-xl bg-[#F1EDFD] text-[#7050E8] font-bold"
                  >
                    Manage Permissions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget({ teacherId: st.id, title: `Message ${st.name}` });
                      setReplyMessage('');
                      setSelectedStaffDetailId(null);
                    }}
                    className="py-2.5 rounded-xl bg-[#FEF5E4] text-[#9A4E22] font-bold"
                  >
                    Send Instruction
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>

      {/* Principal Reply to Teacher (Fairness / Anti-Partiality Review) */}
      <BottomSheet
        open={Boolean(replyTarget)}
        onClose={() => setReplyTarget(null)}
        title={replyTarget?.title ?? 'Reply to Teacher'}
      >
        {replyTarget && (
          <div className="space-y-3 text-xs">
            <select
              value={replyTarget.teacherId}
              onChange={(e) => setReplyTarget((p) => (p ? { ...p, teacherId: e.target.value } : p))}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {activeStaff
                .filter((u) => !u.roles.includes('principal'))
                .map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.designation})</option>
                ))}
            </select>
            <textarea
              rows={3}
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              placeholder="Write instruction or ask teacher to review marks/behaviour..."
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <button
              type="button"
              onClick={() => {
                if (!replyMessage.trim()) return;
                const res = mutate(
                  (draft, actorId) =>
                    svc.replyToTeacherAsPrincipal(draft, actorId, {
                      teacherId: replyTarget.teacherId,
                      studentId: replyTarget.studentId,
                      classId: replyTarget.classId,
                      approvalId: replyTarget.approvalId,
                      message: replyMessage,
                    }),
                  'Reply sent to teacher!'
                );
                if (res !== undefined) setReplyTarget(null);
              }}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
            >
              Send Reply to Teacher
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Quick Overwrite Modal from Student / All-Class Marks View */}
      <BottomSheet
        open={Boolean(quickOverrideStudentId)}
        onClose={() => setQuickOverrideStudentId(null)}
        title="Overwrite Student Record"
      >
        {quickOverrideStudentId && (() => {
          const stu = db.students.find((s) => s.id === quickOverrideStudentId);
          if (!stu) return null;
          return (
            <div className="space-y-3 text-xs">
              <p className="font-bold text-sm">{stu.name}</p>
              <select
                value={quickOvType}
                onChange={(e) => setQuickOvType(e.target.value as typeof quickOvType)}
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
              >
                <option value="marks">Academic Marks (Quarterly)</option>
                <option value="discipline">Behaviour / Discipline Score (1–{db.config.activityScaleMax})</option>
                <option value="attendance">Attendance (P / A / L)</option>
              </select>
              {quickOvType === 'marks' && (
                <select
                  value={quickOvSubjectId}
                  onChange={(e) => setQuickOvSubjectId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
                >
                  {db.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              )}
              <input
                type="text"
                value={quickOvValue}
                onChange={(e) => setQuickOvValue(e.target.value)}
                placeholder={quickOvType === 'attendance' ? 'P, A, or L' : 'New score'}
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
              />
              <textarea
                rows={2}
                value={quickOvReason}
                onChange={(e) => setQuickOvReason(e.target.value)}
                placeholder="Reason for overwrite (recorded in audit log)..."
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!quickOvReason.trim()) return;
                  mutate(
                    (draft, actorId) =>
                      svc.overrideRecordAsPrincipal(draft, actorId, {
                        type: quickOvType,
                        classId: stu.classId,
                        studentId: stu.id,
                        subjectId: quickOvType === 'marks' ? quickOvSubjectId : undefined,
                        examType: 'Quarterly',
                        newValue: quickOvValue,
                        reason: quickOvReason,
                      }),
                    `Updated ${stu.name}'s ${quickOvType} record!`
                  );
                  setQuickOverrideStudentId(null);
                }}
                className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
              >
                Save Overwrite
              </button>
            </div>
          );
        })()}
      </BottomSheet>

      {/* Register Student with Optional Transport Sheet */}
      <BottomSheet
        open={showAddStudent}
        onClose={() => setShowAddStudent(false)}
        title="Register New Student"
        subtitle="Includes optional Transport Details"
      >
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={stuName}
            onChange={(e) => setStuName(e.target.value)}
            placeholder="Student full name..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={stuAdm}
              onChange={(e) => setStuAdm(e.target.value)}
              placeholder="Admission No"
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
            />
            <select
              value={stuClassId}
              onChange={(e) => setStuClassId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8] font-bold"
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.displayName}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={stuParentName}
            onChange={(e) => setStuParentName(e.target.value)}
            placeholder="Parent / Guardian name..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <input
            type="text"
            value={stuParentPhone}
            onChange={(e) => setStuParentPhone(e.target.value)}
            placeholder="Parent private phone..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#EAE3D8]">
            <span className="font-bold">School Transport Required</span>
            <input
              type="checkbox"
              checked={stuTransportReq}
              onChange={(e) => setStuTransportReq(e.target.checked)}
            />
          </label>
          {stuTransportReq && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={stuVehicle}
                onChange={(e) => setStuVehicle(e.target.value)}
                placeholder="Vehicle No"
                className="px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
              />
              <input
                type="text"
                value={stuStop}
                onChange={(e) => setStuStop(e.target.value)}
                placeholder="Pickup / Dropoff Stop"
                className="px-3 py-2 rounded-xl bg-white border border-[#EAE3D8]"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              if (!stuName.trim() || !stuParentName.trim()) return;
              const res = mutate(
                (draft, actorId) =>
                  svc.registerStudent(draft, actorId, {
                    name: stuName,
                    admissionNo: stuAdm,
                    classId: stuClassId,
                    rollNumber: 12,
                    dob: '10 May 2015',
                    address: 'Thanjavur',
                    gender: 'Boy',
                    parentName: stuParentName,
                    parentPhonePrivate: stuParentPhone,
                    transport: stuTransportReq
                      ? { required: true, type: 'School Van', vehicleNo: stuVehicle, pickupStop: stuStop, dropoffStop: stuStop }
                      : { required: false, type: 'Parent Pickup' },
                  }),
                'Student registered!'
              );
              if (res) {
                setShowAddStudent(false);
                setStuName('');
                setStuParentName('');
              }
            }}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
          >
            Save Student Registration
          </button>
        </div>
      </BottomSheet>

      {/* Staff Role Composition Editor */}
      <BottomSheet
        open={Boolean(editingStaffId)}
        onClose={() => setEditingStaffId(null)}
        title="Assign Staff Roles"
      >
        {editingStaffId && (() => {
          const st = db.users.find((u) => u.id === editingStaffId);
          if (!st) return null;
          const toggleRole = (role: RoleType) => {
            const nextRoles = st.roles.includes(role)
              ? st.roles.filter((r) => r !== role)
              : [...st.roles, role];
            if (nextRoles.length === 0) return;
            mutate(
              (draft, actorId) =>
                svc.updateStaffRolesAndAssignments(draft, actorId, st.id, { roles: nextRoles }),
              `Updated roles for ${st.name}`
            );
          };

          return (
            <div className="space-y-2.5 text-xs">
              {(['teacher', 'class_in_charge', 'coordinator'] as RoleType[]).map((role) => (
                <label
                  key={role}
                  className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#EAE3D8]"
                >
                  <span className="font-bold capitalize">{role.replace(/_/g, ' ')}</span>
                  <input
                    type="checkbox"
                    checked={st.roles.includes(role)}
                    onChange={() => toggleRole(role)}
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() => {
                  mutate(
                    (draft, actorId) =>
                      svc.updateStaffRolesAndAssignments(draft, actorId, st.id, { status: 'archived' }),
                    `${st.name} archived`
                  );
                  setEditingStaffId(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[#FEECEE] text-[#C82834] font-bold"
              >
                Archive Staff Member
              </button>
            </div>
          );
        })()}
      </BottomSheet>

      {/* School-wide Announcement Sheet */}
      <BottomSheet
        open={showAnnounceSheet}
        onClose={() => setShowAnnounceSheet(false)}
        title="Publish School-Wide Announcement"
      >
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Announcement title..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <textarea
            rows={3}
            value={annDesc}
            onChange={(e) => setAnnDesc(e.target.value)}
            placeholder="Write announcement for entire school..."
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EAE3D8]"
          />
          <button
            type="button"
            onClick={() => {
              if (!annTitle.trim() || !annDesc.trim()) return;
              mutate(
                (draft, actorId) =>
                  svc.createEventOrCircular(draft, actorId, {
                    kind: 'announcement',
                    title: annTitle,
                    description: annDesc,
                    date: TODAY_ISO,
                    audience: 'all',
                  }),
                'Announcement published school-wide!'
              );
              setShowAnnounceSheet(false);
              setAnnTitle('');
              setAnnDesc('');
            }}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold"
          >
            Publish Immediately
          </button>
        </div>
      </BottomSheet>
    </AppShell>
  );
};
