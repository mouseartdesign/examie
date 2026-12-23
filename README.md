# Examie

Examie is an exam seating and examination-period management application for schools, colleges, and other educational institutions. It manages students, halls, timetables, seating rules, invigilator duties, printable seating maps, exports, and seat stickers from one responsive interface.

The application supports two ways of working:

- **Examination periods** for multi-day or multi-week timetables with multiple sessions, bulk seating generation, hall allocation, and invigilator assignment.
- **One-off seating** for creating and managing a single examination arrangement independently of an examination period.

## Features

### Dashboard

- Summary of students, halls, seating capacity, exams, and examination periods.
- Active examination-period progress and generated-session counts.
- Shortcuts to examination periods and one-off seating.
- Recent seating arrangements and guided setup actions.

### Authentication and account access

- Institution signup and login.
- Protected application routes.
- Neon Auth session handling.
- Institution profile and subscription-plan support.
- Expired accounts automatically enter view-only mode.

### Student management

- Add, edit, activate, deactivate, and delete students.
- Store admission number, register number, name, gender, and class.
- Add multiple students in one batch.
- Search by name, admission number, or class.
- Filter students by class.
- Select and delete multiple records.
- Download a CSV template.
- Import CSV student data with an editable preview.
- Skip duplicate admission numbers during import.
- Assign custom colors to classes or automatically generate a color palette.
- Display class colors in seating previews and reports.

### Exam hall management

- Add and edit halls from a complete popup editor.
- Automatically assign the next hall number.
- Store hall name, number, building, floor, rows, and columns.
- Use a single seating grid or divide a hall into named parts such as Left, Center, and Right.
- Configure different column counts for individual hall parts.
- Use one-part, two-part, and three-part layout presets.
- Preview seat layouts while editing.
- Block or unblock individual seats that must not be allocated.
- Duplicate halls and create multiple halls with a shared layout.
- Reuse an existing hall as a template.
- View total, blocked, and usable seat counts.
- Delete individual halls or all configured halls.

### Examination periods

- Create named examination periods with start and end dates.
- Select participating classes and the available hall pool.
- Configure default seating rules for the period.
- View total, generated, and pending session progress.
- Add timetable sessions manually.
- Import timetable data from CSV with validation and preview.
- Download a timetable CSV template.
- Export the current timetable to CSV.
- Support Morning, Afternoon, and Evening sessions.
- Store a general subject or different subjects for each class in the same session.
- Choose automatic, all-hall, or custom hall allocation for each timetable entry.
- Override seating rules for individual sessions.
- Generate seating for one session or all pending sessions in bulk.
- Regenerate previously generated sessions.
- Track pending, generated, and error states.
- Keep period-generated exams separate from the one-off exams list.
- Automatically assign or reassign invigilators across the entire period.

### One-off seating

- Create an exam outside an examination period.
- Select the exam date, classes, and halls.
- Review student count, available capacity, and remaining capacity before generation.
- Generate and save the seating arrangement.
- List only one-off exams on the One-Off Seating page.
- Edit exam details and regenerate an arrangement.
- Open, delete, or bulk-delete one-off exams without affecting examination-period exams.

### Seating allocation rules

- Keep students from the same class apart.
- Require a one-seat gap, allow the same row, or remove the same-class restriction.
- Balance students across halls or fill halls in order.
- Balance participating classes evenly.
- Fill seats from front to back, back to front, in a snake pattern, or randomly.
- Leave alternate seats empty in a checkerboard pattern.
- Prioritize configured classes.
- Fix class positions while rotating students during regeneration.
- Respect blocked seats and hall capacity.
- Report students who could not be allocated.

### Seating preview and arrangement tools

- View a visual seat map for every selected hall.
- Show student, admission, register, class, subject, seat, hall, and invigilator information.
- Search within an arrangement.
- Regenerate seating while preserving supported layout behavior.
- Display seated and unallocated totals.
- Use configurable class colors in seat maps.
- Configure report fields and print-map details.
- Print formatted hall seating maps.
- Download seating arrangements as PDF.
- Export seating data to Excel workbooks.

### Invigilator management

- Add, edit, activate, deactivate, and delete invigilators.
- Store name, email, and designation.
- Add multiple invigilators in one batch.
- Search and filter the invigilator directory.
- Select and delete multiple records.
- Download sample CSV data.
- Import invigilators from CSV with a preview.
- Export the invigilator list and duty totals to CSV.
- Track the number of duties assigned to each invigilator.
- Assign or remove invigilators manually for each hall.
- Automatically distribute duties across halls.
- Randomize assignments and clear duties.
- Warn about conflicting assignments.
- Download a PDF duty roster.

### Seat stickers

- Select one or more halls and generate printable seat-code stickers.
- Preview stickers before export.
- Configure paper size, rows, columns, font size, and label padding.
- Include or omit the hall prefix.
- Export seat codes as CSV.
- Download printable sticker sheets as PDF.

### Settings

