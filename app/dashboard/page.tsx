"use client";

import { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';

export default function DashboardHome() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [currentUser, setCurrentUser] = useState<string>('جاري التحميل...');
  const [userRole, setUserRole] = useState<string>('supervisor');
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState('');

  // حالة طي كروت المشرفين للمدير
  const [expandedSup, setExpandedSup] = useState<Record<string, boolean>>({});

  const toggleSup = (id: string) => {
    setExpandedSup(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // ----------------------------------------------------
  // إحصائيات المشرف (Supervisor State)
  // ----------------------------------------------------
  const [supStats, setSupStats] = useState({ activeStudents: 0, activeTeachers: 0, pendingTrials: 0, successRate: 0 });
  const [recentSuccesses, setRecentSuccesses] = useState<any[]>([]);
  const [forgottenTrials, setForgottenTrials] = useState<any[]>([]);

  // ----------------------------------------------------
  // إحصائيات المدير (Master State)
  // ----------------------------------------------------
  const [masterGlobalStats, setMasterGlobalStats] = useState({ totalStudents: 0, totalTeachers: 0, totalPendingTrials: 0, totalHours: 0 });
  const [supervisorsGrid, setSupervisorsGrid] = useState<any[]>([]);

  useEffect(() => {
    fetchDashboardData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    
    // 1. تحديد المستخدم وصلاحيته
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    
    const { data: profile } = await supabase.from('profiles').select('full_name, role').eq('id', user.id).single();
    
    const role = (profile?.role || 'supervisor').toLowerCase().trim();
    const isMaster = role === 'admin' || role === 'master';
    
    setCurrentUser(profile?.full_name || 'مدير الأكاديمية');
    setUserRole(role);
    setCurrentUserId(user.id);

    const todayStr = new Date().toISOString().split('T')[0];
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    const monthStartStr = startOfMonth.toISOString().split('T')[0];

    if (isMaster) {
      // ==========================================
      // منطق المدير (Master/Admin) - عين الصقر
      // ==========================================
      const [profsRes, studsRes, teachsRes, trialsRes] = await Promise.all([
        supabase.from('profiles').select('id, full_name, role').in('role', ['supervisor', 'master', 'admin']),
        supabase.from('students').select('supervisor_id, teacher_id, status, sessions_count, session_duration').eq('is_deleted', false),
        supabase.from('teachers').select('id, full_name, supervisor_id, is_active').eq('is_deleted', false),
        supabase.from('trials').select('supervisor_id, status').eq('is_deleted', false)
      ]);

      const allStudents = studsRes.data || [];
      const allTeachers = teachsRes.data || [];
      const allTrials = trialsRes.data || [];
      const allProfs = profsRes.data || [];

      const activeSt = allStudents.filter(s => s.status === 'active');
      const activeTe = allTeachers.filter(t => t.is_active);
      const pendingTr = allTrials.filter(t => t.status === 'pending');

      let globalHours = 0;
      activeSt.forEach(s => globalHours += ((s.sessions_count || 0) * (s.session_duration || 0)) / 60);

      setMasterGlobalStats({
        totalStudents: activeSt.length,
        totalTeachers: activeTe.length,
        totalPendingTrials: pendingTr.length,
        totalHours: globalHours
      });

      // بناء الشبكة الهرمية للمشرفين
      const supGrid = allProfs.map(p => {
        const pStuds = activeSt.filter(s => s.supervisor_id === p.id);
        const pTeachs = activeTe.filter(t => t.supervisor_id === p.id);
        const pTrials = pendingTr.filter(t => t.supervisor_id === p.id);
        
        let pHours = 0;
        pStuds.forEach(s => pHours += ((s.sessions_count || 0) * (s.session_duration || 0)) / 60);

        // تفصيل معلمي هذا المشرف
        const tBreakdown = pTeachs.map(t => {
          const tSt = pStuds.filter(s => s.teacher_id === t.id);
          let tHrs = 0;
          tSt.forEach(s => tHrs += ((s.sessions_count || 0) * (s.session_duration || 0)) / 60);
          return { name: t.full_name, students: tSt.length, hours: tHrs };
        }).sort((a,b) => b.hours - a.hours);

        return {
          id: p.id,
          name: p.full_name,
          role: p.role,
          activeStudents: pStuds.length,
          activeTeachers: pTeachs.length,
          pendingTrials: pTrials.length,
          totalHours: pHours,
          breakdown: tBreakdown
        };
      }).sort((a,b) => b.activeStudents - a.activeStudents); // ترتيب المشرفين حسب الحمل

      setSupervisorsGrid(supGrid);

    } else {
      // ==========================================
      // منطق المشرف (Supervisor) - العزل التام
      // ==========================================
      const [studsRes, teachsRes, trialsRes] = await Promise.all([
        supabase.from('students').select('status, created_at, student_name, teachers(full_name)').eq('supervisor_id', user.id).eq('is_deleted', false),
        supabase.from('teachers').select('is_active').eq('supervisor_id', user.id).eq('is_deleted', false),
        supabase.from('trials').select('status, trial_date, student_name, id').eq('supervisor_id', user.id).eq('is_deleted', false)
      ]);

      const myStudents = studsRes.data || [];
      const myTeachers = teachsRes.data || [];
      const myTrials = trialsRes.data || [];

      const activeSt = myStudents.filter(s => s.status === 'active');
      const activeTe = myTeachers.filter(t => t.is_active);
      const pendingTr = myTrials.filter(t => t.status === 'pending');
      const monthTrials = myTrials.filter(t => t.trial_date >= monthStartStr);
      
      const successTr = monthTrials.filter(t => t.status === 'success').length;
      const totalClosedTr = monthTrials.filter(t => t.status === 'success' || t.status === 'failed').length;
      const sRate = totalClosedTr > 0 ? Math.round((successTr / totalClosedTr) * 100) : 0;

      setSupStats({
        activeStudents: activeSt.length,
        activeTeachers: activeTe.length,
        pendingTrials: pendingTr.length,
        successRate: sRate
      });

      // القوائم السريعة للمشرف
      const recent = activeSt.sort((a:any, b:any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 4);
      setRecentSuccesses(recent);

      const forgotten = pendingTr.filter(t => t.trial_date < todayStr).sort((a:any, b:any) => new Date(a.trial_date).getTime() - new Date(b.trial_date).getTime()).slice(0, 3);
      setForgottenTrials(forgotten);
    }

    setLoading(false);
  };

  return (
    <div className="space-y-8 pb-12 animate-in fade-in slide-in-from-bottom-4">
      
      {/* رأس الصفحة الرئيسي */}
      <div className="flex justify-between items-center border-b border-[#232936] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-2">
            {userRole === 'admin' || userRole === 'master' ? '👑 لوحة القيادة التنفيذية' : '👋 أهلاً بك مجدداً،'}
            {userRole !== 'admin' && userRole !== 'master' && <span className="text-[#C5A059]">{currentUser}</span>}
          </h1>
          <p className="text-sm text-[#9BA5B5] mt-1">
            {userRole === 'admin' || userRole === 'master' ? `مرحباً بك يا ${currentUser}. إليك الرؤية الشاملة للأكاديمية.` : 'إليك ملخص سريع لعملياتك ومؤشراتك اليوم.'}
          </p>
        </div>
        <button onClick={fetchDashboardData} className="bg-[#161a22] hover:bg-[#1b212b] text-[#C5A059] px-4 py-2.5 rounded-lg border border-[#232936] transition-colors text-sm font-bold flex items-center gap-2 shadow-sm">
          🔄 تحديث
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-[#C5A059] font-bold text-lg animate-pulse">جاري سحب بيانات الأكاديمية...</div>
      ) : (
        <>
          {/* ======================================================== */}
          {/* 👑 عرض المدير (Master View) */}
          {/* ======================================================== */}
          {(userRole === 'master' || userRole === 'admin') && (
            <div className="space-y-8">
              
              {/* المستوى الأول: الملخص الشامل */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-emerald-500"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">إجمالي الطلاب النشطين</span>
                  <div className="text-4xl font-black text-white flex items-center gap-2">
                    <span>🎓</span> {masterGlobalStats.totalStudents}
                  </div>
                </div>
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-blue-500"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">إجمالي المعلمين المتاحين</span>
                  <div className="text-4xl font-black text-white flex items-center gap-2">
                    <span>👨‍🏫</span> {masterGlobalStats.totalTeachers}
                  </div>
                </div>
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-orange-500"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">ترايلات معلقة (الأكاديمية)</span>
                  <div className="text-4xl font-black text-white flex items-center gap-2">
                    <span>⏳</span> {masterGlobalStats.totalPendingTrials}
                  </div>
                </div>
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-[#C5A059]"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">إجمالي الساعات النشطة</span>
                  <div className="flex items-end gap-1">
                    <span className="text-4xl font-black text-[#C5A059]">{masterGlobalStats.totalHours.toFixed(1)}</span>
                    <span className="text-sm text-[#C5A059] mb-1 font-bold">ساعة</span>
                  </div>
                </div>
              </div>

              {/* المستوى الثاني: الشبكة الهرمية للمشرفين */}
              <div>
                <h2 className="text-xl font-bold text-gray-200 mb-4 flex items-center gap-2">
                  <span>👔</span> الهيكل الإداري وأداء المشرفين
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {supervisorsGrid.map((sup) => (
                    <div key={sup.id} className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg transition-all duration-300">
                      {/* رأس بطاقة المشرف */}
                      <div className="p-5 cursor-pointer hover:bg-[#1b212b] flex justify-between items-center" onClick={() => toggleSup(sup.id)}>
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-lg ${sup.role === 'master' ? 'bg-red-900/20 text-red-400' : 'bg-blue-900/20 text-blue-400'}`}>
                            {sup.role === 'master' ? '👑' : '👔'}
                          </div>
                          <div>
                            <h3 className="font-bold text-white">{sup.name}</h3>
                            <div className="text-xs text-gray-400 flex items-center gap-2 mt-1">
                              <span>{sup.activeStudents} طالب</span> •
                              <span>{sup.activeTeachers} معلم</span> •
                              <span className="text-[#C5A059]">{sup.totalHours.toFixed(1)} ساعة</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          {sup.pendingTrials > 0 && (
                            <span className="bg-orange-900/30 text-orange-400 px-2 py-1 rounded text-[10px] font-bold border border-orange-900/50">
                              {sup.pendingTrials} ترايل معلق
                            </span>
                          )}
                          <span className="text-[#C5A059] font-bold">{expandedSup[sup.id] ? '➖' : '➕'}</span>
                        </div>
                      </div>

                      {/* التفاصيل المنسدلة (Progressive Disclosure) */}
                      {expandedSup[sup.id] && (
                        <div className="px-5 pb-5 border-t border-[#232936] bg-[#0d1015]/50 animate-in fade-in">
                          <h4 className="text-xs font-bold text-[#9BA5B5] my-3">توزيع الحمل على المعلمين:</h4>
                          {sup.breakdown.length === 0 ? (
                            <p className="text-xs text-gray-500 italic">لا يوجد معلمون مسندون لهذا المشرف.</p>
                          ) : (
                            <div className="space-y-2">
                              {sup.breakdown.map((t: any, idx: number) => (
                                <div key={idx} className="flex justify-between items-center bg-[#161a22] p-2.5 rounded border border-[#232936]">
                                  <span className="text-sm font-bold text-gray-200">{t.name}</span>
                                  <div className="flex gap-4 text-xs font-bold">
                                    <span className="text-emerald-400">{t.students} طلاب</span>
                                    <span className="text-blue-400">{t.hours.toFixed(1)} س</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* 👔 عرض المشرف (Supervisor View) */}
          {/* ======================================================== */}
          {userRole !== 'master' && userRole !== 'admin' && (
            <>
              {/* منطقة الوصول السريع للمشرفين */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Link href="/dashboard/trials" className="bg-gradient-to-r from-blue-900/40 to-blue-800/20 hover:from-blue-800/50 hover:to-blue-700/30 border border-blue-900/50 rounded-xl p-4 flex items-center justify-between transition-all group shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-500/20 p-3 rounded-lg text-2xl group-hover:scale-110 transition-transform">📝</div>
                    <div className="font-bold text-blue-100 text-lg">حجز ترايل جديد</div>
                  </div>
                  <div className="text-blue-400 font-bold text-xl transition-transform group-hover:-translate-x-2">←</div>
                </Link>
                <Link href="/dashboard/students" className="bg-gradient-to-r from-emerald-900/40 to-emerald-800/20 hover:from-emerald-800/50 hover:to-emerald-700/30 border border-emerald-900/50 rounded-xl p-4 flex items-center justify-between transition-all group shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="bg-emerald-500/20 p-3 rounded-lg text-2xl group-hover:scale-110 transition-transform">🎓</div>
                    <div className="font-bold text-emerald-100 text-lg">إدارة الطلاب</div>
                  </div>
                  <div className="text-emerald-400 font-bold text-xl transition-transform group-hover:-translate-x-2">←</div>
                </Link>
                <Link href="/dashboard/teachers" className="bg-gradient-to-r from-[#C5A059]/30 to-[#9e7f45]/20 hover:from-[#C5A059]/40 hover:to-[#9e7f45]/30 border border-[#C5A059]/40 rounded-xl p-4 flex items-center justify-between transition-all group shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="bg-[#C5A059]/20 p-3 rounded-lg text-2xl group-hover:scale-110 transition-transform">👨‍🏫</div>
                    <div className="font-bold text-[#f3e5ab] text-lg">إدارة المعلمين</div>
                  </div>
                  <div className="text-[#C5A059] font-bold text-xl transition-transform group-hover:-translate-x-2">←</div>
                </Link>
              </div>

              {/* المؤشرات الحيوية الخاصة بالمشرف (KPIs) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-emerald-500"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">طلابي النشطين</span>
                  <span className="text-4xl font-black text-white">{supStats.activeStudents}</span>
                </div>
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-[#C5A059]"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">معلمي النشطين</span>
                  <span className="text-4xl font-black text-white">{supStats.activeTeachers}</span>
                </div>
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-orange-500"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">ترايلاتي المعلقة</span>
                  <span className="text-4xl font-black text-white">{supStats.pendingTrials}</span>
                </div>
                <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg flex flex-col items-center justify-center text-center relative overflow-hidden">
                  <div className="absolute top-0 w-full h-1 bg-blue-500"></div>
                  <span className="text-[#9BA5B5] text-sm font-bold mb-2">معدل الإغلاق (الشهر)</span>
                  <div className="flex items-end gap-1">
                    <span className="text-4xl font-black text-blue-400">{supStats.successRate}</span>
                    <span className="text-xl text-blue-500 mb-1">%</span>
                  </div>
                </div>
              </div>

              {/* الاشتراكات والمهام للمشرف */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
                
                {/* أحدث الاشتراكات */}
                <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-6 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500"></div>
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
                            <div className="font-bold text-emerald-400 text-sm">{student.student_name}</div>
                            <div className="text-xs text-gray-400 mt-1">مع: {student.teachers?.full_name || 'غير محدد'}</div>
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
                      <p className="text-gray-400 text-sm">عمل ممتاز! لا توجد أي ترايلات منسية أو متأخرة لديك.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-gray-400 mb-2">ترايلات انتهى موعدها ولم تُسجل نجاحها أو فشلها:</p>
                      {forgottenTrials.map((trial, idx) => (
                        <div key={idx} className="flex justify-between items-center bg-red-900/10 p-3 rounded-lg border border-red-900/30">
                          <div>
                            <div className="font-bold text-white text-sm">{trial.student_name}</div>
                            <div className="text-xs text-red-400 mt-1">كانت بتاريخ: {trial.trial_date}</div>
                          </div>
                          <Link href="/dashboard/trials" className="text-xs bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded transition-colors">إغلاق الآن</Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
