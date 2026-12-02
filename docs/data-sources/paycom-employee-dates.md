# Paycom "Employee Dates" report — birthdays

**Last run:** 2026-12-01 by Claude (on his ask), from the report Aimee ran on 2026-10-29
**Feeds:** each employee's birthday (`NewHire.birthday`) → the Celebrations tab and the
monthly birthdays email (Compliments → Celebrations → Monthly email)
**How often:** whenever new people have started. A good habit: the last day of each
month, before the next month's birthday email is reviewed.

## 1. Get the data

- [ ] Open Paycom and sign in with your own HR account (never write a password here).
- [ ] Run the **Employee Dates** report for **active employees**. It is the report whose
      download is named like `20261029162345_Employee_Dates_<code>.xlsx` (the first part is
      the date and time it ran).
      *The exact Paycom menu path was not recorded on the first run — whoever runs it next,
      add the clicks here.*
- [ ] Make sure the report includes at least these columns: **EE Name**, **Birth Date**.
      (It also carries EE Code, Hire Date, Re-hire Date and Termination Date — keep them,
      they are useful for checking start dates.)
- [ ] Download it as **Excel (.xlsx)**. Leave the file name as Paycom gives it.
- [ ] Save it in your **Downloads** folder.
- [ ] Optional: upload it to Google Drive if others need to look at it. If you trim columns
      there, that is fine — the import finds columns by their header names.

## 2. Check it before importing

- [ ] Open it once. **Birth Date** shows dates like `1978-12-26`; empty ones show `0000-00-00`.
- [ ] Row count looks right — last time **171 rows** (all active employees, including two
      Paycom test accounts, "TEST, JOHNNY" and "TEST, MANAGER", which the import skips).
- [ ] Names are written `LAST, FIRST MIDDLE` (e.g. `ADAMS, ANGIE`). That is expected.

## 3. Run the import

Run these from the project folder. The first is a dry run: it changes nothing and writes a
review file you can read.

- [ ] Dry run:
      `node --env-file=.env ./node_modules/tsx/dist/cli.mjs scripts/paycom-birthdays.ts "<path to the .xlsx>"`
      → read the review file it names (in `scripts/_paycom-birthdays/`). Check the
      **Corrections** list, and the list of people **matched under a different first name**
      (nicknames and legal names — "JD Bumgarner" is "BUMGARNER, JONATHAN").
- [ ] Small batch: the same command plus `--apply --limit 5`, then open one of those people
      in the app and check the birthday.
- [ ] The rest: the same command plus `--apply`.
- [ ] Undo, if needed:
      `node --env-file=.env ./node_modules/tsx/dist/cli.mjs scripts/paycom-birthdays.ts --undo "<undo file>"`
      (each `--apply` run prints its undo file, in `scripts/_paycom-birthdays/`).

## 4. Confirm it landed

- [ ] Compliments → Celebrations → **Monthly email**: the "Data check" box shows how many
      current employees still have no birthday. After the first run it went from 117 to 9,
      and the 9 were all people who started after the report was run.
- [ ] The month's birthday list matches what HR expects (December 2026: 20 in the app vs
      Hannah's 21; the difference was explained by start dates, not missing data).

## Gotchas (things that went wrong before)

- **Paycom wins.** Where the app had a different birthday, the import replaces it. On the
  first run that fixed three: two wrong years and one wrong month (Jessica Storey, Mar 4 → Jun 4).
- **Names don't always match.** Paycom uses legal names; the app often uses the name people
  go by. The import handles nicknames (Robert/Robbie, Benjamin/Ben…) and legal names saved on
  the profile, and two hand-confirmed pairs (MARTINEZ-PAGAN, ANGEL = Angel Martinez;
  RACKHAM, NATE = Nathan Rackham). Anyone it can't match is listed under **Skipped** — fix
  those by hand.
- **New hires are not in an old report.** A report run on Oct 29 has nobody who started
  after Oct 29. Run a fresh one rather than reusing an old file.
- **Never open a CSV in a spreadsheet library.** If you download the Google Sheet copy as
  CSV instead, the import reads it by hand (that path was tested on 2026-12-01 and gives the
  same result as the .xlsx). Dates turned into "year 45754" once when a CSV went through a
  spreadsheet library.
- **The report is people data.** Keep the file in Downloads or a restricted Drive folder;
  don't post it in a channel.

## History

| Date | Rows | Notes |
|---|---|---|
| 2026-12-01 | 171 | First import, from the 2026-10-29 report: 108 birthdays filled, 3 corrected, 2 test accounts skipped, 0 read-back mismatches. A same-day re-run found 0 changes. |
