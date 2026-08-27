// المسار: app/dashboard/layout.tsx
"use client";

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<string>('جاري التحميل...');
  const [isMaster, setIsMaster] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    checkUser();
  }, [pathname]);

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push('/');
      return;
    }
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', session.user.id).single();
    if (profile) {
      setIsMaster(profile.role === 'master' || profile.role === 'admin');
      setCurrentUser(profile.full_name || 'موظف');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const navLinks = [
    { name: 'الرئيسية', href: '/dashboard', icon: '🏠' },
    { name: 'إدارة الطلاب', href: '/dashboard/students', icon: '🎓' },
    { name: 'إدارة المعلمين', href: '/dashboard/teachers', icon: '👨‍🏫' },
    { name: 'الحصص التجريبية', href: '/dashboard/trials', icon: '📝' },
    { name: 'الجدول والمراسلة', href: '/dashboard/schedule', icon: '🗓️' },
  ];

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo, .font-cairo * { font-family: 'Cairo', sans-serif !important; }
        
        /* 🎨 تخصيص شريط التمرير لإزالة أي شريط مزعج على اليسار */
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: #12151c; }
        ::-webkit-scrollbar-thumb { background: #232936; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: #C5A059; }
      `}} />

      <div className="min-h-screen bg-[#12151c] font-cairo text-white flex overflow-hidden" dir="rtl">
        
        {/* القائمة الجانبية الموحدة */}
        <aside className="w-64 bg-[#161a22] border-l border-[#232936] hidden md:flex flex-col justify-between shrink-0 h-screen">
          <div>
            <div className="p-6 border-b border-[#232936] flex items-center gap-3">
              <img src="/Logo.png" alt="Wahy" className="w-10 h-10 object-contain" />
              <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
            </div>
            <nav className="p-4 space-y-2">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link key={link.href} href={link.href} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all ${isActive ? 'bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 shadow-sm' : 'text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white'}`}>
                    <span>{link.icon}</span> {link.name}
                  </Link>
                );
              })}
              {isMaster && (
                <Link href="/dashboard/users" className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all mt-4 ${pathname === '/dashboard/users' ? 'bg-red-900/40 text-red-400 border border-red-900' : 'bg-red-900/20 text-red-400 hover:bg-red-900/30'}`}>
                  <span>👑</span> إدارة الصلاحيات
                </Link>
              )}
            </nav>
          </div>
          <div className="p-4 border-t border-[#232936]">
            <div className="text-xs text-gray-400 mb-2 text-center truncate">أهلاً، {currentUser}</div>
            <button onClick={handleLogout} className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-600/30 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm">تسجيل خروج 🚪</button>
          </div>
        </aside>

        {/* منطقة المحتوى */}
        <div className="flex-1 flex flex-col h-screen overflow-hidden">
          
          <header className="bg-[#161a22] border-b border-[#232936] px-6 py-4 flex justify-between items-center shrink-0 z-10 shadow-sm">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="bg-[#1b212b] hover:bg-[#232936] text-[#9BA5B5] hover:text-white px-3 py-1.5 rounded-lg border border-[#232936] transition-colors flex items-center gap-2 text-sm font-bold shadow-sm">
                <span>🔙</span> رجوع
              </button>
              <h1 className="text-base font-bold text-gray-200 hidden sm:block">النظام الإداري المركزي</h1>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-[#C5A059] bg-[#C5A059]/10 px-3 py-1 rounded-full border border-[#C5A059]/20 font-semibold">{currentUser}</span>
              <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="md:hidden text-2xl bg-[#1b212b] p-2 rounded-lg">🍔</button>
            </div>
          </header>

          {isMobileMenuOpen && (
            <div className="md:hidden bg-[#161a22] border-b border-[#232936] absolute top-[69px] right-0 w-full z-50 shadow-2xl">
              <nav className="p-4 space-y-2">
                {navLinks.map((link) => (
                  <Link key={link.href} href={link.href} onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-3 rounded-lg font-bold text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white">
                    {link.icon} {link.name}
                  </Link>
                ))}
              </nav>
            </div>
          )}

          <main className="flex-1 overflow-y-auto p-4 md:p-8 bg-[#12151c]">
            <div className="max-w-7xl mx-auto w-full">
              {children}
            </div>
          </main>

        </div>
      </div>
    </>
  );
}
