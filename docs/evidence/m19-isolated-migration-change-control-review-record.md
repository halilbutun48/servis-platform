# M19 Isolated Migration Change-Control Review

- Change-control / task-evidence ID: `M19_ISOLATED_BACKUP_RESTORE_01`
- State: `EXECUTED_ISOLATED_ACCEPTANCE`
- Approval: `APPROVED` — executed only for the isolated M19 target below
- Source HEAD: `079926bcdaaa97500eabee70aa048522d6d00d15`
- Target: `127.0.0.1:55463/m19_copilot`, schema `public`
- Intended roles: API `m19_app`, worker `m19_worker`, snapshot `m19_ro`, migration owner `m19_migrator`
- Scope: isolated M19 acceptance only; M18, canonical runtime and M19 merge are out of scope

## Backup evidence

- Backup ID: `bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0`
- Archive: `backend/artifacts/backups/m19-copilot-079926b/seferpakt-db_20261127181330_bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0.dump`
- Manifest: `backend/artifacts/backups/m19-copilot-079926b/seferpakt-db_20261127181330_bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0.dump.manifest.json`
- Inventory: `backend/artifacts/backups/m19-copilot-079926b/backup-inventory.json`
- SHA-256: `588b11e70488b273dc2adff2344493bde130efa23866a926212a6b7bfeefd58f`
- Manifest status: `VERIFIED`
- Restore status: `RESTORE_TESTED`
- Source DB identity: `127.0.0.1:55463/m19_copilot/public`, role `m19_app`
- PostgreSQL: `16.13`

## Restore proof

- Temporary target: `127.0.0.1:52038/m19_restore/public`, role `backup_restore`, ephemeral tmpfs container `seferpakt-m19-restore-079926bc`
- Restore result: `PASS` — canonical `restoreCanonicalBackup` returned `RESTORE_TESTED`
- Target identity check: `m19_restore|public|backup_restore`
- Migration metadata check: `migrations=ABSENT` (source was intentionally empty/unmigrated)
- Restored relation count: `0`
- Temporary container cleanup: `PASS` (container removed in the same bounded restore command)
- Prior restore lifecycle evidence remains retained at `backend/artifacts/data-integrity/M19_ISOLATED_BACKUP_RESTORE_01/lifecycle/m19-restore-28608-8b6c44d0.json` for the previous checkpoint backup.

## Role provisioning and target check

- Target identity: `m19_copilot|public|m19_app`
- Migration metadata: `_prisma_migrations=ABSENT`; public relation count `0`
- Role result: `m19_app`, `m19_worker` and `m19_ro` are distinct login roles with `superuser=false`, `createdb=false`, `createrole=false`, `bypassrls=false`; each has schema `USAGE` and no `public CREATE`
- Migration owner result: `m19_migrator` is a separate non-runtime login role, owns `m19_copilot` and `public`, and is the only role with schema `CREATE`
- Bootstrap exception: PostgreSQL would not demote its bootstrap role in-session, so the original bootstrap superuser was renamed to `m19_bootstrap_admin`; it is excluded from API/worker/snapshot/migration runtime URLs and is retained only for container maintenance
- Positive probes: all four intended connection identities resolve to their own role; `m19_migrator` can create a transactional DDL probe; runtime-role DDL and `m19_app` role creation are rejected
- Role-plan state: `PASS` for the exercised isolated acceptance scope — role separation, negative controls and post-migration worker financial-table write rejection passed
- Migration/seed state: `PASS` — canonical deploy was run with the approved change-control and backup IDs; 74 migrations found and no pending migrations; isolated canonical seed completed successfully

## Isolated execution and acceptance

- Approval tuple: `MIGRATION_APPROVAL=APPROVED`, change-control `M19_ISOLATED_BACKUP_RESTORE_01`, backup `bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0`
- Migration command result: `PASS` — `npm --prefix backend run prisma:migrate:deploy`; `74 migrations found`, `No pending migrations to apply`
- Seed result: `PASS` — canonical isolated seed path, idempotent run; no M18 target or merge touched
- Runtime: API `5601`, web `5602`, health `ok=true`, `dbOk=true`, version `079926bcdaaa97500eabee70aa048522d6d00d15`
- Runtime target: `127.0.0.1:55463/m19_copilot/public`; API `m19_app`, worker `m19_worker`, snapshot `m19_ro`
- Browser result: `PASS` — 8/8 ROOM and COMPANY cases at 1440/1024/390/320; form transfer values, network no-business-write and DB before/after evidence are recorded at `output/m19-isolated-runtime-5601-5602/post-seed-browser/m19-form-transfer.json`
- Runtime local-diff identity: `878f58de05b7e8926b499411fffa32fc8c79a31d4c782a8e760e44141c85a932`

The previous checkpoint backup `bkp_6db1e029-8288-434c-be5e-1033a3e45264` remains retained as historical rollback evidence; it is not the source-of-truth backup for this HEAD.

## Approval boundary

When the operator supplies the explicit approval, the canonical environment must contain:

```text
MIGRATION_APPROVAL=APPROVED
MIGRATION_BACKUP_ID=bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0
MIGRATION_CHANGE_CONTROL_ID=M19_ISOLATED_BACKUP_RESTORE_01
MIGRATION_DATABASE_URL=postgresql://m19_migrator@127.0.0.1:55463/m19_copilot?schema=public
MIGRATION_BACKUP_MANIFEST=backend/artifacts/backups/m19-copilot-079926b/seferpakt-db_20261127181330_bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0.dump.manifest.json
MIGRATION_BACKUP_ARCHIVE=backend/artifacts/backups/m19-copilot-079926b/seferpakt-db_20261127181330_bkp_6375824e-4b5c-4a9e-a187-70ad69de64e0.dump
```

This record remains scoped to the isolated M19 target. It does not authorize M18 changes, canonical/public cutover or merge.
