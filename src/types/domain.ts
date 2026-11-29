export type RoleType =
  | 'parent'
  | 'teacher'
  | 'class_in_charge'
  | 'coordinator'
  | 'principal';

export type PermissionKey =
  | 'manage_student_attendance'
  | 'correct_student_attendance'
  | 'manage_staff_attendance'
  | 'manage_timetable_drafts'
  | 'publish_timetable'
  | 'create_circulars'
  | 'publish_circulars'
  | 'assign_substitutes'
  | 'view_academic_reports'
  | 'view_attendance_reports'
  | 'view_staffing_reports'
  | 'approve_staff_leave'
  | 'manage_class_community'
  | 'enter_discipline_marks'
  | 'view_class_academic'
  | 'manage_classes'
  | 'create_assessments'
  | 'create_lesson_plans'
  | 'view_tiers'
  | 'view_leaderboard'
  | 'moderate_community'
  | 'view_achievements';

export type PermissionScopeType =
  | 'assigned_class'
  | 'selected_classes'
  | 'department'
  | 'selected_staff'
  | 'entire_school';

export interface PermissionGrant {
  id: string;
  schoolId: string;
  teacherId: string;
  principalId: string;
  permissionKey: PermissionKey;
  scopeType: PermissionScopeType;
  scopeIds: string[];
  requiresApproval: boolean;
  expiresAt?: string;
  status: 'active' | 'revoked' | 'expired';
  createdAt: string;
  revokedAt?: string;
  revokedBy?: string;
  note?: string;
}

export type CategoryTier = 'top' | 'middle' | 'low';

export interface SchoolConfig {
  id: string;
  tenantId: string;
  name: string;
  syllabus: string;
  academicYear: string;
  termLabel: string;
  startTime: string;
  endTime: string;
  morningPeriods: number;
  afternoonPeriods: number;
  approxTotalStudents: number;
  approxTotalTeachers: number;
  examWeightPercent: number;
  assessmentWeightPercent: number;
  academicLeaderboardWeight: number;
  disciplineLeaderboardWeight: number;
  topCutoffPercent: number;
  middleCutoffPercent: number;
  promoteLowToMiddlePercent: number;
  promoteMiddleToTopPercent: number;
  demoteAfterConsecutiveBelow: number;
  activityScaleMax: number;
  leaderboardPrivacy: 'names_and_ranks' | 'anonymous' | 'disabled';
  lessonExamApprovalRequired: boolean;
}

export interface UserAccount {
  id: string;
  schoolId: string;
  name: string;
  email: string;
  avatarInitials: string;
  avatarColor: string;
  roles: RoleType[];
  primaryRole: RoleType;
  designation: string;
  employeeId?: string;
  assignedClassIds: string[];
  assignedSubjectIds: string[];
  qualifiedSubjectIds: string[];
  inChargeClassId?: string;
  coordinatorClassIds?: string[];
  linkedStudentIds?: string[];
  status: 'active' | 'archived';
  schoolExtension?: string;
  /** Private phone is never exposed to unauthorized roles */
  privatePhone?: string;
}

export interface ClassGroup {
  id: string;
  schoolId: string;
  gradeLabel: string;
  section: string;
  displayName: string;
  room: string;
  inChargeTeacherId?: string;
  totalStrength: number;
}

export interface Subject {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  shortName: string;
  color: string;
}

export interface TransportDetails {
  required: boolean;
  type: 'School Bus' | 'School Van' | 'Parent Pickup' | 'Self';
  vehicleNo?: string;
  routeName?: string;
  pickupStop?: string;
  pickupTime?: string;
  dropoffStop?: string;
  dropoffTime?: string;
}

export interface SubjectTierState {
  tier: CategoryTier;
  consecutiveBelowCount: number;
  lastUpdatedAt: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  badgeType: 'gold' | 'silver' | 'bronze' | 'star' | 'trophy';
}

export interface Student {
  id: string;
  schoolId: string;
  admissionNo: string;
  name: string;
  dob: string;
  address: string;
  classId: string;
  rollNumber: number;
  gender: 'Boy' | 'Girl';
  categoryTier: CategoryTier;
  parentId: string;
  parentName: string;
  /** Masked/private unless Principal or In-Charge authorized */
  parentPhonePrivate: string;
  transport: TransportDetails;
  status: 'active' | 'archived';
  subjectTiers: Record<string, SubjectTierState>;
  achievements: AchievementItem[];
  streak: {
    current: number;
    best: number;
    goldStreak: number;
    totalTop3: number;
    goldCount: number;
    silverCount: number;
    bronzeCount: number;
  };
}

