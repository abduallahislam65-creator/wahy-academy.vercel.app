// المسار: app/api/parse/route.ts
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { rawMessage } = await req.json();
    
    const apiKey = process.env.NEXT_PUBLIC_GROQ_API_KEY || process.env.GROQ_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json({ error: "مفتاح الذكاء الاصطناعي مفقود من الخادم" }, { status: 500 });
    }

    const prompt = `أنت محرك استخراج بيانات دقيق. استخرج البيانات من الرسالة التالية وأرجعها في صورة JSON مسطح فقط.
⚠️ شرط أساسي: يجب أن تكون جميع القيم نصوصاً عادية (Strings) فقط ولا تضع كائنات أو مصفوفات داخل القيم.

الهيكل المطلوب:
{
  "studentInfo": "أسماء الطلاب وأعمارهم كنص عادي فقط",
  "subjects": "المادة المطلوبة",
  "trialDay": "اليوم (اليوم، غدًا، السبت، الأحد...)",
  "studentTime": "موعد الحصة بتوقيت الطالب",
  "localTime": "موعد الحصة بتوقيتنا",
  "teacherName": "اسم المعلم كنص عادي"
}

نص الرسالة:
${rawMessage}`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "groq/compound",
        response_format: { type: "json_object" },
        max_tokens: 500, // 👈 الحل السحري: منع النظام من حجز آلاف التوكنز وتجاوز الليميت
        temperature: 0.1, // 👈 لتقليل الإبداع وجعل الـ JSON دقيقاً جداً وبدون أخطاء
        messages: [
          { role: "system", content: "You are a JSON data extractor. You must only return a flat JSON object where every single field value is a string." },
          { role: "user", content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "خطأ في معالجة الطلب");

    const parsedData = JSON.parse(data.choices[0].message.content);
    return NextResponse.json(parsedData);
    
  } catch (error: any) {
    console.error("API Error:", error);
    return NextResponse.json({ error: error.message || "فشل التحليل" }, { status: 500 });
  }
}
