import {
  ActivityScoreEntry,
  ApprovalRequest,
  AssessmentQuestion,
  AssessmentTest,
  AttendanceSessionRecord,
  AttendanceStatusCode,
  AuditLogEntry,
  CategoryTier,
  CommunityMessage,
  CommunitySettings,
  DailyClassTopic,
  EventOrCircular,
  ExamMarkRecord,
  ExamScheduleItem,
  ExamType,
  HomeworkItem,
  LessonPlanItem,
  PeriodSlot,
  PermissionGrant,
  PermissionKey,
  PermissionScopeType,
  RoleType,
  SchoolConfig,
  SchoolDatabase,
  Student,
  StudentTestAttempt,
  SubstituteAssignment,
  TransportDetails,
  UserAccount,
} from '@/types/domain';
import {
  assertCanAccessSchool,
  assertCanViewStudent,
  AuthorizationError,
  canSeeParentPrivateContact,
  canSeeTransportDetails,
  getActiveActor,
  hasPermission,
  hasRole,
} from './authService';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

function addAudit(
  db: SchoolDatabase,
  actor: UserAccount,
  action: string,
  entityType: string,
  entityId: string,
  details?: { oldValue?: string; newValue?: string; reason?: string }
): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: uid('aud'),
    schoolId: actor.schoolId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.designation || actor.primaryRole,
    action,
    entityType,
    entityId,
    oldValue: details?.oldValue,
    newValue: details?.newValue,
    reason: details?.reason,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  return entry;
}

function addNotification(
  db: SchoolDatabase,
  schoolId: string,
  userId: string,
  title: string,
  body: string,
  category: SchoolDatabase['notifications'][number]['category']
): void {
  db.notifications.unshift({
    id: uid('not'),
    schoolId,
    userId,
    title,
    body,
    category,
    createdAt: new Date().toISOString(),
    read: false,
  });
}

export function getDayOfWeekFromIso(dateIso: string): PeriodSlot['dayOfWeek'] {
  const day = new Date(`${dateIso}T00:00:00`).getDay();
  const map: Record<number, PeriodSlot['dayOfWeek']> = {
    0: 'Sat',
    1: 'Mon',
    2: 'Tue',
    3: 'Wed',
    4: 'Thu',
    5: 'Fri',
    6: 'Sat',
  };
  return map[day] || 'Fri';
}

export interface SanitizedStudentProfile {
  student: Omit<Student, 'parentPhonePrivate' | 'transport'> & {
    parentPhonePrivate?: string;
    transport?: TransportDetails;
  };
}

export function getStudentProfileForActor(
  db: SchoolDatabase,
  actorId: string,
  studentId: string
): SanitizedStudentProfile {
  const actor = getActiveActor(db, actorId);
  const student = db.students.find((s) => s.id === studentId);
  if (!student) throw new Error('Student not found.');
  assertCanViewStudent(db, actor, student);

  const showTransport = canSeeTransportDetails(actor, student);
  const showContact = canSeeParentPrivateContact(actor, student);

  const { parentPhonePrivate, transport, ...rest } = student;
  return {
    student: {
      ...rest,
      ...(showContact ? { parentPhonePrivate } : {}),
      ...(showTransport ? { transport } : {}),
    },
  };
}

/**
 * Attendance Submission + 30-Minute Pending Approval + Session Locking
 */
export function submitAttendanceSession(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    date: string;
    session: 'morning' | 'afternoon';
    entries: Record<string, AttendanceStatusCode>;
  }
): AttendanceSessionRecord {
  const actor = getActiveActor(db, actorId);
  const targetClass = db.classes.find((c) => c.id === input.classId);
  if (!targetClass) throw new Error('Class not found.');
  assertCanAccessSchool(actor, targetClass.schoolId);

  if (!hasPermission(db, actor, 'manage_student_attendance', { classId: input.classId })) {
    throw new AuthorizationError('Not authorized to submit attendance for this class.');
  }

  const existing = db.attendanceSessions.find(
    (s) =>
      s.classId === input.classId &&
      s.date === input.date &&
      s.session === input.session &&
      s.approvalStatus !== 'declined'
  );
  if (existing?.isLocked) {
    throw new Error(
      `${input.session === 'morning' ? 'Morning' : 'Afternoon'} attendance for ${targetClass.displayName} on ${input.date} is already locked.`
    );
  }

  const now = new Date();
  const autoApprove = new Date(now.getTime() + 30 * 60 * 1000);
  const record: AttendanceSessionRecord = {
    id: uid('att'),
    schoolId: targetClass.schoolId,
    classId: input.classId,
    date: input.date,
    session: input.session,
    submittedBy: actor.id,
    submittedByName: actor.name,
    submittedAt: now.toISOString(),
    approvalStatus: 'pending',
    autoApproveAt: autoApprove.toISOString(),
    isLocked: true,
    entries: { ...input.entries },
  };
  db.attendanceSessions.push(record);

  const presentCount = Object.values(input.entries).filter((v) => v === 'P' || v === 'L').length;
  const total = Object.keys(input.entries).length;

  const approval: ApprovalRequest = {
    id: uid('app'),
    schoolId: targetClass.schoolId,
    category: 'attendance',
    title: `${targetClass.displayName} ${input.session === 'morning' ? 'Morning' : 'Afternoon'} Attendance`,
    subtitle: `${presentCount}/${total} Present • Submitted by ${actor.name}`,
    submittedById: actor.id,
    submittedByName: actor.name,
    classId: input.classId,
    originalValue: 'Not yet recorded',
    proposedValue: `${presentCount} Present, ${total - presentCount} Absent (${input.date})`,
    status: 'pending',
    submittedAt: now.toISOString(),
    autoApproveAt: autoApprove.toISOString(),
    targetEntityId: record.id,
  };
  db.approvals.unshift(approval);

  const principals = db.users.filter(
    (u) => u.schoolId === targetClass.schoolId && hasRole(u, 'principal')
  );
  principals.forEach((p) =>
    addNotification(
      db,
      targetClass.schoolId,
      p.id,
      'Attendance Submitted (30m Auto-Approve)',
      `${actor.name} submitted ${input.session} attendance for ${targetClass.displayName}.`,
      'attendance'
    )
  );

  addAudit(db, actor, 'ATTENDANCE_SUBMITTED', 'AttendanceSession', record.id, {
    newValue: `${targetClass.displayName} ${input.date} ${input.session}`,
  });

  return record;
}

/**
 * Resolve pending 30-min approvals if deadline passed
 */
export function processAutoApprovals(db: SchoolDatabase, now = new Date()): number {
  let count = 0;
  for (const app of db.approvals) {
    if (app.status === 'pending' && app.autoApproveAt && new Date(app.autoApproveAt) <= now) {
      app.status = 'auto_approved';
      app.decidedAt = now.toISOString();
      app.decisionNote = 'Automatically finalized after 30-minute review window.';
      if (app.category === 'attendance' && app.targetEntityId) {
        const sess = db.attendanceSessions.find((s) => s.id === app.targetEntityId);
        if (sess && sess.approvalStatus === 'pending') {
          sess.approvalStatus = 'auto_approved';
          sess.decidedAt = now.toISOString();
        }
      }
      count++;
    }
  }
  return count;
}

/**
 * Subject-scoped Marks Entry (Teachers & In-Charge can only edit their assigned subjects)
 */
