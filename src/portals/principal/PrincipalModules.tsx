import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FileWarning,
  History,
  KeyRound,
  Plus,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import * as svc from '@/services/schoolService';
import { isGrantCurrentlyActive } from '@/services/authService';
import {
  ExamType,
  PermissionKey,
  PermissionScopeType,
} from '@/types/domain';
import {
  AvatarBadge,
  SegmentedTabs,
  StatusChip,
  SurfaceCard,
} from '@/components/ui/DesignSystem';

const ALL_DELEGATABLE_PERMISSIONS: { key: PermissionKey; label: string }[] = [
  { key: 'manage_student_attendance', label: 'Manage Student Attendance' },
  { key: 'correct_student_attendance', label: 'Correct Student Attendance' },
  { key: 'manage_staff_attendance', label: 'Manage Staff Attendance' },
  { key: 'manage_timetable_drafts', label: 'Manage Timetable Drafts' },
  { key: 'publish_timetable', label: 'Publish Timetable' },
  { key: 'create_circulars', label: 'Create Circulars' },
  { key: 'publish_circulars', label: 'Publish Circulars' },
  { key: 'assign_substitutes', label: 'Assign Substitute Teachers' },
  { key: 'view_academic_reports', label: 'View Academic Reports' },
  { key: 'view_attendance_reports', label: 'View Attendance Reports' },
  { key: 'view_staffing_reports', label: 'View Staffing Reports' },
  { key: 'approve_staff_leave', label: 'Approve Staff Leave' },
  { key: 'manage_class_community', label: 'Manage Class Community' },
  { key: 'enter_discipline_marks', label: 'Enter Student Discipline Marks' },
  { key: 'view_class_academic', label: 'View Class-Wide Academics' },
  { key: 'create_assessments', label: 'Create Class Assessments' },
  { key: 'create_lesson_plans', label: 'Create Lesson Plans' },
];

