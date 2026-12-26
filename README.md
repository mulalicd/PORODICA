# PoC 1 — Firestore Emulator Playground (ROOTS)

Synthetic-data-only proof of concept for the PORODICA family-tree data model,
running entirely on the **local Firestore emulator**. No live Firebase project,
no personal data: all test fixtures are synthetic.

**STATUS: TESTED = 0** — automated tests have not been executed yet.

## Scope

Implements three ROOTS operational decisions in `firestore.rules`:

- **OD-01** — Living persons are private by default (owner-only read).
- **OD-09** — Unresolved placeholder records (no name or `placeholder: true`)
  are never exposed to other users.
- **OD-10** — Relationship documents require valid endpoints, a non-empty
  role, and one of the supported cardinalities
  (`one-to-one`, `one-to-many`, `many-to-many`).

Collections: `persons`, `relationships`, `searchProjections` (read-only
derived model), `exports` (owner-private).

## Prerequisites

- Node.js 20+
- Firebase CLI: `npm install -g firebase-tools` (or use the local devDependency)

## Run locally

```bash
npm install
npm run emulators        # starts Firestore emulator on :8080, UI on :4000
```

## Run the rules test suite

```bash
npm test                 # boots the emulator, runs Jest, shuts it down
```

The project ID is the demo alias `demo-roots-poc` (`.firebaserc`); it never
connects to a real Firebase project. `firebase.json` enables
`singleProjectMode` so tests cannot touch production resources.

## PoC 2 — model and search projections

Run the synthetic PoC 2 model tests with:

```bash
npm run test:poc2
```

Local result: **8/8 Jest tests passed** using `ts-jest`. The full `npm test`
command also runs PoC 1 through the Firestore Emulator and therefore requires
Java and the Firebase emulator runtime.

## PoC 3 — lossless export and Next.js skeleton

Run the synthetic export tests with:

```bash
npm run test:poc3
```

Local result: **5/5 Jest tests passed**. The native JSON bundle includes a
SHA-256 manifest checksum; the secondary GEDCOM stub returns
`loss-report.json` content for unmapped fields. Start the synthetic Next.js
skeleton with `npm run dev`. No live Firebase project is used.

## PoC 4 — local Auth, Firestore and Next.js integration

Start the local Auth and Firestore emulators, including the emulator UI:

```bash
npm run emulators
```

Start Next.js with loopback-only emulator environment variables:

```bash
npm run dev
```

Run all test suites when Java is available:

```bash
npm test
```

Local PoC 4 mapper and access tests: **6/6 Jest tests passed**. The demo
uses only `demo-roots-poc`, synthetic records, and loopback emulator hosts.

## PoC 8 — knowledge-base administration

Run the synthetic parser and store tests with:

```bash
npm run test:poc8
```

Active administrators can open **Uređivanje baze** in the Admin workspace to
add people or relationships, or upload Markdown/JSON for a preview and diff.
Applying an import uses stable IDs and merge-only writes; it never deletes
existing records. The raw family knowledge base is not committed to Git.