export function saveExamMarks(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    subjectId: string;
    examType: ExamType;
    maxMarks: number;
    entries: { studentId: string; obtainedMarks: number }[];
    publish: boolean;
  }
): ExamMarkRecord[] {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  const isPrincipal = hasRole(actor, 'principal');
  const isAssignedTeacher =
    (hasRole(actor, 'teacher') || hasRole(actor, 'class_in_charge')) &&
    actor.assignedClassIds.includes(input.classId) &&
    actor.assignedSubjectIds.includes(input.subjectId);

  if (!isPrincipal && !isAssignedTeacher) {
    throw new AuthorizationError(
      'You can only enter marks for classes and subjects assigned to you.'
    );
  }

  const saved: ExamMarkRecord[] = [];
  const pendingChanges: { studentName: string; oldVal: number; newVal: number; studentId: string }[] = [];
  const nowIso = new Date().toISOString();

  for (const entry of input.entries) {
    if (entry.obtainedMarks < 0 || entry.obtainedMarks > input.maxMarks) {
      throw new Error(`Invalid marks (${entry.obtainedMarks}) for student ${entry.studentId}.`);
    }
    const existing = db.examMarks.find(
      (m) =>
        m.classId === input.classId &&
        m.subjectId === input.subjectId &&
        m.studentId === entry.studentId &&
        m.examType === input.examType
    );

    // If mark is already confirmed/approved and a non-Principal teacher modifies it,
    // keep the confirmed value intact and require Principal approval!
    if (
      existing &&
      existing.status === 'approved' &&
      !isPrincipal &&
      existing.obtainedMarks !== entry.obtainedMarks
    ) {
      const stu = db.students.find((s) => s.id === entry.studentId);
      const sub = db.subjects.find((s) => s.id === input.subjectId);
      db.approvals.unshift({
        id: uid('app'),
        schoolId: cls.schoolId,
        category: 'marks',
        title: `Confirmed Marks Change: ${stu?.name ?? entry.studentId}`,
        subtitle: `${cls.displayName} • ${sub?.name ?? 'Subject'} (${input.examType}) • Requested by ${actor.name}`,
        submittedById: actor.id,
        submittedByName: actor.name,
        classId: input.classId,
        subjectId: input.subjectId,
        studentId: entry.studentId,
        originalValue: `${existing.obtainedMarks}/${existing.maxMarks}`,
        proposedValue: `${entry.obtainedMarks}/${input.maxMarks}`,
        proposedPayload: {
          studentId: entry.studentId,
          subjectId: input.subjectId,
          examType: input.examType,
          obtainedMarks: entry.obtainedMarks,
          maxMarks: input.maxMarks,
        },
        status: 'pending',
        submittedAt: nowIso,
      });
      pendingChanges.push({
        studentName: stu?.name ?? entry.studentId,
        oldVal: existing.obtainedMarks,
        newVal: entry.obtainedMarks,
        studentId: entry.studentId,
      });
      saved.push(existing);
      continue;
    }

    if (existing) {
      existing.obtainedMarks = entry.obtainedMarks;
      existing.maxMarks = input.maxMarks;
      existing.status = input.publish ? (isPrincipal ? 'approved' : 'pending') : 'draft';
      existing.enteredBy = actor.id;
      existing.updatedAt = nowIso;
      saved.push(existing);
    } else {
      const rec: ExamMarkRecord = {
        id: uid('mk'),
        schoolId: cls.schoolId,
        classId: input.classId,
        subjectId: input.subjectId,
        studentId: entry.studentId,
        examType: input.examType,
        term: db.config.termLabel,
        academicYear: db.config.academicYear,
        obtainedMarks: entry.obtainedMarks,
        maxMarks: input.maxMarks,
        status: input.publish ? (isPrincipal ? 'approved' : 'pending') : 'draft',
        enteredBy: actor.id,
        updatedAt: nowIso,
      };
      db.examMarks.push(rec);
      saved.push(rec);
    }
  }

  if (pendingChanges.length > 0) {
    db.users
      .filter((u) => u.schoolId === cls.schoolId && hasRole(u, 'principal'))
      .forEach((p) =>
        addNotification(
          db,
          cls.schoolId,
          p.id,
          `Marks Change Approval Needed`,
          `${actor.name} requested to modify confirmed ${input.examType} marks in ${cls.displayName}.`,
          'approval'
        )
      );
  }

  if (input.publish && !isPrincipal && pendingChanges.length === 0) {
    const sub = db.subjects.find((s) => s.id === input.subjectId);
    db.approvals.unshift({
      id: uid('app'),
      schoolId: cls.schoolId,
      category: 'marks',
      title: `${cls.displayName} • ${sub?.name ?? 'Subject'} (${input.examType})`,
      subtitle: `${saved.length} student marks submitted by ${actor.name}`,
      submittedById: actor.id,
      submittedByName: actor.name,
      classId: input.classId,
      subjectId: input.subjectId,
      originalValue: 'Previous draft / unentered marks',
      proposedValue: `Published ${input.examType} marks (max ${input.maxMarks})`,
      status: 'pending',
      submittedAt: nowIso,
      autoApproveAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
  }

  addAudit(db, actor, input.publish ? 'MARKS_PUBLISHED' : 'MARKS_DRAFT_SAVED', 'ExamMarks', `${input.classId}:${input.subjectId}`, {
    newValue: `${input.examType} (${saved.length} students${pendingChanges.length ? `, ${pendingChanges.length} pending Principal approval` : ''})`,
  });

  return saved;
}

/**
 * Homework Creation & Teacher-Controlled Submission
 */
export function createHomework(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    subjectId: string;
    lessonId?: string;
    title: string;
    description: string;
    dueDate: string;
    allowAppSubmission: boolean;
    submissionMode: 'done_only' | 'file_and_done' | 'disabled';
    attachmentName?: string;
    shareToCommunity?: boolean;
  }
): HomeworkItem {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  const canCreate =
    hasRole(actor, 'principal') ||
    (actor.assignedClassIds.includes(input.classId) &&
      actor.assignedSubjectIds.includes(input.subjectId));
  if (!canCreate) {
    throw new AuthorizationError('You can only assign homework for your assigned class and subject.');
  }

  const classStudents = db.students.filter((s) => s.classId === input.classId && s.status === 'active');
  const submissions: HomeworkItem['submissions'] = {};
  for (const s of classStudents) {
    submissions[s.id] = { studentId: s.id, status: 'pending' };
  }

  const hw: HomeworkItem = {
    id: uid('hw'),
    schoolId: cls.schoolId,
    classId: input.classId,
    subjectId: input.subjectId,
    teacherId: actor.id,
    lessonId: input.lessonId,
    title: input.title.trim(),
    description: input.description.trim(),
    assignedDate: new Date().toISOString().slice(0, 10),
    dueDate: input.dueDate,
    status: 'active',
    allowAppSubmission: input.allowAppSubmission,
    submissionMode: input.allowAppSubmission ? input.submissionMode : 'disabled',
    attachmentName: input.attachmentName,
    submissions,
  };
  db.homework.unshift(hw);

  if (input.shareToCommunity) {
    db.communityMessages.unshift({
      id: uid('cm'),
      schoolId: cls.schoolId,
      classId: input.classId,
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.designation,
      category: 'homework',
      text: `Homework: ${hw.title} (Due: ${hw.dueDate})${hw.allowAppSubmission ? ' • App submission enabled' : ''}`,
      linkedEntityId: hw.id,
      pinned: false,
      visibleToParents: true,
      reactions: {},
      reportedBy: [],
      createdAt: new Date().toISOString(),
    });
  }

  addAudit(db, actor, 'HOMEWORK_CREATED', 'Homework', hw.id, {
    newValue: `${cls.displayName}: ${hw.title}`,
  });

  return hw;
}

export function submitHomeworkAsParent(
  db: SchoolDatabase,
  actorId: string,
  homeworkId: string,
  studentId: string,
  payload: { mode: 'done' | 'submitted'; fileName?: string; note?: string }
): HomeworkItem {
  const actor = getActiveActor(db, actorId);
  const hw = db.homework.find((h) => h.id === homeworkId);
  if (!hw) throw new Error('Homework not found.');
  assertCanAccessSchool(actor, hw.schoolId);

  if (!hasRole(actor, 'parent') || !actor.linkedStudentIds?.includes(studentId)) {
    throw new AuthorizationError('Parents can only submit homework for their own linked child.');
  }
  if (!hw.allowAppSubmission || hw.submissionMode === 'disabled') {
    throw new AuthorizationError('In-app homework submission is disabled by the teacher.');
  }

  hw.submissions[studentId] = {
    studentId,
    status: payload.mode === 'submitted' ? 'submitted' : 'done',
    submittedAt: new Date().toISOString(),
    fileName: payload.fileName,
    note: payload.note,
  };

  return hw;
}

/**
 * Weekly Tests, Post-Lesson Exams, Printed Tests (Total Marks Only), & Tier Auto-Promotion
 */
export function createAssessment(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    subjectId: string;
    lessonId?: string;
    kind: 'weekly_test' | 'lesson_exam';
    deliveryMode: 'online' | 'printed';
    title: string;
    instructions: string;
    basedOnNoteTitle: string;
    targetTier: 'all' | CategoryTier;
    deadline: string;
    durationMinutes: number;
    inAppEnabled: boolean;
    allowLateSubmission: boolean;
    questions: AssessmentQuestion[];
    totalMarksOverride?: number;
    shareToCommunity?: boolean;
  }
): AssessmentTest {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  const canCreate =
    hasPermission(db, actor, 'create_assessments', {
      classId: input.classId,
      subjectId: input.subjectId,
    }) ||
    (actor.assignedClassIds.includes(input.classId) &&
      actor.assignedSubjectIds.includes(input.subjectId));

  if (!canCreate) {
    throw new AuthorizationError('Not authorized to create assessments for this class/subject.');
  }

  const computedMarks =
    input.deliveryMode === 'printed'
      ? input.totalMarksOverride ?? 20
      : input.questions.reduce((sum, q) => sum + q.marks, 0) || input.totalMarksOverride || 10;

  const test: AssessmentTest = {
    id: uid('test'),
    schoolId: cls.schoolId,
    classId: input.classId,
    subjectId: input.subjectId,
    teacherId: actor.id,
    lessonId: input.lessonId,
    kind: input.kind,
    deliveryMode: input.deliveryMode,
    title: input.title.trim(),
    instructions: input.instructions.trim(),
    basedOnNoteTitle: input.basedOnNoteTitle.trim(),
    targetTier: input.targetTier,
    startDateTime: new Date().toISOString().slice(0, 16),
    deadline: input.deadline,
    durationMinutes: input.durationMinutes,
    maxAttempts: 1,
    allowLateSubmission: input.allowLateSubmission,
    inAppEnabled: input.deliveryMode === 'online' ? input.inAppEnabled : false,
    allowAnswerReview: true,
    status: 'active',
    totalMarks: computedMarks,
    questions: input.questions,
    attempts: {},
    printedMarks: input.deliveryMode === 'printed' ? {} : undefined,
  };
  db.assessments.unshift(test);

  if (input.shareToCommunity) {
    db.communityMessages.unshift({
      id: uid('cm'),
      schoolId: cls.schoolId,
      classId: input.classId,
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.designation,
      category: 'exam',
      text: `${input.kind === 'weekly_test' ? 'Weekly Test' : 'Lesson Exam'}: ${test.title} • Deadline ${test.deadline}`,
      linkedEntityId: test.id,
      pinned: false,
      visibleToParents: true,
      reactions: {},
      reportedBy: [],
      createdAt: new Date().toISOString(),
    });
  }

  addAudit(db, actor, 'ASSESSMENT_CREATED', 'AssessmentTest', test.id, {
    newValue: `${cls.displayName} • ${test.title} (${test.deliveryMode})`,
  });

  return test;
}

