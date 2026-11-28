import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  Megaphone,
  MessageSquarePlus,
  Shield,
  Star,
  Trophy,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import { TODAY_ISO } from '@/data/seedData';
import * as svc from '@/services/schoolService';
import {
  AvatarBadge,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
} from '@/components/ui/DesignSystem';

export const InChargeBehaviourModule: React.FC<{ classId: string }> = ({ classId }) => {
  const { db, mutate } = useSchool();
  const students = db.students.filter((s) => s.classId === classId && s.status === 'active');
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id ?? '');
  const [neatness, setNeatness] = useState(5);
  const [punctuality, setPunctuality] = useState(5);
  const [healthySnacks, setHealthySnacks] = useState(5);
  const [lunchDiscipline, setLunchDiscipline] = useState(5);
  const [goodBehaviour, setGoodBehaviour] = useState(5);
  const [remark, setRemark] = useState('');

  const liveAvgPct = Math.round(
    ((neatness + punctuality + healthySnacks + lunchDiscipline + goodBehaviour) / (5 * db.config.activityScaleMax)) *
      100
  );

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? students[0];
  const weeklyBehaviourAvg = selectedStudent
    ? svc.computeStudentDisciplineScore(db, selectedStudent.id)
    : 0;
  const studentRemarks = db.remarks.filter((r) => r.studentId === selectedStudent?.id);

  const handleSaveScore = (status: 'draft' | 'submitted') => {
    if (!selectedStudent) return;
    mutate(
      (draft, actorId) =>
        svc.saveActivityScore(draft, actorId, {
          classId,
          studentId: selectedStudent.id,
          date: TODAY_ISO,
          neatness,
          punctuality,
          healthySnacks,
          lunchDiscipline,
          goodBehaviour,
          remark: remark.trim() || undefined,
          status,
        }),
      status === 'submitted' ? `Activity score submitted for ${selectedStudent.name}!` : 'Draft saved'
    );
    setRemark('');
  };

  const handleAddRemark = () => {
    if (!selectedStudent || !remark.trim()) return;
    mutate(
      (draft, actorId) => {
        const actor = draft.users.find((u) => u.id === actorId);
        draft.remarks.unshift({
          id: `rem-${Date.now()}`,
          schoolId: draft.config.id,
          classId,
          studentId: selectedStudent.id,
          authorId: actorId,
          authorName: actor?.name ?? 'Class In-Charge',
          authorRole: actor?.designation ?? 'Class In-Charge',
          text: remark.trim(),
          createdAt: new Date().toISOString(),
        });
      },
      `Remark added for ${selectedStudent.name}`
    );
    setRemark('');
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {students.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedStudentId(s.id)}
            className={`px-3 py-2 rounded-2xl border text-xs font-bold whitespace-nowrap flex items-center gap-2 ${
              selectedStudent?.id === s.id
                ? 'bg-[#7050E8] text-white border-[#7050E8]'
                : 'bg-white text-[#221F1E] border-[#EAE3D8]'
            }`}
          >
            <span>#{s.rollNumber} {s.name}</span>
          </button>
        ))}
      </div>

      {selectedStudent && (
        <SurfaceCard className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-[#221F1E]">{selectedStudent.name}</h4>
              <p className="text-[11px] text-[#726A66]">
                Weekly Avg: <strong className="text-[#7050E8]">{weeklyBehaviourAvg}%</strong> • Today: {liveAvgPct}%
              </p>
            </div>
            <StatusChip label={`Today: ${liveAvgPct}%`} tone="purple" icon={<Star className="w-3 h-3" />} />
          </div>

          <div className="space-y-2.5">
            {(
              [
                ['Neatness', neatness, setNeatness],
                ['Punctuality', punctuality, setPunctuality],
                ['Healthy Snacks', healthySnacks, setHealthySnacks],
                ['Lunch Discipline', lunchDiscipline, setLunchDiscipline],
                ['Good Behaviour', goodBehaviour, setGoodBehaviour],
              ] as const
            ).map(([label, val, setter]) => (
              <div key={label} className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]">
                <span className="text-xs font-bold text-[#221F1E]">{label}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setter(num)}
                      className={`w-7 h-7 rounded-lg text-xs font-extrabold ${
                        val === num
                          ? 'bg-[#7050E8] text-white'
                          : 'bg-white border border-[#EAE3D8] text-[#5C5552]'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <input
            type="text"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder="Optional student remark (parent notified on submit)..."
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs"
          />

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleSaveScore('draft')}
              className="py-2.5 rounded-xl bg-[#F4EFE6] text-xs font-bold text-[#221F1E]"
            >
              Draft
            </button>
            <button
              type="button"
              onClick={handleAddRemark}
              className="py-2.5 rounded-xl bg-[#FFF1E8] text-xs font-bold text-[#9A4E22] flex items-center justify-center gap-1"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" /> Remark
            </button>
            <button
              type="button"
              onClick={() => handleSaveScore('submitted')}
              className="py-2.5 rounded-xl bg-[#7050E8] text-white text-xs font-bold"
            >
              Submit Score
            </button>
          </div>

          {studentRemarks.length > 0 && (
            <div className="pt-2 border-t border-[#EAE3D8] space-y-1.5">
              <p className="text-[11px] font-bold text-[#726A66]">Recent Remarks</p>
              {studentRemarks.slice(0, 2).map((r) => (
                <p key={r.id} className="text-xs text-[#5C5552] bg-[#FAF7F2] p-2 rounded-xl">
                  {r.text}
                </p>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}
    </div>
  );
};

export const Top3LeaderboardCard: React.FC<{ classId: string; canShareToCommunity?: boolean }> = ({
  classId,
  canShareToCommunity,
}) => {
  const { db, actor, mutate } = useSchool();
  const [filter, setFilter] = useState<'overall' | 'academic' | 'discipline' | 'subject'>('overall');
  const [subjectId, setSubjectId] = useState(db.subjects[0]?.id ?? 'sub-mat');

  const top3 = useMemo(
    () => svc.computeTop3Leaderboard(db, classId, filter, subjectId),
    [db, classId, filter, subjectId]
  );

  const shareLeaderboard = () => {
    if (db.config.leaderboardPrivacy === 'disabled') return;
    const summary = top3
      .map((r) =>
        db.config.leaderboardPrivacy === 'anonymous'
          ? `#${r.rank} Student (${r.overallScore}%)`
          : `#${r.rank} ${r.student.name} (${r.overallScore}%)`
      )
      .join(' • ');
    mutate(
      (draft) => {
        draft.communityMessages.unshift({
          id: `cm-${Date.now()}`,
          schoolId: draft.config.id,
          classId,
          authorId: actor.id,
          authorName: actor.name,
          authorRole: actor.designation,
          category: 'medal',
          text: `Top 3 Class Leaderboard (${filter.toUpperCase()}): ${summary}`,
          pinned: false,
          visibleToParents: true,
          reactions: {},
          reportedBy: [],
          createdAt: new Date().toISOString(),
        });
      },
      'Leaderboard posted to Class Community!'
    );
  };

  return (
    <SurfaceCard tone="peach" className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#D98A16]" />
          <h4 className="text-xs font-extrabold text-[#221F1E]">Top 3 Leaderboard</h4>
        </div>
        {canShareToCommunity && db.config.leaderboardPrivacy !== 'disabled' && (
          <button
            type="button"
            onClick={shareLeaderboard}
            className="px-2.5 py-1 rounded-xl bg-white border border-[#EAE3D8] text-[11px] font-bold text-[#7050E8]"
          >
            Share to Community
          </button>
        )}
      </div>

      <SegmentedTabs
        tabs={[
          { id: 'overall', label: 'Overall' },
          { id: 'academic', label: 'Academic' },
          { id: 'discipline', label: 'Discipline' },
          { id: 'subject', label: 'Subject' },
        ]}
        activeId={filter}
        onChange={(id) => setFilter(id as typeof filter)}
      />

      {filter === 'subject' && (
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
        >
          {db.subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      )}

      <div className="space-y-2">
        {top3.map((row) => (
          <div
            key={row.student.id}
            className="p-2.5 rounded-xl bg-white border border-[#EAE3D8] flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center text-white ${
                  row.rank === 1 ? 'bg-[#D98A16]' : row.rank === 2 ? 'bg-[#726A66]' : 'bg-[#A05A2C]'
                }`}
              >
                {row.rank}
              </span>
              <AvatarBadge initials={row.student.name.slice(0, 2).toUpperCase()} color="#7050E8" size="sm" />
              <div>
                <p className="text-xs font-bold text-[#221F1E]">{row.student.name}</p>
                <p className="text-[10px] text-[#726A66]">
                  Acad: {row.academicPct}% • Disc: {row.disciplinePct}%
                </p>
              </div>
            </div>
            <span className="text-sm font-extrabold text-[#7050E8]">{row.overallScore}%</span>
          </div>
        ))}
      </div>
    </SurfaceCard>
  );
};

export const InChargeCommunityAndMedalsModule: React.FC<{ classId: string }> = ({ classId }) => {
  const { db, mutate } = useSchool();
  const settings = db.communitySettings[classId] ?? {
    classId,
    allowStudentMessages: false,
    allowSubjectTeacherMessages: true,
    allowParentReactions: true,
    allowParentComments: false,
    onlyAdminCanPost: false,
    muted: false,
  };
  const draftMedals = db.weeklyMedals.filter((m) => m.classId === classId);
  const [circularTitle, setCircularTitle] = useState('');
  const [circularBody, setCircularBody] = useState('');

  const toggleSetting = (key: keyof typeof settings) => {
    if (key === 'classId') return;
    mutate(
      (draft, actorId) =>
        svc.updateCommunitySettings(draft, actorId, classId, { [key]: !settings[key] }),
      'Community permission updated'
    );
  };

  return (
    <div className="space-y-4">
      <SurfaceCard className="p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#7050E8]" />
          <h4 className="text-xs font-bold text-[#221F1E]">Class Community Controls</h4>
        </div>
        {[
          ['allowSubjectTeacherMessages', 'Allow Subject Teachers to Message'],
          ['allowParentReactions', 'Allow Parent Reactions (👍)'],
          ['allowParentComments', 'Allow Parent Comments'],
          ['onlyAdminCanPost', 'Only In-Charge / Principal Can Post'],
        ].map(([k, label]) => (
          <label
            key={k}
            className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] text-xs"
          >
            <span className="font-semibold">{label}</span>
            <input
              type="checkbox"
              checked={Boolean(settings[k as keyof typeof settings])}
              onChange={() => toggleSetting(k as keyof typeof settings)}
            />
          </label>
        ))}
      </SurfaceCard>

      {/* Weekend Medals Draft Review & Release (Auto-calculated from Academic + Weekly Behaviour Avg) */}
      <SurfaceCard tone="lavender" className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#D98A16]" />
            <h4 className="text-xs font-bold text-[#4933A8]">Weekend Top 3 & Medals</h4>
          </div>
          <span className="text-[10px] font-semibold text-[#726A66]">Auto-calculated</span>
        </div>
        {draftMedals.map((m) => (
          <div key={m.id} className="p-3 rounded-xl bg-white border border-[#EAE3D8] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold">{m.weekLabel}</span>
              <StatusChip
                label={m.status === 'released' ? 'Released' : 'Ready to Release'}
                tone={m.status === 'released' ? 'green' : 'amber'}
              />
            </div>
            <div className="space-y-1">
              {m.winners.map((w) => {
                const stu = db.students.find((s) => s.id === w.studentId);
                const behAvg = svc.computeStudentDisciplineScore(db, w.studentId);
                return (
                  <div key={w.studentId} className="flex justify-between text-[11px]">
                    <span>
                      #{w.rank} ({w.medal.toUpperCase()}) {stu?.name}
                    </span>
                    <span>
                      Beh: {behAvg}% • <strong>{w.score}%</strong>
                    </span>
                  </div>
                );
              })}
            </div>
            {m.status === 'draft' && (
              <button
                type="button"
                onClick={() =>
                  mutate(
                    (draft, actorId) => svc.releaseWeeklyMedals(draft, actorId, m.id),
                    'Weekly medals approved & posted to Class Community!'
                  )
                }
                className="w-full py-2 rounded-xl bg-[#7050E8] text-white font-bold flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve & Release Weekly Report + Medals
              </button>
            )}
          </div>
        ))}
      </SurfaceCard>

      {/* Class Circulars */}
      <SurfaceCard className="p-4 space-y-2.5 text-xs">
        <div className="flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#7050E8]" />
          <h4 className="font-bold text-[#221F1E]">Send Class Circular</h4>
        </div>
        <input
          type="text"
          value={circularTitle}
          onChange={(e) => setCircularTitle(e.target.value)}
          placeholder="Circular title (e.g. Science Model Submission)"
          className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
        />
        <textarea
          rows={2}
          value={circularBody}
          onChange={(e) => setCircularBody(e.target.value)}
          placeholder="Details for class parents & teachers..."
          className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
        />
        <button
          type="button"
          onClick={() => {
            if (!circularTitle.trim() || !circularBody.trim()) return;
            mutate(
              (draft, actorId) =>
                svc.createEventOrCircular(draft, actorId, {
                  kind: 'circular',
                  title: circularTitle,
                  description: circularBody,
                  date: TODAY_ISO,
                  audience: 'class',
                  classId,
                }),
              'Class circular published!'
            );
            setCircularTitle('');
            setCircularBody('');
          }}
          className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
        >
          Publish Class Circular
        </button>
      </SurfaceCard>
    </div>
  );
};
