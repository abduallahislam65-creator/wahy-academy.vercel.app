"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

// تهيئة الاتصال بـ Supabase
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Teachers() {
  const [teachers, setTeachers] = useState<any[]>([]);
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);

  // جلب بيانات المعلمين عند فتح الصفحة
  useEffect(() => {
    fetchTeachers();
  }, []);

  const fetchTeachers = async () => {
    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (data) setTeachers(data);
  };

  // دالة إضافة معلم جديد
  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName) return;
    
    setLoading(true);
    const { error } = await supabase
      .from('teachers')
      .insert([{ full_name: fullName }]);
      
    if (!error) {
      setFullName(''); // تفريغ الخانة بعد النجاح
      fetchTeachers(); // تحديث القائمة فوراً
    } else {
      alert('حدث خطأ أثناء الإضافة، تأكد من الصلاحيات');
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
            <a href="/dashboard/teachers" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold transition-colors shadow-inner">
              إدارة المعلمين
            </a>
            <a href="#" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الجدول والجلسات
            </a>
          </nav>
        </aside>

        {/* المحتوى الرئيسي */}
        <main className="flex-1 flex flex-col z-10 relative h-screen overflow-hidden">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">إدارة المعلمين</h1>
          </header>

          <div className="p-6 md:p-8 space-y-6 overflow-y-auto h-full pb-20">
            
            {/* بطاقة إضافة معلم جديد */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-6 shadow-lg">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span>
                إضافة معلم جديد
              </h2>
              <form onSubmit={handleAddTeacher} className="flex flex-col md:flex-row gap-4 items-end">
                <div className="w-full md:w-1/2">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">اسم المعلم رباعي</label>
                  <input 
                    type="text" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: أحمد محمود عبده" 
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors"
                    required
                  />
                </div>
                <button 
                  type="submit" 
                  disabled={loading}
                  className="w-full md:w-auto bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-8 py-3 rounded-lg transition-all transform hover:scale-[1.02] whitespace-nowrap"
                >
                  {loading ? 'جاري الإضافة...' : '+ إضافة للنظام'}
                </button>
              </form>
            </div>

            {/* قائمة المعلمين الحاليين */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50">
                <h3 className="font-bold text-[#9BA5B5]">قائمة المعلمين المسجلين</h3>
              </div>
              <div className="p-0">
                {teachers.length === 0 ? (
                  <div className="p-8 text-center text-[#6B7A90] font-semibold">
                    لا يوجد معلمين مسجلين حالياً. أضف أول معلم من الأعلى.
                  </div>
                ) : (
                  <table className="w-full text-right">
                    <thead className="bg-[#0d1015] text-[#6B7A90] text-sm">
                      <tr>
                        <th className="p-4 font-semibold">اسم المعلم</th>
                        <th className="p-4 font-semibold">تاريخ الانضمام</th>
                        <th className="p-4 font-semibold">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232936]">
                      {teachers.map((teacher) => (
                        <tr key={teacher.id} className="hover:bg-[#1b212b]/50 transition-colors">
                          <td className="p-4 font-bold text-white">{teacher.full_name}</td>
                          <td className="p-4 text-[#8E9BAE] text-sm">
                            {new Date(teacher.created_at).toLocaleDateString('ar-EG')}
                          </td>
                          <td className="p-4">
                            <span className="bg-emerald-900/30 text-emerald-400 px-3 py-1 rounded-full text-xs font-bold border border-emerald-900/50">
                              {teacher.is_active ? 'نشط' : 'مجمد'}
                            </span>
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