/**
 * Confirmed Rule 22.3:
 * - Low -> Middle promotion at >= 70%
 * - Middle -> Top promotion at >= 80%
 * - Demotion enabled ONLY after 2 consecutive tests below the applicable tier cut-off (Top < 75%, Middle < 40%)
 */
export function applyTierProgressionForScore(
  db: SchoolDatabase,
  student: Student,
  subjectId: string,
  percentage: number,
  triggerLabel: string
): { changed: boolean; oldTier: CategoryTier; newTier: CategoryTier } {
  const cfg = db.config;
  const current = student.subjectTiers[subjectId] ?? {
    tier: student.categoryTier,
    consecutiveBelowCount: 0,
    lastUpdatedAt: new Date().toISOString(),
  };
  const oldTier = current.tier;
  let newTier = oldTier;
  let consecutiveBelowCount = current.consecutiveBelowCount;

  if (oldTier === 'low') {
    if (percentage >= cfg.promoteMiddleToTopPercent) {
      // Step-wise promotion to Middle (or Top if exceeding 80% — keep predictable single or direct jump; blueprint says Low->Middle at 70%, Middle->Top at 80%)
      newTier = 'middle';
      consecutiveBelowCount = 0;
    } else if (percentage >= cfg.promoteLowToMiddlePercent) {
      newTier = 'middle';
      consecutiveBelowCount = 0;
    }
  } else if (oldTier === 'middle') {
    if (percentage >= cfg.promoteMiddleToTopPercent) {
      newTier = 'top';
      consecutiveBelowCount = 0;
    } else if (percentage < cfg.middleCutoffPercent) {
      consecutiveBelowCount += 1;
      if (consecutiveBelowCount >= cfg.demoteAfterConsecutiveBelow) {
        newTier = 'low';
        consecutiveBelowCount = 0;
      }
    } else {
      consecutiveBelowCount = 0;
    }
  } else if (oldTier === 'top') {
    if (percentage < cfg.topCutoffPercent) {
      consecutiveBelowCount += 1;
      if (consecutiveBelowCount >= cfg.demoteAfterConsecutiveBelow) {
        newTier = 'middle';
        consecutiveBelowCount = 0;
      }
    } else {
      consecutiveBelowCount = 0;
    }
  }

  student.subjectTiers[subjectId] = {
    tier: newTier,
    consecutiveBelowCount,
    lastUpdatedAt: new Date().toISOString(),
  };

  if (newTier !== oldTier) {
    const actor = db.users.find((u) => hasRole(u, 'principal')) ?? db.users[0];
    addAudit(db, actor, 'TIER_CHANGED', 'StudentSubjectTier', `${student.id}:${subjectId}`, {
      oldValue: oldTier,
      newValue: newTier,
      reason: `${triggerLabel} (${Math.round(percentage)}%)`,
    });
    addNotification(
      db,
      student.schoolId,
      student.parentId,
      `Tier Update for ${student.name}`,
      `${student.name} moved from ${oldTier.toUpperCase()} to ${newTier.toUpperCase()} tier (${triggerLabel}).`,
      'marks'
    );
  }

  return { changed: newTier !== oldTier, oldTier, newTier };
}

export function attemptAssessmentAsParent(
  db: SchoolDatabase,
  actorId: string,
  testId: string,
  studentId: string,
  answers: Record<string, string>
): StudentTestAttempt {
  const actor = getActiveActor(db, actorId);
  const test = db.assessments.find((t) => t.id === testId);
  if (!test) throw new Error('Assessment not found.');
  assertCanAccessSchool(actor, test.schoolId);

  if (!hasRole(actor, 'parent') || !actor.linkedStudentIds?.includes(studentId)) {
    throw new AuthorizationError('Only linked parents can attempt a test for this student.');
  }
  if (!test.inAppEnabled || test.deliveryMode !== 'online') {
    throw new AuthorizationError('In-app participation is disabled for this test.');
  }
  const now = new Date();
  const isPastDeadline = new Date(test.deadline) < now;
  if (isPastDeadline && !test.allowLateSubmission) {
    throw new Error('The submission deadline for this test has passed.');
  }
  if (test.attempts[studentId]) {
    throw new Error('Maximum attempts reached for this test.');
  }

  let autoScore = 0;
  let hasManualQa = false;
  for (const q of test.questions) {
    const given = (answers[q.id] ?? '').trim();
    if (q.type === 'mcq') {
      if (given === q.correctAnswer) autoScore += q.marks;
    } else if (q.type === 'fill_blank') {
      const normalized = given.toLowerCase();
      const accepted = [
        q.correctAnswer?.toLowerCase() ?? '',
        ...(q.acceptedAlternatives ?? []).map((a) => a.toLowerCase()),
      ];
      if (accepted.includes(normalized)) autoScore += q.marks;
    } else if (q.type === 'qa') {
      hasManualQa = true;
    }
  }

  const attempt: StudentTestAttempt = {
    studentId,
    submittedAt: now.toISOString(),
    isLate: isPastDeadline,
    answers,
    autoScore,
    manualScore: 0,
    totalObtained: autoScore,
    maxMarks: test.totalMarks,
    gradingStatus: hasManualQa ? 'awaiting_grading' : 'auto_graded',
  };
  test.attempts[studentId] = attempt;

  const student = db.students.find((s) => s.id === studentId);
  if (student && !hasManualQa && test.totalMarks > 0) {
    const pct = (autoScore / test.totalMarks) * 100;
    applyTierProgressionForScore(db, student, test.subjectId, pct, test.title);
  }

  return attempt;
}

/**
 * Confirmed Rule 21.5: Printed Tests require ONLY total marks per student
 */
export function enterPrintedTestMarks(
  db: SchoolDatabase,
  actorId: string,
  testId: string,
  marksByStudent: Record<string, number>
): AssessmentTest {
  const actor = getActiveActor(db, actorId);
  const test = db.assessments.find((t) => t.id === testId);
  if (!test) throw new Error('Assessment not found.');
  assertCanAccessSchool(actor, test.schoolId);

  if (
    !hasRole(actor, 'principal') &&
    test.teacherId !== actor.id &&
    !(actor.assignedClassIds.includes(test.classId) && actor.assignedSubjectIds.includes(test.subjectId))
  ) {
    throw new AuthorizationError('Not authorized to enter marks for this printed test.');
  }

  test.printedMarks = { ...(test.printedMarks ?? {}), ...marksByStudent };
  test.status = 'graded';

  for (const [studentId, score] of Object.entries(marksByStudent)) {
    const student = db.students.find((s) => s.id === studentId);
    if (student && test.totalMarks > 0) {
      applyTierProgressionForScore(db, student, test.subjectId, (score / test.totalMarks) * 100, test.title);
    }
  }

  addAudit(db, actor, 'PRINTED_TEST_MARKS_ENTERED', 'AssessmentTest', test.id, {
    newValue: `${Object.keys(marksByStudent).length} student totals recorded`,
  });
  return test;
}

/**
 * Sequential Lesson Plan Completion & Parent Unlock (Section 23)
 */
