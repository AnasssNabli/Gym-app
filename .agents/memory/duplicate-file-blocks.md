---
name: Duplicate file blocks
description: Startup failures may come from repeated contents appended to generated configuration or schema files.
---

When a previously working app suddenly reports duplicate exports, duplicate object keys, or invalid JSON/config syntax across unrelated files, inspect for an entire file block appended more than once before changing application logic.

**Why:** This project encountered repeated copies of the schema and several config files, which caused the server and Vite client to fail before normal application errors could be diagnosed.

**How to apply:** Check duplicate top-level imports/exports and parse configuration files after restoring a workflow or seeing broad startup failures.