-- AL Matriculation — Production PostgreSQL / Supabase Schema & RLS Policies
-- Matches normalized architecture from prompt Section 10 & Master Blueprint Sections 1-28

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Identity & Multi-Tenant Foundations
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'AL Matriculation',
  syllabus TEXT NOT NULL DEFAULT 'Tamil Nadu State Board',
  start_time TIME NOT NULL DEFAULT '09:00',
  end_time TIME NOT NULL DEFAULT '16:00',
  morning_periods INT NOT NULL DEFAULT 5,
  afternoon_periods INT NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  avatar_url TEXT,
  is_super_admin BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE school_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  school_id UUID NOT NULL REFERENCES schools(id),
  user_id UUID NOT NULL REFERENCES users(id),
  primary_role TEXT NOT NULL CHECK (primary_role IN ('parent', 'teacher', 'class_in_charge', 'coordinator', 'principal')),
  roles TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'suspended')),
  employee_id TEXT,
  designation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, user_id)
);

-- 2. Principal-Controlled Individual Permission Delegation
CREATE TABLE permission_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  granted_by_principal_id UUID NOT NULL REFERENCES users(id),
  permission_key TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('assigned_class', 'selected_classes', 'department', 'selected_staff', 'entire_school')),
  scope_ids TEXT[] NOT NULL DEFAULT '{}',
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES users(id)
);

-- 3. Academics & People
CREATE TABLE academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  label TEXT NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  grade_label TEXT NOT NULL,
  section TEXT NOT NULL,
  display_name TEXT NOT NULL,
  in_charge_user_id UUID REFERENCES users(id),
  UNIQUE (school_id, grade_label, section)
);

CREATE TABLE subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  UNIQUE (school_id, code)
);

CREATE TABLE teacher_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  class_id UUID NOT NULL REFERENCES classes(id),
  subject_id UUID NOT NULL REFERENCES subjects(id),
  UNIQUE (school_id, class_id, subject_id)
);

CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  admission_no TEXT NOT NULL,
  full_name TEXT NOT NULL,
  class_id UUID NOT NULL REFERENCES classes(id),
  roll_number INT NOT NULL,
  dob DATE,
  address TEXT,
  category_tier TEXT NOT NULL DEFAULT 'middle' CHECK (category_tier IN ('top', 'middle', 'low')),
  transport_required BOOLEAN NOT NULL DEFAULT false,
  transport_type TEXT,
  vehicle_no TEXT,
  route_name TEXT,
  pickup_stop TEXT,
  dropoff_stop TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (school_id, admission_no)
);

CREATE TABLE parent_student_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  parent_user_id UUID NOT NULL REFERENCES users(id),
  student_id UUID NOT NULL REFERENCES students(id),
  relationship TEXT NOT NULL DEFAULT 'Parent',
  UNIQUE (parent_user_id, student_id)
);

-- 4. Attendance (Morning & Afternoon Sessions, Locked on Submit)
CREATE TABLE attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  class_id UUID NOT NULL REFERENCES classes(id),
  attendance_date DATE NOT NULL,
  session TEXT NOT NULL CHECK (session IN ('morning', 'afternoon')),
  submitted_by UUID NOT NULL REFERENCES users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'declined', 'auto_approved')),
  auto_approve_at TIMESTAMPTZ NOT NULL,
  is_locked BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (school_id, class_id, attendance_date, session)
);

CREATE TABLE student_attendance_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id),
  status TEXT NOT NULL CHECK (status IN ('P', 'A', 'L', 'H')),
  UNIQUE (session_id, student_id)
);

-- 5. Governance & Audit Trail
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id),
  actor_user_id UUID NOT NULL REFERENCES users(id),
  action_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Row-Level Security Policies
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- School isolation helper
CREATE OR REPLACE FUNCTION current_school_ids()
RETURNS SETOF UUID AS $$
  SELECT school_id FROM school_memberships
  WHERE user_id = auth.uid() AND status = 'active';
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Parents only read linked children; staff read only within school & assigned scope
CREATE POLICY student_isolation ON students FOR SELECT USING (
  school_id IN (SELECT current_school_ids())
  AND (
    EXISTS (
      SELECT 1 FROM school_memberships m
      WHERE m.user_id = auth.uid() AND m.school_id = students.school_id
        AND ('principal' = ANY(m.roles) OR 'coordinator' = ANY(m.roles))
    )
    OR EXISTS (
      SELECT 1 FROM parent_student_links p
      WHERE p.parent_user_id = auth.uid() AND p.student_id = students.id
    )
    OR EXISTS (
      SELECT 1 FROM teacher_assignments ta
      WHERE ta.teacher_user_id = auth.uid() AND ta.class_id = students.class_id
    )
    OR EXISTS (
      SELECT 1 FROM classes c
      WHERE c.in_charge_user_id = auth.uid() AND c.id = students.class_id
    )
  )
);
