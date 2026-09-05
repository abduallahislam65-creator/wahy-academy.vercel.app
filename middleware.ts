// المسار: middleware.ts
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const url = request.nextUrl.clone();
  const pathname = url.pathname;

  // استثناء مطلق لصفحة تسجيل الدخول والصفحة الرئيسية والملفات الثابتة لمنع حلقات الدوران
  if (pathname === '/' || pathname === '/login' || pathname.startsWith('/api')) {
    return supabaseResponse;
  }

  // التحقق من وجود المستخدم عبر getUser
  const { data: { user } } = await supabase.auth.getUser();

  // إذا لم يكن مسجلاً وحاول فتح لوحة القيادة، وجهه للصفحة الرئيسية/الدخول بأمان
  if (pathname.startsWith('/dashboard') && !user) {
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  // حماية المسارات التنفيذية (الماليات والصلاحيات) للمدير فقط
  const restrictedPaths = ['/dashboard/finances', '/dashboard/users'];
  const isRestricted = restrictedPaths.some((path) => pathname.startsWith(path));

  if (isRestricted && user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const role = (profile?.role || '').toLowerCase().trim();

    // إذا لم يكن المدير الأعلى أو المسؤول المالي، وجهه للوحة القيادة العامة بهدوء دون طرده للخارج
    if (role !== 'master' && role !== 'admin') {
      url.pathname = '/dashboard';
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
