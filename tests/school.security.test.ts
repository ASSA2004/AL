import { describe, expect, it } from 'vitest';
import { createInitialDatabase, TODAY_ISO } from '@/data/seedData';
import { AuthorizationError, hasPermission } from '@/services/authService';
import * as svc from '@/services/schoolService';

describe('AL Matriculation Security & Domain Rules', () => {
  it('blocks a parent from reading another family student record', () => {
    const db = createInitialDatabase();
    expect(() => svc.getStudentProfileForActor(db, 'parent-sarah', 'stu-diya')).toThrow(
      AuthorizationError
    );
    const own = svc.getStudentProfileForActor(db, 'parent-sarah', 'stu-aarav');
    expect(own.student.name).toBe('Aarav Ali');
    expect(own.student.transport?.required).toBe(true);
  });

  it('hides transport and private parent phone from normal teachers while allowing In-Charge and Principal', () => {
    const db = createInitialDatabase();
    const teacherView = svc.getStudentProfileForActor(db, 'teacher-karthik', 'stu-aarav');
    expect(teacherView.student.transport).toBeUndefined();
    expect(teacherView.student.parentPhonePrivate).toBeUndefined();

    const inChargeView = svc.getStudentProfileForActor(db, 'incharge-priya', 'stu-aarav');
    expect(inChargeView.student.transport?.vehicleNo).toContain('Van 2');
    expect(inChargeView.student.parentPhonePrivate).toBeDefined();
  });

  it('enforces cross-tenant school isolation', () => {
    const db = createInitialDatabase();
    db.users.push({
      ...db.users[4],
      id: 'other-school-principal',
      schoolId: 'school-other-99',
    });
    expect(() =>
      svc.getStudentProfileForActor(db, 'other-school-principal', 'stu-aarav')
    ).toThrow(AuthorizationError);
  });

  it('prevents teacher from accessing unassigned class or modifying another subject marks', () => {
    const db = createInitialDatabase();
    expect(() =>
      svc.submitAttendanceSession(db, 'teacher-karthik', {
        classId: 'cls-2-b',
        date: TODAY_ISO,
        session: 'morning',
        entries: { 'stu-meera': 'P' },
      })
    ).toThrow(AuthorizationError);

    // Even Class In-Charge cannot edit another subject teacher's marks (e.g. Tamil)
    expect(() =>
      svc.saveExamMarks(db, 'incharge-priya', {
        classId: 'cls-7-a',
        subjectId: 'sub-tam',
        examType: 'Quarterly',
        maxMarks: 100,
        entries: [{ studentId: 'stu-aarav', obtainedMarks: 99 }],
        publish: true,
      })
    ).toThrow(AuthorizationError);
  });

  it('locks attendance session after submission and auto-approves after 30 minutes', () => {
    const db = createInitialDatabase();
    const rec = svc.submitAttendanceSession(db, 'teacher-karthik', {
      classId: 'cls-7-a',
      date: TODAY_ISO,
      session: 'morning',
      entries: { 'stu-aarav': 'P', 'stu-diya': 'A' },
    });
    expect(rec.isLocked).toBe(true);
    expect(rec.approvalStatus).toBe('pending');

    // Duplicate submission must be rejected
    expect(() =>
      svc.submitAttendanceSession(db, 'incharge-priya', {
        classId: 'cls-7-a',
        date: TODAY_ISO,
        session: 'morning',
        entries: { 'stu-aarav': 'P' },
      })
    ).toThrow(/locked/i);

    // 31 minutes later -> auto approved
    const future = new Date(Date.now() + 31 * 60 * 1000);
    const finalized = svc.processAutoApprovals(db, future);
    expect(finalized).toBeGreaterThanOrEqual(1);
    expect(rec.approvalStatus).toBe('auto_approved');
  });

  it('enforces homework submission policy and in-app test availability server-side', () => {
    const db = createInitialDatabase();
    // hw-2 has allowAppSubmission = false
    expect(() =>
      svc.submitHomeworkAsParent(db, 'parent-sarah', 'hw-2', 'stu-aarav', { mode: 'done' })
    ).toThrow(AuthorizationError);

    // hw-1 has allowAppSubmission = true
    const updated = svc.submitHomeworkAsParent(db, 'parent-sarah', 'hw-1', 'stu-aarav', {
      mode: 'submitted',
      fileName: 'aarav_hw.pdf',
    });
    expect(updated.submissions['stu-aarav'].status).toBe('submitted');

    // Disable in-app testing on test-wt-1 and verify attempt is blocked
    const test = db.assessments.find((t) => t.id === 'test-wt-1')!;
    test.inAppEnabled = false;
    expect(() =>
      svc.attemptAssessmentAsParent(db, 'parent-sarah', 'test-wt-1', 'stu-aarav', { q1: '2/3' })
    ).toThrow(AuthorizationError);
  });

  it('applies confirmed tier progression rules: 70% Low->Middle, 80% Middle->Top, 2 consecutive below to demote', () => {
    const db = createInitialDatabase();
    const rohan = db.students.find((s) => s.id === 'stu-rohan')!;
    expect(rohan.subjectTiers['sub-mat'].tier).toBe('low');

    // Score 70% -> Low promotes to Middle
    const p1 = svc.applyTierProgressionForScore(db, rohan, 'sub-mat', 70, 'Week 5');
    expect(p1.changed).toBe(true);
    expect(p1.newTier).toBe('middle');

    // Score 80% -> Middle promotes to Top
    const p2 = svc.applyTierProgressionForScore(db, rohan, 'sub-mat', 80, 'Week 6');
    expect(p2.changed).toBe(true);
    expect(p2.newTier).toBe('top');

    // 1 weak test below 75% (e.g. 65%) must NOT demote!
    const d1 = svc.applyTierProgressionForScore(db, rohan, 'sub-mat', 65, 'Week 7');
    expect(d1.changed).toBe(false);
    expect(rohan.subjectTiers['sub-mat'].tier).toBe('top');

    // 2nd consecutive test below 75% -> demotes Top -> Middle
    const d2 = svc.applyTierProgressionForScore(db, rohan, 'sub-mat', 60, 'Week 8');
    expect(d2.changed).toBe(true);
    expect(d2.newTier).toBe('middle');
  });

  it('prevents absent/busy substitute assignment & timetable teacher conflicts', () => {
    const db = createInitialDatabase();
    // Period 3 Friday in VII-A: Mrs. Latha is absent, Mr. Karthik teaches VIII-A in P3!
    const avail = svc.getAvailableSubstitutesForPeriod(db, TODAY_ISO, 3, 'sub-sci');
    const availIds = avail.map((a) => a.teacher.id);
    expect(availIds).not.toContain('teacher-latha'); // absent
    expect(availIds).not.toContain('teacher-karthik'); // busy in VIII-A P3
    expect(availIds).toContain('teacher-nandhini'); // free & qualified!

    expect(() =>
      svc.assignSubstituteTeacher(db, 'coordinator-aravind', {
        date: TODAY_ISO,
        periodNumber: 3,
        classId: 'cls-7-a',
        subjectId: 'sub-sci',
        originalTeacherId: 'teacher-latha',
        substituteTeacherId: 'teacher-karthik',
      })
    ).toThrow(/absent or already booked/i);

    const sub = svc.assignSubstituteTeacher(db, 'coordinator-aravind', {
      date: TODAY_ISO,
      periodNumber: 3,
      classId: 'cls-7-a',
      subjectId: 'sub-sci',
      originalTeacherId: 'teacher-latha',
      substituteTeacherId: 'teacher-nandhini',
    });
    expect(sub.substituteTeacherId).toBe('teacher-nandhini');

    // Timetable conflict: Mr. Karthik already teaches VII-B P1, cannot double-book VII-A P1
    expect(() =>
      svc.updateTimetableSlotWithConflictCheck(db, 'coordinator-aravind', {
        classId: 'cls-7-a',
        dayOfWeek: 'Fri',
        periodNumber: 1,
        subjectId: 'sub-mat',
        teacherId: 'teacher-karthik',
      })
    ).toThrow(/conflict/i);
  });

  it('enforces targeted Principal permission grant, scope limit, self-grant block, and immediate revocation', () => {
    const db = createInitialDatabase();
    const karthik = db.users.find((u) => u.id === 'teacher-karthik')!;

    // Teacher cannot self-grant
    expect(() =>
      svc.grantTeacherPermission(db, 'teacher-karthik', {
        teacherId: 'teacher-karthik',
        permissionKey: 'assign_substitutes',
        scopeType: 'entire_school',
        scopeIds: [],
        requiresApproval: false,
      })
    ).toThrow(AuthorizationError);

    // Principal grants assign_substitutes ONLY for cls-7-a
    const grant = svc.grantTeacherPermission(db, 'principal-rajendran', {
      teacherId: 'teacher-karthik',
      permissionKey: 'assign_substitutes',
      scopeType: 'selected_classes',
      scopeIds: ['cls-7-a'],
      requiresApproval: false,
    });
    expect(hasPermission(db, karthik, 'assign_substitutes', { classId: 'cls-7-a' })).toBe(true);
    expect(hasPermission(db, karthik, 'assign_substitutes', { classId: 'cls-7-b' })).toBe(false);

    // Principal revokes -> immediate removal
    svc.revokeTeacherPermission(db, 'principal-rajendran', grant.id);
    expect(hasPermission(db, karthik, 'assign_substitutes', { classId: 'cls-7-a' })).toBe(false);
  });

  it('requires reason for Principal override, records audit log, and archives rather than deletes students', () => {
    const db = createInitialDatabase();
    expect(() =>
      svc.overrideRecordAsPrincipal(db, 'principal-rajendran', {
        type: 'marks',
        classId: 'cls-7-a',
        studentId: 'stu-aarav',
        subjectId: 'sub-mat',
        newValue: '98',
        reason: '   ',
      })
    ).toThrow(/reason/i);

    svc.overrideRecordAsPrincipal(db, 'principal-rajendran', {
      type: 'marks',
      classId: 'cls-7-a',
      studentId: 'stu-aarav',
      subjectId: 'sub-mat',
      newValue: '98',
      reason: 'Re-totalling correction',
    });
    expect(db.auditLogs[0].action).toBe('PRINCIPAL_OVERRIDE');
    expect(db.auditLogs[0].reason).toBe('Re-totalling correction');

    const archived = svc.archiveOrRestoreStudent(db, 'principal-rajendran', 'stu-rohan', 'archived');
    expect(archived.status).toBe('archived');
    expect(db.students.find((s) => s.id === 'stu-rohan')).toBeDefined();
  });

  it('restricts daily behaviour marks strictly to the Class In-Charge and auto-calculates weekend Top 3', () => {
    const db = createInitialDatabase();
    // Subject teacher & Principal cannot maintain daily behaviour marks directly
    expect(() =>
      svc.saveActivityScore(db, 'teacher-karthik', {
        classId: 'cls-7-a',
        studentId: 'stu-aarav',
        date: TODAY_ISO,
        neatness: 5,
        punctuality: 5,
        healthySnacks: 5,
        lunchDiscipline: 5,
        goodBehaviour: 5,
        status: 'submitted',
      })
    ).toThrow(AuthorizationError);

    expect(() =>
      svc.saveActivityScore(db, 'principal-rajendran', {
        classId: 'cls-7-a',
        studentId: 'stu-aarav',
        date: TODAY_ISO,
        neatness: 5,
        punctuality: 5,
        healthySnacks: 5,
        lunchDiscipline: 5,
        goodBehaviour: 5,
        status: 'submitted',
      })
    ).toThrow(AuthorizationError);

    // Class In-Charge saves behaviour marks -> auto-updates weekly average & Top 3 draft
    const entry = svc.saveActivityScore(db, 'incharge-priya', {
      classId: 'cls-7-a',
      studentId: 'stu-aarav',
      date: TODAY_ISO,
      neatness: 5,
      punctuality: 5,
      healthySnacks: 5,
      lunchDiscipline: 5,
      goodBehaviour: 5,
      status: 'submitted',
    });
    expect(entry.status).toBe('submitted');
    const draftMedal = db.weeklyMedals.find((m) => m.classId === 'cls-7-a' && m.status === 'draft')!;
    expect(draftMedal.winners.length).toBe(3);

    // Attach file to lesson note & record separate daily class topic
    const lesson = svc.attachFileToLessonNote(db, 'teacher-karthik', 'lp-mat-2', 'Extra_Practice.pdf');
    expect(lesson.attachments).toContain('Extra_Practice.pdf');

    const topic = svc.addDailyClassTopic(db, 'teacher-karthik', {
      classId: 'cls-7-a',
      subjectId: 'sub-mat',
      date: TODAY_ISO,
      periodNumber: 2,
      topicTaught: 'Fraction Word Problems',
      summary: 'Solved textbook word problems.',
    });
    expect(topic.topicTaught).toBe('Fraction Word Problems');
    const parentNotif = db.notifications.find(
      (n) => n.userId === 'parent-sarah' && n.targetTab === 'schedule'
    );
    expect(parentNotif).toBeDefined();
    expect(parentNotif?.body).toContain('Fraction Word Problems');
  });

  it('requires Principal approval before teachers can alter confirmed marks or behaviour, and supports Principal reply', () => {
    const db = createInitialDatabase();
    const initialApprovalCount = db.approvals.length;

    // 1. Teacher modifies already-approved Quarterly Maths mark for Aarav (92 -> 70)
    svc.saveExamMarks(db, 'teacher-karthik', {
      classId: 'cls-7-a',
      subjectId: 'sub-mat',
      examType: 'Quarterly',
      maxMarks: 100,
      entries: [{ studentId: 'stu-aarav', obtainedMarks: 70 }],
      publish: true,
    });
    // Confirmed mark MUST remain 92 until Principal approves!
    const aaravMark = db.examMarks.find(
      (m) => m.studentId === 'stu-aarav' && m.subjectId === 'sub-mat' && m.examType === 'Quarterly'
    )!;
    expect(aaravMark.obtainedMarks).toBe(92);
    expect(db.approvals.length).toBe(initialApprovalCount + 1);
    const markChangeReq = db.approvals[0];
    expect(markChangeReq.status).toBe('pending');

    // Principal approves -> mark updates
    svc.decideApprovalRequest(db, 'principal-rajendran', markChangeReq.id, 'approved');
    expect(aaravMark.obtainedMarks).toBe(70);

    // 2. Class In-Charge modifies an already-submitted behaviour score -> requires Principal approval
    svc.saveActivityScore(db, 'incharge-priya', {
      classId: 'cls-7-a',
      studentId: 'stu-diya',
      date: '2026-11-26',
      neatness: 2,
      punctuality: 2,
      healthySnacks: 2,
      lunchDiscipline: 2,
      goodBehaviour: 2,
      status: 'submitted',
    });
    const diyaAct = db.activityScores.find((a) => a.studentId === 'stu-diya' && a.date === '2026-11-26')!;
    expect(diyaAct.goodBehaviour).toBe(5); // unchanged until approved!
    const behReq = db.approvals[0];
    expect(behReq.category).toBe('behaviour');

    // Principal replies to teacher asking them to explain/revise
    svc.replyToTeacherAsPrincipal(db, 'principal-rajendran', {
      teacherId: 'incharge-priya',
      studentId: 'stu-diya',
      classId: 'cls-7-a',
      approvalId: behReq.id,
      message: 'Please explain why Diya dropped from 5 to 2.',
    });
    expect(behReq.status).toBe('revision_requested');
    expect(db.auditLogs[0].action).toBe('PRINCIPAL_REPLIED_TO_TEACHER');
  });
});
