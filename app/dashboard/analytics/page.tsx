// المسار: app/dashboard/analytics/page.tsx
"use client";

import { useState, useEffect, useMemo } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Analytics() {
  const [isMaster, setIsMaster] = useState(false);
  const [loading, setLoading] = useState(true);
  
  // داتا الأكاديمية
  const [trials, setTrials] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);

  // الفلاتر
  const [timeFilter, setTimeFilter] = useState('all'); // 'month', '3months', '6months', 'all'
  const [selectedTeacher, setSelectedTeacher] = useState('all');

  useEffect(() => {
    fetchData();
  }, [timeFilter]);

  const fetchData = async () => {
    setLoading(true);
    
    // التحقق من صلاحيات المدير
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', session.user.id).single();
      if (profile && (profile.role === 'master' || profile.role === 'admin')) {
        setIsMaster(true);
      }
    }

    // حساب تاريخ البداية بناءً على الفلتر
    let startDate = new Date();
    if (timeFilter === 'month') startDate.setMonth(startDate.getMonth() - 1);
    else if (timeFilter === '3months') startDate.setMonth(startDate.getMonth() - 3);
    else if (timeFilter === '6months') startDate.setMonth(startDate.getMonth() - 6);
    else startDate = new Date('2000-01-01'); // كل الوقت

    // جلب البيانات
    const [trialsRes, teachersRes, studentsRes, profilesRes] = await Promise.all([
      supabase.from('trials').select('*').gte('created_at', startDate.toISOString()).eq('is_deleted', false),
      supabase.from('teachers').select('*').eq('is_deleted', false),
      supabase.from('students').select('*').gte('created_at', startDate.toISOString()).eq('is_deleted', false),
      supabase.from('profiles').select('id, full_name, role')
    ]);

    if (trialsRes.data) setTrials(trialsRes.data);
    if (teachersRes.data) setTeachers(teachersRes.data);
    if (studentsRes.data) setStudents(studentsRes.data);
    if (profilesRes.data) setSupervisors(profilesRes.data);

    setLoading(false);
  };

  // 👈 1. حساب إحصائيات المعلمين
  const teacherStats = useMemo(() => {
    let filteredTeachers = teachers;
    if (selectedTeacher !== 'all') {
      filteredTeachers = teachers.filter(t => t.id === selectedTeacher);
    }

    return filteredTeachers.map(teacher => {
      const teacherTrials = trials.filter(t => t.teacher_id === teacher.id);
      const totalTrials = teacherTrials.length;
      const successTrials = teacherTrials.filter(t => t.status === 'success').length;
      const failedTrials = teacherTrials.filter(t => t.status === 'failed').length;
      const pendingTrials = teacherTrials.filter(t => t.status === 'pending').length;
      
      const conversionRate = totalTrials > 0 ? Math.round((successTrials / (successTrials + failedTrials || 1)) * 100) : 0;
      const activeStudents = students.filter(s => s.teacher_id === teacher.id && s.status === 'active').length;

      return { ...teacher, totalTrials, successTrials, failedTrials, pendingTrials, conversionRate, activeStudents };
    }).sort((a, b) => b.conversionRate - a.conversionRate); // ترتيب بالأفضل تحويلاً
  }, [teachers, trials, students, selectedTeacher]);

  // 👈 2. حساب إحصائيات المشرفين (للمدير فقط)
  const supervisorStats = useMemo(() => {
    return supervisors.map(sup => {
      const supTrials = trials.filter(t => t.supervisor_id === sup.id);
      const totalTrials = supTrials.length;
      const successTrials = supTrials.filter(t => t.status === 'success').length;
      const failedTrials = supTrials.filter(t => t.status === 'failed').length;
      const conversionRate = totalTrials > 0 ? Math.round((successTrials / (successTrials + failedTrials || 1)) * 100) : 0;
      
      const totalStudents = students.filter(s => s.supervisor_id === sup.id).length;
      const totalTeachers = teachers.filter(t => t.supervisor_id === sup.id).length;

      return { ...sup, totalTrials, successTrials, conversionRate, totalStudents, totalTeachers };
    }).sort((a, b) => b.conversionRate - a.conversionRate);
  }, [supervisors, trials, students, teachers]);

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#232936] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-200">📊 لوحة الأداء والتحليلات (KPIs)</h1>
          <p className="text-sm text-gray-400 mt-1">متابعة دقيقة لمعدلات تحويل الترايلات وتقييم الأداء</p>
        </div>
        
        {/* فلاتر الوقت الشاملة للصفحة */}
        <div className="flex bg-[#1b212b] p-1 rounded-lg border border-[#232936]">
          {[
            { id: 'month', label: 'هذا الشهر' },
            { id: '3months', label: 'آخر 3 أشهر' },
            { id: '6months', label: 'آخر 6 أشهر' },
            { id: 'all', label: 'كل الوقت' }
          ].map(f => (
            <button 
              key={f.id} 
              onClick={() => setTimeFilter(f.id)}
              className={`px-4 py-1.5 rounded-md text-xs font-bold transition-colors ${timeFilter === f.id ? 'bg-[#C5A059] text-[#12151c]' : 'text-gray-400 hover:text-white'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center p-12 text-[#C5A059] font-bold animate-pulse">جاري حساب الإحصائيات... ⚙️</div>
      ) : (
        <>
          {/* 1. قسم أداء المعلمين */}
          <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg p-4 sm:p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-bold text-[#C5A059] flex items-center gap-2">👨‍🏫 تقييم أداء المعلمين</h2>
              <select 
                value={selectedTeacher} 
                onChange={(e) => setSelectedTeacher(e.target.value)} 
                className="bg-[#0d1015] border border-[#232936] text-white px-3 py-1.5 rounded-lg text-sm outline-none focus:border-[#C5A059]"
              >
                <option value="all">كل المعلمين</option>
                {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {teacherStats.map(t => (
                <div key={t.id} className="bg-[#0d1015] border border-[#232936] rounded-lg p-4 hover:border-[#C5A059]/50 transition-colors">
                  <div className="font-bold text-white mb-3 text-sm truncate">{t.full_name}</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-[#1b212b] p-2 rounded flex justify-between">
                      <span className="text-gray-400">إجمالي الترايلات</span>
                      <span className="font-bold text-blue-400">{t.totalTrials}</span>
                    </div>
                    <div className="bg-[#1b212b] p-2 rounded flex justify-between">
                      <span className="text-gray-400">ترايلات ناجحة</span>
                      <span className="font-bold text-emerald-400">{t.successTrials}</span>
                    </div>
                    <div className="bg-[#1b212b] p-2 rounded flex justify-between">
                      <span className="text-gray-400">قيد الانتظار</span>
                      <span className="font-bold text-orange-400">{t.pendingTrials}</span>
                    </div>
                    <div className="bg-[#1b212b] p-2 rounded flex justify-between">
                      <span className="text-gray-400">الطلاب النشطين</span>
                      <span className="font-bold text-white">{t.activeStudents}</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-[#232936] flex justify-between items-center">
                    <span className="text-xs text-gray-400 font-bold">معدل الإغلاق (النجاح):</span>
                    <span className={`font-bold px-2 py-1 rounded text-xs ${t.conversionRate >= 70 ? 'bg-emerald-900/40 text-emerald-400' : t.conversionRate >= 40 ? 'bg-orange-900/40 text-orange-400' : 'bg-red-900/40 text-red-400'}`}>
                      {t.conversionRate}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. قسم أداء المشرفين (يظهر للمدير فقط) */}
          {isMaster && (
            <div className="bg-gradient-to-br from-[#161a22] to-[#1a1010] border border-red-900/30 rounded-xl shadow-lg p-4 sm:p-6 mt-8">
              <h2 className="text-lg font-bold text-red-400 mb-6 flex items-center gap-2">👑 عين الصقر: أداء المشرفين (للمديرين فقط)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-right min-w-[700px] text-sm">
                  <thead className="bg-[#0d1015] text-[#6B7A90]">
                    <tr>
                      <th className="p-4">اسم المشرف</th>
                      <th className="p-4 text-center">الطلاب المضافين</th>
                      <th className="p-4 text-center">المعلمين المضافين</th>
                      <th className="p-4 text-center">إجمالي الترايلات</th>
                      <th className="p-4 text-center">معدل الإغلاق للمشرف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232936]">
                    {supervisorStats.map(sup => (
                      <tr key={sup.id} className="hover:bg-[#1b212b]/50 transition-colors">
                        <td className="p-4 font-bold text-white flex items-center gap-2">
                          <span className="text-lg">👔</span> {sup.full_name}
                          {sup.role === 'master' && <span className="text-[10px] bg-red-900/50 text-red-400 px-2 py-0.5 rounded">مدير</span>}
                        </td>
                        <td className="p-4 text-center font-bold text-blue-400">{sup.totalStudents}</td>
                        <td className="p-4 text-center font-bold text-emerald-400">{sup.totalTeachers}</td>
                        <td className="p-4 text-center font-bold text-white">{sup.totalTrials}</td>
                        <td className="p-4 text-center">
                          <span className={`font-bold px-2 py-1 rounded text-xs ${sup.conversionRate >= 70 ? 'bg-emerald-900/40 text-emerald-400' : sup.conversionRate >= 40 ? 'bg-orange-900/40 text-orange-400' : 'bg-red-900/40 text-red-400'}`}>
                            {sup.conversionRate}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
