// المسار: app/dashboard/users/actions.ts
"use server";

import { createClient } from '@supabase/supabase-js';

// تنظيف وتأمين المدخلات (Sanitization)
const sanitizeInput = (input: string): string => {
  return input.replace(/[<>]/g, '').trim();
};

// تجهيز عميل الإدارة (تجنب تكرار الكود في كل دالة)
const getAdminClient = () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('المفتاح السري SUPABASE_SERVICE_ROLE_KEY مفقود في متغيرات البيئة');
  }

  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
};

// 1. دالة إنشاء مستخدم جديد
export async function createSystemUser(email: string, password: string, fullName: string, role: string) {
  try {
    const safeFullName = sanitizeInput(fullName);
    const safeEmail = sanitizeInput(email);

    if (password.length < 6) {
      return { success: false, error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' };
    }

    const validRoles = ['master', 'admin', 'supervisor', 'teacher'];
    if (!validRoles.includes(role)) {
      return { success: false, error: 'تم رفض الطلب: الصلاحية غير معتمدة في النظام.' };
    }

    const supabaseAdmin = getAdminClient();

    // إنشاء حساب الدخول في Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: safeEmail,
      password: password,
      email_confirm: true,
    });

    if (authError) return { success: false, error: authError.message };

    // تسجيل المستخدم في جدول profiles
    if (authData.user) {
      const { error: profileError } = await supabaseAdmin
        .from('profiles')
        .upsert([{ 
          id: authData.user.id, 
          full_name: safeFullName, 
          role: role,
          is_active: true,
          created_at: new Date().toISOString()
        }]);

      if (profileError) return { success: false, error: profileError.message };
    }

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء الإنشاء' };
  }
}

// 2. دالة حذف مستخدم مع فك كافة الارتباطات
export async function deleteSystemUser(userId: string) {
  try {
    const supabaseAdmin = getAdminClient();

    // فك الارتباطات في جميع الجداول المرتبطة بهذا المستخدم
    await Promise.all([
      supabaseAdmin.from('students').update({ supervisor_id: null }).eq('supervisor_id', userId),
      supabaseAdmin.from('trials').update({ supervisor_id: null }).eq('supervisor_id', userId),
      supabaseAdmin.from('teachers').update({ supervisor_id: null }).eq('supervisor_id', userId),
      supabaseAdmin.from('expenses').update({ created_by: null }).eq('created_by', userId),
      supabaseAdmin.from('student_invoices').update({ supervisor_id: null }).eq('supervisor_id', userId),
      supabaseAdmin.from('teacher_payslips').update({ supervisor_id: null }).eq('supervisor_id', userId),
      supabaseAdmin.from('supervisor_payslips').update({ supervisor_id: null }).eq('supervisor_id', userId)
    ]);

    // حذف السجل من جدول profiles
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .delete()
      .eq('id', userId);

    if (profileError) return { success: false, error: profileError.message };

    // حذف الحساب من Supabase Auth
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authError) return { success: false, error: authError.message };

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء الحذف' };
  }
}

// 3. دالة تفعيل/تعطيل الحساب
export async function toggleUserStatus(userId: string, currentStatus: boolean) {
  try {
    const supabaseAdmin = getAdminClient();

    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ is_active: !currentStatus })
      .eq('id', userId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'حدث خطأ أثناء تغيير حالة الحساب' };
  }
}