export const PrincipalPermissionsModule: React.FC<{ initialTeacherId?: string }> = ({
  initialTeacherId,
}) => {
  const { db, mutate } = useSchool();
  const staff = db.users.filter((u) => !u.roles.includes('parent') && !u.roles.includes('principal') && u.status === 'active');
  const [selectedTeacherId, setSelectedTeacherId] = useState(
    initialTeacherId || staff[0]?.id || 'teacher-karthik'
  );
  const [permKey, setPermKey] = useState<PermissionKey>('assign_substitutes');
  const [scopeType, setScopeType] = useState<PermissionScopeType>('selected_classes');
  const [scopeClassIds, setScopeClassIds] = useState<string[]>(['cls-7-a']);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');

  const teacher = staff.find((u) => u.id === selectedTeacherId) ?? staff[0];
  const teacherGrants = db.permissionGrants.filter((g) => g.teacherId === teacher?.id);
  const activeGrants = teacherGrants.filter((g) => isGrantCurrentlyActive(g));

  const toggleClassInScope = (cid: string) => {
    setScopeClassIds((prev) =>
      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
    );
  };

  const handleGrant = () => {
    if (!teacher) return;
    mutate(
      (draft, actorId) =>
        svc.grantTeacherPermission(draft, actorId, {
          teacherId: teacher.id,
          permissionKey: permKey,
          scopeType,
          scopeIds: scopeType === 'selected_classes' ? scopeClassIds : [],
          requiresApproval,
          expiresAt: expiresAt ? `${expiresAt}T23:59:59Z` : undefined,
          note: note.trim() || undefined,
        }),
      `Granted ${permKey.replace(/_/g, ' ')} to ${teacher.name}!`
    );
    setNote('');
  };

  return (
    <div className="space-y-4">
      <select
        aria-label="Select teacher for permission management"
        value={teacher?.id ?? ''}
        onChange={(e) => setSelectedTeacherId(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#EAE3D8] text-xs font-bold"
      >
        {staff.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} ({t.designation})
          </option>
        ))}
      </select>

      {teacher && (
        <>
          <SurfaceCard tone="lavender" className="p-4 space-y-2 text-xs">
            <div className="flex items-center gap-3">
              <AvatarBadge initials={teacher.avatarInitials} color={teacher.avatarColor} />
              <div>
                <h4 className="text-sm font-extrabold text-[#221F1E]">{teacher.name}</h4>
                <p className="text-[11px] text-[#5C5552]">
                  Roles: {teacher.roles.join(', ')} • Classes: {teacher.assignedClassIds.length}
                </p>
              </div>
            </div>
            <div className="pt-1 flex flex-wrap gap-1.5">
              <StatusChip label={`${activeGrants.length} Active Delegations`} tone="purple" />
              {teacher.inChargeClassId && (
                <StatusChip
                  label={`In-Charge: ${db.classes.find((c) => c.id === teacher.inChargeClassId)?.displayName}`}
                  tone="green"
                />
              )}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#7050E8]" />
              <h4 className="font-bold text-[#221F1E]">Grant Individual Permission</h4>
            </div>

            <select
              value={permKey}
              onChange={(e) => setPermKey(e.target.value as PermissionKey)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
            >
              {ALL_DELEGATABLE_PERMISSIONS.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>

            <select
              value={scopeType}
              onChange={(e) => setScopeType(e.target.value as PermissionScopeType)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
            >
              <option value="assigned_class">Scope: Assigned Class(es) Only</option>
              <option value="selected_classes">Scope: Selected Classes</option>
              <option value="department">Scope: Department</option>
              <option value="entire_school">Scope: Entire School (Exceptional)</option>
            </select>

            {scopeType === 'selected_classes' && (
              <div className="flex flex-wrap gap-1.5">
                {db.classes.map((c) => {
                  const chosen = scopeClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleClassInScope(c.id)}
                      className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] ${
                        chosen
                          ? 'bg-[#7050E8] text-white border-[#7050E8]'
                          : 'bg-white border-[#EAE3D8] text-[#5C5552]'
                      }`}
                    >
                      {c.displayName}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-[#726A66] block mb-1">Optional Expiry</label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
                />
              </div>
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] self-end">
                <span className="font-semibold">Needs Approval</span>
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                />
              </label>
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Grant reason / scope note..."
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />

            <button
              type="button"
              onClick={handleGrant}
              className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Grant Permission
            </button>
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-2.5 text-xs">
            <h4 className="font-bold text-[#221F1E]">Grant History & Immediate Revocation</h4>
            {teacherGrants.length === 0 ? (
              <p className="text-[#726A66]">No individual grants assigned to this staff member.</p>
            ) : (
              teacherGrants.map((g) => {
                const active = isGrantCurrentlyActive(g);
                return (
                  <div
                    key={g.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      active ? 'bg-white border-[#EAE3D8]' : 'bg-[#FAF7F2] border-[#EAE3D8] opacity-70'
                    }`}
                  >
                    <div>
                      <p className="font-bold text-[#221F1E]">{g.permissionKey.replace(/_/g, ' ')}</p>
                      <p className="text-[11px] text-[#726A66]">
                        Scope: {g.scopeType.replace(/_/g, ' ')}
                        {g.scopeIds.length > 0 ? ` (${g.scopeIds.length} classes)` : ''}
                      </p>
                      {g.note && <p className="text-[10px] text-[#5C5552] mt-0.5">{g.note}</p>}
                    </div>
                    {active ? (
                      <button
                        type="button"
                        onClick={() =>
                          mutate(
                            (draft, actorId) => svc.revokeTeacherPermission(draft, actorId, g.id),
                            'Permission revoked immediately!'
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#FEECEE] text-[#C82834] font-bold shrink-0 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Revoke
                      </button>
                    ) : (
                      <StatusChip label={g.status.toUpperCase()} tone="red" />
                    )}
                  </div>
                );
              })
            )}
          </SurfaceCard>
        </>
      )}
    </div>
  );
};

export const PrincipalDataControlModule: React.FC = () => {
  const { db, mutate } = useSchool();
  const [tab, setTab] = useState<'override' | 'audit'>('override');
  const [type, setType] = useState<'marks' | 'attendance' | 'discipline' | 'category'>('marks');
  const [classId, setClassId] = useState('cls-7-a');
  const studentsInClass = db.students.filter((s) => s.classId === classId && s.status === 'active');
  const [studentId, setStudentId] = useState(studentsInClass[0]?.id ?? 'stu-aarav');
  const [subjectId, setSubjectId] = useState('sub-mat');
  const [newValue, setNewValue] = useState('95');
  const [reason, setReason] = useState('');

  const selectedStudent = db.students.find((s) => s.id === studentId) ?? studentsInClass[0];
  const currentEntry = (() => {
    if (!selectedStudent) return 'N/A';
    if (type === 'marks') {
      const m = db.examMarks.find(
        (x) => x.studentId === selectedStudent.id && x.subjectId === subjectId && x.examType === 'Quarterly'
      );
      return m ? `${m.obtainedMarks} / ${m.maxMarks}` : 'Not entered';
    }
    if (type === 'category') return selectedStudent.categoryTier.toUpperCase();
    if (type === 'discipline') {
      const a = [...db.activityScores].reverse().find((x) => x.studentId === selectedStudent.id);
      return a ? `${a.goodBehaviour}/5` : '5/5';
    }
    const att = [...db.attendanceSessions]
      .reverse()
      .find((s) => s.classId === classId && s.entries[selectedStudent.id]);
    return att ? att.entries[selectedStudent.id] : 'P';
  })();

  const handleOverride = () => {
    if (!selectedStudent) return;
    mutate(
      (draft, actorId) =>
        svc.overrideRecordAsPrincipal(draft, actorId, {
          type,
          classId,
          studentId: selectedStudent.id,
          subjectId: type === 'marks' ? subjectId : undefined,
          examType: 'Quarterly' as ExamType,
          newValue,
          reason,
        }),
      'Record overridden & recorded in Audit Trail!'
    );
    setReason('');
  };

  return (
    <div className="space-y-4">
      <SegmentedTabs
        tabs={[
          { id: 'override', label: 'Data Override' },
          { id: 'audit', label: `Audit Trail (${db.auditLogs.length})` },
        ]}
        activeId={tab}
        onChange={(id) => setTab(id as 'override' | 'audit')}
      />

      {tab === 'override' ? (
        <SurfaceCard className="p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#7050E8]" />
            <h4 className="font-bold text-[#221F1E]">Principal Record Override (Audited)</h4>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={type}
              onChange={(e) => {
                const next = e.target.value as typeof type;
                setType(next);
                setNewValue(next === 'category' ? 'top' : next === 'attendance' ? 'P' : next === 'discipline' ? '5' : '95');
              }}
              className="px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
            >
              <option value="marks">Marks Override</option>
              <option value="attendance">Attendance Correction</option>
              <option value="discipline">Discipline Score</option>
              <option value="category">Student Category Tier</option>
            </select>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.displayName}</option>
              ))}
            </select>
          </div>

          <select
            value={selectedStudent?.id ?? ''}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
          >
            {studentsInClass.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {type === 'marks' && (
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
            >
              {db.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-[#F4EFE6] border border-[#EAE3D8]">
              <p className="text-[10px] text-[#726A66]">Current Entry</p>
              <p className="text-sm font-extrabold text-[#221F1E] mt-0.5">{currentEntry}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FEF5E4] border border-[#F7DFB2]">
              <p className="text-[10px] text-[#9A4E22]">New Value</p>
              {type === 'category' ? (
                <select
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  className="w-full bg-transparent font-extrabold text-sm mt-0.5"
                >
                  <option value="top">TOP</option>
                  <option value="middle">MIDDLE</option>
                  <option value="low">LOW</option>
                </select>
              ) : type === 'attendance' ? (
                <select
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  className="w-full bg-transparent font-extrabold text-sm mt-0.5"
                >
                  <option value="P">Present (P)</option>
                  <option value="A">Absent (A)</option>
                  <option value="L">Late (L)</option>
                </select>
              ) : (
                <input
                  type="number"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  className="w-full bg-transparent font-extrabold text-sm mt-0.5"
                />
              )}
            </div>
          </div>

          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Mandatory reason for override (stored in Audit Log)..."
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
          />

          <button
            type="button"
            onClick={handleOverride}
            className="w-full py-3 rounded-2xl bg-[#7050E8] text-white font-bold flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" /> Update Record & Log Audit
          </button>
        </SurfaceCard>
      ) : (
        <div className="space-y-2.5">
          {db.auditLogs.map((log) => (
            <SurfaceCard key={log.id} className="p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[#4933A8]">{log.action}</span>
                <span className="text-[10px] text-[#726A66]">{log.createdAt.slice(0, 16).replace('T', ' ')}</span>
              </div>
              <p className="text-[#221F1E]">
                Actor: <strong>{log.actorName}</strong> • Entity: {log.entityType}
              </p>
              {(log.oldValue || log.newValue) && (
                <p className="text-[11px] text-[#5C5552]">
                  {log.oldValue ? `${log.oldValue} → ` : ''}
                  <strong>{log.newValue}</strong>
                </p>
              )}
              {log.reason && <p className="text-[11px] text-[#726A66] italic">Reason: {log.reason}</p>}
            </SurfaceCard>
          ))}
        </div>
      )}
    </div>
  );
};

export const PrincipalSettingsAndArchiveModule: React.FC = () => {
  const { db, mutate } = useSchool();
  const [startTime, setStartTime] = useState(db.config.startTime);
  const [endTime, setEndTime] = useState(db.config.endTime);
  const [privacy, setPrivacy] = useState(db.config.leaderboardPrivacy);
  const archivedStudents = db.students.filter((s) => s.status === 'archived');
  const archivedStaff = db.users.filter((u) => u.status === 'archived');

  return (
    <div className="space-y-4">
      <SurfaceCard className="p-4 space-y-3 text-xs">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#7050E8]" />
          <h4 className="font-bold text-[#221F1E]">School Configuration & Rules</h4>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] text-[#726A66] block mb-1">School Start</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#726A66] block mb-1">School End</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8]"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] text-[#726A66] block mb-1">Leaderboard Parent Privacy</label>
          <select
            value={privacy}
            onChange={(e) => setPrivacy(e.target.value as typeof privacy)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] font-bold"
          >
            <option value="names_and_ranks">Show Names & Ranks (When Teacher Posts)</option>
            <option value="anonymous">Anonymous Ranks Only</option>
            <option value="disabled">Disabled for School</option>
          </select>
        </div>

        <div className="p-3 rounded-xl bg-[#F4F0FD] border border-[#DCD3FA] text-[11px] space-y-1">
          <p className="font-bold text-[#4933A8]">Confirmed Tier Progression Rules (Sec 22.3)</p>
          <p>Low → Middle Promotion: <strong>{db.config.promoteLowToMiddlePercent}%</strong></p>
          <p>Middle → Top Promotion: <strong>{db.config.promoteMiddleToTopPercent}%</strong></p>
          <p>Demotion Rule: <strong>After {db.config.demoteAfterConsecutiveBelow} consecutive tests below cut-off</strong></p>
        </div>

        <button
          type="button"
          onClick={() =>
            mutate(
              (draft, actorId) =>
                svc.updateSchoolConfig(draft, actorId, {
                  startTime,
                  endTime,
                  leaderboardPrivacy: privacy,
                }),
              'School settings saved!'
            )
          }
          className="w-full py-2.5 rounded-xl bg-[#7050E8] text-white font-bold"
        >
          Save Configuration
        </button>
      </SurfaceCard>

      <SurfaceCard className="p-4 space-y-2.5 text-xs">
        <div className="flex items-center gap-2">
          <Archive className="w-4 h-4 text-[#D98A16]" />
          <h4 className="font-bold text-[#221F1E]">
            Archived Records ({archivedStudents.length} Students, {archivedStaff.length} Staff)
          </h4>
        </div>
        {archivedStudents.length === 0 && archivedStaff.length === 0 ? (
          <p className="text-[#726A66]">No archived records. Students & staff are archived rather than permanently deleted.</p>
        ) : (
          <>
            {archivedStudents.map((s) => (
              <div key={s.id} className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] flex items-center justify-between">
                <span>{s.name} ({s.admissionNo})</span>
                <button
                  type="button"
                  onClick={() =>
                    mutate(
                      (draft, actorId) =>
                        svc.archiveOrRestoreStudent(draft, actorId, s.id, 'active', 'Restored by Principal'),
                      `${s.name} restored to active roll!`
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#E9F7EF] text-[#1F7A44] font-bold flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Restore
                </button>
              </div>
            ))}
            {archivedStaff.map((u) => (
              <div key={u.id} className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D8] flex items-center justify-between">
                <span>{u.name} ({u.designation})</span>
                <button
                  type="button"
                  onClick={() =>
                    mutate(
                      (draft, actorId) =>
                        svc.updateStaffRolesAndAssignments(draft, actorId, u.id, { status: 'active' }),
                      `${u.name} restored!`
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#E9F7EF] text-[#1F7A44] font-bold flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Restore
                </button>
              </div>
            ))}
          </>
        )}
      </SurfaceCard>
    </div>
  );
};
