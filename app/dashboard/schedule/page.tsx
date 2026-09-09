"use client";

import { useState, useEffect, useMemo } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';

// خريطة أيام الأسبوع لترتيبها برمجياً (السبت هو البداية)
const WEEK_DAYS = [
  { id: 6, name: 'السبت' },
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الإثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' }
];

export default function Schedule() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [activeTab, setActiveTab] = useState<'ops' | 'teacher_schedule' | 'central_schedule'>('ops');
  
  // صلاحيات وهوية المستخدم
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
  const [rawSchedules, setRawSchedules] = useState<any[]>([]); // الجدول الجديد
  const [loading, setLoading] = useState(true);

  // حالة نافذة تحديث التاريخ المالي
  const [renewingStudent, setRenewingStudent] = useState<any | null>(null);
  const [newSubDate, setNewSubDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');

  // حالة الجدول المركزي
  const [selectedCentralDay, setSelectedCentralDay] = useState<number>(6); 
  const [openHours, setOpenHours] = useState<{ [key: string]: boolean }>({}); 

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
    let trialsQuery = supabase.from('trials').select('*, teachers(full_name, whatsapp_group_link, zoom_link)').eq('status', 'pending').eq('is_deleted', false);
    let studentsQuery = supabase.from('students').select('*, teachers(full_name, gender, hourly_rate, currency, timesheet_link, zoom_link, whatsapp_group_link)').eq('is_deleted', false);
    let teachersQuery = supabase.from('teachers').select('*').eq('is_active', true).eq('is_deleted', false).order('full_name');
    let schedulesQuery = supabase.from('schedules').select('*, students(student_name, timezone), teachers(full_name)').eq('is_active', true);

    if (!masterStatus) {
      trialsQuery = trialsQuery.eq('supervisor_id', userId);
      studentsQuery = studentsQuery.eq('supervisor_id', userId);
      teachersQuery = teachersQuery.eq('supervisor_id', userId);
      schedulesQuery = schedulesQuery.eq('supervisor_id', userId);
    }

    const [tRes, sRes, teachRes, schedRes] = await Promise.all([trialsQuery, studentsQuery, teachersQuery, schedulesQuery]);

    if (tRes.data) setRawTrials(tRes.data);
    if (sRes.data) setRawStudents(sRes.data);
    if (teachRes.data) {
      setTeachers(teachRes.data);
      if (teachRes.data.length > 0 && !selectedTeacherId) {
        setSelectedTeacherId(teachRes.data[0].id);
      }
    }
    if (schedRes.data) setRawSchedules(schedRes.data);

    setLoading(false);
  };

  // --- الفلاتر المركزية المحدثة ---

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

  const filteredSchedules = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawSchedules.filter(s => s.supervisor_id === selectedSupFilter);
    }
    return rawSchedules;
  }, [rawSchedules, isMaster, selectedSupFilter]);

  // التصحيح 1: فلترة المعلمين بناءً على المشرف المختار للمدير لمنع ظهور بيانات فارغة
  const filteredTeachers = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return teachers.filter(t => t.supervisor_id === selectedSupFilter);
    }
    return teachers;
  }, [teachers, isMaster, selectedSupFilter]);

  // التصحيح 2: حل مشكلة علوق القائمة المنسدلة عند تغيير المشرف
  useEffect(() => {
    if (filteredTeachers.length > 0) {
      const currentExists = filteredTeachers.some(t => t.id === selectedTeacherId);
      if (!currentExists) {
        setSelectedTeacherId(filteredTeachers[0].id);
      }
    } else {
      setSelectedTeacherId('');
    }
  }, [filteredTeachers, selectedTeacherId]);

  // --- إحصائيات غرفة العمليات (الرادار) ---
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

  // --- دوال أزرار التواصل والتحديث ---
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

  // --- دوال تحليل المعلمين والجداول ---
  const currentTeacher = useMemo(() => {
    return filteredTeachers.find(t => t.id === selectedTeacherId) || filteredTeachers[0];
  }, [filteredTeachers, selectedTeacherId]);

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

  // التصحيح 3: استخدام filteredTeachers لجدول المقارنات لكي لا تظهر أصفار المشرفين الآخرين
  const allTeachersWorkload = useMemo(() => {
    return filteredTeachers.map(t => {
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
  }, [filteredTeachers, filteredStudents]);

  // دوال الجدول الجديد
  const currentTeacherSchedules = useMemo(() => {
    return filteredSchedules.filter(s => s.teacher_id === selectedTeacherId);
  }, [filteredSchedules, selectedTeacherId]);

  // الجدول المركزي مع التصحيح 4 (حماية ضد الانهيار)
  const centralScheduleByHour = useMemo(() => {
    const daySchedules = filteredSchedules.filter(s => s.day_number === selectedCentralDay);
    const grouped: { [key: string]: any[] } = {};
    daySchedules.forEach(schedule => {
       // حماية: إذا لم يكن هناك وقت مسجل، تخطَ هذه الحصة
      if(!schedule.time_egypt) return;

      const timePrefix = schedule.time_egypt.substring(0, 5); 
      if (!grouped[timePrefix]) grouped[timePrefix] = [];
      grouped[timePrefix].push(schedule);
    });
    return Object.keys(grouped).sort().reduce((acc, key) => {
      acc[key] = grouped[key];
      return acc;
    }, {} as { [key: string]: any[] });
  }, [filteredSchedules, selectedCentralDay]);

  const toggleHourSection = (hour: string) => {
    setOpenHours(prev => ({ ...prev, [hour]: !prev[hour] }));
  };

  const formatTimeAMPM = (time24: string) => {
    if (!time24) return '';
    const [hourStr, minuteStr] = time24.split(':');
    let hour = parseInt(hourStr, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12;
    hour = hour ? hour : 12; 
    return `${hour}:${minuteStr} ${ampm}`;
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

      {/* شريط الترويسة */}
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

      <div className="flex flex-col sm:flex-row bg-[#161a22] border border-[#232936] rounded-lg p-1 gap-1">
        <button
          onClick={() => setActiveTab('ops')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'ops' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          🚀 العمليات اليومية ({filteredTrials.length})
        </button>
        <button
          onClick={() => setActiveTab('teacher_schedule')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'teacher_schedule' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          👨‍🏫 جدول المعلمين
        </button>
        <button
          onClick={() => setActiveTab('central_schedule')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'central_schedule' ? 'bg-emerald-600 text-white shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          🌐 الجدول المركزي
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

          {activeTab === 'teacher_schedule' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="bg-[#161a22] border border-[#232936] p-4 rounded-xl flex items-center gap-3">
                <span className="text-lg">👨‍🏫</span>
                <label className="text-sm font-bold text-gray-300">اختر المعلم:</label>
                <select
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="w-64 bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg text-sm outline-none"
                >
                  {filteredTeachers.map(t => (
                    <option key={t.id} value={t.id}>{t.full_name}</option>
                  ))}
                </select>
              </div>

              {currentTeacher && (
                <div className="bg-[#161a22] border border-[#232936] rounded-xl overflow-hidden mb-6">
                  <div className="p-4 flex justify-between items-center cursor-pointer hover:bg-[#1b212b]" onClick={() => toggleSection('tStats')}>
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

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {WEEK_DAYS.map(day => {
                  const dayClasses = currentTeacherSchedules.filter(s => s.day_number === day.id).sort((a,b) => (a.time_egypt || '').localeCompare(b.time_egypt || ''));
                  
                  return (
                    <div key={day.id} className="bg-[#161a22] border border-[#232936] rounded-xl overflow-hidden flex flex-col">
                      <div className="bg-[#1b212b] p-3 text-center border-b border-[#232936]">
                        <h4 className="font-bold text-[#C5A059]">{day.name}</h4>
                      </div>
                      <div className="p-3 flex-1 flex flex-col gap-2 min-h-[150px]">
                        {dayClasses.length === 0 ? (
                          <div className="flex-1 flex items-center justify-center text-xs text-gray-500">لا توجد حصص</div>
                        ) : (
                          dayClasses.map(cls => (
                            <div key={cls.id} className="bg-[#0d1015] border border-[#232936] p-2.5 rounded-lg hover:border-blue-500/50 transition-colors">
                              <h5 className="font-bold text-white text-xs mb-1 truncate">{cls.students?.student_name}</h5>
                              <div className="flex justify-between items-center text-[10px]">
                                <span className="text-emerald-400 bg-emerald-900/20 px-1.5 py-0.5 rounded">🇪🇬 {formatTimeAMPM(cls.time_egypt)}</span>
                                <span className="text-blue-400 bg-blue-900/20 px-1.5 py-0.5 rounded">🌍 {formatTimeAMPM(cls.student_local_time)}</span>
                              </div>
                              <div className="mt-1 text-[9px] text-gray-500 text-left">{cls.students?.timezone || cls.timezone}</div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'central_schedule' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="flex flex-wrap gap-2 bg-[#161a22] border border-[#232936] p-2 rounded-xl">
                {WEEK_DAYS.map(day => (
                  <button
                    key={day.id}
                    onClick={() => setSelectedCentralDay(day.id)}
                    className={`flex-1 min-w-[80px] py-2 rounded-lg text-sm font-bold transition-colors ${
                      selectedCentralDay === day.id ? 'bg-[#C5A059] text-[#12151c]' : 'bg-[#1b212b] text-gray-400 hover:text-white'
                    }`}
                  >
                    {day.name}
                  </button>
                ))}
              </div>

              <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 min-h-[400px]">
                {Object.keys(centralScheduleByHour).length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-64 text-gray-500">
                    <span className="text-4xl mb-3">📭</span>
                    <p>لا توجد أي حصص مسجلة في هذا اليوم.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(centralScheduleByHour).map(([hour, classes]) => (
                      <div key={hour} className="border border-[#232936] rounded-lg overflow-hidden">
                        <div 
                          className="bg-[#1b212b] p-3 flex justify-between items-center cursor-pointer hover:bg-[#232936] transition-colors"
                          onClick={() => toggleHourSection(hour)}
                        >
                          <div className="flex items-center gap-3">
                            <span className="bg-[#C5A059]/20 text-[#C5A059] font-bold text-sm px-3 py-1 rounded-md border border-[#C5A059]/30">
                              الساعة {formatTimeAMPM(hour)} بتوقيت مصر
                            </span>
                            <span className="text-xs text-gray-400 font-bold bg-[#0d1015] px-2 py-0.5 rounded-full border border-[#232936]">
                              {classes.length} حصص
                            </span>
                          </div>
                          <span className="text-gray-400">{openHours[hour] ? '🔽' : '◀️'}</span>
                        </div>

                        {openHours[hour] && (
                          <div className="p-3 bg-[#0d1015] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 animate-in fade-in">
                            {classes.map(cls => (
                              <div key={cls.id} className="bg-[#161a22] border border-[#232936] p-3 rounded-lg border-r-4 border-r-blue-500">
                                <h5 className="font-bold text-white text-sm truncate">{cls.students?.student_name}</h5>
                                <p className="text-xs text-[#C5A059] mt-1 truncate">المعلم: {cls.teachers?.full_name}</p>
                                <div className="mt-2 flex justify-between items-end">
                                  <span className="text-[10px] text-gray-400">مدة: {cls.duration} دقيقة</span>
                                  <span className="text-[10px] text-blue-400 bg-blue-900/20 px-1.5 py-0.5 rounded">
                                    وقت الطالب: {formatTimeAMPM(cls.student_local_time)} ({cls.timezone || cls.students?.timezone})
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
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
