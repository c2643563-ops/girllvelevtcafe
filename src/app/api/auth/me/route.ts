import { NextResponse } from 'next/server';
import { getCurrentStaffSession } from '@/lib/auth';
import { ensureSupabaseHydrated } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getCurrentStaffSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const db = await ensureSupabaseHydrated();
  const liveUser = db.staffUsers.find((u) => u.id === session.userId && u.active);
  if (!liveUser) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      userId: liveUser.id,
      name: liveUser.name,
      email: liveUser.email,
      role: liveUser.role,
      hasFinancialAccess:
        liveUser.role === 'OWNER' ||
        liveUser.role === 'ACCOUNTANT' ||
        Boolean(liveUser.hasFinancialAccess),
    },
  });
}
