# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AIMS Plus Lab is a React application for AIMS Plus: marks and scorecards, attendance, rank lists, online exams, study progress, timetables, fees and posters.

## No GenAI and no OMR valuation (user's rule, 27 December 2026)

The app does not use generative AI (Gemini or any other), and it does not value OMR sheets. Both were removed on 27 December 2026 and must not come back: no AI library, no call to a model, no AI key in the code, in the build or in the browser. Removed pages: OMR grading, Auto crop, Descriptive evaluation, Question paper maker. The other pages lost only their AI parts; the timetable image scan went too, because without AI it could not read a table (paste the cells instead). The repo is public: never commit a secret key (the Firebase web `apiKey` in `firebaseService.ts` is public by design).

## Git

There is only one branch: `main`. Never create branches (no feature branches, no worktree branches); commit and push directly to `main`.

## Commands

```bash
npm install        # Install dependencies
npm run dev        # Start dev server on port 3000
npm run build      # Build for production
npm run preview    # Preview production build
npm run lint       # TypeScript type checking
```

Install the versions of `package-lock.json` (`npx npm@11 ci`; npm 10 refuses this lock file).

## Architecture

### State Management
`App.tsx` holds the current view and the routes. Each page keeps its own state; settings are persisted to localStorage.

### View Routing
The app uses a `ViewState` type to manage navigation between different views (lab, ranklist, lab-course-progress, lab-timetable, lab-atr-list, exam-*, study-progress-*, improvement-*, aims-present-*, etc.). URL paths are synced via `window.history.pushState`.

Each view is loaded with `lazy()` in `App.tsx` so the home page stays small. Add every new page to `GROUPS` in `src/components/Lab.tsx`, or nobody can find it from the home page.

### Services Layer
- `src/services/db.ts` - IndexedDB wrapper for the student photos of the rank list (`student-images`; the store `images` holds old OMR sheets)
- `src/services/firebaseService.ts` - Firebase integration for exams, study progress, and cloud sessions
- `src/services/studyProgressService.ts` - Service managing study progress tracking, box checkpoints, and statistics calculation

### Utils
- `src/utils/topicParser.ts` - Parses markdown-formatted topic mapping into `Chapter[]`/`Topic[]` structures
- `src/utils/imageProcessing.ts` - Image manipulation: base64 encoding, cropping, rotation

### Components
Key components include `Lab`, `RankListPage`, and feature-specific components under `src/components/lab/` (course-progress, timetable, atr-list, online-exams, study-progress, fee-logger, cloud-sessions, aims-present, score-analysis, improvement).

### Rank list (`src/components/RankListPage.tsx`, `/ranklist`)
Import an Excel or CSV file (name, right, wrong, then one column per question with 1, -1 or 0), then ranks, topic analysis (`RankList`), one student (`StudentDetail`) and the printed list (`PrintableRankList`). The type is `StudentResult` (`src/utils/studentResult.ts`). Everything stays in localStorage; the keys still start with `omr_` so that older saved results keep working.

## Study Day Posters (`src/components/lab/study-day-poster/`)

Canvas posters (800×1160 logical at 2×, Montserrat) with a page per cohort, routed via `ViewState` in `App.tsx`. Shared helpers live in `posterRenderer.ts` (`drawBackgroundAndCorners`, `layoutRichTextLines`/`drawRichTextLine` for `_`/`^` sub/superscripts) and `biology/biologyPosterRenderer.ts` (`rasteriseIcon`, `drawIconContain`, `setLetterSpacing`). Do not change the shared CS/Biology card code when restyling one poster; give it its own renderer. Deploy with `~/.claude/skills/study-day/scripts/deploy_all.sh [/route]` (three hosting sites); no Firestore writes.

