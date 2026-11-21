GyManager LIVE DATA EXPORT

This is a one-time production data export, not a PostgreSQL restore dump.
CSV files: open in Excel using UTF-8 encoding; one file per table.
JSON files: structured records for software import, with database field names.
Members link to clubs by club_id. Payments and subscriptions link to
members by member_id. Join the IDs across files to relate the records.
Photos: photos/database contains extracted database images.
photos/uploads contains any uploaded files successfully retrieved.
photo-manifest.csv matches each member to their photo and its status.
Unretrievable upload URLs are preserved, not replaced with HTML files.
Database-embedded images have been replaced by relative photo paths
in the exported member records; the originals in production are unchanged.
Passwords, password hashes, and device passwords are NOT included.
JSON preserves original values (except photo path conversion). CSV cells
that could be interpreted as formulas are prefixed with an apostrophe.
This export was read in pages while the app remained online. It is not
an atomic snapshot. No schema, indexes, sequences or credentials included.
The files contain personal and financial data. Store them privately.
See summary.json for exact exported record and photo counts.
