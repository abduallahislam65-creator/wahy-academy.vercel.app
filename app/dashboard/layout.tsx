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

// أيقونات احترافية للمسافات والإشعارات
const MenuIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
);
const CloseIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
);
const BellIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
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
        
        {/* القائمة الجانبية (للكمبيوتر) */}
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
        <div className="flex-1 flex flex-col h-screen overflow-hidden relative">
          
          <header className="bg-[#161a22] border-b border-[#232936] px-4 md:px-6 py-4 flex justify-between items-center shrink-0 z-10 shadow-sm">
            {/* الجزء الأيمن: زر القائمة للهاتف والعنوان */}
            <div className="flex items-center gap-3">
              <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden flex items-center gap-2 text-sm font-bold bg-[#1b212b] text-gray-300 hover:text-white px-3 py-1.5 rounded-lg border border-[#232936] transition-colors shadow-sm">
                <MenuIcon /> القائمة
              </button>
              <h1 className="text-base font-bold text-gray-200 hidden sm:block">النظام الإداري المركزي</h1>
            </div>

            {/* الجزء الأيسر: الإشعارات، المستخدم، وزر الرجوع */}
            <div className="flex items-center gap-3 sm:gap-4">
              
              <span className="text-xs text-[#C5A059] bg-[#C5A059]/10 px-3 py-1.5 rounded-full border border-[#C5A059]/20 font-semibold max-w-[120px] truncate hidden sm:block">
                {currentUser}
              </span>
              
              <button className="relative p-2 text-gray-400 hover:text-white transition-colors bg-[#1b212b] rounded-full border border-[#232936] shadow-sm">
                <BellIcon />
                <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-[#161a22]"></span>
              </button>

              <button onClick={() => router.back()} className="bg-[#1b212b] hover:bg-[#232936] text-[#9BA5B5] hover:text-white px-3 py-1.5 rounded-lg border border-[#232936] transition-colors flex items-center gap-2 text-sm font-bold shadow-sm">
                <span className="hidden sm:inline">رجوع</span> <span>🔙</span>
              </button>
            </div>
          </header>

          {/* غطاء الشاشة الداكن (Overlay) */}
          {isMobileMenuOpen && (
            <div 
              className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm transition-opacity"
              onClick={() => setIsMobileMenuOpen(false)}
            ></div>
          )}

          {/* القائمة الجانبية الانسيابية للهاتف */}
          <div className={`md:hidden fixed top-0 right-0 h-full w-[260px] bg-[#161a22] z-50 shadow-2xl border-l border-[#232936] transform transition-transform duration-300 ease-in-out ${isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'} flex flex-col`}>
            <div className="p-5 border-b border-[#232936] flex justify-between items-center bg-[#0d1015]">
              <div className="flex items-center gap-2">
                <img src="/Logo.png" alt="Wahy" className="w-8 h-8 object-contain" />
                <h2 className="text-lg font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
              </div>
              <button onClick={() => setIsMobileMenuOpen(false)} className="text-gray-400 hover:text-white bg-[#1b212b] p-1.5 rounded-lg border border-[#232936] transition-colors">
                <CloseIcon />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-4 space-y-2">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link key={link.href} href={link.href} onClick={() => setIsMobileMenuOpen(false)} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all ${isActive ? 'bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30' : 'text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white'}`}>
                    <span>{link.icon}</span> {link.name}
                  </Link>
                );
              })}
              
              {isMaster && (
                <Link href="/dashboard/users" onClick={() => setIsMobileMenuOpen(false)} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all mt-4 ${pathname === '/dashboard/users' ? 'bg-red-900/40 text-red-400 border border-red-900' : 'bg-red-900/10 text-red-400 hover:bg-red-900/30 border border-transparent'}`}>
                  <span>👑</span> إدارة الصلاحيات
                </Link>
              )}
            </nav>

            <div className="p-4 border-t border-[#232936] bg-[#0d1015]">
              <div className="text-xs text-[#C5A059] mb-3 text-center truncate font-bold">{currentUser}</div>
              <button onClick={handleLogout} className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-600/30 font-bold px-4 py-3 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm">
                تسجيل خروج 🚪
              </button>
            </div>
          </div>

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
