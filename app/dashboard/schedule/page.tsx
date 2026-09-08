"use client";

import { useState, useEffect, useMemo } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';

export default function Schedule() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [activeTab, setActiveTab] = useState<'ops' | 'teachers_roster'>('ops');
  
  // صلاحيات وهية المستخدم
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isMaster, setIsMaster] = useState(false);
  const [supervisorsList, setSupervisorsList] = useState<any[]>([]);
  const [selectedSupFilter, setSelectedSupFilter] = useState<string>('all');

  // إعدادات الطي (Collapsible States)
  const [openSections, setOpenSections] = useState({
    conflicts: true,
    overdue: true,
    today: true,
    tomorrow: true,
    radar: true,
    tStats: true,
    tStudents: true,
    tComparison: true
  });

  const toggleSection = (section: keyof typeof openSections) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const toggleAllSections = (state: boolean) => {
    setOpenSections({
      conflicts: state, overdue: state, today: state, tomorrow: state,
      radar: state, tStats: state, tStudents: state, tComparison: state
    });
  };

  // بيانات غرفة العمليات
  const [rawTrials, setRawTrials] = useState<any[]>([]);
  const [rawStudents, setRawStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // حالة نافذة تحديث التاريخ المالي
  const [renewingStudent, setRenewingStudent] = useState<any | null>(null);
  const [newSubDate, setNewSubDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');

  // الإشعارات
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});
  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    initializeUserAndData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initializeUserAndData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setCurrentUserId(user.id);
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single();
    const masterStatus = profile?.role === 'master' || profile?.role === 'admin';
    setIsMaster(masterStatus);

    if (masterStatus) {
      const { data: sups } = await supabase.from('profiles').select('id, full_name').in('role', ['supervisor', 'master', 'admin']);
      if (sups) setSupervisorsList(sups);
    }

    await fetchDashboardData(user.id, masterStatus);
  };

  const fetchDashboardData = async (userId: string, masterStatus: boolean) => {
    let trialsQuery = supabase
      .from('trials')
      .select('*, teachers(full_name, whatsapp_group_link, zoom_link)')
      .eq('status', 'pending')
      .eq('is_deleted', false);

    if (!masterStatus) {
      trialsQuery = trialsQuery.eq('supervisor_id', userId);
    }

    let studentsQuery = supabase
      .from('students')
      .select('*, teachers(full_name, gender, hourly_rate, currency, timesheet_link, zoom_link, whatsapp_group_link)')
      .eq('is_deleted', false);

    if (!masterStatus) {
      studentsQuery = studentsQuery.eq('supervisor_id', userId);
    }

    let teachersQuery = supabase
      .from('teachers')
      .select('*')
      .eq('is_active', true)
      .eq('is_deleted', false)
      .order('full_name');

    if (!masterStatus) {
      teachersQuery = teachersQuery.eq('supervisor_id', userId);
    }

    const [tRes, sRes, teachRes] = await Promise.all([trialsQuery, studentsQuery, teachersQuery]);

    if (tRes.data) setRawTrials(tRes.data);
    if (sRes.data) setRawStudents(sRes.data);
    if (teachRes.data) {
      setTeachers(teachRes.data);
      if (teachRes.data.length > 0 && !selectedTeacherId) {
        setSelectedTeacherId(teachRes.data[0].id);
      }
    }

    setLoading(false);
  };

  const filteredTrials = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawTrials.filter(t => t.supervisor_id === selectedSupFilter);
    }
    return rawTrials;
  }, [rawTrials, isMaster, selectedSupFilter]);

  const filteredStudents = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawStudents.filter(s => s.supervisor_id === selectedSupFilter);
    }
    return rawStudents;
  }, [rawStudents, isMaster, selectedSupFilter]);

  const { overdueTrials, todayTrials, tomorrowTrials, billingStudents, conflicts } = useMemo(() => {
    const today = new Date();
    today.setHours(0,0,0,0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const todayStr = today.toISOString().split('T')[0];
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    const overdue = filteredTrials.filter(t => t.trial_date < todayStr);
    const tToday = filteredTrials.filter(t => t.trial_date === todayStr);
    const tTomorrow = filteredTrials.filter(t => t.trial_date === tomorrowStr);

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

    const activeOnly = filteredStudents.filter(s => s.status === 'active');
    const dueStudents = activeOnly.reduce((acc: any[], student) => {
      const checkDate = student.subscription_date || student.created_at?.split('T')[0];
      if (!checkDate) return acc;
      
      const subDate = new Date(checkDate);
      const nextRenewal = new Date(subDate);
      nextRenewal.setDate(nextRenewal.getDate() + 30);
      
      const currentDate = new Date();
      currentDate.setHours(0,0,0,0);
      nextRenewal.setHours(0,0,0,0);
      
      const diffTime = nextRenewal.getTime() - currentDate.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays <= 5) {
        acc.push({ 
          ...student, 
          diffDays, 
          nextRenewalStr: nextRenewal.toLocaleDateString('en-GB') 
        });
      }
      return acc;
    }, []);

    dueStudents.sort((a, b) => a.diffDays - b.diffDays);

    return { overdueTrials: overdue, todayTrials: tToday, tomorrowTrials: tTomorrow, billingStudents: dueStudents, conflicts: conflictNames };
  }, [filteredTrials, filteredStudents]);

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
    const msg = `Friendly reminder 🌟\nYour trial session is scheduled for today at ${trial.studentTime || trial.student_time || 'your scheduled time'}. Please be ready 5 minutes early!\n\nJoin Link: ${trial.teachers?.zoom_link || 'Zoom Link'}`;
    sendToWhatsApp(msg, trial.family_group_link);
  };

  const handleRemindTeacher = (trial: any) => {
    const msg = `السلام عليكم 🌟\nتذكير بموعد الحصة التجريبية اليوم للطالب/الأسرة: ${trial.student_name}\nالتوقيت لدينا: ${trial.localTime || trial.local_time || 'حسب الجدول'}\nهل أنت مستعد يا بطل؟`;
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
      initializeUserAndData();
    } else {
      showToast('حدث خطأ أثناء تحديث التاريخ', 'error');
    }
  };

  const currentTeacher = useMemo(() => {
    return teachers.find(t => t.id === selectedTeacherId) || teachers[0];
  }, [teachers, selectedTeacherId]);

  const currentTeacherStudents = useMemo(() => {
    if (!currentTeacher) return [];
    return filteredStudents.filter(s => s.teacher_id === currentTeacher.id);
  }, [filteredStudents, currentTeacher]);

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

  const allTeachersWorkload = useMemo(() => {
    return teachers.map(t => {
      const tStudents = filteredStudents.filter(s => s.teacher_id === t.id);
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
  }, [teachers, filteredStudents]);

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

      {/* شريط الترويسة والفلتر التنفيذي للمدير */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-[#161a22] border border-[#232936] p-4 rounded-xl shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">الجدول والمتابعة المركزية 🗓️</h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">غرفة العمليات اليومية ومتابعة حصص وجداول المعلمين</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {isMaster && (
            <div className="flex items-center gap-2 bg-[#0d1015] border border-[#232936] px-3 py-1.5 rounded-lg">
              <span className="text-xs font-bold text-[#C5A059]">عرض بيانات المشرف:</span>
              <select
                value={selectedSupFilter}
                onChange={(e) => setSelectedSupFilter(e.target.value)}
                className="bg-[#0d1015] text-white text-xs font-bold outline-none cursor-pointer border border-[#232936] rounded px-2 py-1"
              >
                <option value="all" className="bg-[#161a22] text-white">كل المشرفين (رؤية شاملة)</option>
                {supervisorsList.map(sup => (
                  <option key={sup.id} value={sup.id} className="bg-[#161a22] text-white">{sup.full_name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={() => toggleAllSections(true)} className="bg-[#232936] hover:bg-[#323b4d] text-gray-300 px-3 py-2 rounded-lg text-xs font-bold transition-colors">
              إظهار الكل
            </button>
            <button onClick={() => toggleAllSections(false)} className="bg-[#232936] hover:bg-[#323b4d] text-gray-300 px-3 py-2 rounded-lg text-xs font-bold transition-colors">
              طي الكل
            </button>
            <button onClick={() => initializeUserAndData()} className="bg-[#1b212b] hover:bg-[#232936] text-[#C5A059] px-3 py-2 rounded-lg border border-[#232936] text-xs font-bold flex items-center gap-1.5 transition-colors">
              🔄 تحديث
            </button>
          </div>
        </div>
      </div>

      <div className="flex bg-[#161a22] border border-[#232936] rounded-lg p-1">
        <button
          onClick={() => setActiveTab('ops')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'ops' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          🚀 العمليات اليومية ({filteredTrials.length} ترايل)
        </button>
        <button
          onClick={() => setActiveTab('teachers_roster')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'teachers_roster' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          👨‍🏫 جدول المعلمين ({filteredStudents.length} طالب)
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-[#C5A059] font-bold text-xl animate-pulse">جاري فحص رادار الأكاديمية...</div>
      ) : (
        <>
          {activeTab === 'ops' && (
            <div className="space-y-6 animate-in fade-in">
              
              {conflicts.length > 0 && (
                <div className="bg-red-900/20 text-red-400 rounded-xl conflict-glow overflow-hidden transition-all duration-300">
                  <div className="p-4 cursor-pointer flex justify-between items-center" onClick={() => toggleSection('conflicts')}>
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">⚠️</span>
                      <h3 className="font-bold">إنذار: تضارب في المواعيد اليوم!</h3>
                    </div>
                    <span className="text-red-400 font-bold">{openSections.conflicts ? '➖' : '➕'}</span>
                  </div>
                  {openSections.conflicts && (
                    <div className="px-4 pb-4 text-sm animate-in fade-in">
                      المعلمون التاليون لديهم أكثر من حصة تجريبية في نفس التوقيت اليوم: <strong>{conflicts.join('، ')}</strong>. يرجى تعديل أحد المواعيد فوراً.
                    </div>
                  )}
                </div>
              )}

              {overdueTrials.length > 0 && (
                <div className="bg-red-950/30 border border-red-900/50 rounded-xl shadow-lg relative overflow-hidden transition-all duration-300">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-red-600"></div>
                  <div className="p-5 cursor-pointer flex justify-between items-center hover:bg-red-900/10" onClick={() => toggleSection('overdue')}>
                    <div>
                      <h2 className="text-lg font-bold text-red-400 flex items-center gap-2">
                        🚨 ترايلات فائتة بحاجة لإغلاق ({overdueTrials.length})
                      </h2>
                      <p className="text-xs text-gray-400 mt-1">هذه الحصص مضى تاريخها ولم يتم تسجيل (نجح أو فشل) لها بعد.</p>
                    </div>
                    <span className="text-red-400 font-bold">{openSections.overdue ? '➖' : '➕'}</span>
                  </div>
                  
                  {openSections.overdue && (
                    <div className="px-5 pb-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in">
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
                            <Link href="/dashboard/trials" className="flex-1 bg-red-600 hover:bg-red-500 text-white text-center py-2 rounded text-xs font-bold transition-colors flex items-center justify-center">
                              إغلاق في الترايلات ➔
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg relative overflow-hidden transition-all duration-300">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                  <div className="p-6 cursor-pointer flex justify-between items-center hover:bg-[#1b212b]" onClick={() => toggleSection('today')}>
                    <h2 className="text-lg font-bold text-emerald-400 flex items-center gap-2">
                      📍 حصص اليوم ({todayTrials.length})
                    </h2>
                    <span className="text-emerald-400 font-bold">{openSections.today ? '➖' : '➕'}</span>
                  </div>
                  
                  {openSections.today && (
                    <div className="px-6 pb-6 animate-in fade-in">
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
                  )}
                </div>

                <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg relative overflow-hidden transition-all duration-300">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
                  <div className="p-6 cursor-pointer flex justify-between items-center hover:bg-[#1b212b]" onClick={() => toggleSection('tomorrow')}>
                    <h2 className="text-lg font-bold text-blue-400 flex items-center gap-2">
                      🗓️ الاستعداد للغد ({tomorrowTrials.length})
                    </h2>
                    <span className="text-blue-400 font-bold">{openSections.tomorrow ? '➖' : '➕'}</span>
                  </div>
                  
                  {openSections.tomorrow && (
                    <div className="px-6 pb-6 animate-in fade-in">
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
                  )}
                </div>
              </div>

              <div className="bg-[#161a22] border border-[#C5A059]/50 rounded-xl shadow-lg relative overflow-hidden transition-all duration-300">
                <div className="absolute top-0 right-0 w-1.5 h-full bg-[#C5A059] shadow-[0_0_10px_rgba(197,160,89,0.5)]"></div>
                <div className="p-6 cursor-pointer flex justify-between items-center hover:bg-[#C5A059]/5" onClick={() => toggleSection('radar')}>
                  <div>
                    <h2 className="text-xl font-bold text-[#C5A059] flex items-center gap-2">
                      💰 رادار تجديد الاشتراكات ({billingStudents.length})
                    </h2>
                    <p className="text-xs text-gray-400 mt-1">طلاب يتبقى على موعد تجديد اشتراكهم الشهري 5 أيام أو أقل.</p>
                  </div>
                  <span className="text-[#C5A059] font-bold">{openSections.radar ? '➖' : '➕'}</span>
                </div>
                
                {openSections.radar && (
                  <div className="px-6 pb-6 animate-in fade-in">
                    {billingStudents.length === 0 ? (
                      <p className="text-gray-500 text-sm py-4">لا توجد تجديدات اشتراك قريبة حالياً.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {billingStudents.map(student => (
                          <div key={student.id} className={`bg-[#0d1015] border p-4 rounded-lg flex flex-col justify-between ${student.diffDays < 0 ? 'border-red-900/50' : 'border-orange-900/50'}`}>
                            <div>
                              <div className="flex justify-between items-start mb-1">
                                <h4 className="font-bold text-white text-sm">{student.student_name || student.full_name}</h4>
                                <span className="text-[10px] text-gray-500">مع: {student.teachers?.full_name}</span>
                              </div>
                              <p className="text-[11px] text-gray-400 mb-2">تاريخ الاشتراك الحالي: {student.subscription_date || student.created_at?.split('T')[0]}</p>
                              
                              <div className="mb-4">
                                <span className={`text-[10px] font-bold px-2 py-1 rounded-md ${student.diffDays < 0 ? 'bg-red-900/40 text-red-400' : 'bg-orange-900/40 text-orange-400'}`}>
                                  {student.diffDays < 0 ? `متأخر ${Math.abs(student.diffDays)} يوم` : `باقي ${student.diffDays} أيام`} (يجدد في {student.nextRenewalStr})
                                </span>
                              </div>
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
                )}
              </div>
            </div>
          )}

          {activeTab === 'teachers_roster' && (
            <div className="space-y-6 animate-in fade-in">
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
                      <option key={t.id} value={t.id} className="bg-[#161a22] text-white">{t.full_name}</option>
                    ))}
                  </select>
                </div>

                {currentTeacher && (
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                    {currentTeacher.timesheet_link && (
                      <a href={currentTeacher.timesheet_link} target="_blank" rel="noreferrer" className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/40 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5">
                        <span>📊</span> فتح شيت المتابعة
                      </a>
                    )}
                    {currentTeacher.zoom_link && (
                      <a href={currentTeacher.zoom_link} target="_blank" rel="noreferrer" className="bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/40 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5">
                        <span>📹</span> رابط زووم الدائم
                      </a>
                    )}
                    {currentTeacher.whatsapp_group_link && (
                      <a href={currentTeacher.whatsapp_group_link} target="_blank" rel="noreferrer" className="bg-[#232936] hover:bg-[#323b4d] text-gray-300 hover:text-white px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5">
                        <span>💬</span> جروب الواتساب
                      </a>
                    )}
                  </div>
                )}
              </div>

              {currentTeacher && (
                <div className="bg-[#161a22] border border-[#232936] rounded-xl overflow-hidden transition-all duration-300">
                  <div className="p-4 cursor-pointer flex justify-between items-center hover:bg-[#1b212b]" onClick={() => toggleSection('tStats')}>
                    <h3 className="font-bold text-sm text-gray-200">إحصائيات المعلم ({currentTeacher.full_name})</h3>
                    <span className="text-gray-400 font-bold">{openSections.tStats ? '➖' : '➕'}</span>
                  </div>
                  {openSections.tStats && (
                    <div className="p-4 pt-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in">
                      <div className="bg-[#0d1015] border border-blue-900/50 p-5 rounded-xl">
                        <div className="text-gray-400 text-xs font-bold mb-1">إجمالي الساعات النشطة شهرياً</div>
                        <div className="text-3xl font-bold text-blue-400">{teacherAnalytics.activeHours.toFixed(1)} <span className="text-xs text-gray-400 font-normal">ساعة</span></div>
                      </div>
                      <div className="bg-[#0d1015] border border-emerald-900/50 p-5 rounded-xl">
                        <div className="text-gray-400 text-xs font-bold mb-1">الطلاب النشطين حالياً</div>
                        <div className="text-3xl font-bold text-emerald-400">{teacherAnalytics.activeCount} <span className="text-xs text-gray-400 font-normal">طالب</span></div>
                      </div>
                      <div className="bg-[#0d1015] border border-orange-900/50 p-5 rounded-xl">
                        <div className="text-gray-400 text-xs font-bold mb-1">الطلاب المتوقفين مؤقتاً</div>
                        <div className="text-3xl font-bold text-orange-400">{teacherAnalytics.pausedCount} <span className="text-xs text-gray-400 font-normal">طالب</span></div>
                      </div>
                      <div className="bg-[#0d1015] border border-[#C5A059]/40 p-5 rounded-xl">
                        <div className="text-gray-400 text-xs font-bold mb-1">مستحقات المعلم التقديرية</div>
                        <div className="text-3xl font-bold text-[#C5A059]">
                          {teacherAnalytics.expectedCost.toFixed(2)} <span className="text-xs text-gray-400 font-normal">{currentTeacher.currency || 'USD'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden transition-all duration-300">
                <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center cursor-pointer hover:bg-[#1b212b]" onClick={() => toggleSection('tStudents')}>
                  <h3 className="font-bold text-sm text-gray-200">
                    قائمة طلاب المعلم: {currentTeacher?.full_name} ({currentTeacherStudents.length})
                  </h3>
                  <span className="text-gray-400 font-bold">{openSections.tStudents ? '➖' : '➕'}</span>
                </div>
                {openSections.tStudents && (
                  <div className="overflow-x-auto animate-in fade-in">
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
                                  <a href={st.family_group_link} target="_blank" rel="noreferrer" className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors inline-block">جروب WhatsApp 💬</a>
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
                )}
              </div>

              <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg transition-all duration-300">
                <div className="p-5 cursor-pointer flex justify-between items-center hover:bg-[#1b212b]" onClick={() => toggleSection('tComparison')}>
                  <h3 className="font-bold text-sm text-gray-200 flex items-center gap-2">
                    <span>📊</span> لوحة مقارنة أحمال المعلمين (لتسكين الطلاب الجدد والترايلات)
                  </h3>
                  <span className="text-gray-400 font-bold">{openSections.tComparison ? '➖' : '➕'}</span>
                </div>
                {openSections.tComparison && (
                  <div className="overflow-x-auto animate-in fade-in">
                    <table className="w-full text-right min-w-[650px] text-xs sm:text-sm border-t border-[#232936]">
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
                          <tr key={t.id} onClick={() => setSelectedTeacherId(t.id)} className={`hover:bg-[#1b212b]/50 cursor-pointer ${selectedTeacherId === t.id ? 'bg-blue-950/30' : ''}`}>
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
                )}
              </div>
            </div>
          )}
        </>
      )}

      {renewingStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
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
                <button type="button" onClick={() => setRenewingStudent(null)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 rounded-lg text-sm">إلغاء خلفية</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
