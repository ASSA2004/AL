import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Bus,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Flag,
  Flame,
  GraduationCap,
  Home,
  Lock,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  Star,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import * as svc from '@/services/schoolService';
import { canContactUserDirectly } from '@/services/authService';
import { AssessmentTest, ExamType } from '@/types/domain';
import { AppShell, NavItem } from '@/components/shell/AppShell';
import {
  AvatarBadge,
  BottomSheet,
  CircularProgressRing,
  EmptyState,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
  SwipeCarousel,
} from '@/components/ui/DesignSystem';
import {
  ParentAttendanceView,
  ParentHomeworkView,
  ParentLessonsView,
  ParentScheduleView,
  ParentWeeklyTestPlayer,
} from './ParentSubPages';

type ParentTab = 'home' | 'class' | 'messages' | 'events' | 'profile';
type ParentSubPage =
  | null
  | 'attendance'
  | 'homework'
  | 'lessons'
  | 'schedule'
  | 'achievements'
  | 'test_player';

export const ParentPortal: React.FC = () => {
  const { db, actor, mutate, sendDirectMessage, notify } = useSchool();
  const [activeTab, setActiveTab] = useState<ParentTab>('home');
  const [subPage, setSubPage] = useState<ParentSubPage>(null);
  const [classSubTab, setClassSubTab] = useState<'overview' | 'marks' | 'behaviour' | 'community' | 'staff'>('overview');
  const [marksMode, setMarksMode] = useState<'academic' | 'weekly'>('academic');
  const [examFilter, setExamFilter] = useState<ExamType>('Quarterly');
  const [eventFilter, setEventFilter] = useState<'all' | 'school' | 'exam' | 'sports' | 'holiday'>('all');

  const linkedChildren = useMemo(
    () =>
      db.students.filter(
        (s) => s.status === 'active' && actor.linkedStudentIds?.includes(s.id)
      ),
    [db.students, actor.linkedStudentIds]
  );

  const [selectedChildId, setSelectedChildId] = useState<string>(
    linkedChildren[0]?.id ?? 'stu-aarav'
  );
  const activeChild =
    linkedChildren.find((c) => c.id === selectedChildId) ?? linkedChildren[0];

  const [activeTest, setActiveTest] = useState<AssessmentTest | null>(null);
  const [selectedStaffDetailId, setSelectedStaffDetailId] = useState<string | null>(null);
  const [activeMessageRecipientId, setActiveMessageRecipientId] = useState<string>('incharge-priya');
  const [messageDraft, setMessageDraft] = useState('');
  const [communityComment, setCommunityComment] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  if (!activeChild) {
    return (
      <div className="p-6">
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No linked students"
          description="Contact the school office to link your child to this parent account."
        />
      </div>
    );
  }

  const childClass = db.classes.find((c) => c.id === activeChild.classId);
  const attendancePct = svc.computeStudentAttendancePercentage(db, activeChild.id);
  const academicPct = svc.computeStudentAcademicAverage(db, activeChild.id);
  const disciplinePct = svc.computeStudentDisciplineScore(db, activeChild.id);

  const childHomeworkPending = db.homework.filter((h) => {
    if (h.classId !== activeChild.classId) return false;
    const sub = h.submissions[activeChild.id];
    return !sub || sub.status === 'pending';
  });

  const childAssessments = db.assessments.filter(
    (a) =>
      a.classId === activeChild.classId &&
      (a.targetTier === 'all' || a.targetTier === activeChild.categoryTier)
  );

  const unreadMessages = db.directMessages.filter(
    (m) => m.recipientId === actor.id && !m.read
  ).length;

  const navItems: NavItem[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'class', label: 'Class', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'messages', label: 'Messages', icon: <MessageCircle className="w-5 h-5" />, badge: unreadMessages },
    { id: 'events', label: 'Events', icon: <Calendar className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
  ];

  const publishedEvents = db.eventsAndCirculars.filter(
    (e) =>
      e.status === 'published' &&
      (e.audience === 'all' || e.audience === 'students' || e.classId === activeChild.classId)
  );

  const classInCharge = db.users.find((u) => u.id === childClass?.inChargeTeacherId);
  const classTeachers = db.users.filter(
    (u) =>
      u.status === 'active' &&
      (u.assignedClassIds.includes(activeChild.classId) || u.id === childClass?.inChargeTeacherId)
  );

  const principalUser = db.users.find((u) => u.roles.includes('principal'));

  const handleTabChange = (tabId: string) => {
    setSubPage(null);
    setActiveTab(tabId as ParentTab);
  };

  const pageTitle = subPage
    ? subPage === 'attendance'
      ? `Attendance • ${activeChild.name}`
      : subPage === 'homework'
        ? `Homework • ${activeChild.name}`
        : subPage === 'lessons'
          ? `Lessons & Notes • ${activeChild.name}`
          : subPage === 'schedule'
            ? `Class Schedule • ${childClass?.displayName}`
            : subPage === 'achievements'
              ? `Achievements & Medals`
              : activeTest?.title ?? 'Weekly Test'
    : activeTab === 'home'
      ? db.config.name
      : activeTab === 'class'
        ? `Class ${childClass?.displayName ?? ''}`
        : activeTab === 'messages'
          ? 'Messages'
          : activeTab === 'events'
            ? 'Events & Circulars'
            : 'Parent Profile';

  const latestMedal = db.weeklyMedals
    .filter((m) => m.classId === activeChild.classId && m.status === 'released')
    .find((m) => m.winners.some((w) => w.studentId === activeChild.id));

  const latestWinnerEntry = latestMedal?.winners.find((w) => w.studentId === activeChild.id);

  const toggleCommunityReaction = (msgId: string) => {
    const settings = db.communitySettings[activeChild.classId];
    if (!settings?.allowParentReactions) {
      notify('Reactions are currently disabled by the Class In-Charge.', 'info');
      return;
    }
    mutate((draft) => {
      const m = draft.communityMessages.find((x) => x.id === msgId);
      if (!m) return;
      const list = m.reactions['👍'] ?? [];
      if (list.includes(actor.id)) {
        m.reactions['👍'] = list.filter((id) => id !== actor.id);
      } else {
        m.reactions['👍'] = [...list, actor.id];
      }
    });
  };

  const reportCommunityMessage = (msgId: string) => {
    mutate((draft) => {
      const m = draft.communityMessages.find((x) => x.id === msgId);
      if (m && !m.reportedBy.includes(actor.id)) {
        m.reportedBy.push(actor.id);
      }
    }, 'Message reported to Class In-Charge & Principal.');
  };

  const sendCommunityReply = () => {
    if (!communityComment.trim()) return;
    const res = mutate(
      (draft, actorId) =>
        svc.postCommunityMessage(draft, actorId, {
          classId: activeChild.classId,
          text: communityComment,
        }),
      'Posted to Class Community'
    );
    if (res) setCommunityComment('');
  };

  const otherChild = linkedChildren.find((c) => c.id !== activeChild.id);

  return (
    <AppShell
      title={pageTitle}
      subtitle={`${activeChild.name} • ${childClass?.displayName ?? ''}`}
      canGoBack={Boolean(subPage)}
      onBack={() => {
        setSubPage(null);
        setActiveTest(null);
      }}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      onNotificationClick={(n) => {
        if (n.targetTab === 'schedule' || n.title.startsWith('Class Notes:')) {
          setSubPage('schedule');
        } else if (n.category === 'homework') {
          setSubPage('homework');
        } else if (n.category === 'test') {
          setActiveTab('class');
          setClassSubTab('marks');
          setMarksMode('weekly');
        } else if (n.category === 'medal') {
          setSubPage('achievements');
        }
      }}
      rightSlot={
        otherChild ? (
          <button
            type="button"
            onClick={() => setSelectedChildId(otherChild.id)}
            aria-label={`Switch to ${otherChild.name}`}
            className="px-2.5 py-1.5 rounded-full bg-[#FFF1E8] text-[#9A4E22] text-[11px] font-bold border border-[#F5D8C5] whitespace-nowrap"
          >
            ⇄ {otherChild.name.split(' ')[0]}
          </button>
        ) : undefined
      }
    >
      {/* Sub-pages with stack back navigation */}
      {subPage === 'attendance' && <ParentAttendanceView child={activeChild} />}
      {subPage === 'homework' && <ParentHomeworkView child={activeChild} />}
      {subPage === 'lessons' && <ParentLessonsView child={activeChild} />}
      {subPage === 'schedule' && <ParentScheduleView child={activeChild} />}
      {subPage === 'test_player' && activeTest && (
        <ParentWeeklyTestPlayer
          test={activeTest}
          child={activeChild}
          onClose={() => {
            setSubPage(null);
            setActiveTest(null);
          }}
        />
      )}
      {subPage === 'achievements' && (
        <div className="space-y-4">
          <SurfaceCard tone="peach" className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#9A4E22]">Weekend Top 3 Streak</p>
              <p className="text-2xl font-extrabold text-[#221F1E] mt-0.5 flex items-center gap-1.5">
                <Flame className="w-6 h-6 text-[#E06B3C]" />
                {activeChild.streak.current} Weeks
              </p>
              <p className="text-[11px] text-[#726A66]">
                Best Streak: {activeChild.streak.best} • Total Top 3: {activeChild.streak.totalTop3}
              </p>
            </div>
            <div className="flex gap-2 text-center">
              <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[#EAE3D8]">
                <p className="text-sm font-extrabold text-[#D98A16]">{activeChild.streak.goldCount}</p>
                <p className="text-[10px] text-[#726A66]">Gold</p>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[#EAE3D8]">
                <p className="text-sm font-extrabold text-[#726A66]">{activeChild.streak.silverCount}</p>
                <p className="text-[10px] text-[#726A66]">Silver</p>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-white border border-[#EAE3D8]">
                <p className="text-sm font-extrabold text-[#A05A2C]">{activeChild.streak.bronzeCount}</p>
                <p className="text-[10px] text-[#726A66]">Bronze</p>
              </div>
            </div>
          </SurfaceCard>

          <div className="space-y-2.5">
            {activeChild.achievements.length === 0 ? (
              <EmptyState
                icon={<Trophy className="w-6 h-6" />}
                title="No medals recorded yet"
                description="Weekly medals and milestone badges appear here once released."
              />
            ) : (
              activeChild.achievements.map((ach) => (
                <SurfaceCard key={ach.id} className="p-3.5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF5E4] text-[#D98A16] flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-[#221F1E]">{ach.title}</p>
                    <p className="text-xs text-[#726A66]">{ach.subtitle} • {ach.date}</p>
                  </div>
                </SurfaceCard>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 1: HOME (Hub & Spoke Dashboard matching reference image 02 & 03) */}
      {!subPage && activeTab === 'home' && (
        <div className="space-y-4">
          {/* Warm Greeting Banner + Child Switcher */}
          <SurfaceCard tone="peach" className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#221F1E]">
                  Good Morning, {actor.name.split(' ')[0]}! 👋
                </h2>
                <p className="text-xs text-[#726A66] mt-0.5">
                  Stay connected with your child’s progress.
                </p>
              </div>
              <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} />
            </div>

            {/* Inline Instant Child Switcher (No modal / No scroll jump) */}
            {linkedChildren.length > 1 ? (
              <div
                className="p-1 rounded-2xl bg-white border border-[#EAE3D8] grid grid-cols-2 gap-1"
                role="tablist"
                aria-label="Switch child"
              >
                {linkedChildren.map((ch) => {
                  const c = db.classes.find((x) => x.id === ch.classId);
                  const active = ch.id === activeChild.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChildId(ch.id)}
                      className={`p-2 rounded-xl flex items-center gap-2 text-left transition-all ${
                        active
                          ? 'bg-[#7050E8] text-white shadow-xs'
                          : 'text-[#221F1E] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <AvatarBadge
                        initials={ch.name.slice(0, 2).toUpperCase()}
                        color={active ? '#4933A8' : '#7050E8'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{ch.name}</p>
                        <p className={`text-[10px] truncate ${active ? 'text-white/80' : 'text-[#726A66]'}`}>
                          {c?.displayName} • #{ch.rollNumber}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="w-full p-2.5 rounded-2xl bg-white border border-[#EAE3D8] flex items-center gap-2.5">
                <AvatarBadge
                  initials={activeChild.name.slice(0, 2).toUpperCase()}
                  color="#7050E8"
                  size="sm"
                />
                <div className="text-left">
                  <p className="text-xs font-bold text-[#221F1E]">{activeChild.name}</p>
                  <p className="text-[11px] text-[#726A66]">
                    Class {childClass?.displayName} • Roll #{activeChild.rollNumber}
                  </p>
                </div>
              </div>
            )}
          </SurfaceCard>

          {/* 3 Core Summary Cards (Attendance, Marks, Discipline) */}
          <div className="grid grid-cols-3 gap-2.5">
            <SurfaceCard
              onClick={() => setSubPage('attendance')}
              className="p-3 flex flex-col items-center text-center"
            >
              <CircularProgressRing
                percent={attendancePct}
                size={62}
                strokeWidth={6}
                color="#2E9E5B"
                trackColor="#E5F4EB"
              />
              <span className="text-[11px] font-bold text-[#221F1E] mt-1.5">Attendance</span>
              <span className="text-[10px] text-[#726A66]">This Month</span>
            </SurfaceCard>

            <SurfaceCard
              onClick={() => {
                setActiveTab('class');
                setClassSubTab('marks');
              }}
              className="p-3 flex flex-col items-center text-center"
            >
              <CircularProgressRing
                percent={academicPct}
                size={62}
                strokeWidth={6}
                color="#7050E8"
                trackColor="#ECE7F9"
              />
              <span className="text-[11px] font-bold text-[#221F1E] mt-1.5">Marks</span>
              <span className="text-[10px] text-[#726A66]">Overall %</span>
            </SurfaceCard>

            <SurfaceCard
              onClick={() => {
                setActiveTab('class');
                setClassSubTab('behaviour');
              }}
              className="p-3 flex flex-col items-center text-center"
            >
              <CircularProgressRing
                percent={disciplinePct}
                size={62}
                strokeWidth={6}
                color="#D98A16"
                trackColor="#FEF5E4"
              />
              <span className="text-[11px] font-bold text-[#221F1E] mt-1.5">Discipline</span>
              <span className="text-[10px] text-[#726A66]">Good Standing</span>
            </SurfaceCard>
          </div>

          {/* Weekend Medal Card if child won */}
          {latestWinnerEntry && latestMedal && (
            <SurfaceCard
              tone="lavender"
              onClick={() => setSubPage('achievements')}
              className="p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FEF5E4] text-[#D98A16] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-[#4933A8]">
                    {latestWinnerEntry.medal.toUpperCase()} Medal • {latestMedal.weekLabel}
                  </p>
                  <p className="text-[11px] text-[#5C5552]">
                    {activeChild.name} ranked #{latestWinnerEntry.rank} ({activeChild.streak.current}-week streak!)
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#7050E8]" />
            </SurfaceCard>
          )}

          {/* Quick Access Hub */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#221F1E]">Quick Access</h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {[
                { label: 'Attendance', icon: <Calendar className="w-5 h-5 text-[#2E9E5B]" />, bg: 'bg-[#E9F7EF]', onClick: () => setSubPage('attendance') },
                { label: 'Homework', icon: <BookOpen className="w-5 h-5 text-[#7050E8]" />, bg: 'bg-[#F1EDFD]', badge: childHomeworkPending.length, onClick: () => setSubPage('homework') },
                { label: 'Lessons', icon: <FileText className="w-5 h-5 text-[#E06B3C]" />, bg: 'bg-[#FFF1E8]', onClick: () => setSubPage('lessons') },
                { label: 'Weekly Tests', icon: <Sparkles className="w-5 h-5 text-[#7050E8]" />, bg: 'bg-[#F1EDFD]', onClick: () => { setActiveTab('class'); setClassSubTab('marks'); setMarksMode('weekly'); } },
                { label: 'Schedule', icon: <Clock className="w-5 h-5 text-[#D98A16]" />, bg: 'bg-[#FEF5E4]', onClick: () => setSubPage('schedule') },
                { label: 'Medals', icon: <Trophy className="w-5 h-5 text-[#D98A16]" />, bg: 'bg-[#FEF5E4]', onClick: () => setSubPage('achievements') },
              ].map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={qa.onClick}
                  className="relative p-3 rounded-2xl bg-white border border-[#EAE3D8] flex flex-col items-center gap-1.5 hover:border-[#7050E8]/40 active:scale-95 transition-all"
                >
                  <div className={`w-10 h-10 rounded-xl ${qa.bg} flex items-center justify-center`}>
                    {qa.icon}
                  </div>
                  <span className="text-[11px] font-bold text-[#221F1E]">{qa.label}</span>
                  {qa.badge !== undefined && qa.badge > 0 && (
                    <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#DC3F4A] text-white text-[9px] font-bold flex items-center justify-center">
                      {qa.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Gesture + Accessible Arrow SwipeCarousel for Upcoming Events & Announcements */}
          <SwipeCarousel
            title="Upcoming Events & Circulars"
            onViewAll={() => setActiveTab('events')}
            items={publishedEvents.map((ev) => (
              <SurfaceCard
                key={ev.id}
                onClick={() => {
                  setSelectedEventId(ev.id);
                  setActiveTab('events');
                }}
                tone={ev.kind === 'exam' ? 'lavender' : 'peach'}
                className="p-4 space-y-1.5 h-full"
              >
                <div className="flex items-center justify-between">
                  <StatusChip
                    label={ev.kind.toUpperCase()}
                    tone={ev.kind === 'exam' ? 'purple' : ev.kind === 'holiday' ? 'green' : 'amber'}
                  />
                  <span className="text-[11px] font-bold text-[#726A66]">{ev.date}</span>
                </div>
                <h4 className="text-sm font-bold text-[#221F1E] line-clamp-1">{ev.title}</h4>
                <p className="text-xs text-[#5C5552] line-clamp-2">{ev.description}</p>
              </SurfaceCard>
            ))}
          />

          {/* Recent Academic Updates */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#221F1E]">Recent Updates</h3>
            {childAssessments.slice(0, 2).map((test) => {
              const sub = db.subjects.find((s) => s.id === test.subjectId);
              const attempted = test.attempts[activeChild.id];
              return (
                <SurfaceCard
                  key={test.id}
                  onClick={() => {
                    if (test.inAppEnabled && test.deliveryMode === 'online') {
                      setActiveTest(test);
                      setSubPage('test_player');
                    } else {
                      setActiveTab('class');
                      setClassSubTab('marks');
                      setMarksMode('weekly');
                    }
                  }}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F1EDFD] text-[#7050E8] flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#221F1E] truncate">{test.title}</p>
                      <p className="text-[11px] text-[#726A66] truncate">
                        {sub?.name} • {test.deliveryMode === 'printed' ? 'Printed Paper' : test.inAppEnabled ? 'In-App Test Open' : 'Offline Test'}
                      </p>
                    </div>
                  </div>
                  <StatusChip
                    label={attempted ? `${attempted.totalObtained}/${attempted.maxMarks}` : test.inAppEnabled ? 'Attempt' : 'View'}
                    tone={attempted ? 'green' : 'purple'}
                  />
                </SurfaceCard>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: CLASS (Overview | Marks | Behaviour | Community | Staff) */}
      {!subPage && activeTab === 'class' && (
        <div className="space-y-4">
          <SegmentedTabs
            variant="underline"
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'marks', label: 'Marks' },
              { id: 'behaviour', label: 'Behaviour' },
              { id: 'community', label: 'Community' },
              { id: 'staff', label: 'Staff' },
            ]}
            activeId={classSubTab}
            onChange={(id) => setClassSubTab(id as typeof classSubTab)}
          />

          {/* Class / Overview */}
          {classSubTab === 'overview' && (
            <div className="space-y-4">
              <SurfaceCard className="p-4 space-y-3">
                <div className="flex items-center gap-3.5">
                  <AvatarBadge
                    initials={activeChild.name.slice(0, 2).toUpperCase()}
                    color="#7050E8"
                    size="lg"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-extrabold text-[#221F1E]">{activeChild.name}</h3>
                      <StatusChip
                        label={`${activeChild.categoryTier.toUpperCase()} Tier`}
                        tone={
                          activeChild.categoryTier === 'top'
                            ? 'green'
                            : activeChild.categoryTier === 'middle'
                              ? 'purple'
                              : 'amber'
                        }
                      />
                    </div>
                    <p className="text-xs text-[#726A66]">
                      Class {childClass?.displayName} • Roll #{activeChild.rollNumber} • Adm: {activeChild.admissionNo}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#EAE3D8] text-xs">
                  <div>
                    <span className="text-[#726A66]">Date of Birth: </span>
                    <strong className="text-[#221F1E]">{activeChild.dob}</strong>
                  </div>
                  <div>
                    <span className="text-[#726A66]">Address: </span>
                    <strong className="text-[#221F1E]">{activeChild.address}</strong>
                  </div>
                </div>

                {activeChild.transport.required && (
                  <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] flex items-start gap-2.5 text-xs">
                    <Bus className="w-4 h-4 text-[#7050E8] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-bold text-[#221F1E]">
                        {activeChild.transport.type}: {activeChild.transport.vehicleNo}
                      </p>
                      <p className="text-[11px] text-[#726A66]">
                        Route: {activeChild.transport.routeName} • Pickup: {activeChild.transport.pickupStop} ({activeChild.transport.pickupTime})
                      </p>
                    </div>
                  </div>
                )}
              </SurfaceCard>

              {/* Subject-wise Tier Progression */}
              <SurfaceCard className="p-4 space-y-2.5">
                <h4 className="text-xs font-bold text-[#221F1E]">Subject Levels</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {db.subjects.map((sub) => {
                    const tier = activeChild.subjectTiers[sub.id]?.tier ?? activeChild.categoryTier;
                    return (
                      <div key={sub.id} className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] flex items-center justify-between">
                        <span className="text-xs font-semibold">{sub.shortName}</span>
                        <StatusChip
                          label={tier.toUpperCase()}
                          tone={tier === 'top' ? 'green' : tier === 'middle' ? 'purple' : 'amber'}
                        />
                      </div>
                    );
                  })}
                </div>
              </SurfaceCard>

              {/* Achievements Snapshot */}
              <SurfaceCard
                onClick={() => setSubPage('achievements')}
                className="p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF5E4] text-[#D98A16] flex items-center justify-center">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#221F1E]">
                      Achievements & Weekend Medals ({activeChild.achievements.length})
                    </p>
                    <p className="text-[11px] text-[#726A66]">
                      Current Streak: {activeChild.streak.current} weeks • Total Top 3: {activeChild.streak.totalTop3}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#726A66]" />
              </SurfaceCard>
            </div>
          )}

          {/* Class / Marks (Academic & Weekly Tests — percentages prioritized, no grades!) */}
          {classSubTab === 'marks' && (
            <div className="space-y-4">
              <SegmentedTabs
                tabs={[
                  { id: 'academic', label: 'Academic Marks' },
                  { id: 'weekly', label: 'Weekly Tests' },
                ]}
                activeId={marksMode}
                onChange={(id) => setMarksMode(id as 'academic' | 'weekly')}
              />

              {marksMode === 'academic' ? (
                <div className="space-y-3">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {(['Quarterly', 'Unit Test', 'Half-Yearly', 'Annual'] as ExamType[]).map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setExamFilter(ex)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
                          examFilter === ex
                            ? 'bg-[#7050E8] text-white border-[#7050E8]'
                            : 'bg-white text-[#5C5552] border-[#EAE3D8]'
                        }`}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const rows = db.subjects.map((sub) => {
                      const rec = db.examMarks.find(
                        (m) =>
                          m.studentId === activeChild.id &&
                          m.subjectId === sub.id &&
                          m.examType === examFilter &&
                          m.status === 'approved'
                      );
                      return { sub, rec };
                    });
                    const entered = rows.filter((r) => r.rec);
                    const totalObt = entered.reduce((s, r) => s + (r.rec?.obtainedMarks ?? 0), 0);
                    const totalMax = entered.reduce((s, r) => s + (r.rec?.maxMarks ?? 0), 0);
                    const pct = totalMax > 0 ? Math.round((totalObt / totalMax) * 100) : null;

                    return (
                      <>
                        <SurfaceCard tone="lavender" className="p-4 flex items-center justify-between">
                          <div>
                            <p className="text-xs font-bold text-[#4933A8]">{examFilter} Overall Percentage</p>
                            <p className="text-2xl font-extrabold text-[#221F1E] mt-0.5">
                              {pct !== null ? `${pct}%` : '—'}
                            </p>
                            <p className="text-[11px] text-[#5C5552]">
                              {totalMax > 0 ? `${totalObt} / ${totalMax} marks` : 'Marks not yet published'}
                            </p>
                          </div>
                          {pct !== null && (
                            <CircularProgressRing percent={pct} size={68} color="#7050E8" />
                          )}
                        </SurfaceCard>

                        <SurfaceCard className="divide-y divide-[#EAE3D8]">
                          {rows.map(({ sub, rec }) => {
                            const subPct = rec ? Math.round((rec.obtainedMarks / rec.maxMarks) * 100) : null;
                            return (
                              <div key={sub.id} className="p-3.5 flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full"
                                    style={{ backgroundColor: sub.color }}
                                  />
                                  <span className="text-sm font-bold text-[#221F1E]">{sub.name}</span>
                                </div>
                                <div className="text-right">
                                  <p className="text-sm font-extrabold text-[#221F1E]">
                                    {rec ? `${rec.obtainedMarks} / ${rec.maxMarks}` : '—'}
                                  </p>
                                  <p className="text-[11px] text-[#726A66]">
                                    {subPct !== null ? `${subPct}%` : 'Pending'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </SurfaceCard>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-3">
                  {childAssessments.length === 0 ? (
                    <EmptyState
                      icon={<Sparkles className="w-6 h-6" />}
                      title="No weekly tests yet"
                      description="Weekly tests created by teachers from class notes will appear here."
                    />
                  ) : (
                    childAssessments.map((test) => {
                      const sub = db.subjects.find((s) => s.id === test.subjectId);
                      const attempt = test.attempts[activeChild.id];
                      const printedScore = test.printedMarks?.[activeChild.id];

                      return (
                        <SurfaceCard key={test.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-[11px] font-bold text-[#7050E8]">
                                {sub?.name} • Based on: {test.basedOnNoteTitle}
                              </span>
                              <h4 className="text-sm font-bold text-[#221F1E] mt-0.5">{test.title}</h4>
                            </div>
                            <StatusChip
                              label={
                                printedScore !== undefined
                                  ? `${printedScore}/${test.totalMarks}`
                                  : attempt
                                    ? `${attempt.totalObtained}/${attempt.maxMarks}`
                                    : test.deliveryMode === 'printed'
                                      ? 'Printed Paper'
                                      : test.inAppEnabled
                                        ? 'In-App Open'
                                        : 'In-Class Only'
                              }
                              tone={attempt || printedScore !== undefined ? 'green' : test.inAppEnabled ? 'purple' : 'neutral'}
                            />
                          </div>
                          <p className="text-xs text-[#5C5552]">{test.instructions}</p>
                          <div className="flex items-center justify-between pt-2 border-t border-[#EAE3D8] text-xs">
                            <span className="text-[#726A66]">Deadline: {test.deadline}</span>
                            {test.deliveryMode === 'online' && test.inAppEnabled && !attempt ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTest(test);
                                  setSubPage('test_player');
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-[#7050E8] text-white font-bold"
                              >
                                Attempt Test
                              </button>
                            ) : attempt ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTest(test);
                                  setSubPage('test_player');
                                }}
                                className="text-[#7050E8] font-bold"
                              >
                                View Answers →
                              </button>
                            ) : (
                              <span className="text-[#726A66] font-medium flex items-center gap-1">
                                <Lock className="w-3 h-3" /> In-app attempt disabled
                              </span>
                            )}
                          </div>
                        </SurfaceCard>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* Class / Behaviour */}
          {classSubTab === 'behaviour' && (
            <div className="space-y-3">
              {(() => {
                const entries = db.activityScores.filter(
                  (a) => a.studentId === activeChild.id && a.status === 'submitted'
                );
                const latest = entries[entries.length - 1];
                const remarks = db.remarks.filter((r) => r.studentId === activeChild.id);

                return (
                  <>
                    <SurfaceCard tone="peach" className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-[#9A4E22]">Discipline & Behaviour Standing</p>
                        <p className="text-2xl font-extrabold text-[#221F1E] mt-0.5">{disciplinePct}%</p>
                        <p className="text-[11px] text-[#726A66]">
                          Scale: 1–{db.config.activityScaleMax} • Separate from academic marks
                        </p>
                      </div>
                      <Star className="w-10 h-10 text-[#D98A16] fill-[#D98A16]/20" />
                    </SurfaceCard>

                    {latest && (
                      <SurfaceCard className="p-4 space-y-2.5">
                        <div className="flex justify-between items-center">
                          <h4 className="text-xs font-bold text-[#221F1E]">Latest Activity Scores ({latest.date})</h4>
                          <StatusChip label="Submitted" tone="green" />
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {[
                            ['Neatness', latest.neatness],
                            ['Punctuality', latest.punctuality],
                            ['Healthy Snacks', latest.healthySnacks],
                            ['Lunch Discipline', latest.lunchDiscipline],
                            ['Good Behaviour', latest.goodBehaviour],
                          ].map(([lbl, val]) => (
                            <div key={String(lbl)} className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] flex justify-between">
                              <span className="text-[#5C5552]">{lbl}</span>
                              <strong className="text-[#7050E8]">{val}/{db.config.activityScaleMax}</strong>
                            </div>
                          ))}
                        </div>
                        {latest.remark && (
                          <p className="text-xs text-[#5C5552] bg-[#F4F0FD] p-2.5 rounded-xl">
                            Remark: {latest.remark}
                          </p>
                        )}
                      </SurfaceCard>
                    )}

                    <SurfaceCard className="p-4 space-y-2">
                      <h4 className="text-xs font-bold text-[#221F1E]">Teacher Remarks History</h4>
                      {remarks.length === 0 ? (
                        <p className="text-xs text-[#726A66]">No remarks recorded yet.</p>
                      ) : (
                        remarks.map((r) => (
                          <div key={r.id} className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs space-y-1">
                            <div className="flex justify-between font-bold">
                              <span>{r.authorName}</span>
                              <span className="text-[#726A66] font-normal">{r.createdAt.slice(0, 10)}</span>
                            </div>
                            <p className="text-[#5C5552]">{r.text}</p>
                          </div>
                        ))
                      )}
                    </SurfaceCard>
                  </>
                );
              })()}
            </div>
          )}

          {/* Class / Community (Color-coded messages + privacy-safe rules) */}
          {classSubTab === 'community' && (
            <div className="space-y-3">
              {(() => {
                const settings = db.communitySettings[activeChild.classId];
                const msgs = db.communityMessages.filter(
                  (m) => m.classId === activeChild.classId && m.visibleToParents && !m.removed
                );

                return (
                  <>
                    <SurfaceCard tone="lavender" className="p-3.5 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-[#4933A8]">
                          Class {childClass?.displayName} Community
                        </p>
                        <p className="text-[11px] text-[#5C5552]">
                          Class updates & notices
                        </p>
                      </div>
                    </SurfaceCard>

                    <div className="space-y-2.5">
                      {msgs.map((m) => {
                        const bandColor =
                          m.category === 'homework'
                            ? 'border-l-4 border-l-[#3B82F6]'
                            : m.category === 'exam'
                              ? 'border-l-4 border-l-[#DC3F4A]'
                              : m.category === 'lesson'
                                ? 'border-l-4 border-l-[#7050E8]'
                                : m.category === 'event'
                                  ? 'border-l-4 border-l-[#2E9E5B]'
                                  : m.category === 'medal'
                                    ? 'border-l-4 border-l-[#D98A16] bg-[#FFFDF5]'
                                    : '';
                        const likes = m.reactions['👍']?.length ?? 0;

                        return (
                          <SurfaceCard key={m.id} className={`p-3.5 space-y-2 ${bandColor}`}>
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="text-xs font-bold text-[#221F1E]">{m.authorName}</span>
                                <span className="text-[10px] text-[#726A66] ml-1.5">{m.authorRole}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {m.category !== 'chat' && (
                                  <StatusChip
                                    label={m.category.toUpperCase()}
                                    tone={
                                      m.category === 'exam'
                                        ? 'red'
                                        : m.category === 'event'
                                          ? 'green'
                                          : m.category === 'medal'
                                            ? 'amber'
                                            : 'purple'
                                    }
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => reportCommunityMessage(m.id)}
                                  aria-label="Report post"
                                  className="text-[#726A66] hover:text-[#DC3F4A]"
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-[#221F1E] leading-relaxed">{m.text}</p>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[10px] text-[#726A66]">{m.createdAt.slice(0, 10)}</span>
                              <button
                                type="button"
                                onClick={() => toggleCommunityReaction(m.id)}
                                className="px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#EAE3D8] text-[11px] font-semibold"
                              >
                                👍 {likes > 0 ? likes : 'Acknowledge'}
                              </button>
                            </div>
                          </SurfaceCard>
                        );
                      })}
                    </div>

                    {settings?.allowParentComments && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={communityComment}
                          onChange={(e) => setCommunityComment(e.target.value)}
                          placeholder="Write a class community reply..."
                          className="flex-1 px-3.5 py-2.5 rounded-2xl bg-white border border-[#EAE3D8] text-xs"
                        />
                        <button
                          type="button"
                          onClick={sendCommunityReply}
                          className="px-4 py-2.5 rounded-2xl bg-[#7050E8] text-white text-xs font-bold"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* Class / Staff (In-Charge has Call + Message; Subject Teachers view-only / Message only) */}
          {classSubTab === 'staff' && (
            <div className="space-y-2.5">
              {classTeachers.map((t) => {
                const isInCharge = t.id === childClass?.inChargeTeacherId;
                const perms = canContactUserDirectly(db, actor, t, activeChild.id);
                const subjectNames = db.subjects
                  .filter((s) => t.assignedSubjectIds.includes(s.id))
                  .map((s) => s.name)
                  .join(', ');

                return (
                  <SurfaceCard
                    key={t.id}
                    onClick={() => setSelectedStaffDetailId(t.id)}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge initials={t.avatarInitials} color={t.avatarColor} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold text-[#221F1E] truncate">{t.name}</p>
                          {isInCharge && <StatusChip label="Class In-Charge" tone="purple" />}
                        </div>
                        <p className="text-xs text-[#726A66] truncate">{subjectNames || t.designation}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {perms.canCall && (
                        <button
                          type="button"
                          onClick={() =>
                            notify(`Calling ${t.name} via school extension (${t.schoolExtension ?? 'Front Desk'})`, 'info')
                          }
                          aria-label={`Call ${t.name}`}
                          className="w-9 h-9 rounded-xl bg-[#E9F7EF] text-[#1F7A44] flex items-center justify-center"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                      )}
                      {perms.canMessage && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMessageRecipientId(t.id);
                            setActiveTab('messages');
                          }}
                          className="px-3 py-2 rounded-xl bg-[#F1EDFD] text-[#7050E8] text-xs font-bold"
                        >
                          Message
                        </button>
                      )}
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MESSAGES */}
      {!subPage && activeTab === 'messages' && (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {[classInCharge, principalUser].filter(Boolean).map((u) => {
              if (!u) return null;
              const active = activeMessageRecipientId === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setActiveMessageRecipientId(u.id)}
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-bold whitespace-nowrap flex items-center gap-2 ${
                    active
                      ? 'bg-[#7050E8] text-white border-[#7050E8]'
                      : 'bg-white text-[#221F1E] border-[#EAE3D8]'
                  }`}
                >
                  <span>{u.name}</span>
                  <span className={`text-[10px] ${active ? 'text-white/80' : 'text-[#726A66]'}`}>
                    ({u.roles.includes('principal') ? 'Principal • In-App' : 'Class In-Charge'})
                  </span>
                </button>
              );
            })}
          </div>

          <SurfaceCard className="p-4 space-y-3">
            {(() => {
              const target = db.users.find((u) => u.id === activeMessageRecipientId);
              const threadMsgs = db.directMessages.filter(
                (m) =>
                  (m.senderId === actor.id && m.recipientId === activeMessageRecipientId) ||
                  (m.senderId === activeMessageRecipientId && m.recipientId === actor.id)
              );

              return (
                <>
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE3D8]">
                    <div>
                      <h4 className="text-sm font-bold text-[#221F1E]">{target?.name}</h4>
                      <p className="text-[11px] text-[#726A66]">
                        {target?.roles.includes('principal')
                          ? 'Principal’s Office'
                          : `Class In-Charge (${childClass?.displayName})`}
                      </p>
                    </div>
                    {target?.id === classInCharge?.id && (
                      <button
                        type="button"
                        onClick={() =>
                          notify(`School desk call routed to ${target?.name} (${target?.schoolExtension ?? 'Ext. 202'})`, 'info')
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#E9F7EF] text-[#1F7A44] text-xs font-bold flex items-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" /> Call
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto">
                    {threadMsgs.length === 0 ? (
                      <p className="text-xs text-[#726A66] py-6 text-center">
                        Start a conversation with {target?.name}.
                      </p>
                    ) : (
                      threadMsgs.map((m) => {
                        const mine = m.senderId === actor.id;
                        return (
                          <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs ${
                                mine
                                  ? 'bg-[#7050E8] text-white rounded-br-xs'
                                  : 'bg-[#FAF7F2] border border-[#EAE3D8] text-[#221F1E] rounded-bl-xs'
                              }`}
                            >
                              <p>{m.text}</p>
                              <p className={`text-[10px] mt-1 ${mine ? 'text-white/75' : 'text-[#726A66]'}`}>
                                {m.createdAt.slice(11, 16)}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-[#EAE3D8]">
                    <input
                      type="text"
                      value={messageDraft}
                      onChange={(e) => setMessageDraft(e.target.value)}
                      placeholder={`Message ${target?.name}...`}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        sendDirectMessage(activeMessageRecipientId, messageDraft, activeChild.id);
                        setMessageDraft('');
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#7050E8] text-white text-xs font-bold"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </>
              );
            })()}
          </SurfaceCard>
        </div>
      )}

      {/* TAB 4: EVENTS */}
      {!subPage && activeTab === 'events' && (
        <div className="space-y-4">
          <SegmentedTabs
            tabs={[
              { id: 'all', label: 'All' },
              { id: 'school', label: 'School' },
              { id: 'exam', label: 'Exams' },
              { id: 'sports', label: 'Sports' },
              { id: 'holiday', label: 'Holidays' },
            ]}
            activeId={eventFilter}
            onChange={(id) => setEventFilter(id as typeof eventFilter)}
          />

          <div className="space-y-3">
            {publishedEvents
              .filter((e) => {
                if (eventFilter === 'all') return true;
                if (eventFilter === 'school') return e.kind === 'event' || e.kind === 'circular' || e.kind === 'announcement';
                return e.kind === eventFilter;
              })
              .map((ev) => (
                <SurfaceCard
                  key={ev.id}
                  onClick={() => setSelectedEventId(selectedEventId === ev.id ? null : ev.id)}
                  className="p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusChip
                      label={ev.kind.toUpperCase()}
                      tone={ev.kind === 'exam' ? 'purple' : ev.kind === 'holiday' ? 'green' : 'amber'}
                    />
                    <span className="text-xs font-bold text-[#726A66]">
                      {ev.date} {ev.time ? `• ${ev.time}` : ''}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[#221F1E]">{ev.title}</h4>
                  <p className="text-xs text-[#5C5552]">{ev.description}</p>
                </SurfaceCard>
              ))}
          </div>

          {/* Exam Schedule Preview */}
          <SurfaceCard className="p-4 space-y-2.5">
            <h4 className="text-xs font-bold text-[#221F1E]">
              Half-Yearly Examination Timetable ({childClass?.displayName})
            </h4>
            <div className="divide-y divide-[#EAE3D8]">
              {db.examSchedules
                .filter((ex) => ex.classId === activeChild.classId && ex.status === 'published')
                .map((ex) => {
                  const sub = db.subjects.find((s) => s.id === ex.subjectId);
                  return (
                    <div key={ex.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#221F1E]">{sub?.name}</span>
                      <span className="text-[#726A66]">{ex.date} • {ex.startTime}–{ex.endTime}</span>
                    </div>
                  );
                })}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 5: PROFILE */}
      {!subPage && activeTab === 'profile' && (
        <div className="space-y-4">
          <SurfaceCard className="p-4 flex items-center gap-3.5">
            <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} size="lg" />
            <div>
              <h3 className="text-base font-extrabold text-[#221F1E]">{actor.name}</h3>
              <p className="text-xs text-[#726A66]">{actor.email}</p>
              <StatusChip label="Verified Parent Account" tone="green" />
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-2.5">
            <h4 className="text-xs font-bold text-[#221F1E]">Linked Children ({linkedChildren.length})</h4>
            {linkedChildren.map((ch) => {
              const c = db.classes.find((x) => x.id === ch.classId);
              return (
                <div
                  key={ch.id}
                  onClick={() => {
                    setSelectedChildId(ch.id);
                    setActiveTab('home');
                  }}
                  className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-bold">{ch.name}</p>
                    <p className="text-xs text-[#726A66]">Class {c?.displayName} • Roll #{ch.rollNumber}</p>
                  </div>
                  <StatusChip
                    label={ch.id === activeChild.id ? 'Active' : 'Switch'}
                    tone={ch.id === activeChild.id ? 'purple' : 'neutral'}
                  />
                </div>
              );
            })}
          </SurfaceCard>
        </div>
      )}

      {/* Teacher Detail Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedStaffDetailId)}
        onClose={() => setSelectedStaffDetailId(null)}
        title="Teacher Profile"
      >
        {selectedStaffDetailId && (() => {
          const t = db.users.find((u) => u.id === selectedStaffDetailId);
          if (!t) return null;
          const isInCharge = t.id === childClass?.inChargeTeacherId;
          const perms = canContactUserDirectly(db, actor, t, activeChild.id);
          const subjects = db.subjects
            .filter((s) => t.assignedSubjectIds.includes(s.id))
            .map((s) => s.name);
          const classes = db.classes
            .filter((c) => t.assignedClassIds.includes(c.id))
            .map((c) => c.displayName);

          return (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <AvatarBadge initials={t.avatarInitials} color={t.avatarColor} size="lg" />
                <div>
                  <h4 className="text-base font-extrabold">{t.name}</h4>
                  <p className="text-[#726A66]">{t.designation}</p>
                  {isInCharge && <StatusChip label={`Class In-Charge (${childClass?.displayName})`} tone="purple" />}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#EAE3D8] space-y-1.5">
                <p><strong>Subjects:</strong> {subjects.join(', ') || 'General'}</p>
                <p><strong>Classes:</strong> {classes.join(', ') || childClass?.displayName}</p>
                {t.schoolExtension && <p><strong>School Desk:</strong> {t.schoolExtension}</p>}
              </div>
              <div className="flex gap-2">
                {perms.canCall && (
                  <button
                    type="button"
                    onClick={() => notify(`Calling ${t.name} (${t.schoolExtension ?? 'Ext. 202'})`, 'info')}
                    className="flex-1 py-2.5 rounded-xl bg-[#E9F7EF] text-[#1F7A44] font-bold flex items-center justify-center gap-1"
                  >
                    <Phone className="w-4 h-4" /> Call In-Charge
                  </button>
                )}
                {perms.canMessage && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStaffDetailId(null);
                      setActiveMessageRecipientId(t.id);
                      setActiveTab('messages');
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
                  >
                    Send Message
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </BottomSheet>
    </AppShell>
  );
};