- **FYUG** (`fyug/`, `/fyug-timetable`, `/fyug-timetable/topics`): timetable poster with future-events footer and a syllabus progress bar. Topics tab (`FyugTopics.tsx`, syllabus from STUDY-PLAN-V6 in `syllabus.ts`) has a per-unit percentage slider (step 5); total progress is computed from the sliders (`progress.ts`; shared across all devices with no login via Realtime Database `fyug_syllabus_progress/{subject}/{unit}`, per-unit updates, localStorage is the cache; old array format migrated). Special timetable editor (`FyugDayEditor.tsx`, `specialDays.ts`, localStorage `fyug-special-days-v1`, "Practicals only" preset, "Orderless day" option for known subjects with no fixed order or times: cards have no hour badge or times, header says "n SUBJECTS"; max 8 hours) overrides a day's slots. The renderer shrinks titles/teacher lines and keeps minimum padding; the page is optimised for mobile.
- **Plus Two** (`plus-two-phy/`, `/study-day-posters/plus-two-phy3`): one subject per week. Data is in `phyData.ts` (Physics 09–15 Nov 2026) and `mathData.ts` (Mathematics 16–22 Nov 2026, from the PDF), unified in `plusTwoData.ts` (`PLUS_TWO_CYCLES`, `getPlusTwoDay`). Own renderer `plusTwoPosterRenderer.ts`: logo + subject, navy date panel (Physics has a lightning badge, Mathematics none), Mon–Sun week strip, chapter cards (Monday has two), exam day card. No "tomorrow" footer. Single-chapter days get a shorter canvas (the renderer sets the canvas size and returns the height). Topic names carry no bracketed terms. Chemistry (23–29 Nov 2026, `chemData.ts`, `chemIcons.ts`, purple accent, no date badge) is the third cycle; also served at `/study-day-posters/plus2-chem`. Icons: `phyIcons.ts`, `mathIcons.ts`, `chemIcons.ts`. Use `<sub>` tags (not `_`) for chemical formulas.

## Inspire Timetable (`src/components/lab/timetable/inspire/`, `/inspire-timetable`)

Class and night camp cards for Inspire Academy (Cheekode), a separate brand: no AIMS logo, colours or phone numbers on them. One card per class and subject, 1080×1350 at 2×, drawn on a canvas (`inspireRenderer.ts`, Lexend). The theme comes from the logo (`inspire-logo.png`, white on transparent): its blue `#263e7e`, white and one tint; the raised arms are the shape of the sheet and the date disc is the head.

- `sessions.ts` holds the built-in cards (`DEFAULT_SESSIONS`, what every visitor sees), and `parseSessions`, which turns the WhatsApp messages into cards (a message without a date takes the date of the one sent with it). Added or edited cards stay in localStorage (`inspire-timetables-v1`); no database.
- For new cards that everybody must see, change `DEFAULT_SESSIONS`, then publish. A device with saved cards keeps its own list: raise the `v1` in the key.

## Plus One progress: Rise Up (`src/components/lab/plusone/riseup/`, `/form/progress/plusone`, `/admin/progress/plusone`)

The booklet "Rise Up, Final Touch Up" (4 January to 30 March 2027, Biology and Computer Science) as a page for the students of A1, A2 and A3. The plan of October 2026 (`PlusOneStudyProgress*`, `plusone_study_progress`) stays at `/form/progress/plusone/october` and `/admin/progress/plusone/october`.

