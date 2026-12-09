import { appendFile, mkdir } from "node:fs/promises";
import { Resend } from "resend";
import nodemailer from "nodemailer";

const devEmailDirectory = new URL("../../storage/", import.meta.url);
const devEmailLog = new URL("dev-emails.log", devEmailDirectory);

async function deliverEmail(message: {
  to: string[];
  subject: string;
  text: string;
}) {
  if (process.env.SMTP_HOST) {
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.replace(/\s/g, "");
    const port = Number(process.env.SMTP_PORT || 465);
    if (!user || !pass || ![465, 587].includes(port))
      throw new Error("SMTP configuration is incomplete.");
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user, pass },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      logger: false,
      debug: false,
    });
    try {
      const result = await transport.sendMail({
        ...message,
        from: { name: "MOTEXA", address: user },
      });
      if (!result.accepted.length || result.rejected.length)
        throw new Error("Email recipient was not accepted.");
      return { data: { id: result.messageId }, error: null };
    } catch (error) {
      const safe = error as { code?: string; responseCode?: number };
      console.error("SMTP delivery failed", {
        code: safe.code,
        responseCode: safe.responseCode,
      });
      throw new Error("Email could not be sent through SMTP.");
    } finally {
      transport.close();
    }
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  // Development only: keep the same email line in the console and the ignored local storage directory.
  if ((!apiKey || !from) && process.env.NODE_ENV !== "production") {
    const line = `[DEV EMAIL] to=${message.to.join(",")} subject=${message.subject} | ${message.text}`.replace(/[\r\n]+/g, " ");
    console.log(line);
    if (process.env.NODE_ENV !== "test") {
      try {
        await mkdir(devEmailDirectory, { recursive: true, mode: 0o700 });
        await appendFile(devEmailLog, line + "\n", { encoding: "utf8", mode: 0o600 });
      } catch {
        console.error("Could not append the development email to storage/dev-emails.log.");
      }
    }
    return { data: { id: "dev-console" }, error: null };
  }
  if (!apiKey || !from)
    throw new Error("Resend email configuration is missing.");
  return new Resend(apiKey).emails.send({
    ...message,
    from: `MOTEXA <${from}>`,
  });
}

type InvitationEmailInput = {
  to: string;
  fullName: string;
  permission: string;
  activationLink: string;
  expoGoActivationLink?: string;
};

const departmentNames: Record<string, string> = {
  MANAGE_MECHANICS: "Mechanics Management",
  MANAGE_SPARE_PARTS: "Spare Parts Management",
  MANAGE_TOWING: "Towing Management",
};

export async function sendAdminInvitationEmail({
  to,
  fullName,
  permission,
  activationLink,
  expoGoActivationLink,
}: InvitationEmailInput) {
  const department = departmentNames[permission] ?? "Administration";

  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | Administrator Invitation",
    text: [
      `Hello ${fullName},`,
      "",
      "You have been invited to join MOTEXA as an administrator.",
      `Department: ${department}`,
      "",
      "Activate your account using this link:",
      activationLink,
      ...(expoGoActivationLink
        ? ["", "Expo Go test only (same Wi-Fi):", expoGoActivationLink]
        : []),
      "",
      "This invitation expires in 24 hours.",
      "If you did not expect this invitation, ignore this email.",
      "",
      "MOTEXA Team",
    ].join("\n"),
  });

  if (error || !data?.id) {
    console.error("Resend invitation delivery failed:", {
      name: error?.name,
      message: error?.message,
    });

    throw new Error("Failed to send administrator invitation email.");
  }

  return { emailId: data.id };
}

type OtpEmailInput = {
  to: string;
  fullName: string;
  otp: string;
};

export async function sendAdminOtpEmail({ to, fullName, otp }: OtpEmailInput) {
  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | Administrator Verification Code",
    text: [
      `Hello ${fullName},`,
      "",
      "Your MOTEXA administrator verification code is:",
      "",
      otp,
      "",
      "This code expires in 5 minutes.",
      "Never share this code with anyone.",
      "",
      "If you did not request this code, ignore this email.",
      "",
      "MOTEXA Security Team",
    ].join("\n"),
  });

  if (error || !data?.id) {
    console.error("Resend OTP email error:", {
      name: error?.name,
      message: error?.message,
    });

    throw new Error("Failed to send administrator OTP email.");
  }

  return { emailId: data.id };
}

