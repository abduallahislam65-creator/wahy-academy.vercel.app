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
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [isMaster, setIsMaster] = useState(false);

  // بيانات الرادار
  const [todayTrials, setTodayTrials] = useState<any[]>([]);
  const [tomorrowTrials, setTomorrowTrials] = useState<any[]>([]);
  const [billingStudents, setBillingStudents] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // الإشعارات
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});
  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    
    // 1. جلب بيانات المستخدم
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single();
      if (profile) {
        if (profile.role === 'master') setIsMaster(true);
        setCurrentUser(profile.full_name || 'موظف');
      }
    }

    // تجهيز تواريخ اليوم وغداً
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const todayStr = today.toISOString().split('T')[0];
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    // 2. جلب ترايلات اليوم وغداً (قيد الانتظار فقط)
    const { data: trials } = await supabase
      .from('trials')
      .select('*, teachers(full_name, whatsapp_group_link, zoom_link)')
      .in('trial_date', [todayStr, tomorrowStr])
      .eq('status', 'pending');

    if (trials) {
      const tToday = trials.filter(t => t.trial_date === todayStr);
      const tTomorrow = trials.filter(t => t.trial_date === tomorrowStr);
      
      setTodayTrials(tToday);
      setTomorrowTrials(tTomorrow);

      // 🧠 كاشف التضارب (Conflict Detector) - فحص إذا كان المعلم لديه أكثر من ترايل اليوم
      const teacherCounts: { [key: string]: number } = {};
      tToday.forEach(t => {
        const tId = t.teacher_id;
        teacherCounts[tId] = (teacherCounts[tId] || 0) + 1;
      });
      
      const conflictAlerts: string[] = [];
      tToday.forEach(t => {
        if (teacherCounts[t.teacher_id] > 1 && !conflictAlerts.includes(t.teachers?.full_name)) {
          conflictAlerts.push(t.teachers?.full_name);
        }
      });
      setConflicts(conflictAlerts);
    }

    // 3. رادار التجديدات والماليات (للطلاب النشطين فقط)
    const { data: students } = await supabase.from('students').select('*').eq('status', 'active');
    
    if (students) {
      const dueStudents = students.filter(student => {
        if (!student.subscription_date && !student.created_at) return false;
        
        // حساب مبسط: هل اقترب يوم الدفع الشهري؟ (باقي 5 أيام أو أقل)
        const subDate = new Date(student.subscription_date || student.created_at);
        const currentDay = today.getDate();
        const subDay = subDate.getDate();
        
        // حساب الفارق بين يوم اليوم ويوم الاشتراك
        let diff = subDay - currentDay;
        if (diff < 0) diff += 30; // إذا عبرنا الشهر
        
        return diff >= 0 && diff <= 5; 
      });
      setBillingStudents(dueStudents);
    }

    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  // 🚀 دوال المراسلات الذكية
  const sendToWhatsApp = (text: string, link: string) => {
    navigator.clipboard.writeText(text);
    if(link && link.includes('http')) {
      window.open(link, '_blank');
      showToast('تم نسخ الرسالة وفتح الجروب! 🚀', 'success');
    } else {
      showToast('تم النسخ! (لكن رابط الجروب غير مسجل)', 'success');
    }
  };

  const handleRemindFamily = (trial: any) => {
    const msg = `Friendly reminder 🌟\nYour trial session is scheduled for today. Please be ready 5 minutes early!\n\nJoin Link: ${trial.teachers?.zoom_link || 'Zoom Link'}`;
    sendToWhatsApp(msg, trial.family_group_link);
  };

  const handleRemindTeacher = (trial: any) => {
    const msg = `السلام عليكم 🌟\nتذكير بموعد الحصة التجريبية اليوم للطالب/الأسرة: ${trial.student_name}\nهل أنت مستعد يا بطل؟`;
    sendToWhatsApp(msg, trial.teachers?.whatsapp_group_link);
  };

  const handleFeedbackFamily = (trial: any) => {
    const msg = `Hello! 🌟\nWe hope you enjoyed the trial session today with teacher ${trial.teachers?.full_name}.\nHow was it? We would love to hear your feedback!`;
    sendToWhatsApp(msg, trial.family_group_link);
  };

  const handleBillingReminder = (student: any) => {
    const msg = `Hello from Wahy Academy 🌟\nThis is a gentle reminder that your subscription renewal date is approaching. Please let us know if you need any assistance with the payment process.\nThank you!`;
    sendToWhatsApp(msg, student.family_group_link);
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif !important; }
        .bg-royal-wall { background-color: #12151c; background-image: repeating-linear-gradient(to right, transparent, transparent 80px, rgba(255, 255, 255, 0.015) 80px, rgba(255, 255, 255, 0.015) 81px), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%); }
        @keyframes slideInDown { from { transform: translateY(-100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .toast-enter { animation: slideInDown 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        @keyframes pulse-red { 0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); } 70% { box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); } 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); } }
        .conflict-glow { animation: pulse-red 2s infinite; border: 1px solid #ef4444; }
      `}} />

      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm toast-enter flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      <div className="min-h-screen bg-royal-wall font-cairo text-white flex" dir="rtl">
        
        {/* الشريط الجانبي (Sidebar) */}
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
                <a href="/dashboard/users" className="flex items-center gap-3 bg-red-900/20 text-red-400 px-4 py-3 rounded-lg border border-red-900/50 font-semibold transition-colors shadow-inner mt-4">👑 إدارة الصلاحيات</a>
              )}
            </nav>
          </div>
          <div className="p-4 border-t border-[#232936]">
            <div className="text-xs text-gray-500 mb-2 text-center">أهلاً بك، {currentUser}</div>
            <button onClick={handleLogout} className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-600/30 font-bold px-4 py-3 rounded-xl transition-colors flex items-center justify-center gap-2">تسجيل خروج 🚪</button>
          </div>
        </aside>

        <main className="flex-1 flex flex-col z-10 relative h-screen overflow-hidden">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">غرفة العمليات والمراسلة اليومية 🚀</h1>
            <button onClick={fetchDashboardData} className="text-[#C5A059] hover:text-white transition-colors" title="تحديث البيانات">🔄 تحديث</button>
          </header>
          
          <div className="p-4 md:p-8 space-y-6 overflow-y-auto h-full pb-20 scroll-smooth">
            
            {loading ? (
              <div className="text-center py-20 text-[#C5A059] font-bold text-xl animate-pulse">جاري فحص رادار الأكاديمية...</div>
            ) : (
              <>
                {/* 🚨 كاشف التضارب (Conflicts) */}
                {conflicts.length > 0 && (
                  <div className="bg-red-900/20 text-red-400 p-4 rounded-xl conflict-glow flex items-center gap-3">
                    <span className="text-2xl">⚠️</span>
                    <div>
                      <h3 className="font-bold">إنذار: تضارب في المواعيد اليوم!</h3>
                      <p className="text-sm">المعلمون التاليون لديهم أكثر من حصة تجريبية مسجلة في جدول اليوم، يرجى مراجعة تواقيتهم: <strong>{conflicts.join('، ')}</strong></p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  
                  {/* 🟢 رادار اليوم (Today's Radar) */}
                  <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg p-6 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                    <h2 className="text-xl font-bold text-emerald-400 mb-4 flex items-center gap-2">
                      📍 حصص اليوم ({todayTrials.length})
                    </h2>
                    
                    {todayTrials.length === 0 ? (
                      <p className="text-gray-500 text-sm text-center py-4">لا توجد حصص تجريبية قيد الانتظار لهذا اليوم.</p>
                    ) : (
                      <div className="space-y-4">
                        {todayTrials.map(trial => (
                          <div key={trial.id} className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg">
                            <div className="flex justify-between items-start mb-3">
                              <div>
                                <h4 className="font-bold text-white text-lg">{trial.student_name}</h4>
                                <p className="text-sm text-[#C5A059]">المعلم: {trial.teachers?.full_name}</p>
                              </div>
                              <span className="text-xs bg-gray-800 text-gray-300 px-2 py-1 rounded">المادة: {trial.subjects || 'غير محدد'}</span>
                            </div>
                            
                            <div className="grid grid-cols-3 gap-2 mt-4">
                              <button onClick={() => handleRemindFamily(trial)} className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white py-2 rounded text-xs font-bold transition-colors flex flex-col items-center gap-1">
                                <span>🔔</span>تذكير الأسرة
                              </button>
                              <button onClick={() => handleRemindTeacher(trial)} className="bg-orange-600/20 text-orange-400 hover:bg-orange-600 hover:text-white py-2 rounded text-xs font-bold transition-colors flex flex-col items-center gap-1">
                                <span>👨‍🏫</span>تنبيه المعلم
                              </button>
                              <button onClick={() => handleFeedbackFamily(trial)} className="bg-purple-600/20 text-purple-400 hover:bg-purple-600 hover:text-white py-2 rounded text-xs font-bold transition-colors flex flex-col items-center gap-1">
                                <span>⭐</span>رأي الأسرة
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 🟠 رادار الغد (Tomorrow's Radar) */}
                  <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg p-6 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
                    <h2 className="text-xl font-bold text-blue-400 mb-4 flex items-center gap-2">
                      🗓️ الاستعداد للغد ({tomorrowTrials.length})
                    </h2>
                    
                    {tomorrowTrials.length === 0 ? (
                      <p className="text-gray-500 text-sm text-center py-4">لا توجد حصص مجدولة للغد حتى الآن.</p>
                    ) : (
                      <div className="space-y-4">
                        {tomorrowTrials.map(trial => (
                          <div key={trial.id} className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex justify-between items-center">
                            <div>
                              <h4 className="font-bold text-white">{trial.student_name}</h4>
                              <p className="text-xs text-[#C5A059]">المعلم: {trial.teachers?.full_name}</p>
                            </div>
                            <span className="text-xs text-gray-500">{trial.subjects}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>

                {/* 💰 رادار التجديدات (Billing Reminders) */}
                <div className="bg-[#1b212b] border border-[#C5A059]/50 rounded-xl shadow-lg p-6 relative overflow-hidden mt-6">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-[#C5A059] shadow-[0_0_10px_rgba(197,160,89,0.5)]"></div>
                  <h2 className="text-xl font-bold text-[#C5A059] mb-4 flex items-center gap-2">
                    💰 طلاب اقترب موعد تجديد اشتراكهم ({billingStudents.length})
                  </h2>
                  <p className="text-xs text-gray-400 mb-4">هؤلاء الطلاب يتبقى على تجديد اشتراكهم الشهري 5 أيام أو أقل.</p>
                  
                  {billingStudents.length === 0 ? (
                    <p className="text-gray-500 text-sm py-4">لا توجد تجديدات قريبة.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {billingStudents.map(student => (
                        <div key={student.id} className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
                          <div>
                            <h4 className="font-bold text-white mb-1">{student.full_name}</h4>
                            <p className="text-xs text-gray-400 mb-3">تاريخ الاشتراك: {student.subscription_date || student.created_at?.split('T')[0]}</p>
                          </div>
                          <button onClick={() => handleBillingReminder(student)} className="w-full bg-[#C5A059]/20 text-[#C5A059] hover:bg-[#C5A059] hover:text-[#12151c] py-2 rounded text-xs font-bold transition-colors flex justify-center items-center gap-2">
                            <span>💸</span> إرسال تذكير الدفع
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </>
            )}
            
          </div>
        </main>
      </div>
    </>
  );
}