- **Plan:** `src/data/riseUpPlan.ts`, made from the two PDFs, one day per line; types and all sums are in `src/data/riseUp.ts`. A chapter in two parts is done when both are (`PHY_3_1`, `PHY_3_2`). The recall boxes of the plan and the boxes 1, 2, 3 of a chapter are the same ticks (`recallSlot`).
- **Data:** Realtime Database `plusone_riseup/students/{admission number}`. Sign in with batch and name, without a phone number or password (the user decided this on 2 January 2027): a tap on the name in the class list (`attendance/users`, `findNames` also finds other spellings) opens the record at once, and only the first time it asks for Biology or Computer Science. A student who is not in the list gets the id `n_{batch}_{NAME}`. Place, goal and passion are in the profile. Every tick is a small change of one path (`change` in `riseUpService.ts`), kept in localStorage until it is sent, so two devices do not overwrite each other. Never write a whole record.
- **Weekly practice (OMR):** 30 questions for each week and subject, three of every chapter or part of that week (`riseUpQuestions.ts`, English has none). They open on the Saturday of the week. The admin changes questions, key, pictures, opening day and marks in the Practice tab, or pastes new ones (`parseQuestions`); a changed set is saved in `plusone_riseup/sets` with its version in `plusone_riseup/meta`, and then replaces the built-in one. Students are marked again when the key changes. The score is the first attempt; the latest one is kept beside it (`last`). An attempt belongs to a set by the ids of its questions: new questions need new ids.
- The admin page has the password of Note Checking. No help texts on these pages. The headers are white, like the background of the logo.
- **Look (the user asked for a strong design on 2 January 2027, not plain white cards):** navy `#0b4a72` and the green of the logo, with bars that rise as the sign (sign-in, week strip, study time). Every subject has one strong colour (`SUBJECT[..].hex`) for its tile, recall, chapter table and heading. Tables have a navy head (`THEAD`) and results are coloured by `heat` (75 %, 50 %). Figtree for text and Bricolage Grotesque for titles and figures (`.ru`, `.ru-fig` in `index.css`); questions keep the font of the phone (`.ru-text`). Use these parts for new screens.
- **Sign-in:** one small card, batch and name on one line; without a batch all names are searched. It moves up while typing so that five names fit above the keyboard. `morph` (View Transitions) lets the letter of the student glide into the header. All motion stops with `prefers-reduced-motion`.
- **Formulas:** MathJax (loaded in `index.html`) draws them, and the normal text stays until MathJax and its letters have arrived (`MathText` in `parts.tsx`), so a slow network never shows an empty space. The questions in `riseUpQuestions.ts` keep their normal text; the formulas are in `riseUpMath.ts`, found by the exact text of the question, so a changed question shows its own text. In the admin page a formula is typed between two `$`; `plainOf` makes its normal text.
- **Made for the phone first:** bar with five tabs below, the week as seven bars on Today (`WeekStrip`), tasks that open their time, note and questions on a tap, sheets from below (`Sheet`), one practice question per screen under 1024 px. Touch targets are 44 px or more and fields have 16 px text (an iPhone zooms in otherwise). The back button closes the newest sheet or page: `useBack` in `parts.tsx` is the only place that touches the browser history.

## Note Checking (`src/components/lab/note-checking/`, `/note-checking`, password gate)

Data in Realtime Database `note_checking/{enrollNumber}` = `{name, batch, updatedAt, chapters/{chapterId}: {done, at, partial?}}`; students come from `attendance/by_student` (primary), `attendance/users`, then `note_checking` itself (`noteCheckingService.ts`). The page does one read of all ticks and derives everything client-side.