export function markLessonCompletedAndUnlock(
  db: SchoolDatabase,
  actorId: string,
  lessonId: string,
  notesContent?: string
): LessonPlanItem {
  const actor = getActiveActor(db, actorId);
  const lesson = db.lessonPlans.find((l) => l.id === lessonId);
  if (!lesson) throw new Error('Lesson plan item not found.');
  assertCanAccessSchool(actor, lesson.schoolId);

  const isAllowed =
    hasRole(actor, 'principal') ||
    (actor.assignedClassIds.includes(lesson.classId) &&
      actor.assignedSubjectIds.includes(lesson.subjectId));
  if (!isAllowed) {
    throw new AuthorizationError('Not authorized to update or unlock this lesson.');
  }

  lesson.status = 'completed';
  lesson.unlockedForParents = true;
  lesson.notesPublished = true;
  if (notesContent !== undefined) lesson.notesContent = notesContent;
  lesson.completedDate = new Date().toISOString().slice(0, 10);

  // Advance next lesson in sequence to in_progress
  const nextLesson = db.lessonPlans.find(
    (l) =>
      l.classId === lesson.classId &&
      l.subjectId === lesson.subjectId &&
      l.lessonNumber === lesson.lessonNumber + 1
  );
  if (nextLesson && nextLesson.status === 'approved') {
    nextLesson.status = 'in_progress';
  }

  db.communityMessages.unshift({
    id: uid('cm'),
    schoolId: lesson.schoolId,
    classId: lesson.classId,
    authorId: actor.id,
    authorName: actor.name,
    authorRole: actor.designation,
    category: 'lesson',
    text: `Lesson ${lesson.lessonNumber} completed: ${lesson.title}. Notes are now unlocked for parents.`,
    linkedEntityId: lesson.id,
    pinned: false,
    visibleToParents: true,
    reactions: {},
    reportedBy: [],
    createdAt: new Date().toISOString(),
  });

  addAudit(db, actor, 'LESSON_COMPLETED_UNLOCKED', 'LessonPlan', lesson.id, {
    newValue: lesson.title,
  });

  return lesson;
}

/**
 * Class In-Charge Behaviour / Individual Activity Scoring (Section 20)
 */
export function saveActivityScore(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    studentId: string;
    date: string;
    neatness: number;
    punctuality: number;
    healthySnacks: number;
    lunchDiscipline: number;
    goodBehaviour: number;
    remark?: string;
    status: 'draft' | 'submitted';
  }
): ActivityScoreEntry {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  if (!hasPermission(db, actor, 'enter_discipline_marks', { classId: input.classId })) {
    throw new AuthorizationError('Only the Class In-Charge teacher can maintain behaviour marks for this class.');
  }

  const max = db.config.activityScaleMax;
  const vals = [
    input.neatness,
    input.punctuality,
    input.healthySnacks,
    input.lunchDiscipline,
    input.goodBehaviour,
  ];
  if (vals.some((v) => v < 1 || v > max)) {
    throw new Error(`Activity scores must be between 1 and ${max}.`);
  }

  // Rule 20.3 + Anti-Partiality Rule: If a behaviour score for this date is already submitted (confirmed),
  // modifying it requires Principal approval rather than silent overwrite.
  const existing = db.activityScores.find(
    (a) => a.classId === input.classId && a.studentId === input.studentId && a.date === input.date
  );
  const nowIso = new Date().toISOString();
  let savedEntry: ActivityScoreEntry;

  if (existing && existing.status === 'submitted' && input.status === 'submitted') {
    const stu = db.students.find((s) => s.id === input.studentId);
    const oldAvg = Math.round(
      ((existing.neatness +
        existing.punctuality +
        existing.healthySnacks +
        existing.lunchDiscipline +
        existing.goodBehaviour) /
        (5 * max)) *
        100
    );
    const newAvg = Math.round(
      ((input.neatness +
        input.punctuality +
        input.healthySnacks +
        input.lunchDiscipline +
        input.goodBehaviour) /
        (5 * max)) *
        100
    );

    db.approvals.unshift({
      id: uid('app'),
      schoolId: cls.schoolId,
      category: 'behaviour',
      title: `Confirmed Behaviour Change: ${stu?.name ?? input.studentId}`,
      subtitle: `${cls.displayName} • ${input.date} • Requested by ${actor.name}`,
      submittedById: actor.id,
      submittedByName: actor.name,
      classId: input.classId,
      studentId: input.studentId,
      originalValue: `${oldAvg}% (N:${existing.neatness} P:${existing.punctuality} S:${existing.healthySnacks} L:${existing.lunchDiscipline} B:${existing.goodBehaviour})`,
      proposedValue: `${newAvg}% (N:${input.neatness} P:${input.punctuality} S:${input.healthySnacks} L:${input.lunchDiscipline} B:${input.goodBehaviour})`,
      proposedPayload: {
        entryId: existing.id,
        classId: input.classId,
        studentId: input.studentId,
        date: input.date,
        neatness: input.neatness,
        punctuality: input.punctuality,
        healthySnacks: input.healthySnacks,
        lunchDiscipline: input.lunchDiscipline,
        goodBehaviour: input.goodBehaviour,
        remark: input.remark,
      },
      status: 'pending',
      submittedAt: nowIso,
    });

    db.users
      .filter((u) => u.schoolId === cls.schoolId && hasRole(u, 'principal'))
      .forEach((p) =>
        addNotification(
          db,
          cls.schoolId,
          p.id,
          'Confirmed Behaviour Change Request',
          `${actor.name} requested to change ${stu?.name ?? 'student'}'s confirmed behaviour marks (${oldAvg}% → ${newAvg}%).`,
          'approval'
        )
      );

    return existing;
  }

  if (existing) {
    Object.assign(existing, {
      neatness: input.neatness,
      punctuality: input.punctuality,
      healthySnacks: input.healthySnacks,
      lunchDiscipline: input.lunchDiscipline,
      goodBehaviour: input.goodBehaviour,
      remark: input.remark,
      status: input.status,
      enteredBy: actor.id,
      updatedAt: nowIso,
    });
    savedEntry = existing;
  } else {
    const entry: ActivityScoreEntry = {
      id: uid('act'),
      schoolId: cls.schoolId,
      classId: input.classId,
      studentId: input.studentId,
      date: input.date,
      neatness: input.neatness,
      punctuality: input.punctuality,
      healthySnacks: input.healthySnacks,
      lunchDiscipline: input.lunchDiscipline,
      goodBehaviour: input.goodBehaviour,
      remark: input.remark,
      enteredBy: actor.id,
      status: input.status,
      updatedAt: nowIso,
    };
    db.activityScores.push(entry);
    savedEntry = entry;
  }

  if (input.status === 'submitted') {
    recalculateWeekendMedalsDraft(db, input.classId);
    if (input.remark) {
      const stu = db.students.find((s) => s.id === input.studentId);
      if (stu) {
        addNotification(
          db,
          cls.schoolId,
          stu.parentId,
          `Behaviour Update for ${stu.name}`,
          input.remark,
          'remark'
        );
      }
    }
  }

  return savedEntry;
}

export function addDailyClassTopic(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    subjectId: string;
    date: string;
    periodNumber: number;
    topicTaught: string;
    summary: string;
    attachments?: string[];
  }
): DailyClassTopic {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  const allowed =
    hasRole(actor, 'principal') ||
    actor.inChargeClassId === input.classId ||
    (actor.assignedClassIds.includes(input.classId) && actor.assignedSubjectIds.includes(input.subjectId));
  if (!allowed) {
    throw new AuthorizationError('Not authorized to add class topics for this class or subject.');
  }

  const existing = db.dailyTopics.find(
    (t) =>
      t.classId === input.classId &&
      t.date === input.date &&
      t.periodNumber === input.periodNumber
  );

  let saved: DailyClassTopic;
  if (existing) {
    existing.subjectId = input.subjectId;
    existing.teacherId = actor.id;
    existing.teacherName = actor.name;
    existing.topicTaught = input.topicTaught.trim();
    existing.summary = input.summary.trim();
    if (input.attachments && input.attachments.length > 0) {
      existing.attachments = input.attachments;
    }
    saved = existing;
  } else {
    saved = {
      id: uid('dt'),
      schoolId: cls.schoolId,
      classId: input.classId,
      subjectId: input.subjectId,
      teacherId: actor.id,
      teacherName: actor.name,
      date: input.date,
      periodNumber: input.periodNumber,
      topicTaught: input.topicTaught.trim(),
      summary: input.summary.trim(),
      attachments: input.attachments ?? [],
      createdAt: new Date().toISOString(),
    };
    db.dailyTopics.unshift(saved);
  }

  // Notify parents of this class about today's taught topic & notes
  const sub = db.subjects.find((s) => s.id === input.subjectId);
  const parentIds = new Set(
    db.students
      .filter((s) => s.classId === input.classId && s.status === 'active')
      .map((s) => s.parentId)
  );
  parentIds.forEach((pid) => {
    db.notifications.unshift({
      id: uid('not'),
      schoolId: cls.schoolId,
      userId: pid,
      title: `Class Notes: ${sub?.name ?? 'Class'} (P${input.periodNumber})`,
      body: `${saved.topicTaught} — ${saved.summary}`,
      category: 'marks',
      createdAt: new Date().toISOString(),
      read: false,
      targetTab: 'schedule',
    });
  });

  return saved;
}

