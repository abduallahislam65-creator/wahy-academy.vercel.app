export default function Login() {
  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
        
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
        
        {/* اللوجو المصغر */}
        <div className="mb-6 flex justify-center z-10">
          <img 
            src="/Logo.png" 
            alt="لوجو أكاديمية وحي" 
            className="w-32 md:w-40 h-auto drop-shadow-[0_10px_15px_rgba(0,0,0,0.5)]"
          />
        </div>

        {/* صندوق تسجيل الدخول */}
        <div className="bg-[#161a22]/95 backdrop-blur-sm border border-[#232936] p-8 rounded-xl shadow-[0_25px_50px_-12px_rgba(0,0,0,0.8)] w-full max-w-md z-10 relative">
          
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-white mb-2">تسجيل الدخول</h2>
            <p className="text-sm text-[#8E9BAE] font-semibold">بوابة الدخول الآمنة لمسؤولي النظام</p>
          </div>
          
          <form className="space-y-5">
            {/* حقل البريد الإلكتروني */}
            <div>
              <label className="block text-[#9BA5B5] text-sm font-bold mb-2">البريد الإلكتروني</label>
              <input 
                type="email" 
                placeholder="admin@wahy.academy" 
                className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors shadow-inner" 
                dir="ltr"
              />
            </div>
            
            {/* حقل كلمة المرور */}
            <div>
              <label className="block text-[#9BA5B5] text-sm font-bold mb-2">كلمة المرور</label>
              <input 
                type="password" 
                placeholder="••••••••" 
                className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059] transition-colors shadow-inner" 
                dir="ltr"
              />
            </div>
            
            {/* زر الدخول الذهبي */}
            <button 
              type="button" 
              className="w-full mt-4 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-extrabold text-lg py-3 rounded-lg shadow-[0_0_20px_rgba(197,160,89,0.3)] transition-all transform hover:scale-[1.02]"
            >
              دخول للنظام
            </button>
          </form>

          {/* شريط الأمان السفلي */}
          <div className="mt-8 pt-4 border-t border-[#232936] flex justify-center items-center gap-2 text-[#6B7A90]">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
            <span className="text-xs font-semibold">بوابة مؤمنة بتشفير Supabase</span>
          </div>

        </div>
      </div>
    </>
  );
}
