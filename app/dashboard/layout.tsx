// المسار: app/dashboard/layout.tsx
"use client";

import { useEffect, useState } from 'react';
// استخدام العميل المتوافق مع الكوكيز (SSR)
import { createBrowserClient } from '@supabase/ssr';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';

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
  // تهيئة عميل Supabase داخل المكون ليتعرف على الكوكيز بشكل صحيح
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const router = useRouter();
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<string>('جاري التحميل...');
  const [isMaster, setIsMaster] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [todayTrials, setTodayTrials] = useState<any[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  useEffect(() => {
    checkUser();
    requestNotificationPermission();
  }, [pathname]);

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      await Notification.requestPermission();
    }
  };

  useEffect(() => {
    fetchTodayAlerts();
    const interval = setInterval(() => {
      fetchTodayAlerts();
    }, 60 * 1000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getCairoDateStr = () => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const yyyy = parts.find(p => p.type === 'year')?.value;
    const mm = parts.find(p => p.type === 'month')?.value;
    const dd = parts.find(p => p.type === 'day')?.value;
    return `${yyyy}-${mm}-${dd}`;
  };

  const getCairoTimeMins = () => {
    const timeStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      hour: 'numeric', minute: 'numeric', hour12: false
    }).format(new Date());
    const [cHour, cMin] = timeStr.split(':').map(Number);
    const hourNormalized = cHour === 24 ? 0 : cHour;
    return hourNormalized * 60 + cMin;
  };

  const fetchTodayAlerts = async () => {
    const todayStr = getCairoDateStr();
    const { data } = await supabase
      .from('trials')
      .select('id, student_name, local_time, teachers(full_name)')
      .eq('trial_date', todayStr)
      .eq('status', 'pending')
      .eq('is_deleted', false);

    if (data) {
      setTodayTrials(data);
      checkAlarms(data);
    }
  };

  const checkAlarms = (trials: any[]) => {
    const notified = JSON.parse(localStorage.getItem('notified_trials_ids') || '[]');
    const newNotified = [...notified];
    let hasNewNotification = false;
    const currentTotalMins = getCairoTimeMins();

    trials.forEach(trial => {
      if (!trial.local_time || notified.includes(trial.id)) return;
      const [tHour, tMin] = trial.local_time.split(':').map(Number);
      const trialTotalMins = tHour * 60 + tMin;
      const diffMins = trialTotalMins - currentTotalMins;

      if (diffMins > 0 && diffMins <= 15) {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('اقتراب موعد حصة تجريبية 🔔', {
            body: `ترايل الطالب ${trial.student_name} مع ${trial.teachers?.full_name || 'غير محدد'} سيبدأ خلال ${diffMins} دقيقة!`,
            icon: '/Logo.png',
            dir: 'rtl'
          });
        }
        newNotified.push(trial.id);
        hasNewNotification = true;
      }
    });

    if (hasNewNotification) {
      localStorage.setItem('notified_trials_ids', JSON.stringify(newNotified));
    }
  };

  const formatToAMPM = (time24: string) => {
    if (!time24) return '';
    const [hourString, minute] = time24.split(':');
    let hour = parseInt(hourString, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12;
    hour = hour ? hour : 12; 
    return `${hour}:${minute} ${ampm}`;
  };

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push('/');
      return;
    }
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', session.user.id).single();
    if (profile) {
      const masterOrAdmin = profile.role === 'master' || profile.role === 'admin';
      setIsMaster(masterOrAdmin);
      setCurrentUser(profile.full_name || 'موظف');

      // الجدار الأمني: حظر المشرفين من دخول الصفحات الحساسة عبر الرابط المباشر
      const restrictedPaths = ['/dashboard/users', '/dashboard/finances'];
      if (!masterOrAdmin && restrictedPaths.some(p => pathname.startsWith(p))) {
        router.push('/dashboard'); // طرد المشرف فوراً إلى الرئيسية
      }
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  // تقسيم الروابط لضمان عدم ظهور الروابط الحساسة للمشرف العادي
  const baseNavLinks = [
    { name: 'الرئيسية', href: '/dashboard', icon: '🏠' },
    { name: 'إدارة الطلاب', href: '/dashboard/students', icon: '🎓' },
    { name: 'إدارة المعلمين', href: '/dashboard/teachers', icon: '👨‍🏫' },
    { name: 'الحصص التجريبية', href: '/dashboard/trials', icon: '📝' },
    { name: 'الجدول والمراسلة', href: '/dashboard/schedule', icon: '🗓️' },
    { name: 'التحليلات والأداء', href: '/dashboard/analytics', icon: '📊' },
  ];

  // الروابط الخاصة بالمديرين فقط
  const masterNavLinks = [
    { name: 'الماليات والرواتب', href: '/dashboard/finances', icon: '💰' },
    { name: 'إدارة الصلاحيات', href: '/dashboard/users', icon: '👑' },
  ];

  // دمج القائمة بناءً على صلاحية المستخدم
  const currentNavLinks = isMaster ? [...baseNavLinks, ...masterNavLinks] : baseNavLinks;

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo, .font-cairo * { font-family: 'Cairo', sans-serif !important; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: #12151c; }
        ::-webkit-scrollbar-thumb { background: #232936; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: #C5A059; }
      `}} />

      <div className="min-h-screen bg-[#12151c] font-cairo text-white flex overflow-hidden" dir="rtl">

        <aside className="w-64 bg-[#161a22] border-l border-[#232936] hidden md:flex flex-col justify-between shrink-0 h-screen z-20">
          <div>
            <div className="p-6 border-b border-[#232936] flex items-center gap-3">
              <img src="/Logo.png" alt="Wahy" className="w-10 h-10 object-contain" />
              <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
            </div>
            <nav className="p-4 space-y-2">
              {currentNavLinks.map((link) => {
                const isActive = pathname === link.href;
                // تمييز زر إدارة الصلاحيات باللون الأحمر المخصص كما تفضل
                const isUsersLink = link.href === '/dashboard/users';
                
                return (
                  <Link 
                    key={link.href} 
                    href={link.href} 
                    className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all ${isUsersLink ? 'mt-4 ' : ''} ${isActive ? (isUsersLink ? 'bg-red-900/40 text-red-400 border border-red-900' : 'bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 shadow-sm') : (isUsersLink ? 'bg-red-900/20 text-red-400 hover:bg-red-900/30' : 'text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white')}`}
                  >
                    <span>{link.icon}</span> {link.name}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="p-4 border-t border-[#232936]">
            <div className="text-xs text-gray-400 mb-2 text-center truncate">أهلاً، {currentUser}</div>
            <button onClick={handleLogout} className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-600/30 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm">تسجيل خروج 🚪</button>
          </div>
        </aside>

        <div className="flex-1 flex flex-col h-screen overflow-hidden relative">
          <header className="bg-[#161a22] border-b border-[#232936] px-4 md:px-6 py-4 flex justify-between items-center shrink-0 z-30 shadow-sm relative">
            <div className="flex items-center gap-3">
              <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden flex items-center gap-2 text-sm font-bold bg-[#1b212b] text-gray-300 hover:text-white px-3 py-1.5 rounded-lg border border-[#232936] transition-colors shadow-sm">
                <MenuIcon /> القائمة
              </button>
              <h1 className="text-base font-bold text-gray-200 hidden sm:block">النظام الإداري المركزي</h1>
            </div>

            <div className="flex items-center gap-3 sm:gap-4">
              <span className="text-xs text-[#C5A059] bg-[#C5A059]/10 px-3 py-1.5 rounded-full border border-[#C5A059]/20 font-semibold max-w-[120px] truncate hidden sm:block">
                {currentUser}
              </span>

              <div className="relative">
                <button 
                  onClick={() => setIsNotificationsOpen(!isNotificationsOpen)} 
                  className={`relative p-2 transition-colors rounded-full border shadow-sm ${isNotificationsOpen ? 'bg-[#232936] text-white border-[#C5A059]/50' : 'bg-[#1b212b] text-gray-400 hover:text-white border-[#232936]'}`}
                >
                  <BellIcon />
                  {todayTrials.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-[#161a22] px-1">
                      {todayTrials.length}
                    </span>
                  )}
                </button>

                {isNotificationsOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsNotificationsOpen(false)}></div>
                    <div className="absolute top-full left-0 mt-3 w-72 bg-[#1b212b] border border-[#232936] rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-50 overflow-hidden animate-in fade-in slide-in-from-top-4">
                      <div className="p-3 border-b border-[#232936] bg-[#161a22] flex justify-between items-center">
                        <h3 className="font-bold text-sm text-gray-200">مهام اليوم ⚡</h3>
                        <span className="text-xs bg-[#232936] px-2 py-1 rounded text-gray-400">{todayTrials.length} ترايل</span>
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {todayTrials.length > 0 ? (
                          todayTrials.map((trial) => (
                            <Link key={trial.id} href="/dashboard/trials" onClick={() => setIsNotificationsOpen(false)} className="block p-3 border-b border-[#232936] hover:bg-[#232936]/50 transition-colors">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse"></span>
                                <span className="text-sm font-bold text-white truncate">{trial.student_name}</span>
                              </div>
                              <div className="text-xs text-gray-400 mr-4">
                                المعلم: <span className="text-[#C5A059]">{trial.teachers?.full_name || 'غير محدد'}</span>
                                <br/>
                                الموعد: {formatToAMPM(trial.local_time)}
                              </div>
                            </Link>
                          ))
                        ) : (
                          <div className="p-6 text-center text-sm text-gray-500 font-bold">
                            لا توجد ترايلات معلقة اليوم 🎉
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button onClick={() => router.back()} className="bg-[#1b212b] hover:bg-[#232936] text-[#9BA5B5] hover:text-white px-3 py-1.5 rounded-lg border border-[#232936] transition-colors flex items-center gap-2 text-sm font-bold shadow-sm">
                <span className="hidden sm:inline">رجوع</span> <span>🔙</span>
              </button>
            </div>
          </header>

          {isMobileMenuOpen && (
            <div className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm transition-opacity" onClick={() => setIsMobileMenuOpen(false)}></div>
          )}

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
              {currentNavLinks.map((link) => {
                const isActive = pathname === link.href;
                const isUsersLink = link.href === '/dashboard/users';
                return (
                  <Link 
                    key={link.href} 
                    href={link.href} 
                    onClick={() => setIsMobileMenuOpen(false)} 
                    className={`flex items-center gap-3 px-4 py-3 rounded-lg font-bold transition-all ${isUsersLink ? 'mt-4 ' : ''} ${isActive ? (isUsersLink ? 'bg-red-900/40 text-red-400 border border-red-900' : 'bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30') : (isUsersLink ? 'bg-red-900/10 text-red-400 hover:bg-red-900/30 border border-transparent' : 'text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white')}`}
                  >
                    <span>{link.icon}</span> {link.name}
                  </Link>
                );
              })}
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