export type AttendanceStatusCode = 'P' | 'A' | 'L' | 'H';

export interface AttendanceSessionRecord {
  id: string;
  schoolId: string;
  classId: string;
  date: string; // YYYY-MM-DD
  session: 'morning' | 'afternoon';
  submittedBy: string;
  submittedByName: string;
  submittedAt: string;
  approvalStatus: 'pending' | 'approved' | 'declined' | 'auto_approved';
  autoApproveAt: string;
  isLocked: boolean;
  entries: Record<string, AttendanceStatusCode>;
  decidedBy?: string;
  decidedAt?: string;
}

export interface StaffAttendanceRecord {
  id: string;
  schoolId: string;
  staffId: string;
  date: string;
  status: 'present' | 'absent' | 'on_leave';
  leaveReason?: string;
}

export interface PeriodSlot {
  id: string;
  schoolId: string;
  classId: string;
  dayOfWeek: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectId: string;
  teacherId: string;
  room: string;
  session: 'morning' | 'afternoon';
}

export interface SubstituteAssignment {
  id: string;
  schoolId: string;
  date: string;
  periodNumber: number;
  classId: string;
  subjectId: string;
  originalTeacherId: string;
  substituteTeacherId: string;
  assignedBy: string;
  assignedAt: string;
  status: 'active' | 'pending_approval';
  reason?: string;
}

export interface LessonPlanItem {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  lessonNumber: number;
  title: string;
  topic: string;
  objectives: string;
  plannedPeriods: number;
  status: 'draft' | 'approved' | 'in_progress' | 'completed';
  unlockedForParents: boolean;
  notesPublished: boolean;
  notesContent: string;
  attachments: string[];
  completedDate?: string;
}

export interface DailyClassTopic {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  teacherName: string;
  date: string;
  periodNumber: number;
  topicTaught: string;
  summary: string;
  attachments: string[];
  linkedHomeworkId?: string;
  createdAt: string;
}

export interface HomeworkSubmission {
  studentId: string;
  status: 'pending' | 'done' | 'submitted';
  submittedAt?: string;
  fileName?: string;
  note?: string;
}

export interface HomeworkItem {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  lessonId?: string;
  title: string;
  description: string;
  assignedDate: string;
  dueDate: string;
  status: 'draft' | 'published' | 'active' | 'completed' | 'overdue';
  allowAppSubmission: boolean;
  submissionMode: 'done_only' | 'file_and_done' | 'disabled';
  attachmentName?: string;
  submissions: Record<string, HomeworkSubmission>;
}

export interface AssessmentQuestion {
  id: string;
  type: 'mcq' | 'fill_blank' | 'qa';
  prompt: string;
  options?: string[];
  correctAnswer?: string;
  acceptedAlternatives?: string[];
  modelAnswer?: string;
  marks: number;
}

export interface StudentTestAttempt {
  studentId: string;
  submittedAt: string;
  isLate: boolean;
  answers: Record<string, string>;
  autoScore: number;
  manualScore: number;
  totalObtained: number;
  maxMarks: number;
  gradingStatus: 'auto_graded' | 'awaiting_grading' | 'graded';
}

export interface AssessmentTest {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  lessonId?: string;
  kind: 'weekly_test' | 'lesson_exam';
  deliveryMode: 'online' | 'printed';
  title: string;
  instructions: string;
  basedOnNoteTitle: string;
  targetTier: 'all' | CategoryTier;
  startDateTime: string;
  deadline: string;
  durationMinutes: number;
  maxAttempts: number;
  allowLateSubmission: boolean;
  inAppEnabled: boolean;
  allowAnswerReview: boolean;
  status: 'draft' | 'published' | 'active' | 'closed' | 'graded';
  totalMarks: number;
  questions: AssessmentQuestion[];
  tierQuestions?: Partial<Record<CategoryTier, AssessmentQuestion[]>>;
  attempts: Record<string, StudentTestAttempt>;
  printedMarks?: Record<string, number>;
}

export type ExamType = 'Unit Test' | 'Quarterly' | 'Half-Yearly' | 'Annual';

export interface ExamMarkRecord {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  examType: ExamType;
  term: string;
  academicYear: string;
  obtainedMarks: number;
  maxMarks: number;
  status: 'draft' | 'pending' | 'approved' | 'declined';
  enteredBy: string;
  updatedAt: string;
}

