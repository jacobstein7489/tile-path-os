-- Tile OS: phone videos go up (Dec 13). The files bucket took 50 MB a file; a minute of phone video is more.
-- No limit of its own now: the app's storage limit is the one (Lovable Cloud: More → Storage → Upload size limit).
-- The app does the same from the server the first time a file is too big, so this changes nothing where that ran.

UPDATE storage.buckets SET file_size_limit = NULL WHERE id = 'tileos-files';
