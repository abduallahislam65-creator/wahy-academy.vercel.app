// المسار: app/dashboard/schedule/page.tsx
"use client";

import { useState, useEffect, useMemo } from 'react';
import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Schedule() {
  const [activeTab, setActiveTab] = useState<'ops' | 'teachers_roster'>('ops');

  // بيانات غرفة العمليات
  const [overdueTrials, setOverdueTrials] = useState<any[]>([]);
  const [todayTrials, setTodayTrials] = useState<any[]>([]);
  const [tomorrowTrials, setTomorrowTrials] = useState<any[]>([]);
  const [billingStudents, setBillingStudents] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // حالة نافذة تحديث التاريخ المالي
  const [renewingStudent, setRenewingStudent] = useState<any | null>(null);
  const [newSubDate, setNewSubDate] = useState(new Date().toISOString().split('T')[0]);

  // بيانات جدول المعلمين المركزي
  const [teachers, setTeachers] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');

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

    // 1. جلب الترايلات غير المنتهية (pending)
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

      // كاشف التضارب
      const timeSlots: { [key: string]: number } = {};
      const conflictNames: string[] = [];
      
      tToday.forEach(t => {
        const key = `${t.teacher_id}_${t.local_time || t.localTime}`;
        if (t.local_time || t.localTime) {
          timeSlots[key] = (timeSlots[key] || 0) + 1;
          if (timeSlots[key] > 1 && t.teachers?.full_name && !conflictNames.includes(t.teachers.full_name)) {
            conflictNames.push(t.teachers.full_name);
          }
        }
      });
      setConflicts(conflictNames);
    }

    // 2. جلب جميع الطلاب النشطين وغير المحذوفين
    const { data: students } = await supabase
      .from('students')
      .select('*, teachers(full_name, gender, hourly_rate, currency, spreadsheet_link, zoom_link, whatsapp_group_link)')
      .eq('is_deleted', false);
    
    if (students) {
      setAllStudents(students);

      // رادار التجديدات للطلاب النشطين فقط
      const activeOnly = students.filter(s => s.status === 'active');
      const dueStudents = activeOnly.filter(student => {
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

    // 3. جلب قائمة المعلمين للجدول المركزي
    const { data: tData } = await supabase
      .from('teachers')
      .select('*')
      .eq('is_active', true)
      .eq('is_deleted', false)
      .order('full_name');
    
    if (tData) {
      setTeachers(tData);
      if (tData.length > 0 && !selectedTeacherId) {
        setSelectedTeacherId(tData[0].id);
      }
    }

    setLoading(false);
  };

  // دوال المراسلات الذكية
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

  // 👈 حسابات جدول المعلم المختار
  const currentTeacher = useMemo(() => {
    return teachers.find(t => t.id === selectedTeacherId) || teachers[0];
  }, [teachers, selectedTeacherId]);

  const currentTeacherStudents = useMemo(() => {
    if (!currentTeacher) return [];
    return allStudents.filter(s => s.teacher_id === currentTeacher.id);
  }, [allStudents, currentTeacher]);

  const teacherAnalytics = useMemo(() => {
    let activeHours = 0;
    let activeCount = 0;
    let pausedCount = 0;
    let stoppedCount = 0;

    currentTeacherStudents.forEach(st => {
      const hrs = (st.sessions_count || 0) * (st.session_duration || 0) / 60;
      if (st.status === 'active') {
        activeHours += hrs;
        activeCount++;
      } else if (st.status === 'paused') {
        pausedCount++;
      } else if (st.status === 'stopped') {
        stoppedCount++;
      }
    });

    const expectedCost = activeHours * (currentTeacher?.hourly_rate || 0);

    return { activeHours, activeCount, pausedCount, stoppedCount, expectedCost };
  }, [currentTeacherStudents, currentTeacher]);

  // 👈 نظرة عامة على أحمال جميع المعلمين
  const allTeachersWorkload = useMemo(() => {
    return teachers.map(t => {
      const tStudents = allStudents.filter(s => s.teacher_id === t.id);
      let hours = 0;
      let activeStudents = 0;
      tStudents.forEach(s => {
        if (s.status === 'active') {
          hours += (s.sessions_count || 0) * (s.session_duration || 0) / 60;
          activeStudents++;
        }
      });
      return {
        ...t,
        activeHours: hours,
        activeCount: activeStudents,
        totalAssigned: tStudents.length
      };
    }).sort((a, b) => b.activeHours - a.activeHours);
  }, [teachers, allStudents]);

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

      {/* شريط الترويسة وأزرار التبويبات */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">الجدول والمتابعة المركزية 🗓️</h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">غرفة العمليات اليومية ومتابعة حصص وجداول المعلمين</p>
        </div>
        <button onClick={fetchDashboardData} className="bg-[#161a22] hover:bg-[#1b212b] text-[#C5A059] px-3.5 py-2 rounded-lg border border-[#232936] text-sm font-bold flex items-center gap-1.5 transition-colors">
          🔄 تحديث البيانات
        </button>
      </div>

      {/* أزرار التنقل بين التبويبات */}
      <div className="flex bg-[#161a22] border border-[#232936] rounded-lg p-1">
        <button
          onClick={() => setActiveTab('ops')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'ops' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          🚀 غرفة العمليات والمراسلات اليومية
        </button>
        <button
          onClick={() => setActiveTab('teachers_roster')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'teachers_roster' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          👨‍🏫 جدول المعلمين والطلاب المركزي
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-[#C5A059] font-bold text-xl animate-pulse">جاري فحص رادار الأكاديمية...</div>
      ) : (
        <>
          {/* ================= 1. غرفة العمليات اليومية ================= */}
          {activeTab === 'ops' && (
            <div className="space-y-6 animate-in fade-in">
              {/* إنذار التضارب */}
              {conflicts.length > 0 && (
                <div className="bg-red-900/20 text-red-400 p-4 rounded-xl conflict-glow flex items-center gap-3">
                  <span className="text-2xl">⚠️</span>
                  <div>
                    <h3 className="font-bold">إنذار: تضارب في المواعيد اليوم!</h3>
                    <p className="text-sm">المعلمون التاليون لديهم أكثر من حصة تجريبية في نفس التوقيت اليوم: <strong>{conflicts.join('، ')}</strong>. يرجى تعديل أحد المواعيد فوراً.</p>
                  </div>
                </div>
              )}

              {/* رادار المهام المتأخرة */}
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

              {/* حصص اليوم والغد */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* رادار اليوم */}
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
                              <p className="text-[11px] text-gray-400 mt-1">توقيت الطالب: {trial.studentTime || trial.student_time || 'غير محدد'} | توقيتنا: {trial.localTime || trial.local_time || 'غير محدد'}</p>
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

                {/* رادار الغد */}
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

              {/* رادار تجديد الاشتراكات */}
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
                            <h4 className="font-bold text-white text-sm">{student.student_name || student.full_name}</h4>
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

          {/* ================= 2. جدول المعلمين المركزي ================= */}
          {activeTab === 'teachers_roster' && (
            <div className="space-y-6 animate-in fade-in">
              {/* شريط اختيار المعلم */}
              <div className="bg-[#161a22] border border-[#232936] p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <span className="text-lg">👨‍🏫</span>
                  <label className="text-xs sm:text-sm font-bold text-gray-300 whitespace-nowrap">اختر المعلم لعرض جدوله:</label>
                  <select
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="flex-1 sm:w-64 bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-blue-500"
                  >
                    {teachers.map(t => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>

                {/* أزرار الوصول السريع للمعلم */}
                {currentTeacher && (
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                    {currentTeacher.spreadsheet_link && (
                      <a
                        href={currentTeacher.spreadsheet_link}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/40 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                      >
                        <span>📊</span> فتح شيت المتابعة
                      </a>
                    )}
                    {currentTeacher.zoom_link && (
                      <a
                        href={currentTeacher.zoom_link}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/40 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                      >
                        <span>📹</span> رابط زووم الدائم
                      </a>
                    )}
                    {currentTeacher.whatsapp_group_link && (
                      <a
                        href={currentTeacher.whatsapp_group_link}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-[#232936] hover:bg-[#323b4d] text-gray-300 hover:text-white px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                      >
                        <span>💬</span> جروب الواتساب
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* بطاقات المؤشرات للمعلم المختار */}
              {currentTeacher && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-[#161a22] border border-blue-900/50 p-5 rounded-xl">
                    <div className="text-gray-400 text-xs font-bold mb-1">إجمالي الساعات النشطة شهرياً</div>
                    <div className="text-3xl font-bold text-blue-400">{teacherAnalytics.activeHours.toFixed(1)} <span className="text-xs text-gray-400 font-normal">ساعة</span></div>
                  </div>
                  <div className="bg-[#161a22] border border-emerald-900/50 p-5 rounded-xl">
                    <div className="text-gray-400 text-xs font-bold mb-1">الطلاب النشطين حالياً</div>
                    <div className="text-3xl font-bold text-emerald-400">{teacherAnalytics.activeCount} <span className="text-xs text-gray-400 font-normal">طالب</span></div>
                  </div>
                  <div className="bg-[#161a22] border border-orange-900/50 p-5 rounded-xl">
                    <div className="text-gray-400 text-xs font-bold mb-1">الطلاب المتوقفين مؤقتاً</div>
                    <div className="text-3xl font-bold text-orange-400">{teacherAnalytics.pausedCount} <span className="text-xs text-gray-400 font-normal">طالب</span></div>
                  </div>
                  <div className="bg-[#161a22] border border-[#C5A059]/40 p-5 rounded-xl">
                    <div className="text-gray-400 text-xs font-bold mb-1">مستحقات المعلم التقديرية</div>
                    <div className="text-3xl font-bold text-[#C5A059]">
                      {teacherAnalytics.expectedCost.toFixed(2)} <span className="text-xs text-gray-400 font-normal">{currentTeacher.currency || 'USD'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* جدول طلاب المعلم التفصيلي */}
              <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden">
                <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
                  <h3 className="font-bold text-sm text-gray-200">
                    قائمة طلاب المعلم: {currentTeacher?.full_name} ({currentTeacherStudents.length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right min-w-[700px] text-xs sm:text-sm">
                    <thead className="bg-[#0d1015] text-[#6B7A90]">
                      <tr>
                        <th className="p-4">اسم الطالب / الأسرة</th>
                        <th className="p-4 text-center">المادة</th>
                        <th className="p-4 text-center">الحصص (شهري)</th>
                        <th className="p-4 text-center">مدة الحصة</th>
                        <th className="p-4 text-center">الساعات الإجمالية</th>
                        <th className="p-4 text-center">حالة الاشتراك</th>
                        <th className="p-4 text-center">التواصل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232936]">
                      {currentTeacherStudents.map((st) => {
                        const hours = ((st.sessions_count || 0) * (st.session_duration || 0)) / 60;
                        return (
                          <tr key={st.id} className="hover:bg-[#1b212b]/50">
                            <td className="p-4 font-bold text-white">
                              {st.student_name}
                              {st.age && <span className="text-[10px] text-gray-400 font-normal mr-2">({st.age} سنة)</span>}
                            </td>
                            <td className="p-4 text-center text-gray-300">{st.subjects || 'عام'}</td>
                            <td className="p-4 text-center text-blue-400 font-bold">{st.sessions_count || 0}</td>
                            <td className="p-4 text-center text-gray-300">{st.session_duration || 0} دقيقة</td>
                            <td className="p-4 text-center text-emerald-400 font-bold">{hours.toFixed(1)} س</td>
                            <td className="p-4 text-center">
                              <span className={`px-2.5 py-1 rounded text-xs font-bold border ${
                                st.status === 'active' ? 'bg-emerald-900/30 text-emerald-400 border-emerald-900/50' :
                                st.status === 'paused' ? 'bg-orange-900/30 text-orange-400 border-orange-900/50' :
                                'bg-red-900/30 text-red-400 border-red-900/50'
                              }`}>
                                {st.status === 'active' ? 'نشط 🟢' : st.status === 'paused' ? 'متوقف 🟠' : 'منسحب 🔴'}
                              </span>
                            </td>
                            <td className="p-4 text-center">
                              {st.family_group_link ? (
                                <a
                                  href={st.family_group_link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors inline-block"
                                >
                                  جروب WhatsApp 💬
                                </a>
                              ) : (
                                <span className="text-gray-500 text-xs">غير مسجل</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {currentTeacherStudents.length === 0 && (
                    <div className="p-8 text-center text-gray-500 text-sm">
                      لا يوجد طلاب مسجلين لهذا المعلم حالياً.
                    </div>
                  )}
                </div>
              </div>

              {/* لوحة المقارنة الشاملة لضغط العمل على جميع المعلمين */}
              <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-5">
                <h3 className="font-bold text-sm text-gray-200 mb-4 flex items-center gap-2">
                  <span>📊</span> لوحة مقارنة أحمال المعلمين (لتسكين الطلاب الجدد والترايلات)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-right min-w-[650px] text-xs sm:text-sm">
                    <thead className="bg-[#0d1015] text-[#6B7A90]">
                      <tr>
                        <th className="p-3">اسم المعلم</th>
                        <th className="p-3 text-center">سعر الساعة</th>
                        <th className="p-3 text-center">الطلاب النشطين</th>
                        <th className="p-3 text-center">إجمالي الساعات النشطة</th>
                        <th className="p-3 text-center">إجمالي الطلاب المسندين</th>
                        <th className="p-3 text-center">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232936]">
                      {allTeachersWorkload.map((t) => (
                        <tr
                          key={t.id}
                          onClick={() => setSelectedTeacherId(t.id)}
                          className={`hover:bg-[#1b212b]/50 cursor-pointer ${selectedTeacherId === t.id ? 'bg-blue-950/30' : ''}`}
                        >
                          <td className="p-3 font-bold text-white">{t.full_name}</td>
                          <td className="p-3 text-center text-gray-300">{t.hourly_rate} {t.currency}</td>
                          <td className="p-3 text-center text-emerald-400 font-bold">{t.activeCount}</td>
                          <td className="p-3 text-center text-blue-400 font-bold">{t.activeHours.toFixed(1)} س</td>
                          <td className="p-3 text-center text-gray-300">{t.totalAssigned}</td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              t.activeHours > 40 ? 'bg-red-900/30 text-red-400' :
                              t.activeHours > 20 ? 'bg-orange-900/30 text-orange-400' :
                              'bg-emerald-900/30 text-emerald-400'
                            }`}>
                              {t.activeHours > 40 ? 'ممتلئ' : t.activeHours > 20 ? 'متوسط' : 'متاح للتسكين 🟢'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* مودال تجديد الاشتراك */}
      {renewingStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-[#C5A059] mb-2">تحديث تاريخ تجديد الاشتراك</h3>
            <p className="text-xs text-gray-400 mb-4">الطالب: {renewingStudent.student_name || renewingStudent.full_name}</p>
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
