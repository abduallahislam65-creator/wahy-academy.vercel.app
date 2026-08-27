"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Teachers() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [isMaster, setIsMaster] = useState(false);

  // حالات الفورم
  const [fullName, setFullName] = useState('');
  const [subjects, setSubjects] = useState(''); // سندخلها كنص مفصول بفواصل ثم نحولها لمصفوفة
  const [zoomLink, setZoomLink] = useState('');
  const [whatsappLink, setWhatsappLink] = useState('');
  const [loading, setLoading] = useState(false);
  
  // حالة الإشعارات
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single();
      if (profile) {
        if (profile.role === 'master') setIsMaster(true);
        setCurrentUser(profile.full_name || 'موظف');
      }
    }
    fetchTeachers();
  };

  const fetchTeachers = async () => {
    const { data, error } = await supabase.from('teachers').select('*').order('created_at', { ascending: false });
    if (data) setTeachers(data);
  };

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName) return showToast('يرجى إدخال اسم المعلم', 'error');
    setLoading(true);

    // تحويل النص المفصول بفواصل إلى مصفوفة (Array) كما صممنا في الداتا بيز
    const subjectsArray = subjects.split(',').map(s => s.trim()).filter(s => s !== '');

    const { error } = await supabase.from('teachers').insert([{
      full_name: fullName,
      subjects: subjectsArray,
      zoom_link: zoomLink,
      whatsapp_group_link: whatsappLink,
      is_active: true
    }]);

    if (!error) {
      showToast('تمت إضافة المعلم بنجاح!', 'success');
      setFullName(''); setSubjects(''); setZoomLink(''); setWhatsappLink('');
      fetchTeachers();
    } else {
      showToast('حدث خطأ أثناء الإضافة', 'error');
    }
    setLoading(false);
  };

  const handleToggleActive = async (teacherId: string, currentStatus: boolean) => {
    const { error } = await supabase.from('teachers').update({ is_active: !currentStatus }).eq('id', teacherId);
    if (!error) {
      showToast(`تم ${!currentStatus ? 'تفعيل' : 'تجميد'} المعلم بنجاح.`, 'success');
      fetchTeachers();
    } else {
      showToast('حدث خطأ أثناء تحديث الحالة.', 'error');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const openLink = (link: string) => {
    if (link && link.includes('http')) {
      window.open(link, '_blank');
    } else {
      showToast('لا يوجد رابط صالح مسجل.', 'error');
    }
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo, .font-cairo input, .font-cairo button { font-family: 'Cairo', sans-serif !important; }
        .bg-royal-wall { background-color: #12151c; background-image: repeating-linear-gradient(to right, transparent, transparent 80px, rgba(255, 255, 255, 0.015) 80px, rgba(255, 255, 255, 0.015) 81px), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%); }
        @keyframes slideInDown { from { transform: translateY(-100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .toast-enter { animation: slideInDown 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
      `}} />

      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm toast-enter flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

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
              <a href="/dashboard/teachers" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold shadow-inner">إدارة المعلمين</a>
              <a href="/dashboard/trials" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">الحصص التجريبية</a>
              <a href="/dashboard/schedule" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">الجدول والمراسلة</a>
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
            <h1 className="text-xl font-bold text-gray-200">سجل المعلمين وإدارة الروابط</h1>
          </header>
          
          <div className="p-4 md:p-8 space-y-6 overflow-y-auto h-full pb-20 scroll-smooth">
            
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-6 shadow-lg">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> إضافة معلم جديد
              </h2>
              <form onSubmit={handleAddTeacher} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">اسم المعلم</label>
                  <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="مثال: أ. أحمد محمود" className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" required />
                </div>
                <div>
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">المواد التي يدرسها (افصل بينها بفاصلة)</label>
                  <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="مثال: قرآن, لغة عربية, إسلاميات" className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div>
                  <label className="block text-blue-400 text-sm font-bold mb-2">الرابط الدائم (Zoom)</label>
                  <input type="url" value={zoomLink} onChange={(e) => setZoomLink(e.target.value)} placeholder="https://zoom.us/j/..." className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-4 py-3 rounded-lg focus:outline-none focus:border-blue-500" dir="ltr" />
                </div>
                <div>
                  <label className="block text-emerald-400 text-sm font-bold mb-2">جروب المعلم (WhatsApp)</label>
                  <input type="url" value={whatsappLink} onChange={(e) => setWhatsappLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg focus:outline-none focus:border-emerald-500" dir="ltr" />
                </div>
                <div className="col-span-1 md:col-span-2 mt-2">
                  <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg flex items-center justify-center gap-2">
                    <span>➕</span> تسجيل المعلم في النظام
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
                <h3 className="font-bold text-[#9BA5B5]">قائمة المعلمين المسجلين</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right min-w-max text-sm">
                  <thead className="bg-[#0d1015] text-[#6B7A90]">
                    <tr>
                      <th className="p-4">الاسم</th>
                      <th className="p-4">المواد</th>
                      <th className="p-4 text-center">الروابط السريعة</th>
                      <th className="p-4 text-center">الحالة</th>
                      <th className="p-4 text-center">تجميد / تفعيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232936]">
                    {teachers.map((teacher) => (
                      <tr key={teacher.id} className={`hover:bg-[#1b212b]/50 ${!teacher.is_active ? 'opacity-50 grayscale' : ''}`}>
                        <td className="p-4 font-bold text-white">{teacher.full_name}</td>
                        <td className="p-4 text-gray-400">
                          {teacher.subjects && teacher.subjects.length > 0 ? teacher.subjects.join(' • ') : 'لم يتم التحديد'}
                        </td>
                        <td className="p-4 text-center">
                          <div className="flex justify-center gap-2">
                            <button onClick={() => openLink(teacher.zoom_link)} title="فتح Zoom" className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white px-2 py-1.5 rounded transition-colors text-xs font-bold">
                              Zoom 📹
                            </button>
                            <button onClick={() => openLink(teacher.whatsapp_group_link)} title="فتح الواتساب" className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-2 py-1.5 rounded transition-colors text-xs font-bold">
                              WhatsApp 💬
                            </button>
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          {teacher.is_active ? (
                            <span className="bg-emerald-900/40 text-emerald-400 px-2 py-1 rounded text-xs font-bold">نشط</span>
                          ) : (
                            <span className="bg-gray-800 text-gray-400 px-2 py-1 rounded text-xs font-bold">مجمد</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <button 
                            onClick={() => handleToggleActive(teacher.id, teacher.is_active)} 
                            className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-colors ${teacher.is_active ? 'bg-orange-600/20 text-orange-400 hover:bg-orange-600 hover:text-white' : 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white'}`}
                          >
                            {teacher.is_active ? 'تجميد ❄️' : 'تفعيل 🔥'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {teachers.length === 0 && (
                  <div className="p-8 text-center text-gray-500 font-bold">
                    لا يوجد معلمون مسجلون بعد.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
