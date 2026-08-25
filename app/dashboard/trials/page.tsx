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
  
  // متغيرات النموذج
  const [studentName, setStudentName] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [trialDate, setTrialDate] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTeachers();
    fetchTrials();
  }, []);

  const fetchTeachers = async () => {
    const { data } = await supabase
      .from('teachers')
      .select('id, full_name')
      .eq('is_active', true);
    if (data) setTeachers(data);
  };

  const fetchTrials = async () => {
    const { data } = await supabase
      .from('trials')
      .select('*, teachers(full_name)')
      .order('created_at', { ascending: false });
    if (data) setTrials(data);
  };

  const handleAddTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName || !teacherId || !trialDate) {
      alert('يرجى إكمال جميع البيانات الأساسية');
      return;
    }
    
    setLoading(true);
    // توليد كود زمني فريد للترايل كما خططنا في قاعدة البيانات
    const uniqueId = `TR-${Date.now()}`; 

    const { error } = await supabase
      .from('trials')
      .insert([{ 
        id: uniqueId,
        student_name: studentName, 
        teacher_id: teacherId,
        trial_date: trialDate,
        status: 'pending' // الحالة الافتراضية: قيد الانتظار
      }]);
      
    if (!error) {
      setStudentName('');
      setTeacherId('');
      setTrialDate('');
      fetchTrials();
    } else {
      alert('حدث خطأ أثناء الإضافة.');
      console.error(error);
    }
    setLoading(false);
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
        .bg-royal-wall {
          background-color: #12151c;
          background-image: repeating-linear-gradient(to right, transparent, transparent 80px, rgba(255, 255, 255, 0.015) 80px, rgba(255, 255, 255, 0.015) 81px), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%);
        }
      `}} />
      
      <div className="min-h-screen bg-royal-wall font-cairo text-white flex" dir="rtl">
        
        {/* القائمة الجانبية */}
        <aside className="w-64 bg-[#161a22]/95 border-l border-[#232936] backdrop-blur-sm hidden md:flex flex-col">
          <div className="p-6 border-b border-[#232936] flex items-center gap-3">
            <img src="/Logo.png" alt="Wahy Academy" className="w-10 h-10 drop-shadow-[0_2px_5px_rgba(0,0,0,0.5)]" />
            <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
          </div>
          <nav className="flex-1 p-4 space-y-2">
            <a href="/dashboard" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الرئيسية
            </a>
            <a href="/dashboard/students" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              إدارة الطلاب
            </a>
            <a href="/dashboard/teachers" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              إدارة المعلمين
            </a>
            <a href="/dashboard/trials" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold transition-colors shadow-inner">
              حصص التجربة
            </a>
            <a href="/dashboard/schedule" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الجدول والجلسات
            </a>
          </nav>
        </aside>

        {/* المحتوى الرئيسي */}
        <main className="flex-1 flex flex-col z-10 relative h-screen overflow-hidden">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">إدارة حصص التجربة (الترايلات)</h1>
          </header>

          <div className="p-6 md:p-8 space-y-6 overflow-y-auto h-full pb-20">
            
            {/* بطاقة إضافة ترايل جديد */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-6 shadow-lg">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span>
                تحديد موعد ترايل جديد
              </h2>
              
              <form onSubmit={handleAddTrial} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">اسم الطالب المحتمل</label>
                  <input 
                    type="text" 
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="مثال: يوسف" 
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors"
                    required
                  />
                </div>
                
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">المعلم المقترح</label>
                  <select 
                    value={teacherId}
                    onChange={(e) => setTeacherId(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors appearance-none"
                    required
                  >
                    <option value="" disabled>اختر المعلم...</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تاريخ الترايل</label>
                  <input 
                    type="date" 
                    value={trialDate}
                    onChange={(e) => setTrialDate(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-[#9BA5B5] px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors"
                    required
                  />
                </div>

                <div className="col-span-1">
                  <button 
                    type="submit" 
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg transition-all transform hover:scale-[1.02]"
                  >
                    {loading ? 'جاري الحفظ...' : '+ حجز الترايل'}
                  </button>
                </div>
              </form>
            </div>

            {/* قائمة الترايلات */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
                <h3 className="font-bold text-[#9BA5B5]">سجل الترايلات</h3>
              </div>
              <div className="p-0 overflow-x-auto">
                {trials.length === 0 ? (
                  <div className="p-8 text-center text-[#6B7A90] font-semibold">
                    لا يوجد حصص تجربة مسجلة حالياً.
                  </div>
                ) : (
                  <table className="w-full text-right min-w-max">
                    <thead className="bg-[#0d1015] text-[#6B7A90] text-sm">
                      <tr>
                        <th className="p-4 font-semibold">كود الترايل</th>
                        <th className="p-4 font-semibold">اسم الطالب</th>
                        <th className="p-4 font-semibold">المعلم</th>
                        <th className="p-4 font-semibold">تاريخ الجلسة</th>
                        <th className="p-4 font-semibold text-center">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232936]">
                      {trials.map((trial) => (
                        <tr key={trial.id} className="hover:bg-[#1b212b]/50 transition-colors">
                          <td className="p-4 font-mono text-xs text-[#8E9BAE]">{trial.id}</td>
                          <td className="p-4 font-bold text-white">{trial.student_name}</td>
                          <td className="p-4 text-[#C5A059] font-semibold">{trial.teachers?.full_name}</td>
                          <td className="p-4 text-gray-300">{trial.trial_date}</td>
                          <td className="p-4 text-center">
                            {trial.status === 'pending' && (
                              <span className="bg-blue-900/30 text-blue-400 px-3 py-1 rounded-full text-xs font-bold border border-blue-900/50">في الانتظار</span>
                            )}
                            {trial.status === 'success' && (
                              <span className="bg-emerald-900/30 text-emerald-400 px-3 py-1 rounded-full text-xs font-bold border border-emerald-900/50">نجح واشترك</span>
                            )}
                            {trial.status === 'failed' && (
                              <span className="bg-red-900/30 text-red-400 px-3 py-1 rounded-full text-xs font-bold border border-red-900/50">لم يشترك</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

          </div>
        </main>
      </div>
    </>
  );
}
