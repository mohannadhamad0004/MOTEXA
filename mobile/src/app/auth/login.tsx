import { palette as motexaTheme } from "../../components/DesignTokens";
import AuthHeader, { useAuthTitle } from "../../components/auth/AuthHeader";
import BrandMonogram from "../../components/auth/BrandMonogram";
import Svg, { Path } from "react-native-svg";
import { EditorialTitle } from "../../components/PremiumUI";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppearanceStyles, useAppearance } from "../../components/Appearance";

import { useLanguage } from "../../i18n/LanguageContext";
import { Text, VisualProvider, HeroReveal } from "../../components/MotexaVisual";

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Image,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import * as SecureStore from "../../components/SessionStore";
import { apiUrl, saveSession } from "../../core/config/api";
import MotexaDialog from "../../components/MotexaDialog";
import { landingFor } from "../../core/session/landing";
import { holdPassword } from "../../core/session/pendingSignup";

const API_BASE = apiUrl();

const AUTH_URL = apiUrl("/auth/login");

const REMEMBER_EMAIL_KEY = "motexa_remembered_email";
async function readRememberedEmail() {
  try {
    return Platform.OS === "web"
      ? typeof localStorage === "undefined"
        ? null
        : localStorage.getItem(REMEMBER_EMAIL_KEY)
      : await SecureStore.getItemAsync(REMEMBER_EMAIL_KEY);
  } catch {
    return null;
  }
}
async function rememberEmail(value: string | null) {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      if (value) localStorage.setItem(REMEMBER_EMAIL_KEY, value);
      else localStorage.removeItem(REMEMBER_EMAIL_KEY);
    }
    return;
  }
  if (value) await SecureStore.setItemAsync(REMEMBER_EMAIL_KEY, value);
  else await SecureStore.deleteItemAsync(REMEMBER_EMAIL_KEY);
}
export default function LoginScreen() {
  const s = useAppearanceStyles(baseStyles);
  const insets = useSafeAreaInsets();
  const titleFont = useAuthTitle();
  const [focusedField, setFocusedField] = useState<"email" | "password" | null>(null);
  const { dark } = useAppearance();

  const { isArabic: ar } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const emailTouched = useRef(false),
    rememberTouched = useRef(false),
    passwordInput = useRef<TextInput>(null);
  useEffect(() => {
    let active = true;
    void readRememberedEmail().then((saved) => {
      if (active && saved && !emailTouched.current && !rememberTouched.current) {
        setEmail(saved);
        setRemember(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  const [loading, setLoading] = useState(false);
  const [dialog, setDialog] = useState({
    visible: false,
    title: "",
    message: "",
  });

  const t = (en: string, arabic: string) => (ar ? arabic : en);

  const error = (message: string) => {
    setDialog({
      visible: true,
      title: t("Sign In Failed", "تعذر تسجيل الدخول"),
      message,
    });
  };

  const signIn = async () => {
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      error(t("Enter a valid email address.", "أدخل بريدًا إلكترونيًا صحيحًا."));
      return;
    }

    if (!password) {
      error(t("Password is required.", "كلمة المرور مطلوبة."));
      return;
    }

    if (!API_BASE) {
      error(t("API URL is not configured.", "رابط الخادم غير مُعدّ."));
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(AUTH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });
      const data = await response.json();

      if (response.status === 429) {
        error(
          t(
            "Too many sign-in attempts. Please wait 15 minutes and try again.",
            "محاولات تسجيل دخول كثيرة. يرجى الانتظار 15 دقيقة ثم المحاولة مجددًا.",
          ),
        );
        return;
      }

      // signed up, email not confirmed yet: the code screen (the password stays in memory only, for the code check)
      if (response.status === 403 && data?.code === "EMAIL_NOT_VERIFIED") {
        holdPassword(normalizedEmail, password);
        router.push({
          pathname: "/auth/verify-email",
          params: { email: normalizedEmail, sent: data.codeSent ? "1" : "0" },
        });
        return;
      }

      if (response.status === 401) {
        error(t("Invalid email or password.", "البريد الإلكتروني أو كلمة المرور غير صحيحة."));
        return;
      }

      if (!response.ok) {
        error(data.message || data.error || t("Invalid credentials.", "بيانات الدخول غير صحيحة."));
        return;
      }

      const token = data.token || data.accessToken;
      const user = data.user;

      if (!token || !user) {
        error(t("Unexpected server response.", "استجابة غير متوقعة من الخادم."));
        return;
      }

      if (user.status !== "ACTIVE") {
        error(t("Your account is not active.", "حسابك غير مفعّل."));
        return;
      }

      // where to go comes from the server's role only (one sign-in screen for everyone; every area checks access again)
      const permissions: string[] = Array.isArray(user.adminPermissions)
        ? user.adminPermissions.map((item: string | { permission: string }) =>
            typeof item === "string" ? item : item.permission,
          )
        : [];
      const target = landingFor(user.role, permissions);
      if (!target) {
        error(t("This account is not assigned to a department yet.", "هذا الحساب غير مرتبط بأي قسم بعد."));
        return;
      }

      await saveSession(token, data.refreshToken);
      try {
        await rememberEmail(remember ? normalizedEmail : null);
      } catch {
        console.warn("Sign-in preference could not be saved.");
      }

      router.replace(target as Href);
    } catch (err) {
      console.error("MOTEXA LOGIN ERROR:", err);

      error(t("Login failed. Check the Expo terminal for details.", "فشل تسجيل الدخول. راجع الخطأ في شاشة Expo."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <VisualProvider>
      <View style={s.root}>
        <StatusBar barStyle={dark ? "light-content" : "dark-content"} />
        <LinearGradient colors={dark ? motexaTheme.canvasDark : motexaTheme.canvas} style={StyleSheet.absoluteFill} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={true}
            contentContainerStyle={[
              s.content,
              { paddingTop: insets.top + 2, paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <AuthHeader
              onBack={() => router.replace("/")}
              backDisabled={loading}
              backLabel={t("Back to introduction", "العودة إلى المقدمة")}
            />
            <View style={s.surface}>
              <HeroReveal style={s.photo}>
                <Image
                  accessible={false}
                  source={require("../../../assets/images/ferrari-haim-charbit.jpg")}
                  resizeMode="cover"
                  style={{ width: "100%", height: "100%" }}
                />
                <LinearGradient
                  pointerEvents="none"
                  colors={["#2B1B0B22", "transparent", "#33200E33"]}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[s.photoCaption, { flexDirection: ar ? "row-reverse" : "row" }]}>
                  <View style={[s.roleBadge, { flexDirection: ar ? "row-reverse" : "row" }]}>
                    <Ionicons name="person-circle-outline" size={16} color="#FFF1DF" />
                    <Text style={{ fontSize: 12, lineHeight: 21, color: "#FFF1DF", flexShrink: 1 }}>
                      {t("My account", "حسابي")}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 10, lineHeight: 18, color: "#FFF1DF", letterSpacing: 1 }}>
                    MOTEXA / ACCESS
                  </Text>
                </View>
                <Svg
                  pointerEvents="none"
                  width="100%"
                  height={48}
                  viewBox="0 0 390 48"
                  preserveAspectRatio="none"
                  style={{ position: "absolute", bottom: -1, left: 0 }}
                >
                  <Path d="M0 43 C135 53 275 43 390 0 L390 48 L0 48 Z" fill={dark ? "#30231B" : "#FFF9EF"} />
                </Svg>
              </HeroReveal>
              <View style={s.form}>
                <BrandMonogram size={230} style={{ left: undefined, right: -20, top: 20 }} />
                <View
                  style={{
                    flexDirection: ar ? "row-reverse" : "row",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 16,
                  }}
                >
                  <EditorialTitle
                    accent={false}
                    accessibilityRole="header"
                    style={[
                      s.formTitle,
                      {
                        fontFamily: titleFont,
                        fontSize: ar ? 25 : 34,
                        lineHeight: ar ? 38 : 46,
                        fontWeight: "400",
                        textAlign: ar ? "right" : "left",
                        flex: 1,
                      },
                    ]}
                  >
                    {t("Welcome back.", "مرحبًا بعودتك.")}
                  </EditorialTitle>
                  <Text
                    style={{
                      color: dark ? "#C6A27A" : "#97704D",
                      fontSize: 10,
                      letterSpacing: 1,
                      lineHeight: 20,
                      paddingTop: 13,
                    }}
                  >
                    {t("SIGN IN", "تسجيل الدخول")}
                  </Text>
                </View>
                <Text style={[s.formSubtitle, { textAlign: ar ? "right" : "left", marginTop: 9 }]}>
                  {t("Sign in to your MOTEXA account.", "سجّل الدخول إلى حسابك في MOTEXA.")}
                </Text>
                <Text style={[s.label, { textAlign: ar ? "right" : "left", marginTop: 25 }]}>
                  {t("Email address", "البريد الإلكتروني")}
                </Text>
                <View
                  style={[
                    s.inputRow,
                    { flexDirection: ar ? "row-reverse" : "row" },
                    focusedField === "email" && {
                      borderColor: dark ? "#E2BA80" : "#9D6530",
                      backgroundColor: dark ? "#3C2E22" : "#FFFEFB",
                    },
                  ]}
                >
                  <Ionicons name="mail-outline" size={20} color={dark ? "#D1AD80" : "#966B43"} />
                  <TextInput
                    accessibilityLabel={t("Email address", "البريد الإلكتروني")}
                    style={[s.input, { textAlign: ar ? "right" : "left", writingDirection: "ltr" }]}
                    placeholder={t("Enter your email address", "أدخل بريدك الإلكتروني")}
                    placeholderTextColor={dark ? "#BBA68C" : "#95806A"}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoFocus={false}
                    autoComplete={remember ? "username" : "off"}
                    textContentType={remember ? "username" : "none"}
                    importantForAutofill={remember ? "yes" : "no"}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => passwordInput.current?.focus()}
                    value={email}
                    onChangeText={(value) => {
                      emailTouched.current = true;
                      setEmail(value);
                    }}
                    onFocus={() => setFocusedField("email")}
                    onBlur={() => setFocusedField(null)}
                  />
                </View>
                <View style={[s.passwordHeading, { flexDirection: ar ? "row-reverse" : "row" }]}>
                  <Text style={[s.label, { marginBottom: 0, flexGrow: 1, textAlign: ar ? "right" : "left" }]}>{t("Password", "كلمة المرور")}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push("/auth/forgot-password")}
                    style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
                  >
                    <Text style={s.forgot}>{t("Forgot password?", "نسيت كلمة المرور؟")}</Text>
                  </Pressable>
                </View>
                <View
                  style={[
                    s.inputRow,
                    { flexDirection: ar ? "row-reverse" : "row" },
                    focusedField === "password" && {
                      borderColor: dark ? "#DFB77E" : "#A56E3B",
                      backgroundColor: dark ? "#3C2E22" : "#FFFEFB",
                    },
                  ]}
                >
                  <Ionicons name="lock-closed-outline" size={20} color={dark ? "#D1AD80" : "#966B43"} />
                  <TextInput
                    accessibilityLabel={t("Password", "كلمة المرور")}
                    style={[s.input, { textAlign: ar ? "right" : "left", writingDirection: "ltr" }]}
                    placeholder={t("Enter your password", "أدخل كلمة المرور")}
                    placeholderTextColor={dark ? "#BBA68C" : "#95806A"}
                    secureTextEntry={!showPassword}
                    autoFocus={false}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={remember ? "current-password" : "off"}
                    textContentType={remember ? "password" : "none"}
                    importantForAutofill={remember ? "yes" : "no"}
                    ref={passwordInput}
                    returnKeyType="go"
                    onSubmitEditing={() => {
                      if (!loading) void signIn();
                    }}
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => setFocusedField(null)}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? t("Hide password", "إخفاء كلمة المرور") : t("Show password", "إظهار كلمة المرور")
                    }
                    onPress={() => setShowPassword(!showPassword)}
                    style={s.eye}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={21}
                      color={dark ? "#D1AD80" : "#966B43"}
                    />
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: remember }}
                  aria-checked={remember}
                  accessibilityLabel={t("Save sign-in details", "حفظ بيانات الدخول")}
                  disabled={loading}
                  onPress={() => {
                    rememberTouched.current = true;
                    const next = !remember;
                    setRemember(next);
                    if (!next) void rememberEmail(null).catch(() => {});
                  }}
                  style={({ pressed }) => ({
                    minHeight: 45,
                    marginTop: 12,
                    flexDirection: ar ? "row-reverse" : "row",
                    alignItems: "center",
                    gap: 10,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 7,
                      borderWidth: 1,
                      borderColor: dark ? "#CBA16E" : "#A77946",
                      backgroundColor: remember ? "#80522E" : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {remember && <Ionicons name="checkmark" size={16} color="#FFF3DE" />}
                  </View>
                  <Text style={{ color: dark ? "#F3DEC0" : "#66482F", fontSize: 12, lineHeight: 21 }}>
                    {t("Save sign-in details", "حفظ بيانات الدخول")}
                  </Text>
                </Pressable>
                <Text
                  style={{
                    fontSize: 10,
                    lineHeight: 17,
                    color: dark ? "#C8B18F" : "#897056",
                    textAlign: ar ? "right" : "left",
                  }}
                >
                  {t(
                    "Remembers your email. Your device password manager can save and fill your password.",
                    "يحفظ بريدك. يمكن لمدير كلمات المرور في جهازك حفظ كلمة السر وتعبئتها.",
                  )}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Enter workspace", "إلى مساحة عملك")}
                  disabled={loading}
                  onPress={signIn}
                  style={({ pressed, hovered }) => [
                    s.submit,
                    {
                      flexDirection: ar ? "row-reverse" : "row",
                      opacity: loading ? 0.65 : pressed ? 0.82 : hovered ? 0.94 : 1,
                    },
                  ]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFF8EE" />
                  ) : (
                    <>
                      <Text style={s.submitText}>{t("Enter workspace", "إلى مساحة عملك")}</Text>
                      <View style={s.submitArrow}>
                        <Ionicons name={ar ? "arrow-back" : "arrow-forward"} size={22} color="#3B281B" />
                      </View>
                    </>
                  )}
                </Pressable>
                <View
                  style={{
                    marginTop: 20,
                    paddingTop: 15,
                    borderTopWidth: 1,
                    borderTopColor: dark ? "#654C34" : "#E6D3B9",
                    alignItems: "center",
                    gap: 3,
                  }}
                >
                  <Text style={{ fontSize: 12, lineHeight: 21, color: dark ? "#D9C1A0" : "#80664C" }}>
                    {t("New to MOTEXA?", "جديد في MOTEXA؟")}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("Create a new account", "إنشاء حساب جديد")}
                    disabled={loading}
                    onPress={() => router.push("/auth/signup")}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      paddingHorizontal: 16,
                      justifyContent: "center",
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      style={{ fontSize: 14, lineHeight: 23, fontWeight: "600", color: dark ? "#EDC697" : "#704620" }}
                    >
                      {t("Create a new account", "إنشاء حساب جديد")}
                    </Text>
                  </Pressable>
                  {/* tow companies and parts shops apply from a customer account; this explains how */}
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t("Work with MOTEXA", "اعمل مع MOTEXA")}
                    disabled={loading}
                    onPress={() => router.push("/work-with-motexa" as never)}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      paddingHorizontal: 16,
                      justifyContent: "center",
                      alignItems: "center",
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        lineHeight: 21,
                        fontWeight: "600",
                        textAlign: "center",
                        color: dark ? "#D9C1A0" : "#80664C",
                      }}
                    >
                      {t("Work with MOTEXA", "اعمل مع MOTEXA")}
                    </Text>
                  </Pressable>
                </View>
                <View style={s.security}>
                  <View style={s.securityLine} />
                  <Ionicons name="shield-checkmark-outline" size={14} color={dark ? "#D1AD80" : "#966B43"} />
                  <Text style={s.securityText}>{t("SECURE BY DESIGN", "الأمان أساس تجربتك")}</Text>
                  <View style={s.securityLine} />
                </View>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        <MotexaDialog
          visible={dialog.visible}
          type="error"
          title={dialog.title}
          message={dialog.message}
          confirmText={t("OK", "حسنًا")}
          cancelText={t("Close", "إغلاق")}
          onConfirm={() => setDialog({ ...dialog, visible: false })}
          onCancel={() => setDialog({ ...dialog, visible: false })}
        />
      </View>
    </VisualProvider>
  );
}
const baseStyles = StyleSheet.create({
  photo: {
    height: 210,
    marginHorizontal: 16,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 52,
    overflow: "hidden",
    backgroundColor: "#38291F",
  },
  photoCaption: {
    flexWrap: "wrap",
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 40,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  root: { flex: 1, backgroundColor: "#FFF9EF" },
  content: { width: "100%", maxWidth: 500, alignSelf: "center", paddingHorizontal: 0, flexGrow: 1 },
  surface: { backgroundColor: "transparent" },
  form: {
    alignSelf: "center",
    width: "92%",
    maxWidth: 460,
    marginTop: 8,
    marginBottom: 16,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 24,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#E3CFB3",
    backgroundColor: "#FFFBF5",
    shadowColor: "#432D1E",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
    overflow: "hidden",
  },
  formHeader: { alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  formTitle: { color: "#34261C", fontSize: 26, lineHeight: 36, fontWeight: "800" },
  roleBadge: {
    alignItems: "center",
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: "#30231BBF",
    maxWidth: "65%",
  },
  formSubtitle: { color: "#7A6550", fontSize: 14, lineHeight: 24, marginTop: 7 },
  label: { color: "#533E2A", fontSize: 13, lineHeight: 22, fontWeight: "700", marginBottom: 9 },
  inputRow: {
    minHeight: 58,
    paddingHorizontal: 17,
    borderBottomWidth: 1,
    borderColor: "#D4BB99",
    borderRadius: 16,
    backgroundColor: "#FFF8ED",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
  },
  input: { flex: 1, minWidth: 0, fontSize: 14, color: "#3A2A1E", paddingVertical: 10 },
  passwordHeading: {
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 17,
    marginBottom: 4,
  },
  forgot: { color: "#8B5F35", fontSize: 11, fontWeight: "600" },
  eye: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  submit: {
    marginTop: 27,
    minHeight: 60,
    paddingLeft: 22,
    paddingRight: 10,
    paddingVertical: 9,
    borderRadius: 30,
    backgroundColor: "#302219",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  submitText: { color: "#FFF9EF", fontSize: 14, lineHeight: 23, fontWeight: "800", flexShrink: 1 },
  submitArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#DFA76F",
    alignItems: "center",
    justifyContent: "center",
  },
  security: { marginTop: 24, flexDirection: "row", alignItems: "center", gap: 8 },
  securityLine: { height: 1, backgroundColor: "#D8C6AE", flex: 1 },
  securityText: { color: "#8C6B48", fontSize: 10, lineHeight: 19, letterSpacing: 0.5, flexShrink: 1 },
});
