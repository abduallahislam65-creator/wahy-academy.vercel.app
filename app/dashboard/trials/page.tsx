// المسار: app/dashboard/trials/page.tsx
"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Trials() {
  const [trials, setTrials] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [globalSettings, setGlobalSettings] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [currentUserId, setCurrentUserId] = useState<string>(''); // 👈 بصمة المشرف للحماية الهرمية

  // حالات الفورم والذاكرة
  const [rawMessage, setRawMessage] = useState('');
  const [studentInfo, setStudentInfo] = useState(''); 
  const [subjects, setSubjects] = useState(''); 
  const [trialDay, setTrialDay] = useState('اليوم'); 
  const [studentTime, setStudentTime] = useState(''); 
  const [localTime, setLocalTime] = useState(''); 
  const [teacherId, setTeacherId] = useState('');
  const [trialDate, setTrialDate] = useState('');
  const [familyGroupLink, setFamilyGroupLink] = useState(''); 

  const [loading, setLoading] = useState(false);
  const [generatedMessages, setGeneratedMessages] = useState<any>(null);
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  // حالات الاشتراك
  const [subscribingTrial, setSubscribingTrial] = useState<any>(null);
  const [sessionsCount, setSessionsCount] = useState('');
  const [sessionDuration, setSessionDuration] = useState('30');
  const [hourlyRate, setHourlyRate] = useState('');
  const [subscriptionDate, setSubscriptionDate] = useState(new Date().toISOString().split('T')[0]);
  const [accountMessage, setAccountMessage] = useState('');

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    const draft = localStorage.getItem('wahy_trial_draft');
    if (draft) {
      try {
        const parsed = JSON.parse(draft);
        setRawMessage(parsed.rawMessage || '');
        setStudentInfo(parsed.studentInfo || '');
        setSubjects(parsed.subjects || '');
        setTrialDay(parsed.trialDay || 'اليوم');
        setStudentTime(parsed.studentTime || '');
        setLocalTime(parsed.localTime || '');
        setTeacherId(parsed.teacherId || '');
        setTrialDate(parsed.trialDate || '');
        setFamilyGroupLink(parsed.familyGroupLink || '');
      } catch(e) {}
    }
    fetchInitialData();
  }, []);

  useEffect(() => {
    const draft = { rawMessage, studentInfo, subjects, trialDay, trialDate, studentTime, localTime, teacherId, familyGroupLink };
    localStorage.setItem('wahy_trial_draft', JSON.stringify(draft));
  }, [rawMessage, studentInfo, subjects, trialDay, trialDate, studentTime, localTime, teacherId, familyGroupLink]);

  useEffect(() => {
    if (!trialDay) return;
    const today = new Date();
    let targetDate = new Date(today);
    if (trialDay === 'غدًا') {
      targetDate.setDate(today.getDate() + 1);
    } else if (trialDay !== 'اليوم') {
      const daysMap: { [key: string]: number } = { 'الأحد':0, 'الإثنين':1, 'الثلاثاء':2, 'الأربعاء':3, 'الخميس':4, 'الجمعة':5, 'السبت':6 };
      const targetDayNum = daysMap[trialDay];
      if (targetDayNum !== undefined) {
        const currentDayNum = today.getDay();
        let daysToAdd = (targetDayNum - currentDayNum + 7) % 7;
        if (daysToAdd === 0) daysToAdd = 7; 
        targetDate.setDate(today.getDate() + daysToAdd);
      }
    }
    const yyyy = targetDate.getFullYear();
    const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
    const dd = String(targetDate.getDate()).padStart(2, '0');
    setTrialDate(`${yyyy}-${mm}-${dd}`);
  }, [trialDay]); 

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id);
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      if (profile) setCurrentUser(profile.full_name || 'موظف');
    }
    const { data: tData } = await supabase.from('teachers').select('*').eq('is_active', true);
    if (tData) setTeachers(tData);

    const { data: gData } = await supabase.from('global_settings').select('*').eq('id', 1).single();
    if (gData) setGlobalSettings(gData);

    fetchTrials();
  };

  const fetchTrials = async () => {
    const { data } = await supabase.from('trials').select('*, teachers(full_name, zoom_link, whatsapp_group_link)').order('created_at', { ascending: false });
    if (data) setTrials(data);
  };

  // 💡 الحل الجذري لمشكلة [object Object]: فلتر ذكي يفكك البيانات مهما كان شكلها
  const parseSafeString = (val: any) => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (Array.isArray(val)) {
      return val.map(item => typeof item === 'object' ? Object.values(item).join(' ') : item).join(' و ');
    }
    if (typeof val === 'object') {
      return Object.values(val).join(' - ');
    }
    return String(val);
  };

  // 🛡️ الاتصال الآمن بالسيرفر
  const handleSmartParse = async () => {
    if (!rawMessage) return showToast("يرجى لصق رسالة الترايل أولاً!", "error");
    setLoading(true);
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawMessage })
      });
      
      const parsed = await response.json();
      if (!response.ok) throw new Error(parsed.error || "تعذر الاتصال بالذكاء الاصطناعي");

      // نمرر البيانات عبر الفلتر الذكي قبل وضعها في الحقول
      if(parsed.studentInfo) setStudentInfo(parseSafeString(parsed.studentInfo));
      if(parsed.subjects) setSubjects(parseSafeString(parsed.subjects));
      if(parsed.studentTime) setStudentTime(parseSafeString(parsed.studentTime));
      if(parsed.localTime) setLocalTime(parseSafeString(parsed.localTime));
      if(parsed.trialDay) setTrialDay(parseSafeString(parsed.trialDay));

      if (parsed.teacherName) {
        const safeTeacherName = parseSafeString(parsed.teacherName);
        const matched = teachers.find(t => t.full_name.includes(safeTeacherName) || safeTeacherName.includes(t.full_name.split(' ')[0]));
        if (matched) setTeacherId(matched.id);
      }

      showToast("🤖 تمت القراءة والتفريغ بنجاح!", "success");
    } catch (error: any) {
      showToast("تعذر التحليل: " + error.message, "error");
    }
    setLoading(false);
  };

  const handleAddTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentInfo || !teacherId) return showToast('يرجى إكمال البيانات الأساسية', 'error');
    setLoading(true);
    
    const uniqueId = `TR-${Date.now()}`; 
    const selectedTeacher = teachers.find(t => t.id === teacherId);

    const { error } = await supabase.from('trials').insert([{ 
      id: uniqueId, 
      supervisor_id: currentUserId, // 👈 حفظ بصمة المشرف
      student_name: studentInfo,
      subjects: subjects,
      teacher_id: teacherId, 
      trial_date: trialDate,
      family_group_link: familyGroupLink,
      created_by_user: currentUser,
      status: 'pending' 
    }]);

    if (!error) {
      const translateDay = (d: string) => {
        const m:any = {'اليوم':'today','غدًا':'tomorrow','السبت':'on Saturday','الأحد':'on Sunday','الإثنين':'on Monday','الثلاثاء':'on Tuesday','الأربعاء':'on Wednesday','الخميس':'on Thursday','الجمعة':'on Friday'};
        return m[d] || 'today';
      };

      const zoomLink = selectedTeacher?.zoom_link || '[يرجى إضافة رابط زووم للمعلم]';
      const teacherMsg = `السلام عليكم ورحمة الله وبركاته،\nيوجد حصة تجريبية جديدة:\nالطلاب: ${studentInfo}\nالمادة: ${subjects}\nيوم الحصة: ${trialDay}\nالموعد بتوقيت الطالب: ${studentTime}\nالموعد بتوقيتنا: ${localTime}\nبالتوفيق!`;
      const familyMsg = `You have been scheduled with teacher ${selectedTeacher?.full_name}, and your session is ${translateDay(trialDay)}, in shaa Allah, at ${studentTime} your time. Please join using the permanent link below — this link will be used for all future sessions👇\n${zoomLink}`;
      
      setGeneratedMessages({ teacherMsg, familyMsg, teacherWhatsApp: selectedTeacher?.whatsapp_group_link, familyWhatsApp: familyGroupLink });
      
      localStorage.removeItem('wahy_trial_draft');
      setRawMessage(''); setStudentInfo(''); setSubjects(''); setFamilyGroupLink('');
      showToast('تم حجز الترايل بنجاح!', 'success');
      fetchTrials();
    } else {
      showToast('حدث خطأ أثناء الإضافة.', 'error');
    }
    setLoading(false);
  };

  const sendToWhatsApp = (text: string, link: string) => {
    navigator.clipboard.writeText(text);
    if(link && link.includes('http')) {
      window.open(link, '_blank');
      showToast('تم النسخ وفتح الجروب! 🚀', 'success');
    } else {
      showToast('تم النسخ! (رابط الجروب غير متوفر)', 'success');
    }
  };

  const handleConfirmSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionsCount || !hourlyRate) return showToast('يرجى إكمال التفاصيل المالية', 'error');
    
    const { data: newStudent, error: studentError } = await supabase.from('students').insert([{
      supervisor_id: currentUserId, // 👈 حفظ بصمة المشرف عند تحول الترايل لطالب
      full_name: subscribingTrial.student_name,
      subjects: subscribingTrial.subjects,
      teacher_id: subscribingTrial.teacher_id,
      family_group_link: subscribingTrial.family_group_link,
      status: 'active'
    }]).select().single();

    if(studentError) return showToast('حدث خطأ أثناء إنشاء ملف الطالب', 'error');

    await supabase.from('trials').update({ 
      status: 'success',
      student_id: newStudent.id,
      sessions_count: parseInt(sessionsCount),
      session_duration: parseInt(sessionDuration),
      hourly_rate: parseFloat(hourlyRate),
      subscription_date: subscriptionDate
    }).eq('id', subscribingTrial.id);
    
    const msg = `🍀 اسم الأسرة:  ${subscribingTrial.student_name}\n🍀 اسم المعلم : ${subscribingTrial.teachers?.full_name}\n🍀 عدد الحصص :  ${sessionsCount}(شهري)\n🍀 مدة كل حصة : ${sessionDuration} دقيقة\n🍀 سعر الساعه : ${hourlyRate}\n🍀  تاريخ الاشتراك : ${new Date(subscriptionDate).toLocaleDateString('en-GB')}`;
    
    setAccountMessage(msg);
    setSubscribingTrial(null);
    showToast('تم الاشتراك وإنشاء ملف الطالب بنجاح! 🎉', 'success');
    fetchTrials(); 
  };

  const handleFailTrial = async (trialId: string) => {
    if(confirm('هل أنت متأكد أن الترايل لم ينجح؟')) {
      await supabase.from('trials').update({ status: 'failed' }).eq('id', trialId);
      showToast('تم تحديث الحالة.', 'success');
      fetchTrials();
    }
  };

  const handleDeleteTrial = async (trialId: string) => {
    if(confirm('⚠️ تحذير: هل أنت متأكد من حذف هذا الترايل نهائياً؟')) {
      await supabase.from('trials').delete().eq('id', trialId);
      showToast('تم الحذف بنجاح.', 'success');
      fetchTrials();
    }
  };

  const isOverdue = (dateStr: string) => {
    if(!dateStr) return false;
    const tDate = new Date(dateStr);
    const today = new Date();
    today.setHours(0,0,0,0);
    return tDate < today;
  };

  return (
    <div className="p-4 md:p-6 space-y-6 pb-20 scroll-smooth">
      <style dangerouslySetInnerHTML={{__html: `
        input[type="date"] { color-scheme: dark; }
        input[type="date"]::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.8; transition: 0.2s; }
        input[type="date"]::-webkit-calendar-picker-indicator:hover { opacity: 1; }
        @keyframes slideInDown { from { transform: translateY(-100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .toast-enter { animation: slideInDown 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
      `}} />
      
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm toast-enter flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {/* المحلل الذكي */}
      <div className="bg-gradient-to-r from-[#161a22] to-[#1b212b] border border-blue-900/50 rounded-xl p-6 shadow-[0_0_15px_rgba(59,130,246,0.1)] relative overflow-hidden">
        <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500"></div>
        <h2 className="text-lg font-bold text-blue-400 mb-3 flex items-center gap-2">🤖 المحلل الذكي (Groq Systems)</h2>
        <div className="flex flex-col md:flex-row gap-4">
          <textarea 
            value={rawMessage} onChange={(e) => setRawMessage(e.target.value)}
            placeholder="انسخ رسالة أ. مصطفى هنا... وسيقوم الذكاء الاصطناعي بتفريغها فوراً!"
            className="w-full h-24 bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-blue-500 resize-none text-sm leading-relaxed"
          />
          <button type="button" onClick={handleSmartParse} disabled={loading} className="md:w-32 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold rounded-lg transition-colors flex flex-col items-center justify-center gap-1 p-2">
            <span className="text-2xl">⚡</span><span>{loading ? 'يقرأ...' : 'تحليل سريع'}</span>
          </button>
        </div>
      </div>

      {/* الفورم */}
      <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-6 shadow-lg">
        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> بيانات الترايل (الحفظ التلقائي يعمل 💾)
        </h2>
        <form onSubmit={handleAddTrial} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="col-span-1 md:col-span-2">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">أسماء الطلاب والأعمار</label>
            <input type="text" value={studentInfo} onChange={(e) => setStudentInfo(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" required />
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">المادة المطلوبة</label>
            <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تعيين المعلم</label>
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg appearance-none focus:border-[#C5A059]" required>
              <option value="" disabled>اختر المعلم...</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
          
          <div className="col-span-1 md:col-span-2">
            <label className="block text-emerald-400 text-sm font-bold mb-2">رابط جروب الأسرة (WhatsApp)</label>
            <input type="url" value={familyGroupLink} onChange={(e) => setFamilyGroupLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg focus:outline-none focus:border-emerald-500" dir="ltr" />
          </div>
          
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">يوم الحصة</label>
            <select value={trialDay} onChange={(e) => setTrialDay(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg appearance-none focus:border-[#C5A059]">
              <option value="اليوم">اليوم</option><option value="غدًا">غدًا</option><option value="السبت">السبت</option><option value="الأحد">الأحد</option><option value="الإثنين">الإثنين</option><option value="الثلاثاء">الثلاثاء</option><option value="الأربعاء">الأربعاء</option><option value="الخميس">الخميس</option><option value="الجمعة">الجمعة</option>
            </select>
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تاريخ النظام</label>
            <input type="date" lang="en-GB" value={trialDate} onChange={(e) => setTrialDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">توقيت الطالب</label>
            <input type="text" value={studentTime} onChange={(e) => setStudentTime(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" dir="ltr" />
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">توقيتنا</label>
            <input type="text" value={localTime} onChange={(e) => setLocalTime(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
          </div>
          
          <div className="col-span-1 md:col-span-2">
            <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg flex items-center justify-center gap-2">
              <span>💾</span> حجز الترايل وإنشاء المراسلات
            </button>
          </div>
        </form>
      </div>

      {/* الأتمتة والرسائل */}
      {generatedMessages && (
        <div className="bg-[#1b212b] border border-emerald-900/50 rounded-xl p-6 shadow-xl">
          <h2 className="text-lg font-bold text-emerald-400 mb-4 border-b border-emerald-900/30 pb-2">
            🚀 الأتمتة جاهزة! بضغطة زر أرسل الرسائل:
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
              <h3 className="text-sm font-bold text-[#9BA5B5] mb-2">رسالة المعلم (عربي)</h3>
              <textarea readOnly value={generatedMessages.teacherMsg} className="w-full h-32 bg-transparent text-white text-sm resize-none outline-none mb-3" />
              <button onClick={() => sendToWhatsApp(generatedMessages.teacherMsg, generatedMessages.teacherWhatsApp)} className="w-full bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/50 font-bold py-2 rounded-lg transition-colors">
                نسخ وفتح جروب المعلم 📱
              </button>
            </div>
            <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
              <h3 className="text-sm font-bold text-[#9BA5B5] mb-2">رسالة الأسرة (إنجليزي)</h3>
              <textarea readOnly value={generatedMessages.familyMsg} className="w-full h-32 bg-transparent text-white text-sm resize-none outline-none mb-3 text-left" dir="ltr" />
              <button onClick={() => sendToWhatsApp(generatedMessages.familyMsg, generatedMessages.familyWhatsApp)} className="w-full bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold py-2 rounded-lg transition-colors">
                نسخ وفتح جروب الأسرة 📱
              </button>
            </div>
          </div>
        </div>
      )}

      {/* مودال تأكيد الاشتراك */}
      {subscribingTrial && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-lg shadow-[0_0_30px_rgba(197,160,89,0.3)]">
            <h2 className="text-xl font-bold text-[#C5A059] mb-4 text-center">تأكيد اشتراك الأسرة 🍀</h2>
            <form onSubmit={handleConfirmSubscription} className="space-y-4">
              <div className="flex gap-4">
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">عدد الحصص شهرياً</label>
                  <input type="number" value={sessionsCount} onChange={(e) => setSessionsCount(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" required />
                </div>
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">مدة الحصة</label>
                  <input type="number" value={sessionDuration} onChange={(e) => setSessionDuration(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" required />
                </div>
              </div>
              <div className="flex gap-4">
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">سعر الساعة</label>
                  <input type="number" step="0.5" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" dir="ltr" required />
                </div>
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تاريخ الاشتراك</label>
                  <input type="date" value={subscriptionDate} onChange={(e) => setSubscriptionDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" required />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg">تأكيد الاشتراك</button>
                <button type="button" onClick={() => setSubscribingTrial(null)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white font-bold py-2 rounded-lg">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {accountMessage && (
        <div className="bg-[#1b212b] border border-[#C5A059]/50 rounded-xl p-6 shadow-xl">
          <h3 className="text-sm font-bold text-[#C5A059] mb-2">رسالة الحسابات جاهزة!</h3>
          <textarea readOnly value={accountMessage} className="w-full h-32 bg-[#0d1015] border border-[#232936] rounded-lg p-4 text-white text-sm resize-none outline-none mb-3 text-right" />
          <button onClick={() => sendToWhatsApp(accountMessage, globalSettings?.accounting_whatsapp_link)} className="w-full bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] py-2 rounded-lg font-bold">
            نسخ وفتح جروب الحسابات 💰
          </button>
        </div>
      )}

      {/* جدول الترايلات */}
      <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
        <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
          <h3 className="font-bold text-[#9BA5B5]">سجل الترايلات الحديثة</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right min-w-max text-sm">
            <thead className="bg-[#0d1015] text-[#6B7A90]">
              <tr><th className="p-4">الأسرة / الطالب</th><th className="p-4">المعلم</th><th className="p-4">التاريخ</th><th className="p-4 text-center">الحالة</th><th className="p-4 text-center">الإجراءات</th></tr>
            </thead>
            <tbody className="divide-y divide-[#232936]">
              {trials.map((trial) => {
                const overdue = trial.status === 'pending' && isOverdue(trial.trial_date);
                return (
                  <tr key={trial.id} className="hover:bg-[#1b212b]/50">
                    <td className="p-4">
                      <div className="font-bold text-white">{trial.student_name}</div>
                      <div className="text-xs text-gray-500">بواسطة: {trial.created_by_user || 'غير معروف'}</div>
                    </td>
                    <td className="p-4 text-[#C5A059] font-semibold">{trial.teachers?.full_name}</td>
                    <td className={`p-4 font-semibold ${overdue ? 'text-red-400' : 'text-gray-300'}`}>
                      {trial.trial_date}
                      {overdue && <span className="text-xs block">⚠️ متأخر</span>}
                    </td>
                    <td className="p-4 text-center">
                      {trial.status === 'pending' && <span className="bg-blue-900/40 text-blue-400 px-2 py-1 rounded text-xs font-bold">في الانتظار</span>}
                      {trial.status === 'success' && <span className="bg-emerald-900/40 text-emerald-400 px-2 py-1 rounded text-xs font-bold">اشترك</span>}
                      {trial.status === 'failed' && <span className="bg-red-900/40 text-red-400 px-2 py-1 rounded text-xs font-bold">فشل</span>}
                    </td>
                    <td className="p-4 flex justify-center gap-2">
                      {trial.status === 'pending' && (
                        <>
                          <button onClick={() => setSubscribingTrial(trial)} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors">نجح 🍀</button>
                          <button onClick={() => handleFailTrial(trial.id)} className="bg-orange-600/20 hover:bg-orange-600 text-orange-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors">فشل ❌</button>
                        </>
                      )}
                      <button onClick={() => handleDeleteTrial(trial.id)} className="bg-red-900/20 hover:bg-red-700 text-red-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors">🗑️</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