- Choose from predefined seat-code formats.
- Create custom seat labels using placeholders.
- Supported placeholders include hall, row letter, row number, column, padded column, seat number, and padded seat number.
- Preview the resulting seat code before saving.
- Apply the selected format consistently to arrangements and stickers.

### History

- Keep generated arrangements for later access.
- View generation dates and seated totals.
- Open a saved arrangement.
- Duplicate an exam.
- Reuse an exam's settings for a new arrangement.
- Delete saved history records.

### Subscription controls

- Free and Premium plan support.
- Free-plan limits are enforced in the relevant student, hall, invigilator, examination-period, session, and one-off generation workflows.
- Premium upgrade actions can open a prefilled WhatsApp plan request.
- Expiration dates and account status are enforced by the application.

### Super-admin tools

- Create institution accounts.
- View registered institutions and usage statistics.
- Inspect student, exam, and hall usage.
- Change subscription plans.
- Extend subscription validity.
- Enable or disable institution accounts.
- Restrict access to the configured super-admin account.

### Data persistence

- Save institution data to a Neon-backed API.
- Keep a local browser copy for fast loading and fallback behavior.
- Normalize class numbers and imported data consistently.
- Debounce cloud saves to reduce unnecessary requests.
- Isolate state by authenticated institution account.

## Technology stack

- React 19
- TypeScript
- Vite 8
- React Router
- Tailwind CSS 4
- Radix UI and reusable component primitives
- Neon Auth, Neon Postgres, and Neon Functions
- ExcelJS for spreadsheet exports
- jsPDF and jsPDF AutoTable for PDF exports
- Papa Parse for CSV import and export
- Framer Motion for interface animation
- Sonner for notifications

## Getting started

### Prerequisites

- Node.js 20.19 or newer
- npm
- A Neon project with Auth and the API function configured

### Installation

```bash
git clone <repository-url>
cd seat-harmony-20
npm install
```

Copy the environment template on Windows:

```powershell
Copy-Item .env.example .env.local
```

On macOS or Linux, use:

```bash
cp .env.example .env.local
```

Set the required values in `.env.local`:

```env
VITE_NEON_AUTH_URL=https://your-neon-auth-host/neondb/auth
VITE_NEON_API_URL=https://your-branch-api.compute.your-cell.your-region.aws.neon.tech/
```

Start the development server:

```bash
npm run dev
```

The application runs at [http://localhost:8080](http://localhost:8080).

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 8080. |
| `npm run build` | Create a production build in `dist`. |
| `npm run build:dev` | Create a development-mode build. |
| `npm run preview` | Preview the production build locally. |
| `npm run lint` | Run ESLint across the project. |
| `npm run format` | Format the project with Prettier. |

## Main application routes

| Route | Purpose |
| --- | --- |
| `/` | Public landing page. |
| `/login` | Institution login. |
| `/signup` | Institution registration. |
| `/dashboard` | Operational dashboard. |
| `/students` | Student directory, imports, and class colors. |
| `/halls` | Exam hall layouts and blocked-seat management. |
| `/invigilators` | Invigilator directory and imports. |
| `/examination-periods` | Examination-period list and setup. |
| `/examination/:periodId` | Timetable, bulk generation, and period duties. |
| `/exams` | One-off exam arrangements. |
| `/generate` | One-off seating generator. |
| `/preview/:examId` | Seating preview, duties, print, and exports. |
| `/stickers` | Seat-sticker generator. |
| `/settings` | Global seat-code settings. |
| `/history` | Saved arrangement history. |
| `/admin` | Restricted super-admin dashboard. |

## Project structure

```text
.
|-- api.ts                     # Neon API function and account-scoped persistence
|-- neon.ts                    # Neon services configuration
|-- src/
|   |-- components/            # Shared application and UI components
|   |-- data/                  # Bundled sample data
|   |-- hooks/                 # Reusable React hooks
|   |-- lib/
|   |   |-- esas/              # State, types, allocator, imports, and duty logic
|   |   `-- neon.ts            # Auth client and authenticated API helper
|   |-- routes/                # Route-level screens
|   |-- App.tsx                # Protected shell and route definitions
|   `-- main.tsx               # Client entry point
|-- public/                    # Static assets
`-- vite.config.ts             # Vite and development-server configuration
```

## Seating workflow

1. Create an institution account and sign in.
2. Add students manually or import them from CSV.
3. Configure exam halls, layouts, and blocked seats.
4. Add invigilators if duty allocation is required.
5. Create an examination period and timetable, or choose One-Off Seating.
6. Select halls, classes, and seating rules.
7. Generate the seating arrangement.
8. Review the hall maps and unallocated students.
9. Assign invigilators manually or automatically.
10. Print maps or export Excel, PDF, CSV, duty rosters, and seat stickers.

## Lovable synchronization

This repository is connected to [Lovable](https://lovable.dev). Commits pushed to the connected branch sync back to the Lovable editor. Avoid force-pushing, rebasing, amending, or squashing commits that have already been published because rewriting Git history can remove the corresponding Lovable project history.