- **Screens:** class picker (A1, A2, B1, B2, B3, All; remembered in `aims_notes_batch`), list, student. `NoteChecking.tsx` holds the data and the screens, `NotePrintSheet.tsx` the paper and PDF, `noteUtils.ts` the helpers. "All" (`ALL`, `batchesOf`) works in every list, filter, print and PDF. The look (`se-*` styles) and the name search, with the letter keys, come from the phone score entry (`window.AimsNameSearch` in the shared `ScoreEntryCore.jsx`), so a change there also changes this page. No help texts on the page (the user asked to remove them).
- **Double tap on a name** in the list ticks the leave of the open day, all teachers at once (`note_leave_verified`) or removes it, with Undo; one tap opens the student after 280 ms. A double tap on a chapter is still ½.
- **Subject-wise classification:** a chapter is "expected" when more than half of the batch's checked students (those with at least one tick) completed it. A student's missing chapters = expected and not done. Subject status: green none missing, yellow up to half missing, red more than half. Batch list has subject buttons with incomplete counts, an "incomplete only" filter, per-subject chips, and a missing-chapters line. A subject where nothing is expected or done yet is grey.
- **Batch print:** portrait A4, exactly 50 students per page, one line each: progress bar, done/total, missing chapter numbers as ranges (✓ when none), overall Done and last tick. Prints the current filter. The single-student print is unchanged. With "All", each batch starts on a new page.
- **Partial check mode:** switch inside a student; tapping marks a chapter `partial: true` (not done, still counts as incomplete). "Partial checks" tab lists students by the day marked (for notes submitted after leave) and can be printed.
- **Ideal student:** inside a student, "Set as ideal" stores `note_checking_config/{batch}/idealEnroll`; that student's done chapters then define the expected set (instead of the class majority) and the overall colour. With a subject filter, the list and print show only that subject's complete/incomplete state.
- **Leave notes verified:** per-student, per-day tick (`note_leave_verified/{YYYY-MM-DD}/{enroll}` = `{at, name, batch}`), so it resets daily. Tick it inside a student; the "Leave notes" tab lists any chosen day's verified (or not-yet-verified) students and prints/PDFs it.
- **Leave notes of each teacher:** `note_leave_teachers/{day}/{batch}` = the codes of the teachers that the class had that day (`TeacherPicker` in `LeaveTeachers.tsx`; codes from `teacher_logs`, the timetables and the teacher mappings). With them a leave tick also holds `teachers/{code}` = time. A tick without `teachers` (from before, or without a chosen teacher) counts for all teachers. The Leave list shows the missing ones in red and filters by teacher. Every leave tick goes to the day that is open in the Leave list, which is today unless another one is chosen.
- **`/notes.html` (`src/notes.tsx`):** Note Checking without the rest of the web app, for the Android app (`NotesActivity`). It has no voice there, and printing ends with `afterprint`.
- **PDF + shortcuts:** "PDF" downloads the current list/student sheet; choose the class "All" for all batches in one file (`pdfExport.ts`, html2canvas + jsPDF, cut at row boundaries). Double-tapping a chapter marks it partial without partial mode. "Voice tick" uses the browser SpeechRecognition (Chrome): say a chapter name of the open subject (`voiceMatch.ts`), add "partial" to mark it ½. The gear next to it opens speech-recognition settings (`voiceSettings.ts`, localStorage): language, offline on-device recognition (`processLocally`), live words, alternatives and minimum confidence. There is no spoken (TTS) feedback.

## Backups

Full Realtime Database exports go in `backups/` (gitignored, contains student data): `curl "https://aims-plus-evaluation-default-rtdb.asia-southeast1.firebasedatabase.app/.json?print=pretty"`. Latest: `backups/rtdb_aims-plus-evaluation_2026-11-22_152118.json` (43 MB), taken before the note-checking PDF/ideal/voice update. Firestore is not included. RTDB rules are open (`.read`/`.write` true), so take a backup before any bulk write.

## Mandatory Cross-Repo Sync, GitHub & Chrome Verification Rules

- **Keep `aims-omr-rank` and `aims-desktop-apps` (`AUTO TEXT` & `AIMS-ATTANDENCE`) in sync:** Whenever `aims-omr-rank` (such as `/scorecards`, Firebase RTDB schemas, answer keys, or attendance syncing) is updated, update `aims-desktop-apps` (`AUTO TEXT` and `AIMS-ATTANDENCE`) to match — and vice versa whenever `AUTO TEXT` or `AIMS-ATTANDENCE` is updated.
- **One update, both apps, same task:** A change is finished only when it works in both apps and both repos are pushed. Never leave the other side "for later". If a change truly cannot apply to the other app, say so to the user.
  1. `git pull` both repos first. If either has unpushed or unknown changes, look at them before editing, and never commit someone else's unfinished work with yours.
  2. Make the change in both. `ScoreEntryCore.jsx` and `score-entry.css` must be byte-identical (`AUTO TEXT/main/static/js/score-entry/` and `aims-omr-rank/src/components/scorecards/score-entry/`). `ScoreViewer` and `StudentCard` have the same code in both, apart from imports, exports and the server-only `watchServer`. `scorecardsFirebaseService.ts` must accept the same calls and return the same shapes as `AUTO TEXT/main/static/js/api.js`.
  3. Run the unit tests listed in `AUTO TEXT/CLAUDE.md` in `aims-desktop-apps`, and `npm run build` in `aims-omr-rank`.
  4. Commit and push both, then publish the web app with `python android/release.py --web` in `aims-desktop-apps`, after every push and without asking: https://aims-plus-evaluation.web.app must always show the newest commit (user's rule, 24 December 2026). Then check that both repos are level with `origin/main`.
