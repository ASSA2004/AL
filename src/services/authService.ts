import {
  PermissionGrant,
  PermissionKey,
  RoleType,
  SchoolDatabase,
  Student,
  UserAccount,
} from '@/types/domain';

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export function getActiveActor(db: SchoolDatabase, actorId: string): UserAccount {
  const actor = db.users.find((u) => u.id === actorId);
  if (!actor) {
    throw new AuthorizationError('Authenticated user not found.');
  }
  if (actor.status !== 'active') {
    throw new AuthorizationError('User account is archived or inactive.');
  }
  return actor;
}

export function isGrantCurrentlyActive(grant: PermissionGrant, now = new Date()): boolean {
  if (grant.status !== 'active') return false;
  if (grant.expiresAt && new Date(grant.expiresAt).getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

export function getActiveGrantsForUser(
  db: SchoolDatabase,
  userId: string,
  now = new Date()
): PermissionGrant[] {
  return db.permissionGrants.filter(
    (g) => g.teacherId === userId && isGrantCurrentlyActive(g, now)
  );
}

export function grantCoversClass(
  grant: PermissionGrant,
  actor: UserAccount,
  classId?: string
): boolean {
  if (!classId) return true;
  switch (grant.scopeType) {
    case 'entire_school':
      return true;
    case 'assigned_class':
      return actor.assignedClassIds.includes(classId) || actor.inChargeClassId === classId;
    case 'selected_classes':
      return grant.scopeIds.includes(classId);
    case 'department':
    case 'selected_staff':
      return grant.scopeIds.length === 0 || grant.scopeIds.includes(classId);
    default:
      return false;
  }
}

export function hasRole(actor: UserAccount, role: RoleType): boolean {
  return actor.roles.includes(role);
}

export function hasPermission(
  db: SchoolDatabase,
  actor: UserAccount,
  permission: PermissionKey,
  context?: { classId?: string; subjectId?: string; now?: Date }
): boolean {
  if (actor.status !== 'active') return false;

  // Strict rule: ONLY the assigned Class In-Charge teacher can maintain daily behaviour marks
  if (permission === 'enter_discipline_marks') {
    return (
      hasRole(actor, 'class_in_charge') &&
      Boolean(actor.inChargeClassId) &&
      (!context?.classId || actor.inChargeClassId === context.classId)
    );
  }

  if (hasRole(actor, 'principal')) return true;

  const classId = context?.classId;
  const now = context?.now ?? new Date();

  // Check explicit Principal-delegated individual grants first
  const matchingGrant = getActiveGrantsForUser(db, actor.id, now).find(
    (g) => g.permissionKey === permission && grantCoversClass(g, actor, classId)
  );
  if (matchingGrant) return true;

  // Built-in Class In-Charge permissions (strictly scoped to their inChargeClassId)
  if (hasRole(actor, 'class_in_charge') && actor.inChargeClassId) {
    const isOwnInChargeClass = !classId || classId === actor.inChargeClassId;
    const inChargeDefaults: PermissionKey[] = [
      'manage_student_attendance',
      'view_attendance_reports',
      'view_class_academic',
      'enter_discipline_marks',
      'manage_class_community',
      'create_circulars',
      'create_assessments',
      'view_tiers',
      'view_leaderboard',
      'moderate_community',
      'view_achievements',
    ];
    if (isOwnInChargeClass && inChargeDefaults.includes(permission)) {
      return true;
    }
  }

  // Built-in Coordinator permissions (scoped to coordinatorClassIds if defined)
  if (hasRole(actor, 'coordinator')) {
    const scopeClasses = actor.coordinatorClassIds ?? [];
    const inCoordScope = !classId || scopeClasses.length === 0 || scopeClasses.includes(classId);
    const coordinatorDefaults: PermissionKey[] = [
      'assign_substitutes',
      'manage_timetable_drafts',
      'create_circulars',
      'view_academic_reports',
      'view_attendance_reports',
      'view_staffing_reports',
      'manage_classes',
      'view_tiers',
      'view_leaderboard',
    ];
    if (inCoordScope && coordinatorDefaults.includes(permission)) {
      return true;
    }
  }

  // Built-in Teacher permissions (strictly scoped to assigned classes & subjects)
  if (hasRole(actor, 'teacher')) {
    const teachesClass = !classId || actor.assignedClassIds.includes(classId);
    const teachesSubject =
      !context?.subjectId || actor.assignedSubjectIds.includes(context.subjectId);
    const teacherDefaults: PermissionKey[] = [
      'manage_student_attendance',
      'create_lesson_plans',
      'create_assessments',
      'view_tiers',
      'view_leaderboard',
      'view_achievements',
    ];
    if (teachesClass && teachesSubject && teacherDefaults.includes(permission)) {
      return true;
    }
  }

  return false;
}

export function assertCanAccessSchool(actor: UserAccount, schoolId: string): void {
  if (actor.schoolId !== schoolId) {
    throw new AuthorizationError('Cross-school tenant access is prohibited.');
  }
}

export function assertCanViewStudent(
  db: SchoolDatabase,
  actor: UserAccount,
  student: Student
): void {
  assertCanAccessSchool(actor, student.schoolId);

  if (hasRole(actor, 'principal')) return;
  if (hasRole(actor, 'coordinator')) {
    if (
      !actor.coordinatorClassIds ||
      actor.coordinatorClassIds.length === 0 ||
      actor.coordinatorClassIds.includes(student.classId)
    ) {
      return;
    }
  }
  if (hasRole(actor, 'class_in_charge') && actor.inChargeClassId === student.classId) {
    return;
  }
  if (hasRole(actor, 'teacher') && actor.assignedClassIds.includes(student.classId)) {
    return;
  }
  if (hasRole(actor, 'parent') && actor.linkedStudentIds?.includes(student.id)) {
    return;
  }

  throw new AuthorizationError('You are not authorized to view this student record.');
}

export function canSeeTransportDetails(actor: UserAccount, student: Student): boolean {
  if (hasRole(actor, 'principal')) return true;
  if (hasRole(actor, 'class_in_charge') && actor.inChargeClassId === student.classId) return true;
  if (hasRole(actor, 'parent') && actor.linkedStudentIds?.includes(student.id)) return true;
  return false; // Normal teachers & unrelated parents cannot see transport details
}

export function canSeeParentPrivateContact(actor: UserAccount, student: Student): boolean {
  if (hasRole(actor, 'principal')) return true;
  if (hasRole(actor, 'class_in_charge') && actor.inChargeClassId === student.classId) return true;
  if (hasRole(actor, 'parent') && actor.linkedStudentIds?.includes(student.id)) return true;
  return false;
}

export function canContactUserDirectly(
  db: SchoolDatabase,
  actor: UserAccount,
  targetUser: UserAccount,
  studentId?: string
): { canMessage: boolean; canCall: boolean } {
  if (actor.schoolId !== targetUser.schoolId) {
    return { canMessage: false, canCall: false };
  }
  if (hasRole(actor, 'parent')) {
    const child = db.students.find(
      (s) => s.id === studentId && actor.linkedStudentIds?.includes(s.id)
    );
    if (hasRole(targetUser, 'principal')) {
      return { canMessage: true, canCall: false }; // Principal in-app messaging only, no phone exposed
    }
    if (child && targetUser.inChargeClassId === child.classId) {
      return { canMessage: true, canCall: true }; // Class In-Charge has Message + Call
    }
    if (child && targetUser.assignedClassIds.includes(child.classId)) {
      return { canMessage: true, canCall: false }; // Other subject teachers: message only, no call
    }
    return { canMessage: false, canCall: false };
  }
  // Staff-to-staff or staff-to-parent
  return {
    canMessage: true,
    canCall: hasRole(actor, 'principal') || hasRole(actor, 'class_in_charge'),
  };
}
