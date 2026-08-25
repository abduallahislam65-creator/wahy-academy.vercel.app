export default function Home() {
  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
        
        /* تأثير الجدار الفخم المأخوذ من تصميم اللوجو الأصلي */
        .bg-royal-wall {
          background-color: #12151c;
          background-image: repeating-linear-gradient(
            to right,
            transparent,
            transparent 80px,
            rgba(255, 255, 255, 0.015) 80px,
            rgba(255, 255, 255, 0.015) 81px
          ), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%);
        }
      `}} />
      
      <div className="min-h-screen bg-royal-wall flex flex-col items-center justify-center p-4 font-cairo" dir="rtl">
        
        {/* اللوجو */}
        <div className="flex justify-center z-10 relative z-20">
          <img 
            src="/Logo.png" 
            alt="لوجو أكاديمية وحي" 
            className="w-56 md:w-64 h-auto drop-shadow-[0_15px_25px_rgba(0,0,0,0.6)] relative z-20"
          />
        </div>

        {/* 
          اسم الأكاديمية: 
          تم زيادة السحب للأعلى (mt-[-55px]) لتعويض المساحة وضم الكلمة للوجو 
        */}
        <h1 className="mt-[-55px] text-4xl md:text-5xl font-extrabold mb-1 tracking-tight bg-gradient-to-r from-[#C5A059] via-[#F3E5AB] to-[#C5A059] text-transparent bg-clip-text z-10 relative drop-shadow-md py-4 leading-normal">
          أكاديمية وحي
        </h1>
        
        {/* الوصف: تم سحبه قليلاً للأعلى أيضاً لضبط التناسق */}
        <p className="mt-[-10px] text-lg md:text-xl text-[#8E9BAE] mb-12 text-center max-w-lg font-semibold leading-relaxed z-10 relative">
          نظام إدارة الموارد المؤسسية (ERP) المتقدم
        </p>

        {/* لوحة التحكم */}
        <div className="bg-[#161a22]/95 backdrop-blur-sm border border-[#232936] p-7 rounded-lg shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)] w-full max-w-md z-10 relative">
          
          <h2 className="text-xs tracking-widest font-bold text-[#6B7A90] border-b border-[#232936] pb-4 mb-6 flex items-center gap-2 uppercase">
            <span className="w-2 h-2 rounded-sm bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
            حالة ربط النظام (SYSTEM STATUS)
          </h2>
          
          <div className="space-y-3">
            {/* Vercel Status */}
            <div className="flex justify-between items-center bg-[#0d1015] p-3.5 rounded border border-[#1b212b]">
              <span className="text-[#9BA5B5] text-sm font-semibold">خوادم الواجهة (Vercel)</span>
              <span className="text-emerald-500 font-bold text-xs flex items-center gap-1.5">
                متصل بكفاءة
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
              </span>
            </div>
            
            {/* Supabase Status */}
            <div className="flex justify-between items-center bg-[#0d1015] p-3.5 rounded border border-[#1b212b]">
              <span className="text-[#9BA5B5] text-sm font-semibold">قاعدة البيانات (Supabase)</span>
              <span className="text-emerald-500 font-bold text-xs flex items-center gap-1.5">
                مؤمنة ونشطة
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
              </span>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
