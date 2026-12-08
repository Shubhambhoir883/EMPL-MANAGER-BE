#!/usr/bin/env node
/**
 * Demo data loader.
 *
 *   npm run seed                 # create/refresh demo accounts + employees
 *   npm run seed -- --count=60   # number of employees for the primary demo account (default 40)
 *   npm run seed -- --clear      # remove the demo accounts and their employees, then exit
 *
 * Only the demo accounts listed below are touched; other users and their data are left alone.
 * Re-running is safe: each demo account's password is reset and its employees are replaced.
 * Data comes from a fixed PRNG seed, so every run produces the same people (dates are relative to today).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

try {
  process.loadEnvFile(path.resolve(__dirname, '..', '.env'));
} catch {
  // No .env file: fall back to process env / defaults below.
}

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://localhost:27017/employee-management';

const DEMO_PASSWORD = 'password123';
const DEMO_ACCOUNTS = [
  { name: 'Demo Admin', email: 'demo@example.com', primary: true },
  { name: 'Second Demo', email: 'demo2@example.com', primary: false },
];

const args = process.argv.slice(2);
const shouldClear = args.includes('--clear');
const countArg = args.find((a) => a.startsWith('--count='));
const primaryCount = countArg ? Number.parseInt(countArg.split('=')[1], 10) : 40;

if (!Number.isInteger(primaryCount) || primaryCount < 0 || primaryCount > 1000) {
  console.error('--count must be an integer between 0 and 1000');
  process.exit(1);
}

// --- Models (mirror src/users/user.schema.ts and src/employees/employee.schema.ts) ---
// Timestamps are written explicitly so seeded records get spread-out createdAt values,
// which makes the dashboard's "newest first" ordering and pagination meaningful.

const User = mongoose.model(
  'User',
  new mongoose.Schema(
    {
      name: String,
      email: { type: String, lowercase: true, trim: true },
      password: String,
      createdAt: Date,
    },
    { timestamps: false, versionKey: '__v' },
  ),
);

const Employee = mongoose.model(
  'Employee',
  new mongoose.Schema(
    {
      firstName: String,
      lastName: String,
      email: { type: String, lowercase: true, trim: true },
      phone: String,
      department: String,
      designation: String,
      salary: Number,
      joiningDate: Date,
      status: { type: String, enum: ['active', 'inactive'] },
      owner: mongoose.Schema.Types.ObjectId,
      createdAt: Date,
      updatedAt: Date,
    },
    { timestamps: false, versionKey: '__v' },
  ),
);

// --- Deterministic data generation ---

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  'Alice', 'Bob', 'Carmen', 'Dev', 'Elena', 'Farid', 'Grace', 'Hiro', 'Ines', 'Jamal',
  'Keiko', 'Liam', 'Maya', 'Noah', 'Olga', 'Priya', 'Quinn', 'Rafael', 'Sara', 'Tomas',
  'Uma', 'Victor', 'Wen', 'Ximena', 'Yusuf', 'Zoe',
];
const LAST_NAMES = [
  'Smith', 'Patel', 'Garcia', 'Nguyen', 'Okafor', 'Kowalski', 'Tanaka', 'Silva', 'Müller',
  'Haddad', 'Johansson', 'Kim', 'Rossi', 'Ivanova', 'Mensah', 'Fernandez', 'Chen', 'Brown',
];

// Departments match COMMON_DEPARTMENTS in the frontend (src/lib/employees.ts).
const DEPARTMENTS = {
  Engineering: { titles: ['Software Engineer', 'Senior Software Engineer', 'Staff Engineer', 'QA Engineer', 'DevOps Engineer'], base: 90000 },
  Product: { titles: ['Product Manager', 'Senior Product Manager', 'Product Analyst'], base: 95000 },
  Design: { titles: ['Product Designer', 'UX Researcher', 'Visual Designer'], base: 80000 },
  'Human Resources': { titles: ['HR Generalist', 'Recruiter', 'People Partner'], base: 65000 },
  Marketing: { titles: ['Marketing Specialist', 'Content Strategist', 'Growth Marketer'], base: 70000 },
  Sales: { titles: ['Account Executive', 'Sales Development Rep', 'Sales Manager'], base: 68000 },
  Finance: { titles: ['Financial Analyst', 'Accountant', 'Controller'], base: 78000 },
  Operations: { titles: ['Operations Manager', 'Office Coordinator', 'Logistics Analyst'], base: 62000 },
};
const DEPARTMENT_NAMES = Object.keys(DEPARTMENTS);

function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
}

function generateEmployees(ownerId, count, seed) {
  const rand = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const now = Date.now();
  const usedEmails = new Set();
  const employees = [];

  for (let i = 0; i < count; i++) {
    const firstName = pick(FIRST_NAMES);
    const lastName = pick(LAST_NAMES);
    const department = DEPARTMENT_NAMES[i % DEPARTMENT_NAMES.length];
    const { titles, base } = DEPARTMENTS[department];

    let email = `${slug(firstName)}.${slug(lastName)}@company.com`;
    for (let n = 2; usedEmails.has(email); n++) {
      email = `${slug(firstName)}.${slug(lastName)}${n}@company.com`;
    }
    usedEmails.add(email);

    // Joining dates spread over the last ~5 years, normalized to midnight UTC.
    const joining = new Date(now - Math.floor(rand() * 5 * 365) * 86_400_000);
    joining.setUTCHours(0, 0, 0, 0);

    // Stagger createdAt one hour apart so sort order is stable and predictable.
    const createdAt = new Date(now - i * 3_600_000);

    employees.push({
      firstName,
      lastName,
      email,
      phone: `+1-555-${String(1000 + Math.floor(rand() * 9000))}`,
      department,
      designation: pick(titles),
      salary: Math.round((base + rand() * 60000) / 500) * 500,
      joiningDate: joining,
      status: rand() < 0.8 ? 'active' : 'inactive',
      owner: ownerId,
      createdAt,
      updatedAt: createdAt,
    });
  }

  return employees;
}

// --- Main ---

async function clearDemoData() {
  const emails = DEMO_ACCOUNTS.map((a) => a.email);
  const users = await User.find({ email: { $in: emails } }, { _id: 1 }).lean();
  const ids = users.map((u) => u._id);
  const { deletedCount: employeesDeleted } = await Employee.deleteMany({ owner: { $in: ids } });
  const { deletedCount: usersDeleted } = await User.deleteMany({ _id: { $in: ids } });
  return { usersDeleted, employeesDeleted };
}

async function seed() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const summary = [];

  for (const account of DEMO_ACCOUNTS) {
    const user = await User.findOneAndUpdate(
      { email: account.email },
      {
        $set: { name: account.name, password: passwordHash },
        $setOnInsert: { email: account.email, createdAt: new Date() },
      },
      { upsert: true, returnDocument: 'after' },
    );

    await Employee.deleteMany({ owner: user._id });

    const count = account.primary ? primaryCount : 5;
    // Same PRNG seed for both accounts: the second account gets the same first few
    // employee emails as the primary one, which demonstrates per-account isolation.
    const employees = generateEmployees(user._id, count, 1337);
    if (employees.length) {
      await Employee.insertMany(employees);
    }
    summary.push({ email: account.email, password: DEMO_PASSWORD, employees: employees.length });
  }

  return summary;
}

async function main() {
  const safeUri = MONGODB_URI.replace(/\/\/([^@/]+)@/, '//***@');
  console.log(`Connecting to ${safeUri} ...`);
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  if (shouldClear) {
    const { usersDeleted, employeesDeleted } = await clearDemoData();
    console.log(`Removed ${usersDeleted} demo account(s) and ${employeesDeleted} employee(s).`);
    return;
  }

  const summary = await seed();
  console.log('\nDemo data ready. Log in with:');
  console.table(summary);
  console.log(
    'Both demo accounts share some employee emails, which shows per-account isolation:\n' +
      'each account sees only its own records.',
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    if (err.name === 'MongooseServerSelectionError') {
      console.error('Is MongoDB running and is MONGODB_URI in .env correct?');
    }
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
