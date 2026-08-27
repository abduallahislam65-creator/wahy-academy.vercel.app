"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function DashboardHome() {
  const [currentUser, setCurrentUser] = useState<string>('جاري التحميل...');
  const [userRole, setUserRole] = useState<string>('supervisor'); // 👈 السطر الجديد للخصوصية الهرمية
  const [loading, setLoading] = useState(true);

  // الإحصائيات
  const [stats, setStats] = useState({
    activeStudents: 0,
    activeTeachers: 0,
    monthlyTrials: 0,
    successRate: 0
  });

  // القوائم السريعة
  const [recentSuccesses, setRecentSuccesses] = useState<any[]>([]);
  const [forgottenTrials, setForgottenTrials] = useState<any[]>([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    
    // 1. بيانات المستخدم والصلاحية
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('full_name, role').eq('id', user.id).single();
      if (profile) {
        setCurrentUser(profile.full_name || 'مدير الأكاديمية');
        setUserRole(profile.role || 'supervisor'); // 👈 حفظ رتبة الشخص الحالي
      }
    }

    // 2. جلب الإحصائيات الحيوية (قاعدة البيانات ستفلتر الأرقام تلقائياً حسب الرتبة)
    const { count: studentsCount } = await supabase.from('students').select('*', { count: 'exact', head: true }).eq('status', 'active');
    const { count: teachersCount } = await supabase.from('teachers').select('*', { count: 'exact', head: true }).eq('is_active', true);
    
    // حساب ترايلات الشهر الحالي
    const today = new Date();
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();
    
    const { data: trialsThisMonth } = await supabase
      .from('trials')
      .select('status')
      .gte('created_at', firstDayOfMonth);

    let monthlyCount = 0;
    let successRate = 0;

    if (trialsThisMonth) {
      monthlyCount = trialsThisMonth.length;
      const successfulTrials = trialsThisMonth.filter(t => t.status === 'success').length;
      const resolvedTrials = trialsThisMonth.filter(t => t.status === 'success' || t.status === 'failed').length;
      
      if (resolvedTrials > 0) {
        successRate = Math.round((successfulTrials / resolvedTrials) * 100);
      }
    }

    setStats({
      activeStudents: studentsCount || 0,
      activeTeachers: teachersCount || 0,
      monthlyTrials: monthlyCount,
      successRate: successRate
    });

    // 3. آخر الاشتراكات (النبض)
    const { data: recent } = await supabase
      .from('students')
      .select('full_name, created_at, teachers(full_name)')
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(4);
    if (recent) setRecentSuccesses(recent);

    // 4. الترايلات المنسية (مضى موعدها ولم تتغير حالتها)
    const todayStr = today.toISOString().split('T')[0];
    const { data: forgotten } = await supabase
      .from('trials')
      .select('student_name, trial_date')
      .eq('status', 'pending')
      .lt('trial_date', todayStr)
      .order('trial_date', { ascending: true })
      .limit(3);
    if (forgotten) setForgottenTrials(forgotten);

    setLoading(false);
  };

  return (
    <div className="space-y-8 pb-12">
      
      {/* رأس الصفحة الرئيسي (يتغير حسب الرتبة) */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">
            {userRole === 'master' ? '👑 لوحة القيادة التنفيذية' : `أهلاً بك مجدداً، ${currentUser} 👋`}
          </h1>
          <p className="text-sm text-[#9BA5B5] mt-1">
            {userRole === 'master' ? `مرحباً بك يا ${currentUser}. إليك الأداء العام للأكاديمية.` : 'إليك ملخص سريع لعملياتك اليوم.'}
          </p>
        </div>
        <button onClick={fetchDashboardData} className="bg-[#161a22] hover:bg-[#1b212b] text-white px-3 py-2 rounded-lg border border-[#232936] transition-colors text-sm flex items-center gap-2">
          🔄 تحديث
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-[#C5A059] font-bold text-lg animate-pulse">جاري جمع الإحصائيات...</div>
      ) : (
        <>
          {/* 🚀 منطقة الوصول السريع (Quick Actions) - تظهر للمشرفين فقط */}
          {userRole !== 'master' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link href="/dashboard/trials" className="bg-gradient-to-r from-blue-900/40 to-blue-800/20 hover:from-blue-800/50 hover:to-blue-700/30 border border-blue-900/50 rounded-xl p-4 flex items-center justify-between transition-all group shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="bg-blue-500/20 p-3 rounded-lg text-2xl group-hover:scale-110 transition-transform">📝</div>
                  <div className="font-bold text-blue-100 text-lg">حجز ترايل جديد</div>
                </div>
                <div className="text-blue-400 font-bold text-xl">←</div>
              </Link>
              <Link href="/dashboard/students" className="bg-gradient-to-r from-emerald-900/40 to-emerald-800/20 hover:from-emerald-800/50 hover:to-emerald-700/30 border border-emerald-900/50 rounded-xl p-4 flex items-center justify-between transition-all group shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="bg-emerald-500/20 p-3 rounded-lg text-2xl group-hover:scale-110 transition-transform">🎓</div>
                  <div className="font-bold text-emerald-100 text-lg">إدارة الطلاب</div>
                </div>
                <div className="text-emerald-400 font-bold text-xl">←</div>
              </Link>
              <Link href="/dashboard/teachers" className="bg-gradient-to-r from-[#C5A059]/30 to-[#9e7f45]/20 hover:from-[#C5A059]/40 hover:to-[#9e7f45]/30 border border-[#C5A059]/40 rounded-xl p-4 flex items-center justify-between transition-all group shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="bg-[#C5A059]/20 p-3 rounded-lg text-2xl group-hover:scale-110 transition-transform">👨‍🏫</div>
                  <div className="font-bold text-[#f3e5ab] text-lg">إدارة المعلمين</div>
                </div>
                <div className="text-[#C5A059] font-bold text-xl">←</div>
              </Link>
            </div>
          )}

          {/* 📊 المؤشرات الحيوية (KPIs) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
              <div className="absolute top-0 w-full h-1 bg-emerald-500"></div>
              <span className="text-[#9BA5B5] text-sm font-bold mb-2">الطلاب النشطين</span>
              <span className="text-4xl font-black text-white">{stats.activeStudents}</span>
            </div>
            <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
              <div className="absolute top-0 w-full h-1 bg-[#C5A059]"></div>
              <span className="text-[#9BA5B5] text-sm font-bold mb-2">قوة المعلمين</span>
              <span className="text-4xl font-black text-white">{stats.activeTeachers}</span>
            </div>
            <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
              <div className="absolute top-0 w-full h-1 bg-blue-500"></div>
              <span className="text-[#9BA5B5] text-sm font-bold mb-2">ترايلات الشهر</span>
              <span className="text-4xl font-black text-white">{stats.monthlyTrials}</span>
            </div>
            <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
              <div className="absolute top-0 w-full h-1 bg-purple-500"></div>
              <span className="text-[#9BA5B5] text-sm font-bold mb-2">معدل الإغلاق والنجاح</span>
              <div className="flex items-end gap-1">
                <span className="text-4xl font-black text-emerald-400">{stats.successRate}</span>
                <span className="text-xl text-emerald-500 mb-1">%</span>
              </div>
            </div>
          </div>

          {/* 🔄 النبض والإنذارات */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* أحدث الاشتراكات */}
            <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-6">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                🎉 أحدث الاشتراكات
              </h3>
              {recentSuccesses.length === 0 ? (
                <p className="text-gray-500 text-sm py-4">لا توجد اشتراكات حديثة.</p>
              ) : (
                <div className="space-y-3">
                  {recentSuccesses.map((student, idx) => (
                    <div key={idx} className="flex justify-between items-center bg-[#0d1015] p-3 rounded-lg border border-[#1b212b]">
                      <div>
                        <div className="font-bold text-emerald-400 text-sm">{student.full_name}</div>
                        <div className="text-xs text-gray-400 mt-1">مع: {student.teachers?.full_name}</div>
                      </div>
                      <div className="text-xs bg-emerald-900/30 text-emerald-500 px-2 py-1 rounded border border-emerald-900/50">طالب جديد</div>
                    </div>
                  ))}
                </div>
              )}
              <Link href="/dashboard/students" className="block text-center mt-4 text-sm text-[#C5A059] hover:text-white transition-colors">عرض كل الطلاب ←</Link>
            </div>

            {/* إنذارات الإدارة */}
            <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-red-500"></div>
              <h3 className="text-lg font-bold text-red-400 mb-4 flex items-center gap-2">
                🚨 مهام إدارية متأخرة
              </h3>
              {forgottenTrials.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <span className="text-3xl mb-2">✨</span>
                  <p className="text-gray-400 text-sm">عمل ممتاز! لا توجد أي ترايلات منسية أو متأخرة.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-gray-400 mb-2">ترايلات انتهى موعدها ولم يُسجل نجاحها أو فشلها:</p>
                  {forgottenTrials.map((trial, idx) => (
                    <div key={idx} className="flex justify-between items-center bg-red-900/10 p-3 rounded-lg border border-red-900/30">
                      <div>
                        <div className="font-bold text-white text-sm">{trial.student_name}</div>
                        <div className="text-xs text-red-400 mt-1">كانت بتاريخ: {trial.trial_date}</div>
                      </div>
                      <Link href="/dashboard/trials" className="text-xs bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded transition-colors">تحديث</Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        </>
      )}
    </div>
  );
}