export function attachFileToLessonNote(
  db: SchoolDatabase,
  actorId: string,
  lessonId: string,
  fileName: string
): LessonPlanItem {
  const actor = getActiveActor(db, actorId);
  const lesson = db.lessonPlans.find((l) => l.id === lessonId);
  if (!lesson) throw new Error('Lesson note not found.');
  assertCanAccessSchool(actor, lesson.schoolId);

  const allowed =
    hasRole(actor, 'principal') ||
    (actor.assignedClassIds.includes(lesson.classId) && actor.assignedSubjectIds.includes(lesson.subjectId));
  if (!allowed) {
    throw new AuthorizationError('Not authorized to attach files to this lesson note.');
  }

  const cleaned = fileName.trim();
  if (cleaned && !lesson.attachments.includes(cleaned)) {
    lesson.attachments.push(cleaned);
  }
  return lesson;
}

/**
 * Class Community Messaging & Moderation (Section 26)
 */
export function postCommunityMessage(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    text: string;
    category?: CommunityMessage['category'];
    visibleToParents?: boolean;
  }
): CommunityMessage {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  const settings = db.communitySettings[input.classId] ?? {
    classId: input.classId,
    allowStudentMessages: false,
    allowSubjectTeacherMessages: true,
    allowParentReactions: true,
    allowParentComments: false,
    onlyAdminCanPost: false,
    muted: false,
  };

  if (settings.muted && !hasRole(actor, 'principal')) {
    throw new AuthorizationError('Class community is currently muted by Principal.');
  }

  if (hasRole(actor, 'parent')) {
    const hasChildInClass = db.students.some(
      (s) => s.classId === input.classId && actor.linkedStudentIds?.includes(s.id)
    );
    if (!hasChildInClass) {
      throw new AuthorizationError('Parents can only access their own child’s class community.');
    }
    if (!settings.allowParentComments) {
      throw new AuthorizationError('Parent commenting is disabled for this class.');
    }
  } else if (!hasRole(actor, 'principal') && !hasRole(actor, 'coordinator')) {
    const isInCharge = actor.inChargeClassId === input.classId;
    const isSubjectTeacher = actor.assignedClassIds.includes(input.classId);
    if (!isInCharge && !isSubjectTeacher) {
      throw new AuthorizationError('You are not assigned to this class community.');
    }
    if (!isInCharge && (settings.onlyAdminCanPost || !settings.allowSubjectTeacherMessages)) {
      throw new AuthorizationError('Subject teacher posting is restricted in this class.');
    }
  }

  const msg: CommunityMessage = {
    id: uid('cm'),
    schoolId: cls.schoolId,
    classId: input.classId,
    authorId: actor.id,
    authorName: actor.name,
    authorRole: actor.designation,
    category: input.category ?? 'chat',
    text: input.text.trim(),
    pinned: false,
    visibleToParents: hasRole(actor, 'parent') ? true : input.visibleToParents ?? true,
    reactions: {},
    reportedBy: [],
    createdAt: new Date().toISOString(),
  };
  db.communityMessages.push(msg);
  return msg;
}

export function updateCommunitySettings(
  db: SchoolDatabase,
  actorId: string,
  classId: string,
  patch: Partial<CommunitySettings>
): CommunitySettings {
  const actor = getActiveActor(db, actorId);
  if (!hasPermission(db, actor, 'manage_class_community', { classId })) {
    throw new AuthorizationError('Not authorized to manage community permissions.');
  }
  const current = db.communitySettings[classId] ?? {
    classId,
    allowStudentMessages: false,
    allowSubjectTeacherMessages: true,
    allowParentReactions: true,
    allowParentComments: false,
    onlyAdminCanPost: false,
    muted: false,
  };
  db.communitySettings[classId] = { ...current, ...patch };
  return db.communitySettings[classId];
}

export function releaseWeeklyMedals(
  db: SchoolDatabase,
  actorId: string,
  medalId: string
): void {
  const actor = getActiveActor(db, actorId);
  const medal = db.weeklyMedals.find((m) => m.id === medalId);
  if (!medal) throw new Error('Weekly medal draft not found.');
  assertCanAccessSchool(actor, medal.schoolId);

  if (!hasRole(actor, 'principal') && actor.inChargeClassId !== medal.classId) {
    throw new AuthorizationError('Only Class In-Charge or Principal can release weekly medals.');
  }
  if (medal.status === 'released') return;

  medal.status = 'released';
  medal.releasedBy = actor.id;
  medal.releasedAt = new Date().toISOString();

  const summaryLines = medal.winners
    .map((w) => {
      const stu = db.students.find((s) => s.id === w.studentId);
      if (stu) {
        stu.streak.totalTop3 += 1;
        stu.streak.current += 1;
        stu.streak.best = Math.max(stu.streak.best, stu.streak.current);
        if (w.medal === 'gold') stu.streak.goldCount += 1;
        if (w.medal === 'silver') stu.streak.silverCount += 1;
        if (w.medal === 'bronze') stu.streak.bronzeCount += 1;
        addNotification(
          db,
          medal.schoolId,
          stu.parentId,
          `${w.medal.toUpperCase()} Medal Won!`,
          `${stu.name} ranked #${w.rank} in ${medal.weekLabel}.`,
          'medal'
        );
      }
      return `#${w.rank} ${stu?.name ?? w.studentId} (${w.score}%)`;
    })
    .join(' • ');

  db.communityMessages.unshift({
    id: uid('cm'),
    schoolId: medal.schoolId,
    classId: medal.classId,
    authorId: actor.id,
    authorName: actor.name,
    authorRole: actor.designation,
    category: 'medal',
    text: `Weekend Medals Released (${medal.weekLabel}): ${summaryLines}`,
    linkedEntityId: medal.id,
    pinned: true,
    visibleToParents: true,
    reactions: {},
    reportedBy: [],
    createdAt: new Date().toISOString(),
  });

  addAudit(db, actor, 'WEEKLY_MEDALS_RELEASED', 'WeeklyMedal', medal.id, {
    newValue: summaryLines,
  });
}

/**
 * Coordinator Substitute Availability & Timetable Conflict Detection (Section 10)
 */
export function getAvailableSubstitutesForPeriod(
  db: SchoolDatabase,
  date: string,
  periodNumber: number,
  subjectId: string
): { teacher: UserAccount; qualified: boolean; freePeriods: number[] }[] {
  const dayOfWeek = getDayOfWeekFromIso(date);
  const absentStaffIds = new Set(
    db.staffAttendance
      .filter((sa) => sa.date === date && (sa.status === 'absent' || sa.status === 'on_leave'))
      .map((sa) => sa.staffId)
  );

  const busyTeacherIds = new Set([
    ...db.timetableSlots
      .filter((s) => s.dayOfWeek === dayOfWeek && s.periodNumber === periodNumber)
      .map((s) => s.teacherId),
    ...db.substitutes
      .filter((sub) => sub.date === date && sub.periodNumber === periodNumber)
      .map((sub) => sub.substituteTeacherId),
  ]);

  const teachers = db.users.filter(
    (u) =>
      u.status === 'active' &&
      (hasRole(u, 'teacher') || hasRole(u, 'class_in_charge')) &&
      !absentStaffIds.has(u.id) &&
      !busyTeacherIds.has(u.id)
  );

  const allPeriods = [1, 2, 3, 4, 5, 6, 7, 8];
  return teachers
    .map((t) => {
      const occupied = new Set([
        ...db.timetableSlots
          .filter((s) => s.dayOfWeek === dayOfWeek && s.teacherId === t.id)
          .map((s) => s.periodNumber),
        ...db.substitutes
          .filter((sub) => sub.date === date && sub.substituteTeacherId === t.id)
          .map((sub) => sub.periodNumber),
      ]);
      const freePeriods = allPeriods.filter((p) => !occupied.has(p));
      const qualified =
        t.qualifiedSubjectIds.includes(subjectId) || t.assignedSubjectIds.includes(subjectId);
      return { teacher: t, qualified, freePeriods };
    })
    .sort((a, b) => Number(b.qualified) - Number(a.qualified));
}

