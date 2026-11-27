# M19 Isolated Migration Change-Control Review

- Change-control / task-evidence ID: `M19_ISOLATED_BACKUP_RESTORE_01`
- State: `READY_FOR_OPERATOR_REVIEW`
- Approval: `PENDING` — no migration or seed has been authorized or run
- Source HEAD: `0037349a025772d403ca79f3838167dfa324eef9`
- Target: `127.0.0.1:55463/m19_copilot`, schema `public`
- Intended roles: API `m19_app`, worker `m19_worker`, snapshot `m19_ro`, migration owner `m19_migrator`
- Scope: isolated M19 acceptance only; M18, canonical runtime and M19 merge are out of scope

## Backup evidence

- Backup ID: `bkp_6db1e029-8288-434c-be5e-1033a3e45264`
- Archive: `backend/artifacts/backups/m19-copilot-0037349/seferpakt-db_20261127173220_bkp_6db1e029-8288-434c-be5e-1033a3e45264.dump`
- Manifest: `backend/artifacts/backups/m19-copilot-0037349/seferpakt-db_20261127173220_bkp_6db1e029-8288-434c-be5e-1033a3e45264.dump.manifest.json`
- Inventory: `backend/artifacts/backups/m19-copilot-0037349/backup-inventory.json`
- SHA-256: `7549c534aa8ac85a9890448cbd804e17d36768b9a6edf3784f857e43b03a3762`
- Manifest status: `VERIFIED`
- Restore status: `RESTORE_TESTED`
- Source DB identity: `127.0.0.1:55463/m19_copilot/public`, role `m19_app`
- PostgreSQL: `16.13`

## Restore proof

- Temporary target: `127.0.0.1:49186/m19_restore/public`, role `backup_restore`
- Lifecycle evidence: `backend/artifacts/data-integrity/M19_ISOLATED_BACKUP_RESTORE_01/lifecycle/m19-restore-28608-8b6c44d0.json`
- Target identity check: `m19_restore|public|backup_restore`
- Migration metadata check: `migrations=ABSENT` (source was intentionally empty/unmigrated)
- Restored relation count: `0`
- Temporary container cleanup: `PASS`

## Role provisioning and target check

- Target identity: `m19_copilot|public|m19_app`
- Migration metadata: `_prisma_migrations=ABSENT`; public relation count `0`
- Role result: `m19_app`, `m19_worker` and `m19_ro` are distinct login roles with `superuser=false`, `createdb=false`, `createrole=false`, `bypassrls=false`; each has schema `USAGE` and no `public CREATE`
- Migration owner result: `m19_migrator` is a separate non-runtime login role, owns `m19_copilot` and `public`, and is the only role with schema `CREATE`
- Bootstrap exception: PostgreSQL would not demote its bootstrap role in-session, so the original bootstrap superuser was renamed to `m19_bootstrap_admin`; it is excluded from API/worker/snapshot/migration runtime URLs and is retained only for container maintenance
- Positive probes: all four intended connection identities resolve to their own role; `m19_migrator` can create a transactional DDL probe; runtime-role DDL and `m19_app` role creation are rejected
- Role-plan state: `PASS_WITH_SCOPE` — role separation and negative controls pass; post-migration worker financial-table revocation remains a required pre-runtime-acceptance check
- Migration/seed state: `NOT_RUN`

## Approval boundary

When the operator supplies the explicit approval, the canonical environment must contain:

```text
MIGRATION_APPROVAL=APPROVED
MIGRATION_BACKUP_ID=bkp_6db1e029-8288-434c-be5e-1033a3e45264
MIGRATION_CHANGE_CONTROL_ID=M19_ISOLATED_BACKUP_RESTORE_01
MIGRATION_DATABASE_URL=postgresql://m19_migrator@127.0.0.1:55463/m19_copilot?schema=public
MIGRATION_BACKUP_MANIFEST=<the manifest path above>
MIGRATION_BACKUP_ARCHIVE=<the archive path above>
```

Only then may the canonical M19 launcher perform the named isolated migration and subsequent API/Chromium acceptance. This record does not authorize that execution.
