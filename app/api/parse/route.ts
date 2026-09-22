import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { rawMessage } = await req.json();
    
    // المفتاح محمي في السيرفر ولن يظهر للمستخدم أبداً
    const apiKey = process.env.NEXT_PUBLIC_GROQ_API_KEY || process.env.GROQ_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json({ error: "مفتاح الذكاء الاصطناعي مفقود من الخادم" }, { status: 500 });
    }

    const prompt = `استخرج البيانات التالية بصيغة JSON فقط:
    - "studentInfo": أسماء الطلاب وأعمارهم.
    - "subjects": المادة المطلوبة.
    - "trialDay": اليوم (اليوم، غدًا، السبت، الأحد...).
    - "studentTime": موعد الحصة بتوقيت الطالب.
    - "localTime": موعد الحصة بتوقيتنا.
    - "teacherName": اسم المعلم.
    نص الرسالة: ${rawMessage}
    
    IMPORTANT: Output ONLY a raw JSON object. Do not use markdown blocks like \`\`\`json. Start directly with {.`;

    // 👈 قمنا بفصل الرابط هنا ليكون نظيفاً ومحمياً من أخطاء النسخ
    const apiUrl = "https://api.groq.com/openai/v1/chat/completions";

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gemma2-9b-it",
        response_format: { type: "json_object" }, 
        max_tokens: 500,
        temperature: 0,
        messages: [
          { 
            role: "system", 
            content: "You are a JSON data extractor. Output raw JSON only. Never use markdown formatting." 
          },
          { role: "user", content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "خطأ في السيرفر");

    const parsedData = JSON.parse(data.choices[0].message.content);
    return NextResponse.json(parsedData);
    
  } catch (error: any) {
    console.error("API Error:", error);
    return NextResponse.json({ error: error.message || "فشل التحليل" }, { status: 500 });
  }
}