export function assignSubstituteTeacher(
  db: SchoolDatabase,
  actorId: string,
  input: {
    date: string;
    periodNumber: number;
    classId: string;
    subjectId: string;
    originalTeacherId: string;
    substituteTeacherId: string;
    reason?: string;
  }
): SubstituteAssignment {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  if (!hasPermission(db, actor, 'assign_substitutes', { classId: input.classId })) {
    throw new AuthorizationError('Not authorized to assign substitute teachers.');
  }

  const available = getAvailableSubstitutesForPeriod(
    db,
    input.date,
    input.periodNumber,
    input.subjectId
  );
  if (!available.some((a) => a.teacher.id === input.substituteTeacherId)) {
    throw new Error('Selected teacher is absent or already booked during this period.');
  }

  const sub: SubstituteAssignment = {
    id: uid('sub'),
    schoolId: cls.schoolId,
    date: input.date,
    periodNumber: input.periodNumber,
    classId: input.classId,
    subjectId: input.subjectId,
    originalTeacherId: input.originalTeacherId,
    substituteTeacherId: input.substituteTeacherId,
    assignedBy: actor.id,
    assignedAt: new Date().toISOString(),
    status: 'active',
    reason: input.reason ?? 'Original teacher absent',
  };
  db.substitutes.push(sub);

  const subTeacher = db.users.find((u) => u.id === input.substituteTeacherId);
  addNotification(
    db,
    cls.schoolId,
    input.substituteTeacherId,
    `Substitute Class Assigned (${cls.displayName})`,
    `You have been assigned Period ${input.periodNumber} on ${input.date}.`,
    'substitute'
  );
  if (cls.inChargeTeacherId) {
    addNotification(
      db,
      cls.schoolId,
      cls.inChargeTeacherId,
      `Schedule Updated (${cls.displayName})`,
      `${subTeacher?.name ?? 'Substitute'} will cover Period ${input.periodNumber}.`,
      'substitute'
    );
  }
  db.users
    .filter((u) => u.schoolId === cls.schoolId && hasRole(u, 'principal'))
    .forEach((p) =>
      addNotification(
        db,
        cls.schoolId,
        p.id,
        `Substitute Assigned (${cls.displayName})`,
        `${actor.name} assigned ${subTeacher?.name ?? 'Substitute'} for Period ${input.periodNumber}.`,
        'substitute'
      )
    );

  addAudit(db, actor, 'SUBSTITUTE_ASSIGNED', 'SubstituteAssignment', sub.id, {
    newValue: `${cls.displayName} P${input.periodNumber} -> ${subTeacher?.name}`,
    reason: sub.reason,
  });

  return sub;
}

export function updateTimetableSlotWithConflictCheck(
  db: SchoolDatabase,
  actorId: string,
  input: {
    classId: string;
    dayOfWeek: PeriodSlot['dayOfWeek'];
    periodNumber: number;
    subjectId: string;
    teacherId: string;
  }
): PeriodSlot {
  const actor = getActiveActor(db, actorId);
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');
  assertCanAccessSchool(actor, cls.schoolId);

  if (!hasPermission(db, actor, 'manage_timetable_drafts', { classId: input.classId })) {
    throw new AuthorizationError('Not authorized to edit timetable.');
  }

  // Conflict Check 1: Teacher already teaching another class at this exact day & period
  const teacherConflict = db.timetableSlots.find(
    (s) =>
      s.dayOfWeek === input.dayOfWeek &&
      s.periodNumber === input.periodNumber &&
      s.teacherId === input.teacherId &&
      s.classId !== input.classId
  );
  if (teacherConflict) {
    const conflictCls = db.classes.find((c) => c.id === teacherConflict.classId);
    throw new Error(
      `Timetable conflict: Teacher is already assigned to ${conflictCls?.displayName ?? teacherConflict.classId} during ${input.dayOfWeek} Period ${input.periodNumber}.`
    );
  }

  // Conflict Check 2: Qualification check
  const teacher = db.users.find((u) => u.id === input.teacherId);
  if (
    teacher &&
    !teacher.qualifiedSubjectIds.includes(input.subjectId) &&
    !teacher.assignedSubjectIds.includes(input.subjectId)
  ) {
    throw new Error(`${teacher.name} is not qualified for the selected subject.`);
  }

  const existing = db.timetableSlots.find(
    (s) =>
      s.classId === input.classId &&
      s.dayOfWeek === input.dayOfWeek &&
      s.periodNumber === input.periodNumber
  );
  if (existing) {
    existing.subjectId = input.subjectId;
    existing.teacherId = input.teacherId;
    return existing;
  }

  const slot: PeriodSlot = {
    id: uid('tt'),
    schoolId: cls.schoolId,
    classId: input.classId,
    dayOfWeek: input.dayOfWeek,
    periodNumber: input.periodNumber,
    startTime: '09:00',
    endTime: '09:45',
    subjectId: input.subjectId,
    teacherId: input.teacherId,
    room: cls.room,
    session: input.periodNumber <= 5 ? 'morning' : 'afternoon',
  };
  db.timetableSlots.push(slot);
  return slot;
}

/**
 * Principal Individual Permission Grant & Revoke (Section 7)
 */
export function grantTeacherPermission(
  db: SchoolDatabase,
  actorId: string,
  input: {
    teacherId: string;
    permissionKey: PermissionKey;
    scopeType: PermissionScopeType;
    scopeIds: string[];
    requiresApproval: boolean;
    expiresAt?: string;
    note?: string;
  }
): PermissionGrant {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can grant individual teacher permissions.');
  }
  const teacher = db.users.find((u) => u.id === input.teacherId);
  if (!teacher) throw new Error('Target teacher not found.');
  assertCanAccessSchool(actor, teacher.schoolId);

  const grant: PermissionGrant = {
    id: uid('grant'),
    schoolId: actor.schoolId,
    teacherId: input.teacherId,
    principalId: actor.id,
    permissionKey: input.permissionKey,
    scopeType: input.scopeType,
    scopeIds: [...input.scopeIds],
    requiresApproval: input.requiresApproval,
    expiresAt: input.expiresAt,
    status: 'active',
    createdAt: new Date().toISOString(),
    note: input.note,
  };
  db.permissionGrants.unshift(grant);

  addNotification(
    db,
    actor.schoolId,
    teacher.id,
    'New Permission Granted',
    `Principal granted "${input.permissionKey.replace(/_/g, ' ')}" (${input.scopeType.replace(/_/g, ' ')}).`,
    'permission'
  );
  addAudit(db, actor, 'PERMISSION_GRANTED', 'PermissionGrant', grant.id, {
    newValue: `${teacher.name}: ${input.permissionKey} [${input.scopeType}]`,
    reason: input.note,
  });
  return grant;
}

export function revokeTeacherPermission(
  db: SchoolDatabase,
  actorId: string,
  grantId: string,
  reason?: string
): PermissionGrant {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can revoke delegated permissions.');
  }
  const grant = db.permissionGrants.find((g) => g.id === grantId);
  if (!grant) throw new Error('Permission grant not found.');
  assertCanAccessSchool(actor, grant.schoolId);

  grant.status = 'revoked';
  grant.revokedAt = new Date().toISOString();
  grant.revokedBy = actor.id;

  addNotification(
    db,
    actor.schoolId,
    grant.teacherId,
    'Permission Revoked',
    `Principal revoked "${grant.permissionKey.replace(/_/g, ' ')}".`,
    'permission'
  );
  addAudit(db, actor, 'PERMISSION_REVOKED', 'PermissionGrant', grant.id, {
    oldValue: `${grant.permissionKey} (active)`,
    newValue: 'revoked',
    reason: reason ?? 'Revoked by Principal',
  });
  return grant;
}

/**
 * Principal Approvals, Overrides, Archive/Restore, & Staff/Student Management
 */
