import { NextResponse } from 'next/server';
import { getCurrentStaffSession } from './auth';
import { ensureSupabaseHydrated } from './db';
import type { StaffUser, VelvetDatabase } from './types';

export interface AuthorizedFinancialContext {
  db: VelvetDatabase;
  actor: StaffUser;
}

/**
 * Strictly enforces Accountant / Owner / explicitly granted Financial Access
 * on the backend against the live database user record.
 * Cashiers, Kitchen, Waiters, and general staff are denied (403 Forbidden).
 */
export async function requireFinancialAccess(): Promise<
  | { ok: true; context: AuthorizedFinancialContext }
  | { ok: false; response: NextResponse }
> {
  const session = await getCurrentStaffSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required to access Staff Payroll & Financial Ledgers' },
        { status: 401 }
      ),
    };
  }

  const db = await ensureSupabaseHydrated();
  const actor = db.staffUsers.find((u) => u.id === session.userId && u.active);

  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Account inactive or not found' }, { status: 403 }),
    };
  }

  const permitted =
    actor.role === 'OWNER' ||
    actor.role === 'ACCOUNTANT' ||
    Boolean(actor.hasFinancialAccess);

  if (!permitted) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            'Forbidden: Only authorized Accountants and Admins with financial permissions can access Staff Salary Ledgers.',
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true, context: { db, actor } };
}
