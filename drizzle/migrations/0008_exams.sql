CREATE TABLE IF NOT EXISTS "exams" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "class_id" uuid NOT NULL REFERENCES "classes"("id") ON DELETE cascade,
  "created_by" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "title" text NOT NULL,
  "description" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "exam_grades" (
  "exam_id" uuid NOT NULL REFERENCES "exams"("id") ON DELETE cascade,
  "student_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "grade" numeric(5,2),
  "graded_by" uuid REFERENCES "profiles"("id") ON DELETE set null,
  "graded_at" timestamp with time zone,
  PRIMARY KEY ("exam_id", "student_id")
);

CREATE INDEX IF NOT EXISTS "exams_class_created_idx" ON "exams" ("class_id", "created_at");
CREATE INDEX IF NOT EXISTS "exam_grades_exam_idx" ON "exam_grades" ("exam_id");
CREATE INDEX IF NOT EXISTS "exam_grades_student_idx" ON "exam_grades" ("student_id");
