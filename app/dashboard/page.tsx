"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Dashboard() {
  const router = useRouter();
  const [stats, setStats] = useState({ students: 0, teachers: 0, trials: 0 });
  const [loading, setLoading] = useState(true);
  const [isMaster, setIsMaster] = useState(false);

  useEffect(() => {
    checkUserRoleAndFetch();
  }, []);

  const checkUserRoleAndFetch = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (data && data.role === 'master') {
        setIsMaster(true);
      }
    }
    fetchStats();
  };

  const fetchStats = async () => {
    setLoading(true);
    const { count: studentsCount } = await supabase.from('students').select('*', { count: 'exact', head: true }).eq('status', 'active');
    const { count: teachersCount } = await supabase.from('teachers').select('*', { count: 'exact', head: true }).eq('status', 'active');
    const { count: trialsCount } = await supabase.from('trials').select('*', { count: 'exact', head: true }).eq('status', 'pending');

    setStats({
      students: studentsCount || 0,
      teachers: teachersCount || 0,
      trials: trialsCount || 0
    });
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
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
        
        {/* القائمة الجانبية الموحدة مع زر الخروج الدائم */}
        <aside className="w-64 bg-[#161a22]/95 border-l border-[#232936] backdrop-blur-sm hidden md:flex flex-col justify-between">
          <div>
            <div className="p-6 border-b border-[#232936] flex items-center gap-3">
              <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
            </div>
            
            <nav className="p-4 space-y-2">
              <a href="/dashboard" className="flex items-center gap-3 bg-emerald-900/20 text-emerald-400 px-4 py-3 rounded-lg border border-emerald-900/50 font-semibold shadow-inner">
                الرئيسية
              </a>
              <a href="/dashboard/students" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
                إدارة الطلاب
              </a>
              <a href="/dashboard/teachers" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
                إدارة المعلمين
              </a>
              <a href="/dashboard/trials" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
                الحصص التجريبية
              </a>
              <a href="/dashboard/schedule" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
                الجدول والمراسلة
              </a>

              {/* زر الغرفة السرية يظهر للمدير (Master) فقط */}
              {isMaster && (
                <a href="/dashboard/users" className="flex items-center gap-3 bg-red-900/20 text-red-400 px-4 py-3 rounded-lg border border-red-900/50 font-semibold transition-colors shadow-inner mt-4">
                  👑 إدارة الصلاحيات (ماستر)
                </a>
              )}
            </nav>
          </div>

          {/* زر تسجيل الخروج في أسفل القائمة الجانبية */}
          <div className="p-4 border-t border-[#232936]">
            <button onClick={handleLogout} className="w-full bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-600/30 font-bold px-4 py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
              تسجيل خروج 🚪
            </button>
          </div>
        </aside>

        {/* المحتوى الرئيسي */}
        <main className="flex-1 flex flex-col z-10 relative">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">لوحة القيادة الرئيسية</h1>
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-[#8E9BAE]">المدير العام</span>
              <div className="w-10 h-10 bg-gradient-to-tr from-[#C5A059] to-[#D4AF37] rounded-full flex items-center justify-center text-[#12151c] font-bold text-lg shadow-[0_0_15px_rgba(197,160,89,0.4)]">
                م
              </div>
            </div>
          </header>

          <div className="p-6 md:p-8 space-y-6 overflow-y-auto">
            <div className="bg-gradient-to-r from-[#1b212b] to-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-bold mb-2 text-white">مرحباً بك في مركز القيادة! 👑</h2>
                <p className="text-[#8E9BAE] font-semibold">نظرة عامة على إحصائيات الأكاديمية المباشرة.</p>
              </div>
              <button onClick={fetchStats} className="hidden md:flex text-[#C5A059] hover:text-white transition-colors text-sm font-bold items-center gap-2">
                تحديث 🔄
              </button>
            </div>

            {loading ? (
              <div className="text-center text-[#C5A059] font-bold py-10">جاري حساب الإحصائيات...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-[#161a22]/90 backdrop-blur-sm border border-[#232936] p-6 rounded-xl shadow-lg relative overflow-hidden group hover:border-[#C5A059]/50 transition-colors">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                  <h3 className="text-[#9BA5B5] text-sm font-bold mb-1">إجمالي الطلاب النشطين</h3>
                  <p className="text-4xl font-extrabold text-white mt-2">{stats.students}</p>
                </div>
                
                <div className="bg-[#161a22]/90 backdrop-blur-sm border border-[#232936] p-6 rounded-xl shadow-lg relative overflow-hidden group hover:border-[#C5A059]/50 transition-colors">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-[#C5A059] shadow-[0_0_10px_rgba(197,160,89,0.5)]"></div>
                  <h3 className="text-[#9BA5B5] text-sm font-bold mb-1">المعلمون النشطون</h3>
                  <p className="text-4xl font-extrabold text-white mt-2">{stats.teachers}</p>
                </div>
                
                <div className="bg-[#161a22]/90 backdrop-blur-sm border border-[#232936] p-6 rounded-xl shadow-lg relative overflow-hidden group hover:border-[#C5A059]/50 transition-colors">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
                  <h3 className="text-[#9BA5B5] text-sm font-bold mb-1">الترايلات (في الانتظار)</h3>
                  <p className="text-4xl font-extrabold text-white mt-2">{stats.trials}</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </>
  );
}
