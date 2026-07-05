-- Add attachment support to tasks (teacher can attach a file)
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS attachment_blob_path text,
  ADD COLUMN IF NOT EXISTS attachment_file_name text;

-- Add original filename to task submissions (student file uploads)
ALTER TABLE task_submissions
  ADD COLUMN IF NOT EXISTS blob_file_name text;
