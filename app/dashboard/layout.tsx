"use client";

import { useEffect, useState, useMemo } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import OneSignalInit from '@/components/OneSignalInit';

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
  const [supabase] = useState(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  ));

  const router = useRouter();
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<string>('جاري التحميل...');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isMaster, setIsMaster] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // States للإشعارات المركزية
  const [todayTrials, setTodayTrials] = useState<any[]>([]);
  const [overdueTrials, setOverdueTrials] = useState<any[]>([]);
  const [dueSubscriptions, setDueSubscriptions] = useState<any[]>([]);
  
  // حفظ تفاصيل التضارب المتطورة (ليست مجرد أسماء بل تفاصيل المشكلة)
  const [conflicts, setConflicts] = useState<{ id: string, message: string }[]>([]);
  
  // State للإشعارات المتجاهلة (المقروءة/المحذوفة محلياً)
  const [dismissedAlerts, setDismissedAlerts] = useState<string[]>([]);

  useEffect(() => {
    checkUser().then((userObj) => {
      if (userObj) {
        const savedDismissed = JSON.parse(localStorage.getItem(`dismissed_alerts_${userObj.id}`) || '[]');
        setDismissedAlerts(savedDismissed);
        fetchNotifications(userObj.id, userObj.isMaster);
      }
    });
    requestNotificationPermission();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!currentUserId) return;
    const interval = setInterval(() => {
      fetchNotifications(currentUserId, isMaster);
    }, 60 * 1000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, isMaster]);

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      await Notification.requestPermission();
    }
  };

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      window.location.replace('/login');
      return null;
    }
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single();
    const masterStatus = profile?.role === 'master' || profile?.role === 'admin';
    
    setIsMaster(masterStatus);
    setCurrentUser(profile?.full_name || 'موظف');
    setCurrentUserId(user.id);
    return { id: user.id, isMaster: masterStatus };
  };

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

  // نحتاج هذه الدالة لمعرفة رقم اليوم الحالي في مصر لمقارنته بجداول schedules
  const getCairoDayNumber = () => {
    const dateStr = new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' });
    return new Date(dateStr).getDay(); // من 0 للأحد إلى 6 للسبت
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

  const fetchNotifications = async (userId: string, masterStatus: boolean) => {
    const todayStr = getCairoDateStr();
    const todayNum = getCairoDayNumber();
    
    let supervisorsMap: Record<string, string> = {};
    if (masterStatus) {
      const { data: profs } = await supabase.from('profiles').select('id, full_name');
      if (profs) {
        profs.forEach(p => { supervisorsMap[p.id] = p.full_name; });
      }
    }
    
    // جلب الترايلات
    let trialsQuery = supabase
      .from('trials')
      .select('id, student_name, trial_date, local_time, teacher_id, supervisor_id, status, teachers(full_name)')
      .eq('status', 'pending')
      .eq('is_deleted', false);
    
    if (!masterStatus) trialsQuery = trialsQuery.eq('supervisor_id', userId);
    
    // جلب الطلاب لاشتراكات التجديد
    let studentsQuery = supabase
      .from('students')
      .select('id, student_name, subscription_date, created_at, supervisor_id, teachers(full_name)')
      .eq('status', 'active')
      .eq('is_deleted', false);
      
    if (!masterStatus) studentsQuery = studentsQuery.eq('supervisor_id', userId);

    // =====================================
    // 🚀 جلب الحصص الثابتة (schedules) النشطة لفحص التضارب
    // =====================================
    let schedulesQuery = supabase
      .from('schedules')
      .select('id, student_id, teacher_id, day_number, time_egypt, teachers(full_name), students(student_name)')
      .eq('is_active', true)
      .eq('day_number', todayNum); // نحتاج حصص اليوم فقط للفحص السريع

    if (!masterStatus) schedulesQuery = schedulesQuery.eq('supervisor_id', userId);

    const [trialsRes, studentsRes, schedulesRes] = await Promise.all([trialsQuery, studentsQuery, schedulesQuery]);

    const trialsData = trialsRes.data || [];
    const studentsData = studentsRes.data || [];
    const schedulesData = schedulesRes.data || [];

    let tToday: any[] = [];
    let tOverdue: any[] = [];
    let discoveredConflicts: { id: string, message: string }[] = [];

    if (trialsData.length > 0) {
      const enrichedTrials = trialsData.map(t => ({
        ...t,
        supervisorName: masterStatus ? (supervisorsMap[t.supervisor_id] || 'غير محدد') : ''
      }));

      tOverdue = enrichedTrials.filter(t => t.trial_date < todayStr);
      tToday = enrichedTrials.filter(t => t.trial_date === todayStr);

      // =====================================
      // 🧠 محرك كشف التضارب الشامل
      // =====================================
      const timeSlots: { [key: string]: { type: string, name: string }[] } = {};

      // 1. تسجيل حصص اليوم الثابتة في الذاكرة لفحص التضارب مع الترايلات
      schedulesData.forEach(s => {
        // time_egypt يأتي بصيغة HH:mm:ss، نقطع الثواني لتصبح HH:mm للمقارنة
        const sTime = s.time_egypt ? s.time_egypt.substring(0, 5) : '';
        if (sTime) {
          const key = `${s.teacher_id}_${sTime}`;
          if (!timeSlots[key]) timeSlots[key] = [];
          timeSlots[key].push({ type: 'حصة ثابتة', name: s.students?.student_name || 'طالب' });
        }
      });

      // 2. فحص الترايلات ضد بعضها وضد الحصص الثابتة
      tToday.forEach(t => {
        const tTime = t.local_time || t.localTime;
        if (tTime) {
          const key = `${t.teacher_id}_${tTime}`;
          
          if (!timeSlots[key]) {
            timeSlots[key] = [];
          } else {
            // هناك تضارب! لنقم بصياغة رسالة واضحة للمشرف
            const existingClass = timeSlots[key][0];
            const teacherName = t.teachers?.full_name || 'المعلم';
            const conflictId = `${t.id}_conflict`;
            
            // التأكد من عدم تكرار نفس رسالة التضارب
            if (!discoveredConflicts.find(c => c.id === conflictId)) {
              discoveredConflicts.push({
                id: conflictId,
                message: `المعلم ${teacherName} لديه تضارب الساعة ${formatToAMPM(tTime)}. ترايل (${t.student_name}) يتعارض مع ${existingClass.type} لـ (${existingClass.name}).`
              });
            }
          }
          // تسجيل الترايل الحالي للفحوصات القادمة
          timeSlots[key].push({ type: 'ترايل', name: t.student_name });
        }
      });
      
      checkAlarms(tToday);
    }

    // حساب اشتراكات الفواتير
    let sDue: any[] = [];
    if (studentsData.length > 0) {
      studentsData.forEach(student => {
        const checkDate = student.subscription_date || student.created_at?.split('T')[0];
        if (checkDate) {
          const nextRenewal = new Date(checkDate);
          nextRenewal.setDate(nextRenewal.getDate() + 30);
          
          const currentDate = new Date();
          currentDate.setHours(0,0,0,0);
          nextRenewal.setHours(0,0,0,0);
          
          const diffTime = nextRenewal.getTime() - currentDate.getTime();
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          
          if (diffDays <= 5) {
            sDue.push({ 
              ...student, 
              diffDays, 
              nextRenewalStr: nextRenewal.toLocaleDateString('en-GB'),
              supervisorName: masterStatus ? (supervisorsMap[student.supervisor_id] || 'غير محدد') : ''
            });
          }
        }
      });
      sDue.sort((a, b) => a.diffDays - b.diffDays);
    }

    setTodayTrials(tToday);
    setOverdueTrials(tOverdue);
    setConflicts(discoveredConflicts);
    setDueSubscriptions(sDue);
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

  const handleDismissAlert = (alertId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const newDismissed = [...dismissedAlerts, alertId];
    setDismissedAlerts(newDismissed);
    localStorage.setItem(`dismissed_alerts_${currentUserId}`, JSON.stringify(newDismissed));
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

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.replace('/login');
  };

  const navLinks = [
    { name: 'الرئيسية', href: '/dashboard', icon: '🏠' },
    { name: 'إدارة الطلاب', href: '/dashboard/students', icon: '🎓' },
    { name: 'إدارة المعلمين', href: '/dashboard/teachers', icon: '👨‍🏫' },
    { name: 'الحصص التجريبية', href: '/dashboard/trials', icon: '📝' },
    { name: 'الجدول والمراسلة', href: '/dashboard/schedule', icon: '🗓️' },
    { name: 'التحليلات والأداء', href: '/dashboard/analytics', icon: '📊' },
    { name: 'الماليات والرواتب', href: '/dashboard/finances', icon: '💰' },
  ];

  // تصفية الإشعارات المعروضة
  const visibleConflicts = conflicts.filter(c => !dismissedAlerts.includes(c.id));
  const visibleOverdue = overdueTrials.filter(t => !dismissedAlerts.includes(`overdue_${t.id}`));
  const visibleSubs = dueSubscriptions.filter(s => !dismissedAlerts.includes(`sub_${s.id}`));
  const visibleToday = todayTrials.filter(t => !dismissedAlerts.includes(`today_${t.id}`));

  const totalImportantAlerts = visibleOverdue.length + visibleConflicts.length + visibleSubs.length;

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo, .font-cairo * { font-family: 'Cairo', sans-serif !important; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: #12151c; }
        ::-webkit-scrollbar-thumb { background: #232936; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: #C5A059; }
        @keyframes alert-pulse { 0% { box-shadow: 0 0 0 0 rgba(239,68,68,0.4); } 70% { box-shadow: 0 0 0 6px rgba(239,68,68,0); } 100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); } }
        .badge-pulse { animation: alert-pulse 2s infinite; }
      `}} />

      {/* تفعيل خدمة إشعارات OneSignal في الخلفية */}
      <OneSignalInit userId={currentUserId || undefined} />

      <div className="min-h-screen bg-[#12151c] font-cairo text-white flex overflow-hidden" dir="rtl">
        
        <aside className="w-64 bg-[#161a22] border-l border-[#232936] hidden md:flex flex-col justify-between shrink-0 h-screen z-20">
          <div>
            <div className="p-6 border-b border-[#232936] flex items-center gap-3">
              <img src="/Logo.png" alt="Wahy" className="w-10 h-10 object-contain" />
              <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">Wahy Academy</h2>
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
                  {totalImportantAlerts > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-[#161a22] px-1 badge-pulse">
                      {totalImportantAlerts}
                    </span>
                  )}
                  {totalImportantAlerts === 0 && visibleToday.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-[#161a22] px-1">
                      {visibleToday.length}
                    </span>
                  )}
                </button>

                {isNotificationsOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsNotificationsOpen(false)}></div>
                    <div className="absolute top-full left-0 mt-3 w-80 sm:w-96 bg-[#1b212b] border border-[#232936] rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-50 overflow-hidden animate-in fade-in slide-in-from-top-4">
                      
                      <div className="p-3 border-b border-[#232936] bg-[#161a22] flex justify-between items-center">
                        <h3 className="font-bold text-sm text-gray-200">الإشعارات والتنبيهات 🔔</h3>
                        <span className={`text-[10px] px-2 py-1 rounded font-bold border ${totalImportantAlerts > 0 ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'}`}>
                          {totalImportantAlerts} مهام حرجة
                        </span>
                      </div>
                      
                      <div className="max-h-[70vh] overflow-y-auto p-2 space-y-2">
                        {visibleConflicts.map(c => (
                          <div key={c.id} className="bg-red-900/10 border border-red-900/30 p-3 rounded-lg flex justify-between items-start hover:border-red-500/50 transition-colors group">
                            <div>
                              <h4 className="text-red-400 font-bold text-xs mb-1 flex items-center gap-1"><span>⚠️</span> تضارب مواعيد!</h4>
                              <p className="text-[11px] text-gray-300 mb-2 leading-relaxed">{c.message}</p>
                              <Link href="/dashboard/schedule" onClick={() => setIsNotificationsOpen(false)} className="text-[10px] text-red-300 hover:text-red-100 underline">الذهاب للجدول للحل ➔</Link>
                            </div>
                            <button onClick={(e) => handleDismissAlert(c.id, e)} className="text-gray-500 hover:text-red-400 p-1 rounded bg-[#161a22] opacity-50 group-hover:opacity-100 transition-all" title="إخفاء من الإشعارات">✖</button>
                          </div>
                        ))}

                        {visibleOverdue.map(t => (
                          <div key={`overdue_${t.id}`} className="bg-orange-900/10 border border-orange-900/30 p-3 rounded-lg flex justify-between items-start hover:border-orange-500/50 transition-colors group">
                            <div className="flex-1 pr-2">
                              <h4 className="text-orange-400 font-bold text-xs mb-1 flex items-center gap-1"><span>🚨</span> ترايل فائت: {t.student_name}</h4>
                              <p className="text-[10px] text-gray-400 mb-1">المعلم: {t.teachers?.full_name || 'غير محدد'}</p>
                              {isMaster && <p className="text-[10px] text-[#C5A059] mb-2 font-bold bg-[#C5A059]/10 px-2 py-0.5 rounded inline-block">المشرف: {t.supervisorName}</p>}
                              <div className="mt-1">
                                <Link href="/dashboard/schedule" onClick={() => setIsNotificationsOpen(false)} className="text-[10px] text-orange-300 hover:text-orange-100 underline">إغلاق الترايل ➔</Link>
                              </div>
                            </div>
                            <button onClick={(e) => handleDismissAlert(`overdue_${t.id}`, e)} className="text-gray-500 hover:text-orange-400 p-1 rounded bg-[#161a22] opacity-50 group-hover:opacity-100 transition-all" title="إخفاء من الإشعارات">✖</button>
                          </div>
                        ))}

                        {visibleSubs.map(s => (
                          <div key={`sub_${s.id}`} className="bg-[#C5A059]/5 border border-[#C5A059]/20 p-3 rounded-lg flex justify-between items-start hover:border-[#C5A059]/50 transition-colors group">
                            <div className="flex-1 pr-2">
                              <h4 className="text-[#C5A059] font-bold text-xs mb-1 flex items-center gap-1"><span>💰</span> اشتراك: {s.student_name}</h4>
                              <p className="text-[10px] text-gray-400 mb-1">
                                <span className={`font-bold ${s.diffDays < 0 ? 'text-red-400' : 'text-orange-400'}`}>
                                  {s.diffDays < 0 ? `متأخر ${Math.abs(s.diffDays)} يوم` : `يستحق خلال ${s.diffDays} أيام`}
                                </span>
                              </p>
                              {isMaster && <p className="text-[10px] text-emerald-400 mb-2 font-bold bg-emerald-900/20 px-2 py-0.5 rounded inline-block">المشرف: {s.supervisorName}</p>}
                              <div className="mt-1">
                                <Link href="/dashboard/schedule" onClick={() => setIsNotificationsOpen(false)} className="text-[10px] text-[#C5A059] hover:text-white underline">الذهاب للرادار ➔</Link>
                              </div>
                            </div>
                            <button onClick={(e) => handleDismissAlert(`sub_${s.id}`, e)} className="text-gray-500 hover:text-[#C5A059] p-1 rounded bg-[#161a22] opacity-50 group-hover:opacity-100 transition-all" title="إخفاء من الإشعارات">✖</button>
                          </div>
                        ))}

                        {visibleToday.length > 0 && (
                          <div className="bg-[#232936]/30 border border-[#232936] p-2 rounded-lg mt-2">
                            <h4 className="text-blue-400 font-bold text-xs mb-2 flex items-center gap-1 px-1"><span>⚡</span> حصص اليوم ({visibleToday.length})</h4>
                            <div className="space-y-1.5">
                              {visibleToday.map(t => (
                                <div key={`today_${t.id}`} className="bg-[#161a22] p-2 rounded border border-[#232936] hover:border-blue-500/50 transition-colors flex justify-between items-center group">
                                  <Link href="/dashboard/trials" onClick={() => setIsNotificationsOpen(false)} className="flex-1 block">
                                    <div className="flex justify-between items-center mb-1">
                                      <span className="text-[11px] font-bold text-white truncate max-w-[120px]">{t.student_name}</span>
                                      <span className="text-[10px] text-[#C5A059]">{formatToAMPM(t.local_time)}</span>
                                    </div>
                                    <div className="text-[9px] text-gray-400">مع: {t.teachers?.full_name || 'غير محدد'}</div>
                                  </Link>
                                  <button onClick={(e) => handleDismissAlert(`today_${t.id}`, e)} className="text-gray-500 hover:text-blue-400 p-1 ml-1 rounded hover:bg-[#1b212b] opacity-0 group-hover:opacity-100 transition-all">✖</button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {totalImportantAlerts === 0 && visibleToday.length === 0 && (
                          <div className="p-8 text-center text-gray-500 font-bold flex flex-col items-center gap-2">
                            <span className="text-4xl mb-2">🎉</span>
                            الرادار نظيف تماماً! <br/> لا توجد مهام أو إشعارات معلقة.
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
                <h2 className="text-lg font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">Wahy Academy</h2>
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
