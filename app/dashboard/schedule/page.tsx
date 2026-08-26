"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Schedule() {
  const router = useRouter();
  const [trials, setTrials] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMaster, setIsMaster] = useState(false);

  useEffect(() => {
    checkUserRole();
    fetchDashboardData();
  }, []);

  const checkUserRole = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (data && data.role === 'master') setIsMaster(true);
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    const { data: trialsData } = await supabase.from('trials').select('*, teachers(full_name)').eq('status', 'pending').order('trial_date', { ascending: true });
    if (trialsData) setTrials(trialsData);

    const { data: studentsData } = await supabase.from('students').select('*, teachers(full_name)').eq('status', 'active').order('sessions_left', { ascending: true });
    if (studentsData) setStudents(studentsData);
    setLoading(false);
  };

  const sendTrialReminder = (studentName: string, teacherName: string, date: string) => {
    const text = `مرحباً بك في أكاديمية وحي 👑%0aنذكرك بموعد حصتك التجريبية مع المعلم/ة: ${teacherName}%0aبتاريخ: ${date}%0aيرجى الاستعداد، وسنرسل لك رابط الدخول قريباً!`;
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const sendRenewalReminder = (studentName: string, sessionsLeft: number) => {
    const text = `مرحباً ${studentName} 👑%0aنود تذكيرك بأن رصيد حصصك الحالي هو (${sessionsLeft} حصص).%0aيرجى تجديد الاشتراك لضمان استمرار رحلتك التعليمية معنا بدون انقطاع!`;
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
        .bg-royal-wall { background-color: #12151c; background-image: repeating-linear-gradient(to right, transparent, transparent 80px, rgba(255, 255, 255, 0.015) 80px, rgba(255, 255, 255, 0.015) 81px), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%); }
      `}} />
      <div className="min-h-screen bg-royal-wall font-cairo text-white flex" dir="rtl">
        
        {/* القائمة الجانبية الموحدة */}
        <aside className="w-64 bg-[#161a22]/95 border-l border-[#232936] backdrop-blur-sm hidden md:flex flex-col justify-between">
          <div>
            <div className="p-6 border-b border-[#232936] flex items-center gap-3">
              <img src="/Logo.png" alt="Wahy Academy" className="w-10 h-10 drop-shadow-[0_2px_5px_rgba(0,0,0,0.5)]" />
              <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
            </div>
            <nav className="p-4 space-y-2">
              <a href="/dashboard" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">الرئيسية</a>
              <a href="/dashboard/students" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">إدارة الطلاب</a>
              <a href="/dashboard/teachers" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">إدارة المعلمين</a>
              <a href="/dashboard/trials" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">الحصص التجريبية</a>
              <a href="/dashboard/schedule" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold shadow-inner">الجدول والمراسلة</a>
              {isMaster && (
                <a href="/dashboard/users" className="flex items-center gap-3 bg-red-900/20 text-red-400 px-4 py-3 rounded-lg border border-red-900/50 font-semibold transition-colors shadow-inner mt-4">👑 إدارة الصلاحيات (ماستر)</a>
              )}
            </nav>
          </div>
          <div className="p-4 border-t border-[#232936]">
            <button onClick={handleLogout} className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-600/30 font-bold px-4 py-3 rounded-xl transition-colors flex items-center justify-center gap-2">تسجيل خروج 🚪</button>
          </div>
        </aside>

        <main className="flex-1 flex flex-col z-10 relative h-screen overflow-hidden">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">الجدول والمراسلة الفورية</h1>
            <button onClick={fetchDashboardData} className="text-[#C5A059] hover:text-white transition-colors text-sm font-bold flex items-center gap-2">تحديث البيانات 🔄</button>
          </header>
          <div className="p-6 md:p-8 space-y-8 overflow-y-auto h-full pb-20">
            {loading ? (
              <div className="text-center text-[#C5A059] font-bold py-10">جاري تحميل مهام اليوم...</div>
            ) : (
              <>
                <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
                  <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-blue-500"></span>
                    <h3 className="font-bold text-white">الترايلات القادمة (تحتاج مراسلة)</h3>
                  </div>
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {trials.length === 0 ? (
                      <p className="text-[#6B7A90] text-sm">لا توجد ترايلات قيد الانتظار حالياً.</p>
                    ) : (
                      trials.map(trial => (
                        <div key={trial.id} className="bg-[#0d1015] border border-[#1b212b] p-4 rounded-lg flex justify-between items-center hover:border-[#C5A059]/50 transition-colors">
                          <div>
                            <h4 className="font-bold text-white mb-1">{trial.student_name}</h4>
                            <p className="text-xs text-[#8E9BAE]">المعلم: {trial.teachers?.full_name}</p>
                            <p className="text-xs text-[#8E9BAE]">التاريخ: {trial.trial_date}</p>
                          </div>
                          <button onClick={() => sendTrialReminder(trial.student_name, trial.teachers?.full_name, trial.trial_date)} className="bg-green-600/20 hover:bg-green-600 text-green-400 hover:text-white border border-green-600/50 px-4 py-2 rounded-lg text-sm font-bold transition-colors">رسالة واتساب 💬</button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
                  <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-orange-500"></span>
                    <h3 className="font-bold text-white">متابعة الطلاب والرصيد</h3>
                  </div>
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {students.length === 0 ? (
                      <p className="text-[#6B7A90] text-sm">لا يوجد طلاب نشطين حالياً.</p>
                    ) : (
                      students.map(student => (
                        <div key={student.id} className="bg-[#0d1015] border border-[#1b212b] p-4 rounded-lg flex justify-between items-center hover:border-[#C5A059]/50 transition-colors">
                          <div>
                            <h4 className="font-bold text-white mb-1">{student.full_name}</h4>
                            <p className="text-xs text-[#8E9BAE]">المعلم: {student.teachers?.full_name}</p>
                            <div className="mt-1">
                              <span className={`text-xs font-bold px-2 py-1 rounded-md ${student.sessions_left <= 2 ? 'bg-red-900/40 text-red-400' : 'bg-[#1b212b] text-gray-300'}`}>الرصيد: {student.sessions_left} حصص</span>
                            </div>
                          </div>
                          <button onClick={() => sendRenewalReminder(student.full_name, student.sessions_left)} className="bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] border border-[#C5A059]/50 px-4 py-2 rounded-lg text-sm font-bold transition-colors">تذكير تجديد 🔔</button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </>
  );
}