// Password recovery is deliberately separate from administrator invitation verification.
export async function sendPasswordResetOtpEmail({
  to,
  fullName,
  otp,
}: OtpEmailInput) {
  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | Password Recovery Code",
    text: [
      `Hello ${fullName},`,
      "",
      "A password reset was requested for your MOTEXA account.",
      "Your password recovery verification code is:",
      "",
      otp,
      "",
      "This code expires in 5 minutes. Never share it with anyone.",
      "This code is for password recovery only, not for administrator invitation activation.",
      "If you did not request a password reset, ignore this email. Your password has not changed.",
      "",
      "تم طلب استعادة كلمة مرور حسابك في MOTEXA.",
      "رمز التحقق أعلاه صالح لمدة 5 دقائق. لا تشاركه مع أي شخص.",
      "إذا لم تطلب الاستعادة، تجاهل هذه الرسالة. لم يتم تغيير كلمة المرور.",
      "",
      "MOTEXA Security Team",
    ].join("\n"),
  });
  if (error || !data?.id)
    throw new Error("Password recovery email could not be delivered.");
  return { emailId: data.id };
}

/** A garage owner added this mechanic: the same set-your-password code as a driver invitation, with the garage name. */
export async function sendGarageMechanicInviteEmail({ to, fullName, otp, company }: OtpEmailInput & { company: string }) {
  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | You were added as a garage mechanic",
    text: [
      `Hello ${fullName},`,
      "",
      `${company} added you as a mechanic on MOTEXA.`,
      "To set your password: open MOTEXA, choose Forgot password, enter this email and this code:",
      "",
      otp,
      "",
      "This code expires in 5 minutes. Never share it with anyone.",
      "",
      `أضافتك ${company} كميكانيكي في MOTEXA. لتعيين كلمة المرور: افتح التطبيق واختر "نسيت كلمة المرور" ثم أدخل بريدك وهذا الرمز.`,
      "",
      "MOTEXA Team",
    ].join("\n"),
  });
  if (error || !data?.id) throw new Error("Mechanic invitation email could not be delivered.");
  return { emailId: data.id };
}

// A tow company added this person as a driver: the code lets them set a password (same recovery flow, different wording).
export async function sendDriverInviteEmail({ to, fullName, otp, company }: OtpEmailInput & { company: string }) {
  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | You were added as a tow driver",
    text: [
      `Hello ${fullName},`,
      "",
      `${company} added you as a tow driver on MOTEXA.`,
      "To set your password: open MOTEXA, choose Forgot password, enter this email and this code:",
      "",
      otp,
      "",
      "This code expires in 5 minutes. Never share it with anyone.",
      "",
      `أضافتك ${company} كسائق سحب في MOTEXA. لتعيين كلمة المرور: افتح التطبيق واختر "نسيت كلمة المرور" ثم أدخل بريدك وهذا الرمز.`,
      "",
      "MOTEXA Team",
    ].join("\n"),
  });
  if (error || !data?.id) throw new Error("Driver invitation email could not be delivered.");
  return { emailId: data.id };
}

// Customer signup: the code that confirms the email. Same delivery and wording rules as the other codes.
export async function sendSignupCodeEmail({ to, fullName, otp }: OtpEmailInput) {
  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | Email verification code",
    text: [
      `Hello ${fullName},`,
      "",
      "Your MOTEXA email verification code is:",
      "",
      otp,
      "",
      "This code expires in 5 minutes. Never share it with anyone.",
      "If you did not create a MOTEXA account, ignore this email.",
      "",
      "رمز تأكيد بريدك في MOTEXA أعلاه، وهو صالح لمدة 5 دقائق. لا تشاركه مع أي شخص.",
      "إذا لم تنشئ حسابًا في MOTEXA، تجاهل هذه الرسالة.",
      "",
      "MOTEXA Team",
    ].join("\n"),
  });
  if (error || !data?.id) throw new Error("Signup code email could not be delivered.");
  return { emailId: data.id };
}

// Someone signed up with an email that already has an account: tell the owner (the app shows the same reply either way).
export async function sendAccountExistsEmail({ to, fullName }: { to: string; fullName: string }) {
  const { data, error } = await deliverEmail({
    to: [to],
    subject: "MOTEXA | You already have an account",
    text: [
      `Hello ${fullName},`,
      "",
      "Someone tried to create a MOTEXA account with this email, but you already have one.",
      "Sign in with this email, or choose Forgot password if you do not remember it.",
      "If this was not you, you can ignore this email. Nothing changed in your account.",
      "",
      "حاول أحدهم إنشاء حساب في MOTEXA بهذا البريد، ولديك حساب به بالفعل.",
      "سجّل الدخول بهذا البريد، أو اختر \"نسيت كلمة المرور\" إذا لم تتذكرها. إذا لم تكن أنت، تجاهل هذه الرسالة؛ لم يتغير شيء في حسابك.",
      "",
      "MOTEXA Team",
    ].join("\n"),
  });
  if (error || !data?.id) throw new Error("Account notice email could not be delivered.");
  return { emailId: data.id };
}
