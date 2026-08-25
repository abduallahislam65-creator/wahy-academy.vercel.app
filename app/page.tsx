export default function Home() {
  return (
    <>
      {/* استدعاء خط القاهرة الفخم من جوجل */}
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
      `}} />
      
      <div className="min-h-screen bg-[#0a0f16] text-white flex flex-col items-center justify-center p-4 font-cairo" dir="rtl">
        
        {/* اللوجو (تم تقليل المسافة السفلية) */}
        <div className="mb-2 flex justify-center mt-[-40px]">
          <img 
            src="/Logo.png" 
            alt="لوجو أكاديمية وحي" 
            className="w-48 md:w-56 h-auto drop-shadow-[0_0_20px_rgba(212,175,55,0.15)] hover:scale-105 transition-transform duration-500"
          />
        </div>

        {/* العناوين */}
        <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-1 tracking-tight">
          أكاديمية وحي
        </h1>
        
        <p className="text-lg md:text-xl text-gray-400 mb-10 text-center max-w-lg font-semibold">
          نظام إدارة الموارد المؤسسية (ERP)
        </p>

        {/* لوحة حالة النظام بتصميم فخم ومطور */}
        <div className="bg-[#111827] border border-gray-800 p-6 rounded-2xl shadow-2xl w-full max-w-md relative overflow-hidden">
          {/* شريط علوي متدرج */}
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-600 to-teal-900"></div>
          
          <h2 className="text-lg font-bold text-gray-200 border-b border-gray-800/80 pb-3 mb-5 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
            حالة اتصال النظام
          </h2>
          
          <div className="space-y-4">
            {/* حالة الواجهة */}
            <div className="flex justify-between items-center bg-gray-900/60 p-3 rounded-lg border border-gray-800/50 hover:bg-gray-800/40 transition-colors">
              <span className="text-gray-300 text-sm font-bold">خوادم الواجهة (Vercel)</span>
              <span className="text-emerald-400 font-bold text-xs bg-emerald-900/30 px-3 py-1.5 rounded-md flex items-center gap-1.5 border border-emerald-900/50">
                تعمل بكفاءة
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"></path></svg>
              </span>
            </div>
            
            {/* حالة قاعدة البيانات */}
            <div className="flex justify-between items-center bg-gray-900/60 p-3 rounded-lg border border-gray-800/50 hover:bg-gray-800/40 transition-colors">
              <span className="text-gray-300 text-sm font-bold">قاعدة البيانات (Supabase)</span>
              <span className="text-emerald-400 font-bold text-xs bg-emerald-900/30 px-3 py-1.5 rounded-md flex items-center gap-1.5 border border-emerald-900/50">
                متصلة ومؤمنة
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"></path></svg>
              </span>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
