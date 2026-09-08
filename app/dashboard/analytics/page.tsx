"use client";

import { useState, useEffect, useMemo } from 'react';
import { createBrowserClient } from '@supabase/ssr';

export default function Analytics() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isMaster, setIsMaster] = useState(false);
  const [supervisorsList, setSupervisorsList] = useState<any[]>([]);
  const [selectedSupFilter, setSelectedSupFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  // إعدادات الطي (Collapsible States)
  const [openSections, setOpenSections] = useState({
    globalStats: true,
    trialsPerf: true,
    insights: true,
    teachersPerf: true,
    supervisorsPerf: true
  });

  const toggleSection = (section: keyof typeof openSections) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const toggleAllSections = (state: boolean) => {
    setOpenSections({
      globalStats: state, trialsPerf: state, insights: state, teachersPerf: state, supervisorsPerf: state
    });
  };

  // داتا الأكاديمية
  const [rawTrials, setRawTrials] = useState<any[]>([]);
  const [rawTeachers, setRawTeachers] = useState<any[]>([]);
  const [rawStudents, setRawStudents] = useState<any[]>([]);
  const [supervisors, setSupervisors] = useState<any[]>([]);

  // الفلاتر
  const [timeFilter, setTimeFilter] = useState('all');
  const [selectedTeacher, setSelectedTeacher] = useState('all');

  useEffect(() => {
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeFilter, selectedSupFilter]);

  const fetchData = async () => {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setCurrentUserId(user.id);
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .single();

    const userRole = (profile?.role || '').toLowerCase().trim();
    const masterStatus = userRole === 'master' || userRole === 'admin';
    setIsMaster(masterStatus);

    if (masterStatus) {
      const { data: sups } = await supabase.from('profiles').select('id, full_name, role').in('role', ['supervisor', 'master', 'admin']);
      if (sups) {
        setSupervisorsList(sups);
        setSupervisors(sups);
      }
    }

    let startDate = new Date();
    if (timeFilter === 'month') startDate.setMonth(startDate.getMonth() - 1);
    else if (timeFilter === '3months') startDate.setMonth(startDate.getMonth() - 3);
    else if (timeFilter === '6months') startDate.setMonth(startDate.getMonth() - 6);
    else startDate = new Date('2000-01-01');

    let trialsQuery = supabase.from('trials').select('*, supervisor_id').gte('created_at', startDate.toISOString()).eq('is_deleted', false);
    let teachersQuery = supabase.from('teachers').select('*, supervisor_id').eq('is_deleted', false);
    let studentsQuery = supabase.from('students').select('*, supervisor_id').gte('created_at', startDate.toISOString()).eq('is_deleted', false);

    if (!masterStatus) {
      trialsQuery = trialsQuery.eq('supervisor_id', user.id);
      teachersQuery = teachersQuery.eq('supervisor_id', user.id);
      studentsQuery = studentsQuery.eq('supervisor_id', user.id);
    }

    const [trialsRes, teachersRes, studentsRes] = await Promise.all([trialsQuery, teachersQuery, studentsQuery]);

    if (trialsRes.data) setRawTrials(trialsRes.data);
    if (teachersRes.data) setRawTeachers(teachersRes.data);
    if (studentsRes.data) setRawStudents(studentsRes.data);

    setLoading(false);
  };

  const trials = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawTrials.filter(t => t.supervisor_id === selectedSupFilter);
    }
    return rawTrials;
  }, [rawTrials, isMaster, selectedSupFilter]);

  const teachers = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawTeachers.filter(t => t.supervisor_id === selectedSupFilter);
    }
    return rawTeachers;
  }, [rawTeachers, isMaster, selectedSupFilter]);

  const students = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawStudents.filter(s => s.supervisor_id === selectedSupFilter);
    }
    return rawStudents;
  }, [rawStudents, isMaster, selectedSupFilter]);

  const globalStats = useMemo(() => {
    const activeSt = students.filter(s => s.status === 'active').length;
    const activeTe = teachers.filter(t => t.is_active === true).length;
    const totalT = trials.length;
    const successT = trials.filter(t => t.status === 'success').length;
    const failedT = trials.filter(t => t.status === 'failed').length;
    const pendingT = trials.filter(t => t.status === 'pending').length;
    const completedT = successT + failedT;
    const convRate = completedT > 0 ? ((successT / completedT) * 100).toFixed(1) : '0.0';

    return { activeSt, activeTe, totalT, successT, failedT, pendingT, convRate };
  }, [students, teachers, trials]);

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
    }).sort((a, b) => b.conversionRate - a.conversionRate);
  }, [teachers, trials, students, selectedTeacher]);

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
    <div className="space-y-6 pb-24 animate-in fade-in slide-in-from-bottom-4">
      
      {/* شريط العنوان والفلتر التنفيذي للمدير */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-[#161a22] border border-[#232936] p-4 rounded-xl shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">📊 لوحة الأداء والتحليلات (KPIs)</h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">متابعة دقيقة لمعدلات تحويل الترايلات وتقييم الأداء العام</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {isMaster && (
            <div className="flex items-center gap-2 bg-[#0d1015] border border-[#232936] px-3 py-1.5 rounded-lg">
              <span className="text-xs font-bold text-[#C5A059]">عرض بيانات المشرف:</span>
              <select
                value={selectedSupFilter}
                onChange={(e) => setSelectedSupFilter(e.target.value)}
                className="bg-[#0d1015] text-white text-xs font-bold outline-none cursor-pointer border border-[#232936] rounded px-2 py-1"
              >
                <option value="all" className="bg-[#161a22] text-white">كل المشرفين (رؤية شاملة)</option>
                {supervisorsList.map(sup => (
                  <option key={sup.id} value={sup.id} className="bg-[#161a22] text-white">{sup.full_name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={() => toggleAllSections(true)} className="bg-[#232936] hover:bg-[#323b4d] text-gray-300 px-3 py-2 rounded-lg text-xs font-bold transition-colors">
              إظهار الكل
            </button>
            <button onClick={() => toggleAllSections(false)} className="bg-[#232936] hover:bg-[#323b4d] text-gray-300 px-3 py-2 rounded-lg text-xs font-bold transition-colors">
              طي الكل
            </button>
          </div>
        </div>
      </div>

      {/* فلاتر الفترات الزمنية */}
      <div className="flex justify-end">
        <div className="flex bg-[#161a22] p-1 rounded-lg border border-[#232936]">
          {[
            { id: 'month', label: 'هذا الشهر' },
            { id: '3months', label: 'آخر 3 أشهر' },
            { id: '6months', label: 'آخر 6 أشهر' },
            { id: 'all', label: 'كل الوقت' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setTimeFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${timeFilter === f.id ? 'bg-[#C5A059] text-[#12151c]' : 'text-gray-400 hover:text-white'}`}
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
          <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg transition-all duration-300">
            <div className="p-4 cursor-pointer flex justify-between items-center hover:bg-[#1b212b]" onClick={() => toggleSection('globalStats')}>
              <h2 className="font-bold text-sm text-gray-200 flex items-center gap-2">🌐 الإحصائيات العامة (ضمن الفلتر)</h2>
              <span className="text-gray-400 font-bold">{openSections.globalStats ? '➖' : '➕'}</span>
            </div>
            {openSections.globalStats && (
              <div className="p-4 pt-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in">
                <div className="bg-[#0d1015] border border-[#232936] p-6 rounded-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1 h-full bg-[#C5A059]"></div>
                  <div className="text-gray-400 text-sm font-bold mb-2">الطلاب النشطين</div>
                  <div className="text-4xl font-bold text-white flex items-center gap-3">
                    <span>🎓</span> {globalStats.activeSt}
                  </div>
                </div>

                <div className="bg-[#0d1015] border border-[#232936] p-6 rounded-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1 h-full bg-blue-500"></div>
                  <div className="text-gray-400 text-sm font-bold mb-2">المعلمين النشطين</div>
                  <div className="text-4xl font-bold text-white flex items-center gap-3">
                    <span>👨‍🏫</span> {globalStats.activeTe}
                  </div>
                </div>

                <div className="bg-[#0d1015] border border-[#232936] p-6 rounded-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1 h-full bg-emerald-500"></div>
                  <div className="text-gray-400 text-sm font-bold mb-2">معدل التحويل الشامل</div>
                  <div className="text-4xl font-bold text-white flex items-center gap-3">
                    <span>📈</span> {globalStats.convRate}%
                  </div>
                </div>

                <div className="bg-[#0d1015] border border-[#232936] p-6 rounded-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1 h-full bg-orange-500"></div>
                  <div className="text-gray-400 text-sm font-bold mb-2">ترايلات قيد الانتظار</div>
                  <div className="text-4xl font-bold text-white flex items-center gap-3">
                    <span>⏳</span> {globalStats.pendingT}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg transition-all duration-300">
              <div className="p-6 cursor-pointer flex justify-between items-center hover:bg-[#1b212b]" onClick={() => toggleSection('trialsPerf')}>
                <h2 className="text-lg font-bold text-gray-200 flex items-center gap-2">
                  <span>🎯</span> أداء الحصص التجريبية (Trials)
                </h2>
                <span className="text-gray-400 font-bold">{openSections.trialsPerf ? '➖' : '➕'}</span>
              </div>
              {openSections.trialsPerf && (
                <div className="px-6 pb-6 space-y-6 animate-in fade-in">
                  <div>
                    <div className="flex justify-between text-sm mb-2 font-bold">
                      <span className="text-gray-400">إجمالي الترايلات المسجلة</span>
                      <span className="text-white">{globalStats.totalT}</span>
                    </div>
                    <div className="w-full bg-[#0d1015] rounded-full h-3">
                      <div className="bg-gray-600 h-3 rounded-full" style={{ width: '100%' }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-2 font-bold">
                      <span className="text-emerald-400">ترايلات ناجحة (اشتركوا)</span>
                      <span className="text-white">{globalStats.successT}</span>
                    </div>
                    <div className="w-full bg-[#0d1015] rounded-full h-3">
                      <div className="bg-emerald-500 h-3 rounded-full transition-all duration-1000" style={{ width: `${globalStats.totalT > 0 ? (globalStats.successT / globalStats.totalT) * 100 : 0}%` }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-2 font-bold">
                      <span className="text-red-400">ترايلات فاشلة</span>
                      <span className="text-white">{globalStats.failedT}</span>
                    </div>
                    <div className="w-full bg-[#0d1015] rounded-full h-3">
                      <div className="bg-red-500 h-3 rounded-full transition-all duration-1000" style={{ width: `${globalStats.totalT > 0 ? (globalStats.failedT / globalStats.totalT) * 100 : 0}%` }}></div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-gradient-to-br from-[#1b212b] to-[#161a22] border border-blue-900/30 rounded-xl shadow-lg transition-all duration-300">
              <div className="p-6 cursor-pointer flex justify-between items-center hover:bg-[#232936]/50" onClick={() => toggleSection('insights')}>
                <h2 className="text-lg font-bold text-blue-400 flex items-center gap-2">
                  <span>💡</span> ملخص القيادة (CEO Insights)
                </h2>
                <span className="text-blue-400 font-bold">{openSections.insights ? '➖' : '➕'}</span>
              </div>
              {openSections.insights && (
                <div className="px-6 pb-6 animate-in fade-in">
                  <ul className="space-y-4 text-sm text-gray-300 leading-relaxed font-semibold">
                    <li className="flex gap-3 items-start">
                      <span className="text-emerald-400 mt-1">●</span>
                      <span>ضمن هذه الفترة، انضم <strong>{globalStats.activeSt} طالب نشط</strong> يعتمدون على الأكاديمية. كل طالب إضافي يقلل من نسبة التكاليف التشغيلية ويزيد صافي الربح.</span>
                    </li>
                    <li className="flex gap-3 items-start">
                      <span className="text-[#C5A059] mt-1">●</span>
                      <span>معدل الإقناع الشامل هو <strong>{globalStats.convRate}%</strong>. {parseFloat(globalStats.convRate) >= 50 ? 'هذا معدل ممتاز جداً ويدل على قوة المعلمين!' : 'حاول تحسين هذا المعدل بمتابعة أسباب الرفض مع الأسر.'}</span>
                    </li>
                    <li className="flex gap-3 items-start">
                      <span className="text-orange-400 mt-1">●</span>
                      <span>يوجد <strong>{globalStats.pendingT} حصص تجريبية قيد الانتظار</strong>. توجيه المشرفين لمتابعتها سيزيد من الإيرادات المتوقعة بشكل مباشر.</span>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg transition-all duration-300">
            <div className="p-4 sm:p-6 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 cursor-pointer hover:bg-[#1b212b]" onClick={() => toggleSection('teachersPerf')}>
              <h2 className="text-lg font-bold text-[#C5A059] flex items-center gap-2">👨‍🏫 تقييم أداء المعلمين</h2>
              <div className="flex items-center gap-4" onClick={e => e.stopPropagation()}>
                <select
                  value={selectedTeacher}
                  onChange={(e) => setSelectedTeacher(e.target.value)}
                  className="bg-[#0d1015] border border-[#232936] text-white px-3 py-1.5 rounded-lg text-sm outline-none focus:border-[#C5A059]"
                >
                  <option value="all">كل المعلمين</option>
                  {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
                <span className="text-[#C5A059] font-bold cursor-pointer" onClick={() => toggleSection('teachersPerf')}>{openSections.teachersPerf ? '➖' : '➕'}</span>
              </div>
            </div>

            {openSections.teachersPerf && (
              <div className="px-4 sm:px-6 pb-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in">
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
            )}
          </div>

          {isMaster && (
            <div className="bg-gradient-to-br from-[#161a22] to-[#1a1010] border border-red-900/30 rounded-xl shadow-lg transition-all duration-300 mt-6">
              <div className="p-4 sm:p-6 cursor-pointer flex justify-between items-center hover:bg-red-900/10" onClick={() => toggleSection('supervisorsPerf')}>
                <h2 className="text-lg font-bold text-red-400 flex items-center gap-2">👑 عين الصقر: أداء المشرفين (للمديرين فقط)</h2>
                <span className="text-red-400 font-bold">{openSections.supervisorsPerf ? '➖' : '➕'}</span>
              </div>
              
              {openSections.supervisorsPerf && (
                <div className="px-4 sm:px-6 pb-6 overflow-x-auto animate-in fade-in">
                  <table className="w-full text-right min-w-[700px] text-sm border-t border-red-900/20">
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
                            {(sup.role || '').toLowerCase() === 'master' && (
                              <span className="text-[10px] bg-red-900/50 text-red-400 px-2 py-0.5 rounded">مدير</span>
                            )}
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
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
