"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Trials() {
  const router = useRouter();
  const [trials, setTrials] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [isMaster, setIsMaster] = useState(false);

  const [rawMessage, setRawMessage] = useState('');
  const [studentInfo, setStudentInfo] = useState(''); 
  const [subjects, setSubjects] = useState(''); 
  const [trialDay, setTrialDay] = useState('اليوم'); 
  const [studentTime, setStudentTime] = useState(''); 
  const [localTime, setLocalTime] = useState(''); 
  const [teacherId, setTeacherId] = useState('');
  const [trialDate, setTrialDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedMessages, setGeneratedMessages] = useState<any>(null);

  const [subscribingTrial, setSubscribingTrial] = useState<any>(null);
  const [sessionsCount, setSessionsCount] = useState('');
  const [sessionDuration, setSessionDuration] = useState('30');
  const [hourlyRate, setHourlyRate] = useState('');
  const [subscriptionDate, setSubscriptionDate] = useState(new Date().toISOString().split('T')[0]);
  const [accountMessage, setAccountMessage] = useState('');

  // 1️⃣ جلب البيانات الأولية
  useEffect(() => {
    checkUserRole();
    fetchTeachers();
    fetchTrials();
  }, []);

  // 2️⃣ السحر الجديد: حساب التاريخ تلقائياً بناءً على اليوم المختار
  useEffect(() => {
    if (!trialDay) return;

    const today = new Date();
    let targetDate = new Date(today);

    if (trialDay === 'غدًا') {
      targetDate.setDate(today.getDate() + 1);
    } else if (trialDay !== 'اليوم') {
      // خريطة أيام الأسبوع للبرمجة (0 = الأحد، 6 = السبت)
      const daysMap: { [key: string]: number } = {
        'الأحد': 0, 'الإثنين': 1, 'الثلاثاء': 2, 'الأربعاء': 3,
        'الخميس': 4, 'الجمعة': 5, 'السبت': 6
      };
      
      const targetDayNum = daysMap[trialDay];
      if (targetDayNum !== undefined) {
        const currentDayNum = today.getDay();
        let daysToAdd = (targetDayNum - currentDayNum + 7) % 7;
        
        // إذا كان اليوم هو نفس اليوم المختار (لكن لم يختر "اليوم")، نفترض أنه يقصد الأسبوع القادم
        if (daysToAdd === 0) daysToAdd = 7; 
        
        targetDate.setDate(today.getDate() + daysToAdd);
      }
    }

    // تحويل التاريخ إلى صيغة يقبلها التقويم YYYY-MM-DD
    const yyyy = targetDate.getFullYear();
    const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
    const dd = String(targetDate.getDate()).padStart(2, '0');
    
    setTrialDate(`${yyyy}-${mm}-${dd}`);
  }, [trialDay]); // هذه الدالة تعمل فوراً عند تغير اليوم

  const checkUserRole = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (data && data.role === 'master') setIsMaster(true);
    }
  };

  const fetchTeachers = async () => {
    const { data } = await supabase.from('teachers').select('id, full_name').eq('is_active', true);
    if (data) setTeachers(data);
  };

  const fetchTrials = async () => {
    const { data } = await supabase.from('trials').select('*, teachers(full_name)').order('created_at', { ascending: false });
    if (data) setTrials(data);
  };

  // 🧠 الذكاء الاصطناعي
  const handleSmartParse = async () => {
    if (!rawMessage) return alert("يرجى لصق رسالة الترايل أولاً!");
    
    let apiKey = process.env.NEXT_PUBLIC_GROQ_API_KEY;
    if (!apiKey) return alert("مفتاح Groq مفقود! تأكد من إضافته في Vercel باسم NEXT_PUBLIC_GROQ_API_KEY");
    
    apiKey = apiKey.trim();
    setLoading(true);
    
    try {
      const prompt = `
        أنت مساعد ذكي لأكاديمية تعليمية. استخرج البيانات التالية من رسالة الواتساب بدقة.
        يجب أن يكون الرد بصيغة JSON فقط، باستخدام المفاتيح التالية:
        - "studentInfo": أسماء الطلاب وأعمارهم (مثال: Ilsa 10, Zaviyar 7).
        - "subjects": المادة المطلوبة (مثال: قرآن وعربي وإسلاميات).
        - "trialDay": استخرج اليوم المذكور بالضبط كاحد هذه الخيارات فقط (اليوم، غدًا، السبت، الأحد، الإثنين، الثلاثاء، الأربعاء، الخميس، الجمعة).
        - "studentTime": موعد الحصة بتوقيت الطالب (مثال: 4 pm).
        - "localTime": موعد الحصة بتوقيتنا (مثال: 12 صباحا).
        - "teacherName": اسم المعلم المذكور في الرسالة. (إذا لم يذكر اتركه فارغاً).

        نص الرسالة:
        ${rawMessage}
      `;

      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "groq/compound-mini", 
          response_format: { type: "json_object" }, 
          messages: [
            { role: "system", content: "You are a highly accurate JSON data extractor." },
            { role: "user", content: prompt }
          ]
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "تم رفض الطلب من خوادم Groq.");
      }

      const extractedText = data.choices[0].message.content;
      const parsed = JSON.parse(extractedText);

      setStudentInfo(parsed.studentInfo || "");
      setSubjects(parsed.subjects || "");
      setStudentTime(parsed.studentTime || "");
      setLocalTime(parsed.localTime || "");
      
      // هنا عندما يستخرج الذكاء الاصطناعي اليوم، ستعمل الدالة السحرية لتغيير التاريخ فوراً
      if (parsed.trialDay) {
        setTrialDay(parsed.trialDay);
      }

      if (parsed.teacherName) {
        const matched = teachers.find(t => 
          t.full_name.includes(parsed.teacherName) || parsed.teacherName.includes(t.full_name.split(' ')[0])
        );
        if (matched) setTeacherId(matched.id);
      }

      alert("🤖 تمت القراءة والتفريغ وتم ضبط التاريخ تلقائياً! راجع الخانات.");
    } catch (error: any) {
      console.error("خطأ التحليل:", error);
      alert("تعذر التحليل. السبب: " + error.message);
    }
    
    setLoading(false);
  };

  const handleAddTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentInfo || !teacherId) return alert('يرجى إكمال البيانات الأساسية');
    setLoading(true);
    
    const uniqueId = `TR-${Date.now()}`; 
    const selectedTeacher = teachers.find(t => t.id === teacherId);

    const { error } = await supabase.from('trials').insert([{ 
      id: uniqueId, 
      student_name: studentInfo,
      teacher_id: teacherId, 
      trial_date: trialDate, // نستخدم التاريخ الجاهز من التقويم
      status: 'pending' 
    }]);

    if (!error) {
      const translateDay = (arDay: string) => {
        const map: { [key: string]: string } = {
          'اليوم': 'today',
          'غدًا': 'tomorrow',
          'السبت': 'on Saturday',
          'الأحد': 'on Sunday',
          'الإثنين': 'on Monday',
          'الثلاثاء': 'on Tuesday',
          'الأربعاء': 'on Wednesday',
          'الخميس': 'on Thursday',
          'الجمعة': 'on Friday'
        };
        return map[arDay] || 'today';
      };

      const enDay = translateDay(trialDay);

      const teacherMsg = `السلام عليكم ورحمة الله وبركاته،\nيوجد حصة تجريبية جديدة:\nالطلاب: ${studentInfo}\nالمادة: ${subjects}\nيوم الحصة: ${trialDay}\nالموعد بتوقيت الطالب: ${studentTime}\nالموعد بتوقيتنا: ${localTime}\nبالتوفيق!`;
      const familyMsg = `You have been scheduled with teacher ${selectedTeacher?.full_name}, and your session is ${enDay}, in shaa Allah, at ${studentTime} your time. Please join using the permanent link below — this link will be used for all future sessions👇\n[Zoom Link Here]`;
      
      setGeneratedMessages({ teacherMsg, familyMsg });
      fetchTrials();
    } else alert('حدث خطأ أثناء الإضافة.');
    setLoading(false);
  };

  const handleConfirmSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionsCount || !hourlyRate) return alert('يرجى إكمال التفاصيل المالية');
    
    await supabase.from('trials').update({ status: 'success' }).eq('id', subscribingTrial.id);
    
    const msg = `🍀 اسم الأسرة:  ${subscribingTrial.student_name}\n🍀 اسم المعلم : ${subscribingTrial.teachers?.full_name}\n🍀 عدد الحصص :  ${sessionsCount}(شهري)\n🍀 مدة كل حصة : ${sessionDuration} دقيقة\n🍀 سعر الساعه : ${hourlyRate}\n🍀  تاريخ الاشتراك : ${new Date(subscriptionDate).toLocaleDateString('en-GB')}`;
    
    setAccountMessage(msg);
    setSubscribingTrial(null);
    fetchTrials(); 
  };

  const handleFailTrial = async (trialId: string) => {
    if(confirm('هل أنت متأكد أن الترايل لم ينجح؟')) {
      await supabase.from('trials').update({ status: 'failed' }).eq('id', trialId);
      fetchTrials();
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    alert('تم النسخ بنجاح! ✅');
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo, .font-cairo input, .font-cairo textarea, .font-cairo select, .font-cairo button { 
          font-family: 'Cairo', sans-serif !important; 
        }
        .bg-royal-wall { background-color: #12151c; background-image: repeating-linear-gradient(to right, transparent, transparent 80px, rgba(255, 255, 255, 0.015) 80px, rgba(255, 255, 255, 0.015) 81px), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%); }
        
        input[type="date"] { color-scheme: dark; }
        input[type="date"]::-webkit-calendar-picker-indicator {
          filter: invert(1);
          cursor: pointer;
          opacity: 0.8;
          transition: 0.2s;
        }
        input[type="date"]::-webkit-calendar-picker-indicator:hover { opacity: 1; }
      `}} />
      <div className="min-h-screen bg-royal-wall font-cairo text-white flex" dir="rtl">
        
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
              <a href="/dashboard/trials" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold shadow-inner">الحصص التجريبية</a>
              <a href="/dashboard/schedule" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">الجدول والمراسلة</a>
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
            <h1 className="text-xl font-bold text-gray-200">إدارة حصص التجربة والأتمتة</h1>
          </header>
          
          <div className="p-6 md:p-8 space-y-6 overflow-y-auto h-full pb-20">
            
            <div className="bg-gradient-to-r from-[#161a22] to-[#1b212b] border border-blue-900/50 rounded-xl p-6 shadow-[0_0_15px_rgba(59,130,246,0.1)] relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
              <h2 className="text-lg font-bold text-blue-400 mb-3 flex items-center gap-2">
                🤖 المحلل الذكي (Groq Systems)
              </h2>
              <div className="flex flex-col md:flex-row gap-4">
                <textarea 
                  value={rawMessage}
                  onChange={(e) => setRawMessage(e.target.value)}
                  placeholder="انسخ رسالة أ. مصطفى العشوائية هنا... وسيقوم الذكاء الاصطناعي بفهمها وترتيبها في ثانية!"
                  className="w-full h-24 bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-blue-500 resize-none text-sm leading-relaxed"
                />
                <button type="button" onClick={handleSmartParse} disabled={loading} className="md:w-32 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold rounded-lg transition-colors flex flex-col items-center justify-center gap-1 p-2">
                  <span className="text-2xl">⚡</span>
                  <span>{loading ? 'يقرأ...' : 'تحليل سريع'}</span>
                </button>
              </div>
            </div>

            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-6 shadow-lg">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> مراجعة البيانات وتوليد الرسائل المبدئية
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
                
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">يوم الحصة</label>
                  <select value={trialDay} onChange={(e) => setTrialDay(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg appearance-none focus:border-[#C5A059]">
                    <option value="اليوم">اليوم (Today)</option>
                    <option value="غدًا">غدًا (Tomorrow)</option>
                    <option value="السبت">السبت</option>
                    <option value="الأحد">الأحد</option>
                    <option value="الإثنين">الإثنين</option>
                    <option value="الثلاثاء">الثلاثاء</option>
                    <option value="الأربعاء">الأربعاء</option>
                    <option value="الخميس">الخميس</option>
                    <option value="الجمعة">الجمعة</option>
                  </select>
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تاريخ النظام (دقيق 100%)</label>
                  <input type="date" value={trialDate} onChange={(e) => setTrialDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">توقيت الطالب (مثال: 4 pm)</label>
                  <input type="text" value={studentTime} onChange={(e) => setStudentTime(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-[#9BA5B5] px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" dir="ltr" />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">توقيتنا</label>
                  <input type="text" value={localTime} onChange={(e) => setLocalTime(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-[#9BA5B5] px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
                </div>
                
                <div className="col-span-1 md:col-span-4 mt-2">
                  <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg flex items-center justify-center gap-2">
                    <span>💾</span> حجز الترايل وتوليد المراسلات
                  </button>
                </div>
              </form>
            </div>

            {generatedMessages && (
              <div className="bg-[#1b212b] border border-emerald-900/50 rounded-xl p-6 shadow-xl animate-fade-in-up">
                <h2 className="text-lg font-bold text-emerald-400 mb-4 border-b border-emerald-900/30 pb-2">
                  ✅ تم الحفظ! أرسل هذه الرسائل الآن:
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg relative">
                    <h3 className="text-sm font-bold text-[#9BA5B5] mb-2 flex justify-between">
                      رسالة المعلم (جروب العمل)
                      <button onClick={() => copyToClipboard(generatedMessages.teacherMsg)} className="text-emerald-400 hover:text-white">نسخ 📋</button>
                    </h3>
                    <textarea readOnly value={generatedMessages.teacherMsg} className="w-full h-32 bg-transparent text-white text-sm resize-none outline-none" />
                  </div>
                  <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg relative">
                    <h3 className="text-sm font-bold text-[#9BA5B5] mb-2 flex justify-between">
                      رسالة الأسرة (لغة إنجليزية)
                      <button onClick={() => copyToClipboard(generatedMessages.familyMsg)} className="text-emerald-400 hover:text-white">نسخ 📋</button>
                    </h3>
                    <textarea readOnly value={generatedMessages.familyMsg} className="w-full h-32 bg-transparent text-white text-sm resize-none outline-none text-left" dir="ltr" />
                  </div>
                </div>
              </div>
            )}

            {subscribingTrial && (
              <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
                <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-lg shadow-[0_0_30px_rgba(197,160,89,0.3)]">
                  <h2 className="text-xl font-bold text-[#C5A059] mb-4 text-center">تأكيد اشتراك الأسرة 🍀</h2>
                  <p className="text-gray-400 text-sm text-center mb-6">يرجى إدخال بيانات الاتفاق المالي لتوليد رسالة الحسابات</p>
                  
                  <form onSubmit={handleConfirmSubscription} className="space-y-4">
                    <div className="flex gap-4">
                      <div className="w-1/2">
                        <label className="block text-[#9BA5B5] text-sm font-bold mb-2">عدد الحصص شهرياً</label>
                        <input type="number" value={sessionsCount} onChange={(e) => setSessionsCount(e.target.value)} placeholder="مثال: 8" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" required />
                      </div>
                      <div className="w-1/2">
                        <label className="block text-[#9BA5B5] text-sm font-bold mb-2">مدة الحصة (بالدقيقة)</label>
                        <input type="number" value={sessionDuration} onChange={(e) => setSessionDuration(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" required />
                      </div>
                    </div>
                    <div className="flex gap-4">
                      <div className="w-1/2">
                        <label className="block text-[#9BA5B5] text-sm font-bold mb-2">سعر الساعة</label>
                        <input type="text" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} placeholder="مثال: 9$" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg" dir="ltr" required />
                      </div>
                      <div className="w-1/2">
                        <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تاريخ الاشتراك</label>
                        <input type="date" value={subscriptionDate} onChange={(e) => setSubscriptionDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-gray-300 px-4 py-2 rounded-lg" required />
                      </div>
                    </div>
                    
                    <div className="flex gap-3 pt-4 border-t border-[#232936] mt-6">
                      <button type="submit" className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg">إصدار فورم الحسابات</button>
                      <button type="button" onClick={() => setSubscribingTrial(null)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white font-bold py-2 rounded-lg">إلغاء</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {accountMessage && (
              <div className="bg-[#1b212b] border border-[#C5A059]/50 rounded-xl p-6 shadow-xl animate-fade-in-up">
                <h3 className="text-sm font-bold text-[#C5A059] mb-2 flex justify-between">
                  رسالة الحسابات (جاهزة للنسخ)
                  <button onClick={() => copyToClipboard(accountMessage)} className="text-emerald-400 hover:text-white">نسخ الفورم 📋</button>
                </h3>
                <textarea readOnly value={accountMessage} className="w-full h-48 bg-[#0d1015] border border-[#232936] rounded-lg p-4 text-white text-sm resize-none outline-none text-right" />
              </div>
            )}

            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
                <h3 className="font-bold text-[#9BA5B5]">سجل الترايلات وتأكيد الاشتراك</h3>
              </div>
              <div className="p-0 overflow-x-auto">
                <table className="w-full text-right min-w-max">
                  <thead className="bg-[#0d1015] text-[#6B7A90] text-sm">
                    <tr><th className="p-4">اسم الأسرة</th><th className="p-4">المعلم</th><th className="p-4 text-center">الحالة الحالية</th><th className="p-4 text-center">الإجراء المالي</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#232936]">
                    {trials.map((trial) => (
                      <tr key={trial.id} className="hover:bg-[#1b212b]/50">
                        <td className="p-4 font-bold text-white">{trial.student_name}</td>
                        <td className="p-4 text-[#C5A059] font-semibold">{trial.teachers?.full_name}</td>
                        <td className="p-4 text-center">
                          {trial.status === 'pending' && <span className="text-blue-400 text-xs font-bold">في الانتظار</span>}
                          {trial.status === 'success' && <span className="text-emerald-400 text-xs font-bold">نجح الترايل</span>}
                          {trial.status === 'failed' && <span className="text-red-400 text-xs font-bold">لم يشترك</span>}
                        </td>
                        <td className="p-4 flex justify-center gap-2">
                          {trial.status === 'pending' && (
                            <>
                              <button onClick={() => setSubscribingTrial(trial)} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">
                                نجح واشترك 🍀
                              </button>
                              <button onClick={() => handleFailTrial(trial.id)} className="bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-600/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">
                                لم يشترك ❌
                              </button>
                            </>
                          )}
                          {trial.status === 'success' && <span className="text-gray-500 text-xs">تم إرسال الحسابات</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