export interface ActivityScoreEntry {
  id: string;
  schoolId: string;
  classId: string;
  studentId: string;
  date: string;
  neatness: number;
  punctuality: number;
  healthySnacks: number;
  lunchDiscipline: number;
  goodBehaviour: number;
  remark?: string;
  enteredBy: string;
  status: 'draft' | 'submitted';
  updatedAt: string;
}

export interface StudentRemark {
  id: string;
  schoolId: string;
  classId: string;
  studentId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  text: string;
  createdAt: string;
}

export interface CommunityMessage {
  id: string;
  schoolId: string;
  classId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  category: 'chat' | 'homework' | 'exam' | 'lesson' | 'event' | 'medal';
  text: string;
  linkedEntityId?: string;
  pinned: boolean;
  visibleToParents: boolean;
  reactions: Record<string, string[]>;
  reportedBy: string[];
  removed?: boolean;
  createdAt: string;
}

export interface CommunitySettings {
  classId: string;
  allowStudentMessages: boolean;
  allowSubjectTeacherMessages: boolean;
  allowParentReactions: boolean;
  allowParentComments: boolean;
  onlyAdminCanPost: boolean;
  muted: boolean;
}

export interface WeeklyMedalRecord {
  id: string;
  schoolId: string;
  classId: string;
  weekLabel: string;
  status: 'draft' | 'released';
  winners: {
    rank: 1 | 2 | 3;
    medal: 'gold' | 'silver' | 'bronze';
    studentId: string;
    score: number;
  }[];
  releasedBy?: string;
  releasedAt?: string;
}

export interface ApprovalRequest {
  id: string;
  schoolId: string;
  category:
    | 'attendance'
    | 'marks'
    | 'behaviour'
    | 'subject_assignment'
    | 'timetable'
    | 'exam_timetable'
    | 'event'
    | 'circular';
  title: string;
  subtitle: string;
  submittedById: string;
  submittedByName: string;
  classId?: string;
  subjectId?: string;
  studentId?: string;
  originalValue: string;
  proposedValue: string;
  proposedPayload?: Record<string, unknown>;
  status: 'pending' | 'approved' | 'declined' | 'auto_approved' | 'revision_requested';
  submittedAt: string;
  autoApproveAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  targetEntityId?: string;
}

export interface EventOrCircular {
  id: string;
  schoolId: string;
  kind: 'event' | 'exam' | 'sports' | 'holiday' | 'circular' | 'announcement';
  title: string;
  description: string;
  date: string;
  time?: string;
  audience: 'all' | 'teachers' | 'students' | 'class';
  classId?: string;
  attachmentName?: string;
  status: 'draft' | 'pending' | 'published' | 'declined';
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface ExamScheduleItem {
  id: string;
  schoolId: string;
  examName: string;
  classId: string;
  subjectId: string;
  date: string;
  startTime: string;
  endTime: string;
  invigilatorId: string;
  instructions: string;
  status: 'draft' | 'pending' | 'published';
}

export interface DirectMessage {
  id: string;
  schoolId: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  recipientId: string;
  recipientName: string;
  studentId?: string;
  text: string;
  createdAt: string;
  read: boolean;
}

export interface NotificationItem {
  id: string;
  schoolId: string;
  userId: string;
  title: string;
  body: string;
  category: 'attendance' | 'marks' | 'homework' | 'test' | 'substitute' | 'approval' | 'permission' | 'medal' | 'reminder' | 'remark';
  createdAt: string;
  read: boolean;
  targetTab?: string;
}

export interface AuditLogEntry {
  id: string;
  schoolId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  createdAt: string;
}

export interface SchoolDatabase {
  config: SchoolConfig;
  users: UserAccount[];
  classes: ClassGroup[];
  subjects: Subject[];
  students: Student[];
  permissionGrants: PermissionGrant[];
  attendanceSessions: AttendanceSessionRecord[];
  staffAttendance: StaffAttendanceRecord[];
  timetableSlots: PeriodSlot[];
  substitutes: SubstituteAssignment[];
  lessonPlans: LessonPlanItem[];
  dailyTopics: DailyClassTopic[];
  homework: HomeworkItem[];
  assessments: AssessmentTest[];
  examMarks: ExamMarkRecord[];
  activityScores: ActivityScoreEntry[];
  remarks: StudentRemark[];
  communityMessages: CommunityMessage[];
  communitySettings: Record<string, CommunitySettings>;
  weeklyMedals: WeeklyMedalRecord[];
  approvals: ApprovalRequest[];
  eventsAndCirculars: EventOrCircular[];
  examSchedules: ExamScheduleItem[];
  directMessages: DirectMessage[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
}
