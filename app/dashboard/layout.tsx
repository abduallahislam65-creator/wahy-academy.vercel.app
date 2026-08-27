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
  const pathname = usePathname(); // لمعرفة الصفحة الحالية وتظليلها
  const [currentUser, setCurrentUser] = useState<string>('جاري التحميل...');
  const [isMaster, setIsMaster] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    checkUser();
  }, [pathname]);

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push('/'); // الحماية الجدارية: طرد أي شخص غير مسجل الدخول
      return;
    }
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', session.user.id).single();
    if (profile) {
      setIsMaster(profile.role === 'master');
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
    <div className="min-h-screen bg-[#12151c] font-cairo text-white flex" dir="rtl">
      
      {/* القائمة الجانبية الموحدة (للشاشات الكبيرة) */}
      <aside className="w-64 bg-[#161a22]/95 border-l border-[#232936] hidden md:flex flex-col justify-between z-20">
        <div>
          <div className="p-6 border-b border-[#232936] flex items-center gap-3">
            <img src="/Logo.png" alt="Wahy" className="w-10 h-10" />
            <h2 className="text-xl font-bold text-[#C5A059]">أكاديمية وحي</h2>
          </div>
          <nav className="p-4 space-y-2">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link key={link.href} href={link.href} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all ${isActive ? 'bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30' : 'text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white'}`}>
                  <span>{link.icon}</span> {link.name}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="p-4 border-t border-[#232936]">
          <div className="text-xs text-gray-500 mb-2 text-center">{currentUser}</div>
          <button onClick={handleLogout} className="w-full bg-red-900/20 text-red-400 hover:bg-red-900/40 px-4 py-2 rounded-xl font-bold transition-colors">تسجيل خروج 🚪</button>
        </div>
      </aside>

      {/* المحتوى الرئيسي المترابط */}
      <main className="flex-1 flex flex-col relative h-screen overflow-hidden">
        
        {/* الهيدر الموحد لكل الصفحات (مع زر الرجوع للجوال) */}
        <header className="bg-[#161a22]/90 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center z-10 shadow-md">
          <div className="flex items-center gap-3">
            {/* زر الرجوع الذكي (يظهر دائماً ويسهل الوصول إليه) */}
            <button onClick={() => router.back()} className="bg-[#1b212b] hover:bg-[#232936] text-[#9BA5B5] hover:text-white px-3 py-1.5 rounded-lg border border-[#232936] transition-colors flex items-center gap-2 text-sm font-bold shadow-sm">
              <span className="text-lg leading-none">🔙</span> رجوع
            </button>
            <h1 className="text-lg md:text-xl font-bold text-gray-200 hidden md:block">النظام الإداري المركزي</h1>
          </div>

          <div className="md:hidden flex items-center gap-4">
             <span className="text-[#C5A059] font-bold text-sm">وحي</span>
             <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="text-2xl">🍔</button>
          </div>
        </header>

        {/* القائمة المنسدلة للجوال */}
        {isMobileMenuOpen && (
          <div className="md:hidden bg-[#161a22] border-b border-[#232936] absolute top-[68px] w-full z-50 shadow-xl">
            <nav className="p-4 space-y-2">
              {navLinks.map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-3 rounded-lg font-bold text-[#9BA5B5] hover:bg-[#1b212b]">
                  {link.icon} {link.name}
                </Link>
              ))}
            </nav>
          </div>
        )}

        {/* هنا سيتم عرض الصفحات الداخلية (الترايل، المعلمين...) */}
        <div className="flex-1 overflow-y-auto bg-transparent relative">
          {children}
        </div>

      </main>
    </div>
  );
}
