// المسار: app/dashboard/schedule/page.tsx
"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Schedule() {
  const [overdueTrials, setOverdueTrials] = useState<any[]>([]); // 👈 ترايلات الأمس وما قبلها التي لم تغلق
  const [todayTrials, setTodayTrials] = useState<any[]>([]);
  const [tomorrowTrials, setTomorrowTrials] = useState<any[]>([]);
  const [billingStudents, setBillingStudents] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // حالة نافذة تحديث التاريخ المالي
  const [renewingStudent, setRenewingStudent] = useState<any | null>(null);
  const [newSubDate, setNewSubDate] = useState(new Date().toISOString().split('T')[0]);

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
    
    const today = new Date();
    today.setHours(0,0,0,0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const todayStr = today.toISOString().split('T')[0];
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    // 1. جلب الترايلات غير المنتهية (pending) لتوزيعها
    const { data: trials } = await supabase
      .from('trials')
      .select('*, teachers(full_name, whatsapp_group_link, zoom_link)')
      .eq('status', 'pending')
      .eq('is_deleted', false);

    if (trials) {
      const overdue = trials.filter(t => t.trial_date < todayStr);
      const tToday = trials.filter(t => t.trial_date === todayStr);
      const tTomorrow = trials.filter(t => t.trial_date === tomorrowStr);
      
      setOverdueTrials(overdue);
      setTodayTrials(tToday);
      setTomorrowTrials(tTomorrow);

      // 🧠 كاشف التضارب الحقيقي (نفس المعلم + نفس التوقيت المحلي اليوم)
      const timeSlots: { [key: string]: number } = {};
      const conflictNames: string[] = [];
      
      tToday.forEach(t => {
        const key = `${t.teacher_id}_${t.local_time}`;
        if (t.local_time) {
          timeSlots[key] = (timeSlots[key] || 0) + 1;
          if (timeSlots[key] > 1 && t.teachers?.full_name && !conflictNames.includes(t.teachers.full_name)) {
            conflictNames.push(t.teachers.full_name);
          }
        }
      });
      setConflicts(conflictNames);
    }

    // 2. رادار التجديدات والماليات (للطلاب النشطين فقط)
    const { data: students } = await supabase.from('students').select('*, teachers(full_name)').eq('status', 'active').eq('is_deleted', false);
    
    if (students) {
      const dueStudents = students.filter(student => {
        const checkDate = student.subscription_date || student.created_at;
        if (!checkDate) return false;
        
        const subDate = new Date(checkDate);
        const currentDay = today.getDate();
        const subDay = subDate.getDate();
        
        let diff = subDay - currentDay;
        if (diff < 0) diff += 30; 
        
        return diff >= 0 && diff <= 5; 
      });
      setBillingStudents(dueStudents);
    }

    setLoading(false);
  };

  // 🚀 دوال المراسلات الذكية
  const sendToWhatsApp = (text: string, link: string) => {
    navigator.clipboard.writeText(text);
    if(link && link.includes('http')) {
      window.open(link, '_blank');
      showToast('تم نسخ الرسالة وفتح الجروب! 🚀', 'success');
    } else {
      showToast('تم النسخ! (رابط الجروب غير مسجل)', 'success');
    }
  };

  const handleRemindFamily = (trial: any) => {
    const msg = `Friendly reminder 🌟\nYour trial session is scheduled for today at ${trial.studentTime || 'your scheduled time'}. Please be ready 5 minutes early!\n\nJoin Link: ${trial.teachers?.zoom_link || 'Zoom Link'}`;
    sendToWhatsApp(msg, trial.family_group_link);
  };

  const handleRemindTeacher = (trial: any) => {
    const msg = `السلام عليكم 🌟\nتذكير بموعد الحصة التجريبية اليوم للطالب/الأسرة: ${trial.student_name}\nالتوقيت لدينا: ${trial.localTime || 'حسب الجدول'}\nهل أنت مستعد يا بطل؟`;
    sendToWhatsApp(msg, trial.teachers?.whatsapp_group_link);
  };

  const handleFeedbackFamily = (trial: any) => {
    const msg = `Hello! 🌟\nWe hope you enjoyed the trial session today with teacher ${trial.teachers?.full_name}.\nHow was it? We would love to hear your feedback!`;
    sendToWhatsApp(msg, trial.family_group_link);
  };

  const handleConfirmTomorrow = (trial: any) => {
    const msg = `Hello 🌟\nThis is a friendly reminder confirming your trial session scheduled for tomorrow, in shaa Allah. We look forward to seeing you!\n\nJoin Link: ${trial.teachers?.zoom_link || 'Zoom Link'}`;
    sendToWhatsApp(msg, trial.family_group_link);
  };

  const handleBillingReminder = (student: any) => {
    const msg = `Hello from Wahy Academy 🌟\nThis is a gentle reminder that your subscription renewal date is approaching. Please let us know if you need any assistance with payment.\nThank you!`;
    sendToWhatsApp(msg, student.family_group_link);
  };

  // تحديث تاريخ الدفع للطالب الآمن
  const handleUpdateSubscriptionDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewingStudent || !newSubDate) return;

    const { error } = await supabase
      .from('students')
      .update({ subscription_date: newSubDate })
      .eq('id', renewingStudent.id);

    if (!error) {
      showToast('تم تحديث تاريخ تجديد الاشتراك بنجاح! 🎉', 'success');
      setRenewingStudent(null);
      fetchDashboardData();
    } else {
      showToast('حدث خطأ أثناء تحديث التاريخ', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes pulse-red { 0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); } 70% { box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); } 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); } }
        .conflict-glow { animation: pulse-red 2s infinite; border: 1px solid #ef4444; }
      `}} />

      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">غرفة العمليات والمراسلة اليومية 🚀</h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">الذاكرة الثانية للمشرف: التنبيهات، المتابعة، والمهام اليومية</p>
        </div>
        <button onClick={fetchDashboardData} className="bg-[#161a22] hover:bg-[#1b212b] text-[#C5A059] px-3.5 py-2 rounded-lg border border-[#232936] text-sm font-bold flex items-center gap-1.5 transition-colors">🔄 تحديث</button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-[#C5A059] font-bold text-xl animate-pulse">جاري فحص رادار الأكاديمية...</div>
      ) : (
        <div className="space-y-6">
          
          {/* 🚨 كاشف التضارب الذكي */}
          {conflicts.length > 0 && (
            <div className="bg-red-900/20 text-red-400 p-4 rounded-xl conflict-glow flex items-center gap-3">
              <span className="text-2xl">⚠️</span>
              <div>
                <h3 className="font-bold">إنذار: تضارب في المواعيد اليوم!</h3>
                <p className="text-sm">المعلمون التاليون لديهم أكثر من حصة تجريبية في نفس التوقيت اليوم: <strong>{conflicts.join('، ')}</strong>. يرجى تعديل أحد المواعيد فوراً.</p>
              </div>
            </div>
          )}

          {/* 🔴 رادار المهام المتأخرة (الذاكرة الفائتة) */}
          {overdueTrials.length > 0 && (
            <div className="bg-red-950/30 border border-red-900/50 rounded-xl shadow-lg p-5 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-red-600"></div>
              <h2 className="text-lg font-bold text-red-400 mb-3 flex items-center gap-2">
                🚨 ترايلات فائتة بحاجة لإغلاق ({overdueTrials.length})
              </h2>
              <p className="text-xs text-gray-400 mb-4">هذه الحصص مضى تاريخها ولم يتم تسجيل (نجح أو فشل) لها بعد.</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {overdueTrials.map(trial => (
                  <div key={trial.id} className="bg-[#0d1015] border border-red-900/30 p-4 rounded-lg flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-bold text-white text-sm">{trial.student_name}</h4>
                        <span className="text-[10px] bg-red-900/40 text-red-400 px-2 py-0.5 rounded">تاريخ: {trial.trial_date}</span>
                      </div>
                      <p className="text-xs text-[#C5A059] mb-3">المعلم: {trial.teachers?.full_name}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => handleFeedbackFamily(trial)} className="flex-1 bg-purple-600/20 hover:bg-purple-600 text-purple-400 hover:text-white py-2 rounded text-xs font-bold transition-colors">
                        متابعة الأسرة ⭐
                      </button>
                      <Link href="/dashboard/trials" className="flex-1 bg-red-600 hover:bg-red-500 text-white text-center py-2 rounded text-xs font-bold transition-colors">
                        إغلاق في الترايلات ➔
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* 🟢 رادار اليوم */}
            <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
              <h2 className="text-lg font-bold text-emerald-400 mb-4 flex items-center gap-2">
                📍 حصص اليوم ({todayTrials.length})
              </h2>
              
              {todayTrials.length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-6">لا توجد حصص تجريبية قيد الانتظار لهذا اليوم.</p>
              ) : (
                <div className="space-y-4">
                  {todayTrials.map(trial => (
                    <div key={trial.id} className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h4 className="font-bold text-white text-base">{trial.student_name}</h4>
                          <p className="text-xs text-[#C5A059] mt-0.5">المعلم: {trial.teachers?.full_name}</p>
                          <p className="text-[11px] text-gray-400 mt-1">توقيت الطالب: {trial.studentTime || 'غير محدد'} | توقيتنا: {trial.localTime || 'غير محدد'}</p>
                        </div>
                        <span className="text-xs bg-gray-800 text-gray-300 px-2 py-1 rounded">{trial.subjects || 'عام'}</span>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-[#232936]">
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

            {/* 🔵 رادار الغد */}
            <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
              <h2 className="text-lg font-bold text-blue-400 mb-4 flex items-center gap-2">
                🗓️ الاستعداد للغد ({tomorrowTrials.length})
              </h2>
              
              {tomorrowTrials.length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-6">لا توجد حصص مجدولة للغد حتى الآن.</p>
              ) : (
                <div className="space-y-4">
                  {tomorrowTrials.map(trial => (
                    <div key={trial.id} className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex justify-between items-center">
                      <div>
                        <h4 className="font-bold text-white text-sm">{trial.student_name}</h4>
                        <p className="text-xs text-[#C5A059] mt-0.5">المعلم: {trial.teachers?.full_name}</p>
                        <p className="text-[11px] text-gray-400 mt-1">الموعد: {trial.studentTime || trial.localTime || 'محدد'}</p>
                      </div>
                      <button onClick={() => handleConfirmTomorrow(trial)} className="bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white px-3 py-2 rounded-lg text-xs font-bold transition-colors">
                        تأكيد الغد 📱
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* 💰 الرادار المالي (Billing & Renewals) */}
          <div className="bg-[#161a22] border border-[#C5A059]/50 rounded-xl shadow-lg p-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-1.5 h-full bg-[#C5A059] shadow-[0_0_10px_rgba(197,160,89,0.5)]"></div>
            <h2 className="text-xl font-bold text-[#C5A059] mb-2 flex items-center gap-2">
              💰 رادار تجديد الاشتراكات ({billingStudents.length})
            </h2>
            <p className="text-xs text-gray-400 mb-4">طلاب يتبقى على موعد تجديد اشتراكهم الشهري 5 أيام أو أقل.</p>
            
            {billingStudents.length === 0 ? (
              <p className="text-gray-500 text-sm py-4">لا توجد تجديدات اشتراك قريبة حالياً.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {billingStudents.map(student => (
                  <div key={student.id} className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="font-bold text-white text-sm">{student.full_name}</h4>
                        <span className="text-[10px] text-gray-500">مع: {student.teachers?.full_name}</span>
                      </div>
                      <p className="text-xs text-gray-400 mb-4">تاريخ الاشتراك الحالي: {student.subscription_date || student.created_at?.split('T')[0]}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => handleBillingReminder(student)} className="flex-1 bg-[#C5A059]/20 text-[#C5A059] hover:bg-[#C5A059] hover:text-[#12151c] py-2 rounded text-xs font-bold transition-colors">
                        تذكير 💸
                      </button>
                      <button onClick={() => { setRenewingStudent(student); setNewSubDate(new Date().toISOString().split('T')[0]); }} className="flex-1 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white py-2 rounded text-xs font-bold transition-colors">
                        تحديث التاريخ ✅
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}

      {/* مودال تحديث تاريخ الاشتراك */}
      {renewingStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-[#C5A059] mb-2">تحديث تاريخ تجديد الاشتراك</h3>
            <p className="text-xs text-gray-400 mb-4">الطالب: {renewingStudent.full_name}</p>
            <form onSubmit={handleUpdateSubscriptionDate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-2">اختر تاريخ الاشتراك الجديد:</label>
                <input 
                  type="date" 
                  value={newSubDate} 
                  onChange={(e) => setNewSubDate(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  required 
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-lg text-sm">حفظ وتجديد</button>
                <button type="button" onClick={() => setRenewingStudent(null)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 rounded-lg text-sm">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