- **Answer keys:** `**term**` is a highlighted term and `svg` holds a figure, always shown as an `<img>`. Question-wise valuation is on by default for a new exam (`saveAnswerKeyJson`). On the phone all subjects start open. Details: `AUTO TEXT/CLAUDE.md`, "Answer key texts and figures".
- **Exam report ZIP and phones:** `src/components/scorecards/ExamReportCore.js` is also byte-identical with `AUTO TEXT/main/static/js/components/ExamReportCore.js`; `examReport.ts` gives it the PDF and ZIP libraries. On a phone `/scorecards` shows the score entry page (`App.tsx`). Details: `AUTO TEXT/CLAUDE.md`.
- **Exam dates have no year:** The school year runs from April to March, so 05/01 comes after 22/12. Never write a year in the code or compare only day and month. Use `exam_year` / `parse_column_header` (`main/utils.py`), `window.parseDate` (`static/js/api.js`; `legacyGlobals.jsx` in the web app) or `examDate` (`scorecardsFirebaseService.ts`); `tests/test_exam_dates.py` checks the rule. The `2026` in Firebase exam keys (`05-01-2026_P`) is part of the name in every month: do not change it, or older open pages make a second exam. A class file holds one school year: start new files in April.
- **Phone and half screen (below 1200 px), and no instructions:** The dashboard and `/atd` (`src/components/attendance/Attendance.jsx`, its own copy of Auto Text's `Attendance.js`; make every layout change in both) share their classes (`aims-tools`, `aims-n`, `aims-keep`, `aims-wide`, `aims-compact`) with Auto Text; the rules are in `src/index.css` here and `static/js/loader.js` there, so change both. No descriptions or help sentences on pages. Details: `AUTO TEXT/CLAUDE.md`, "Phone and half screen".
- **Attendance (`/atd`):** `attendanceFirebaseService.ts` must count like the server's `database.py` (General left out). Use local dates (`localDate`), never `toISOString()`: it gives the day before until 05:30 in India. `watch` loads each part on its own, starts with the saved copy, keeps today's punches live and reports changes with `aims:atd-rtdb-updated`; the page has no timer. Only the newest seven days are saved in the browser. Lists use `AttendanceList`: a table from 700 px, cards below it. Backups, device sync and boy/girl changes work only on the server. Details and open points: `AUTO TEXT/CLAUDE.md`, "Attendance numbers" and "Status".
- **Live data sync:** `AUTO TEXT/main/realtime.py` keeps the CSV files and `exam_answer_keys.db` the same as Firebase, in both directions, while the server runs. Both apps use these nodes: `students/{NAME::CLASS}/exam_results/{DD-MM-YYYY[_CUM|_IMP]_SUBJECTS}`, `exam_columns/{CLASS}` and `exam_answer_keys/{header::BATCH}`. Absent is `A` in the CSV and `-1` in Firebase. A maximum above 25 marks means cumulative. If a node, name or rule changes, change `realtime.py`, `scorecardsFirebaseService.ts` and the tests together. Save only the cells that changed, never a whole row or class.
- **Auto-sync GitHub to latest:** Always `git pull` on both `aims-omr-rank` and `aims-desktop-apps` before starting work, and automatically `git add`, `git commit`, and `git push` directly to `main` after every update (then publish the web app, see step 4 above).
- **Mandatory Google Chrome Screenshot Verification:** Every UI/web update MUST be verified in Google Chrome (live or headless Chrome via CDP) by confirming zero runtime/console errors and capturing and inspecting an actual screenshot of the rendered page before finishing or publishing.