export function decideApprovalRequest(
  db: SchoolDatabase,
  actorId: string,
  approvalId: string,
  decision: 'approved' | 'declined',
  note?: string
): ApprovalRequest {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal') && !hasRole(actor, 'coordinator')) {
    throw new AuthorizationError('Not authorized to review approval requests.');
  }
  const app = db.approvals.find((a) => a.id === approvalId);
  if (!app) throw new Error('Approval request not found.');
  assertCanAccessSchool(actor, app.schoolId);

  if (app.category !== 'attendance' && app.category !== 'marks' && !hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can approve administrative changes.');
  }

  app.status = decision;
  app.decidedBy = actor.id;
  app.decidedAt = new Date().toISOString();
  app.decisionNote = note;

  if (app.category === 'attendance' && app.targetEntityId) {
    const sess = db.attendanceSessions.find((s) => s.id === app.targetEntityId);
    if (sess) {
      sess.approvalStatus = decision;
      sess.decidedBy = actor.id;
      sess.decidedAt = app.decidedAt;
      if (decision === 'declined') {
        sess.isLocked = false;
      }
    }
  } else if (app.category === 'marks' && decision === 'approved' && app.proposedPayload) {
    const p = app.proposedPayload as {
      studentId: string;
      subjectId: string;
      examType: ExamType;
      obtainedMarks: number;
      maxMarks: number;
    };
    const mark = db.examMarks.find(
      (m) =>
        m.studentId === p.studentId &&
        m.subjectId === p.subjectId &&
        m.examType === p.examType
    );
    if (mark) {
      mark.obtainedMarks = p.obtainedMarks;
      mark.maxMarks = p.maxMarks;
      mark.status = 'approved';
      mark.updatedAt = app.decidedAt;
    }
    if (app.classId) recalculateWeekendMedalsDraft(db, app.classId);
  } else if (app.category === 'behaviour' && decision === 'approved' && app.proposedPayload) {
    const p = app.proposedPayload as {
      entryId: string;
      classId: string;
      neatness: number;
      punctuality: number;
      healthySnacks: number;
      lunchDiscipline: number;
      goodBehaviour: number;
      remark?: string;
    };
    const entry = db.activityScores.find((a) => a.id === p.entryId);
    if (entry) {
      entry.neatness = p.neatness;
      entry.punctuality = p.punctuality;
      entry.healthySnacks = p.healthySnacks;
      entry.lunchDiscipline = p.lunchDiscipline;
      entry.goodBehaviour = p.goodBehaviour;
      if (p.remark !== undefined) entry.remark = p.remark;
      entry.updatedAt = app.decidedAt;
    }
    recalculateWeekendMedalsDraft(db, p.classId);
  } else if ((app.category === 'circular' || app.category === 'event') && app.targetEntityId) {
    const ev = db.eventsAndCirculars.find((e) => e.id === app.targetEntityId);
    if (ev) ev.status = decision === 'approved' ? 'published' : 'declined';
  }

  addAudit(db, actor, `APPROVAL_${decision.toUpperCase()}`, 'ApprovalRequest', app.id, {
    oldValue: app.originalValue,
    newValue: app.proposedValue,
    reason: note,
  });

  return app;
}

export function replyToTeacherAsPrincipal(
  db: SchoolDatabase,
  actorId: string,
  input: {
    teacherId: string;
    studentId?: string;
    classId?: string;
    approvalId?: string;
    message: string;
  }
): void {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can issue fairness review replies to teachers.');
  }
  const teacher = db.users.find((u) => u.id === input.teacherId);
  if (!teacher) throw new Error('Teacher not found.');
  assertCanAccessSchool(actor, teacher.schoolId);

  const trimmed = input.message.trim();
  if (!trimmed) throw new Error('Reply message cannot be empty.');

  if (input.approvalId) {
    const app = db.approvals.find((a) => a.id === input.approvalId);
    if (app) {
      app.status = 'revision_requested';
      app.decisionNote = trimmed;
      app.decidedBy = actor.id;
      app.decidedAt = new Date().toISOString();
    }
  }

  const stu = input.studentId ? db.students.find((s) => s.id === input.studentId) : undefined;
  const threadId = [actor.id, teacher.id].sort().join('-') + (stu ? `-${stu.id}` : '');
  db.directMessages.push({
    id: uid('dm'),
    schoolId: actor.schoolId,
    threadId,
    senderId: actor.id,
    senderName: actor.name,
    senderRole: 'Principal',
    recipientId: teacher.id,
    recipientName: teacher.name,
    studentId: stu?.id,
    text: stu ? `[Review: ${stu.name}] ${trimmed}` : trimmed,
    createdAt: new Date().toISOString(),
    read: false,
  });

  addNotification(
    db,
    actor.schoolId,
    teacher.id,
    stu ? `Principal Review: ${stu.name}` : 'Principal Review Reply',
    trimmed,
    'reminder'
  );

  addAudit(db, actor, 'PRINCIPAL_REPLIED_TO_TEACHER', stu ? 'StudentRecord' : 'Staff', stu?.id ?? teacher.id, {
    newValue: `To ${teacher.name}: ${trimmed}`,
  });
}

export function overrideRecordAsPrincipal(
  db: SchoolDatabase,
  actorId: string,
  input: {
    type: 'marks' | 'attendance' | 'discipline' | 'category';
    classId: string;
    studentId: string;
    subjectId?: string;
    examType?: ExamType;
    newValue: string;
    reason: string;
  }
): void {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can override academic or attendance records.');
  }
  if (!input.reason.trim()) {
    throw new Error('A mandatory correction reason is required for Principal overrides.');
  }

  const student = db.students.find((s) => s.id === input.studentId);
  if (!student) throw new Error('Student not found.');
  assertCanAccessSchool(actor, student.schoolId);

  let oldValue = 'N/A';

  if (input.type === 'marks' && input.subjectId) {
    const mark = db.examMarks.find(
      (m) =>
        m.studentId === input.studentId &&
        m.subjectId === input.subjectId &&
        m.examType === (input.examType ?? 'Quarterly')
    );
    const num = Number(input.newValue);
    if (mark) {
      oldValue = `${mark.obtainedMarks}/${mark.maxMarks}`;
      mark.obtainedMarks = num;
      mark.status = 'approved';
      mark.updatedAt = new Date().toISOString();
      recalculateWeekendMedalsDraft(db, input.classId);
    }
  } else if (input.type === 'category') {
    oldValue = student.categoryTier;
    student.categoryTier = input.newValue as CategoryTier;
  } else if (input.type === 'discipline') {
    const latest = [...db.activityScores]
      .reverse()
      .find((a) => a.studentId === input.studentId);
    if (latest) {
      const clamped = Math.min(db.config.activityScaleMax, Math.max(1, Number(input.newValue)));
      oldValue = `${latest.goodBehaviour}/${db.config.activityScaleMax}`;
      latest.neatness = clamped;
      latest.punctuality = clamped;
      latest.healthySnacks = clamped;
      latest.lunchDiscipline = clamped;
      latest.goodBehaviour = clamped;
      latest.updatedAt = new Date().toISOString();
      recalculateWeekendMedalsDraft(db, input.classId);
    }
  } else if (input.type === 'attendance') {
    const latestSess = [...db.attendanceSessions]
      .reverse()
      .find((s) => s.classId === input.classId && s.entries[input.studentId]);
    if (latestSess) {
      oldValue = latestSess.entries[input.studentId];
      latestSess.entries[input.studentId] = input.newValue as AttendanceStatusCode;
    }
  }

  addAudit(db, actor, 'PRINCIPAL_OVERRIDE', input.type, input.studentId, {
    oldValue,
    newValue: input.newValue,
    reason: input.reason.trim(),
  });
}

export function archiveOrRestoreStudent(
  db: SchoolDatabase,
  actorId: string,
  studentId: string,
  status: 'archived' | 'active',
  reason?: string
): Student {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can archive or restore student records.');
  }
  const student = db.students.find((s) => s.id === studentId);
  if (!student) throw new Error('Student not found.');
  assertCanAccessSchool(actor, student.schoolId);

  const oldStatus = student.status;
  student.status = status;
  addAudit(db, actor, status === 'archived' ? 'STUDENT_ARCHIVED' : 'STUDENT_RESTORED', 'Student', student.id, {
    oldValue: oldStatus,
    newValue: status,
    reason,
  });
  return student;
}

export function registerStudent(
  db: SchoolDatabase,
  actorId: string,
  input: {
    name: string;
    admissionNo: string;
    classId: string;
    rollNumber: number;
    dob: string;
    address: string;
    gender: 'Boy' | 'Girl';
    parentName: string;
    parentPhonePrivate: string;
    transport: TransportDetails;
  }
): Student {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal') && !hasRole(actor, 'coordinator')) {
    throw new AuthorizationError('Not authorized to register students.');
  }
  const cls = db.classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Class not found.');

  const student: Student = {
    id: uid('stu'),
    schoolId: actor.schoolId,
    admissionNo: input.admissionNo.trim(),
    name: input.name.trim(),
    dob: input.dob,
    address: input.address.trim(),
    classId: input.classId,
    rollNumber: input.rollNumber,
    gender: input.gender,
    categoryTier: 'middle',
    parentId: `parent-${uid('p')}`,
    parentName: input.parentName.trim(),
    parentPhonePrivate: input.parentPhonePrivate.trim(),
    transport: input.transport,
    status: 'active',
    subjectTiers: {},
    achievements: [],
    streak: { current: 0, best: 0, goldStreak: 0, totalTop3: 0, goldCount: 0, silverCount: 0, bronzeCount: 0 },
  };
  db.students.push(student);
  cls.totalStrength += 1;
  addAudit(db, actor, 'STUDENT_REGISTERED', 'Student', student.id, {
    newValue: `${student.name} (${cls.displayName})`,
  });
  return student;
}

