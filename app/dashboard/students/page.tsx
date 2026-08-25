"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

// تهيئة الاتصال بقاعدة البيانات
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Students() {
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  
  // متغيرات نموذج الإضافة
  const [fullName, setFullName] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [sessionsLeft, setSessionsLeft] = useState(0);
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(false);

  // جلب البيانات عند فتح الصفحة
  useEffect(() => {
    fetchTeachers();
    fetchStudents();
  }, []);

  // دالة لجلب المعلمين (لكي نضعهم في قائمة الاختيار)
  const fetchTeachers = async () => {
    const { data } = await supabase
      .from('teachers')
      .select('id, full_name')
      .eq('is_active', true); // جلب المعلمين النشطين فقط
    if (data) setTeachers(data);
  };

  // دالة لجلب الطلاب مع أسماء معلميهم
  const fetchStudents = async () => {
    const { data } = await supabase
      .from('students')
      .select('*, teachers(full_name)')
      .order('created_at', { ascending: false });
    if (data) setStudents(data);
  };

  // دالة إضافة طالب جديد
  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !teacherId) {
      alert('يرجى كتابة اسم الطالب واختيار معلمه');
      return;
    }
    
    setLoading(true);
    const { error } = await supabase
      .from('students')
      .insert([{ 
        full_name: fullName, 
        teacher_id: teacherId,
        sessions_left: sessionsLeft,
        status: status,
        currency: 'USD'
      }]);
      
    if (!error) {
      setFullName('');
      setTeacherId('');
      setSessionsLeft(0);
      setStatus('active');
      fetchStudents(); // تحديث الجدول فوراً
    } else {
      alert('حدث خطأ أثناء الإضافة، تأكد من الصلاحيات.');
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
        
        {/* القائمة الجانبية الموحدة */}
        <aside className="w-64 bg-[#161a22]/95 border-l border-[#232936] backdrop-blur-sm hidden md:flex flex-col">
          <div className="p-6 border-b border-[#232936] flex items-center gap-3">
            <img src="/Logo.png" alt="Wahy Academy" className="w-10 h-10 drop-shadow-[0_2px_5px_rgba(0,0,0,0.5)]" />
            <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
          </div>
          <nav className="flex-1 p-4 space-y-2">
            <a href="/dashboard" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الرئيسية
            </a>
            <a href="/dashboard/students" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold transition-colors shadow-inner">
              إدارة الطلاب
            </a>
            <a href="/dashboard/teachers" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              إدارة المعلمين
            </a>
            <a href="/dashboard/schedule" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الجدول والجلسات
            </a>
          </nav>
        </aside>

        {/* المحتوى الرئيسي */}
        <main className="flex-1 flex flex-col z-10 relative h-screen overflow-hidden">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">إدارة الطلاب المستمرين</h1>
          </header>

          <div className="p-6 md:p-8 space-y-6 overflow-y-auto h-full pb-20">
            
            {/* بطاقة إضافة طالب جديد */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-6 shadow-lg">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                تسجيل طالب جديد
              </h2>
              
              <form onSubmit={handleAddStudent} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div className="col-span-1 md:col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">اسم الطالب</label>
                  <input 
                    type="text" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: ألكسندر" 
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors"
                    required
                  />
                </div>
                
                <div className="col-span-1 md:col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تعيين لمعلم</label>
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

                <div className="col-span-1 md:col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">عدد الحصص (الرصيد)</label>
                  <input 
                    type="number" 
                    min="0"
                    value={sessionsLeft}
                    onChange={(e) => setSessionsLeft(Number(e.target.value))}
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors"
                  />
                </div>

                <div className="col-span-1 md:col-span-1">
                  <button 
                    type="submit" 
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg transition-all transform hover:scale-[1.02]"
                  >
                    {loading ? 'جاري الإضافة...' : '+ حفظ الطالب'}
                  </button>
                </div>
              </form>
            </div>

            {/* قائمة الطلاب الحاليين */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50">
                <h3 className="font-bold text-[#9BA5B5]">قائمة الطلاب المسجلين</h3>
              </div>
              <div className="p-0 overflow-x-auto">
                {students.length === 0 ? (
                  <div className="p-8 text-center text-[#6B7A90] font-semibold">
                    لا يوجد طلاب مسجلين حالياً.
                  </div>
                ) : (
                  <table className="w-full text-right min-w-max">
                    <thead className="bg-[#0d1015] text-[#6B7A90] text-sm">
                      <tr>
                        <th className="p-4 font-semibold">اسم الطالب</th>
                        <th className="p-4 font-semibold">المعلم المسؤول</th>
                        <th className="p-4 font-semibold text-center">الرصيد المتبقي</th>
                        <th className="p-4 font-semibold text-center">حالة الطالب</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232936]">
                      {students.map((student) => (
                        <tr key={student.id} className="hover:bg-[#1b212b]/50 transition-colors">
                          <td className="p-4 font-bold text-white">{student.full_name}</td>
                          <td className="p-4 text-[#C5A059] font-semibold">
                            {student.teachers?.full_name || 'غير محدد'}
                          </td>
                          <td className="p-4 text-center">
                            <span className="bg-[#1b212b] text-white px-3 py-1 rounded-md font-bold border border-[#232936]">
                              {student.sessions_left} حصص
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            {student.status === 'active' && (
                              <span className="bg-emerald-900/30 text-emerald-400 px-3 py-1 rounded-full text-xs font-bold border border-emerald-900/50">نشط</span>
                            )}
                            {student.status === 'paused' && (
                              <span className="bg-orange-900/30 text-orange-400 px-3 py-1 rounded-full text-xs font-bold border border-orange-900/50">مجمد</span>
                            )}
                            {student.status === 'stopped' && (
                              <span className="bg-red-900/30 text-red-400 px-3 py-1 rounded-full text-xs font-bold border border-red-900/50">متوقف</span>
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
