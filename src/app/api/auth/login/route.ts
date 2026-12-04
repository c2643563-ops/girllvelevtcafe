import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { ensureSupabaseHydrated } from '@/lib/db';
import { AUTH_COOKIE_NAME, signStaffToken } from '@/lib/auth';

const EMAIL_ALIASES: Record<string, string> = {
  'owner@cafetime.pk': 'owner@velvetcafe.pk',
  'accountant@cafetime.pk': 'accountant@velvetcafe.pk',
  'cashier@cafetime.pk': 'cashier@velvetcafe.pk',
  'kitchen@cafetime.pk': 'kitchen@velvetcafe.pk',
  'owner@velvetcafe.pk': 'owner@cafetime.pk',
  'accountant@velvetcafe.pk': 'accountant@cafetime.pk',
  'cashier@velvetcafe.pk': 'cashier@cafetime.pk',
  'kitchen@velvetcafe.pk': 'kitchen@cafetime.pk',
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const db = await ensureSupabaseHydrated();
    const alias = EMAIL_ALIASES[email];
    const user = db.staffUsers.find(
      (u) => (u.email.toLowerCase() === email || (alias && u.email.toLowerCase() === alias)) && u.active
    );
    if (!user) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const hasFinancialAccess =
      user.role === 'OWNER' || user.role === 'ACCOUNTANT' || Boolean(user.hasFinancialAccess);

    const token = await signStaffToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      hasFinancialAccess,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        hasFinancialAccess,
      },
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}