export function updateStaffRolesAndAssignments(
  db: SchoolDatabase,
  actorId: string,
  staffId: string,
  patch: {
    roles?: RoleType[];
    assignedClassIds?: string[];
    assignedSubjectIds?: string[];
    inChargeClassId?: string;
    status?: 'active' | 'archived';
  }
): UserAccount {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can modify staff roles or assignments.');
  }
  const staff = db.users.find((u) => u.id === staffId);
  if (!staff) throw new Error('Staff member not found.');
  assertCanAccessSchool(actor, staff.schoolId);

  if (patch.roles) {
    staff.roles = patch.roles;
    staff.primaryRole = patch.roles[0] ?? 'teacher';
  }
  if (patch.assignedClassIds) staff.assignedClassIds = patch.assignedClassIds;
  if (patch.assignedSubjectIds) staff.assignedSubjectIds = patch.assignedSubjectIds;
  if (patch.inChargeClassId !== undefined) {
    staff.inChargeClassId = patch.inChargeClassId || undefined;
  }
  if (patch.status) staff.status = patch.status;

  addAudit(db, actor, 'STAFF_UPDATED', 'UserAccount', staff.id, {
    newValue: `${staff.name}: roles=${staff.roles.join(',')}`,
  });
  return staff;
}

export function createEventOrCircular(
  db: SchoolDatabase,
  actorId: string,
  input: {
    kind: EventOrCircular['kind'];
    title: string;
    description: string;
    date: string;
    time?: string;
    audience: EventOrCircular['audience'];
    classId?: string;
    attachmentName?: string;
  }
): EventOrCircular {
  const actor = getActiveActor(db, actorId);
  const isPrincipal = hasRole(actor, 'principal');
  const canCreate =
    isPrincipal ||
    hasPermission(db, actor, 'create_circulars', { classId: input.classId });
  if (!canCreate) {
    throw new AuthorizationError('Not authorized to create circulars or events.');
  }

  const requiresApproval = !isPrincipal && input.audience !== 'class';
  const item: EventOrCircular = {
    id: uid('ev'),
    schoolId: actor.schoolId,
    kind: input.kind,
    title: input.title.trim(),
    description: input.description.trim(),
    date: input.date,
    time: input.time,
    audience: input.audience,
    classId: input.classId,
    attachmentName: input.attachmentName,
    status: requiresApproval ? 'pending' : 'published',
    createdBy: actor.id,
    createdByName: actor.name,
    createdAt: new Date().toISOString(),
  };
  db.eventsAndCirculars.unshift(item);

  if (requiresApproval) {
    db.approvals.unshift({
      id: uid('app'),
      schoolId: actor.schoolId,
      category: input.kind === 'circular' ? 'circular' : 'event',
      title: item.title,
      subtitle: `Audience: ${item.audience} • Submitted by ${actor.name}`,
      submittedById: actor.id,
      submittedByName: actor.name,
      originalValue: 'Not published',
      proposedValue: item.description,
      status: 'pending',
      submittedAt: item.createdAt,
      targetEntityId: item.id,
    });
  }

  addAudit(db, actor, 'EVENT_CIRCULAR_CREATED', 'EventOrCircular', item.id, {
    newValue: `${item.title} (${item.status})`,
  });
  return item;
}

/**
 * Leaderboard & Student Score Computation Helpers (Section 25)
 */
export function computeStudentAcademicAverage(db: SchoolDatabase, studentId: string, subjectId?: string): number {
  const marks = db.examMarks.filter(
    (m) =>
      m.studentId === studentId &&
      m.status === 'approved' &&
      (!subjectId || m.subjectId === subjectId)
  );
  if (marks.length === 0) return 0;
  const totalObt = marks.reduce((s, m) => s + m.obtainedMarks, 0);
  const totalMax = marks.reduce((s, m) => s + m.maxMarks, 0);
  return totalMax > 0 ? Math.round((totalObt / totalMax) * 100) : 0;
}

export function computeStudentDisciplineScore(db: SchoolDatabase, studentId: string): number {
  const entries = db.activityScores.filter((a) => a.studentId === studentId && a.status === 'submitted');
  if (entries.length === 0) return 90; // default baseline
  const max = db.config.activityScaleMax;
  const sumPct = entries.reduce((sum, e) => {
    const avg = (e.neatness + e.punctuality + e.healthySnacks + e.lunchDiscipline + e.goodBehaviour) / 5;
    return sum + (avg / max) * 100;
  }, 0);
  return Math.round(sumPct / entries.length);
}

export function computeStudentAttendancePercentage(db: SchoolDatabase, studentId: string): number {
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return 0;
  const sessions = db.attendanceSessions.filter(
    (s) =>
      s.classId === student.classId &&
      s.approvalStatus !== 'declined' &&
      s.entries[studentId] !== undefined
  );
  if (sessions.length === 0) return 100;
  const present = sessions.filter((s) => {
    const code = s.entries[studentId];
    return code === 'P' || code === 'L';
  }).length;
  return Math.round((present / sessions.length) * 100);
}

export interface LeaderboardRow {
  rank: number;
  student: Student;
  academicPct: number;
  disciplinePct: number;
  overallScore: number;
  attendancePct: number;
}

export function computeTop3Leaderboard(
  db: SchoolDatabase,
  classId: string,
  filter: 'overall' | 'academic' | 'discipline' | 'subject',
  subjectId?: string
): LeaderboardRow[] {
  const students = db.students.filter((s) => s.classId === classId && s.status === 'active');
  const wA = db.config.academicLeaderboardWeight / 100;
  const wD = db.config.disciplineLeaderboardWeight / 100;

  const rows = students.map((student) => {
    const academicPct = computeStudentAcademicAverage(
      db,
      student.id,
      filter === 'subject' ? subjectId : undefined
    );
    const disciplinePct = computeStudentDisciplineScore(db, student.id);
    const attendancePct = computeStudentAttendancePercentage(db, student.id);
    const overallScore =
      filter === 'academic' || filter === 'subject'
        ? academicPct
        : filter === 'discipline'
          ? disciplinePct
          : Math.round(academicPct * wA + disciplinePct * wD);

    return { rank: 0, student, academicPct, disciplinePct, overallScore, attendancePct };
  });

  rows.sort((a, b) => {
    if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
    if (b.academicPct !== a.academicPct) return b.academicPct - a.academicPct;
    return b.attendancePct - a.attendancePct;
  });

  return rows.slice(0, 3).map((r, idx) => ({ ...r, rank: idx + 1 }));
}

export function recalculateWeekendMedalsDraft(
  db: SchoolDatabase,
  classId: string
): void {
  const top3 = computeTop3Leaderboard(db, classId, 'overall');
  if (top3.length === 0) return;

  const medals: ('gold' | 'silver' | 'bronze')[] = ['gold', 'silver', 'bronze'];
  const winners = top3.map((row, idx) => ({
    rank: (idx + 1) as 1 | 2 | 3,
    medal: medals[idx] ?? 'bronze',
    studentId: row.student.id,
    score: row.overallScore,
  }));

  const draft = db.weeklyMedals.find((m) => m.classId === classId && m.status === 'draft');
  if (draft) {
    draft.winners = winners;
  } else {
    db.weeklyMedals.push({
      id: uid('med'),
      schoolId: db.config.id,
      classId,
      weekLabel: 'This Week (Auto-Calculated)',
      status: 'draft',
      winners,
    });
  }
}

export function updateSchoolConfig(
  db: SchoolDatabase,
  actorId: string,
  patch: Partial<SchoolConfig>
): SchoolConfig {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal')) {
    throw new AuthorizationError('Only the Principal can modify school configuration.');
  }
  db.config = { ...db.config, ...patch };
  addAudit(db, actor, 'SCHOOL_CONFIG_UPDATED', 'SchoolConfig', db.config.id, {
    newValue: JSON.stringify(patch),
  });
  return db.config;
}

export function addExamScheduleItem(
  db: SchoolDatabase,
  actorId: string,
  item: Omit<ExamScheduleItem, 'id' | 'schoolId'>
): ExamScheduleItem {
  const actor = getActiveActor(db, actorId);
  if (!hasRole(actor, 'principal') && !hasRole(actor, 'coordinator')) {
    throw new AuthorizationError('Not authorized to manage examination timetables.');
  }
  const created: ExamScheduleItem = {
    ...item,
    id: uid('exs'),
    schoolId: actor.schoolId,
    status: hasRole(actor, 'principal') ? 'published' : 'pending',
  };
  db.examSchedules.push(created);
  return created;
}
