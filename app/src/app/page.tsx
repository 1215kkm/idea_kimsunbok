"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { formatBizNumber, parseBusinessInfo, type BusinessInfo } from "@/lib/business";

function LoginPageInner() {
  const { user, loading, signIn, signUp, demoSignIn, isDemo } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // 파트너가 보내는 링크: /?code=추천코드
  const linkCode = (searchParams.get("code") || searchParams.get("invite") || "").trim().toUpperCase();
  const [isSignUp, setIsSignUp] = useState(!!linkCode);
  const [referralCode, setReferralCode] = useState(linkCode);
  const [name, setName] = useState("");
  const [memberType, setMemberType] = useState<"personal" | "business">("personal");
  const [companyName, setCompanyName] = useState("");
  const [bizNumber, setBizNumber] = useState("");
  const [ceoName, setCeoName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [betaConsent, setBetaConsent] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreeMarketing, setAgreeMarketing] = useState(false);
  const [error, setError] = useState("");
  // 가입은 성공했지만 리워드 지급이 보류된 경우 — 에러(빨강)가 아니라 안내(info)
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    if (!user) return;
    router.push("/dashboard");
  }, [user, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-lg text-[#6B7394]">로딩 중...</div>
      </div>
    );
  }

  if (user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!email.includes("@")) {
      setError("올바른 이메일 형식을 입력해주세요.");
      return;
    }
    if (password.length < 6) {
      setError("비밀번호는 6자 이상이어야 합니다.");
      return;
    }
    if (isSignUp && !name.trim()) {
      setError("이름을 입력해주세요.");
      return;
    }
    let business: BusinessInfo | undefined;
    if (isSignUp && memberType === "business") {
      const parsed = parseBusinessInfo({ companyName, bizNumber, ceoName });
      if (!parsed.ok) {
        setError(parsed.message);
        return;
      }
      business = parsed.value;
    }
    if (isSignUp && !(agreeTerms && agreePrivacy && betaConsent)) {
      setError("필수 약관(이용약관·개인정보·베타 시연)에 동의해 주세요.");
      return;
    }
    setSubmitting(true);
    try {
      if (isSignUp) {
        // 추천 코드는 홈 화면에서 등록한다 — 가입 직후 홈의 코드 칸에 미리 채워 둔다
        try {
          if (referralCode.trim()) localStorage.setItem("daland-referral-code", referralCode.trim());
        } catch {
          // 저장이 막힌 브라우저에서는 홈에서 직접 넣으면 된다
        }
        await signUp(email, password, name.trim(), null, betaConsent, { memberType, business });
      } else {
        await signIn(email, password);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/user-not-found" || code === "auth/invalid-credential" || code === "auth/wrong-password")
        setError("이메일 또는 비밀번호가 틀렸습니다.");
      else if (code === "auth/email-already-in-use")
        setError("이미 가입된 이메일입니다. 로그인을 해주세요.");
      else if (code === "auth/weak-password")
        setError("비밀번호는 6자 이상이어야 합니다.");
      else if (code === "auth/invalid-email")
        setError("올바른 이메일 형식이 아닙니다.");
      else if (code === "auth/network-request-failed")
        setError("네트워크 연결을 확인해주세요.");
      else if (code === "auth/too-many-requests")
        setError("잠시 후 다시 시도해주세요.");
      else setError("오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center px-6 pb-12 pt-16 [justify-content:safe_center]">
      {/* 로고와 핵심 문구 */}
      <div className="mb-1 text-sm font-bold tracking-widest dark-text-muted text-[#6B7394]">100만원으로 120만원어치 · 다랜드</div>
      <h1 className="text-5xl font-black text-[#3B4CCA]">다랜드</h1>
      <p className="mt-3 text-center text-3xl font-black leading-10 text-[#1A1F36]" style={{ color: "var(--foreground)" }}>
        100만원으로 120만원어치
      </p>
      <p className="mt-1 text-center text-base font-bold leading-6 text-[#3B4CCA]">계약 업체의 상품을 포인트로 삽니다</p>

      <ul className="my-5 grid w-full max-w-sm grid-cols-3 gap-2 text-center">
        {[
          ["120만원어치", "100만원 결제"],
          ["6종목", "생활 품목"],
          ["계약 업체", "상품·서비스"],
        ].map(([big, small]) => (
          <li key={big} className="rounded-xl border px-2 py-3" style={{ background: "var(--card-bg)", borderColor: "var(--card-border)" }}>
            <div className="text-lg font-black leading-6 text-[#3B4CCA]">{big}</div>
            <div className="mt-0.5 text-xs leading-4" style={{ color: "var(--text-muted)" }}>{small}</div>
          </li>
        ))}
      </ul>
      <Link href="/business-model" className="mb-5 text-sm font-bold text-[#3B4CCA] underline">어떻게 되는지 보기</Link>

      {/* 베타 시연 안내 (회원가입 모드일 때) */}
      {isSignUp && !isDemo && (
        <div className="mb-4 w-full max-w-sm rounded-xl border border-amber-500/30 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-[#6B7394]">
          <div className="mb-1 font-bold text-amber-700">🧪 폐쇄 베타 시연</div>
          <p>본 앱은 <strong className="text-[#1A1F36]">시연/연구용 베타</strong>입니다. 충전은 실제 결제 없이 숫자만 올라가고, 모든 포인트는 시뮬레이션입니다.</p>
        </div>
      )}

      {/* 데모 모드 안내 (Firebase 미연결 시) */}
      {isDemo && (
        <div className="mb-6 w-full max-w-sm rounded-xl border border-[#3B4CCA]/20 bg-[#3B4CCA]/5 px-4 py-3 text-xs leading-relaxed text-[#6B7394]">
          <div className="mb-1 font-bold text-[#3B4CCA]">🧪 베타 체험 모드</div>
          <p>입력하신 이메일로 가입하면 충전·주문 내역이 <strong className="text-[#1A1F36]">이 브라우저에만 저장</strong>됩니다.</p>
          <p className="mt-1">같은 이메일로 다시 로그인하면 내역을 이어볼 수 있습니다.</p>
        </div>
      )}

      {/* 폼 */}
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
        {isSignUp && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="가입 구분">
            {(["personal", "business"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={memberType === t}
                onClick={() => setMemberType(t)}
                className={`rounded-xl border px-3 py-3 text-sm font-bold transition-colors ${
                  memberType === t
                    ? "border-[#3B4CCA] bg-[#3B4CCA]/8 text-[#3B4CCA]"
                    : "border-[#E8EAF0] bg-white text-[#6B7394] hover:border-[#3B4CCA]/40"
                }`}
              >
                {t === "personal" ? "개인 회원" : "기업 회원"}
              </button>
            ))}
          </div>
        )}
        {isSignUp && memberType === "business" && (
          <div className="space-y-3 rounded-xl border border-[#3B4CCA]/20 bg-[#3B4CCA]/5 p-3">
            <input type="text" placeholder="상호 (회사 이름)" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]" />
            <input
              type="text"
              inputMode="numeric"
              placeholder="사업자등록번호 10자리"
              value={bizNumber}
              onChange={(e) => setBizNumber(formatBizNumber(e.target.value.replace(/[^0-9]/g, "").slice(0, 10)))}
              className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]"
            />
            <input type="text" placeholder="대표자 이름" value={ceoName} onChange={(e) => setCeoName(e.target.value)} className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]" />
            <p className="text-xs leading-relaxed text-[#6B7394]">사업자등록번호는 관리자 확인 후 기업회원으로 승인됩니다.</p>
          </div>
        )}
        {isSignUp && (
          <input
            type="text"
            placeholder={memberType === "business" ? "담당자 이름" : "이름"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]"
          />
        )}
        <input
          type="email"
          placeholder="이메일"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]"
        />
        <input
          type="password"
          placeholder="비밀번호"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]"
        />

        {isSignUp && (
          <div>
            <input
              type="text"
              placeholder="추천 코드 (비즈니스 파트너에게 받은 코드)"
              aria-label="추천 코드"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              maxLength={12}
              className="dark-input w-full rounded-xl border border-[#E8EAF0] bg-white px-4 py-3.5 text-sm placeholder-[#9CA3C1] outline-none focus:border-[#3B4CCA]"
            />
            <p className="mt-1 text-xs leading-5" style={{ color: "var(--text-muted)" }}>지금은 추천받은 분만 120 장보기를 시작할 수 있습니다. 코드는 가입 뒤 홈에서도 넣을 수 있습니다.</p>
          </div>
        )}

        {isSignUp && (
          <div className="space-y-2.5 rounded-xl border border-[#E8EAF0] bg-[#F7F8FC] p-3">
            {/* 전체 동의 */}
            <label className="flex items-center gap-2 border-b border-[#E8EAF0] pb-2.5 text-sm font-bold text-[#1A1F36] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreeTerms && agreePrivacy && betaConsent && agreeMarketing}
                onChange={(e) => {
                  const v = e.target.checked;
                  setAgreeTerms(v); setAgreePrivacy(v); setBetaConsent(v); setAgreeMarketing(v);
                }}
                className="h-4 w-4 shrink-0 cursor-pointer accent-[#3B4CCA]"
              />
              전체 동의
            </label>

            {/* 이용약관 (필수) */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-[#6B7394] cursor-pointer select-none">
                <input type="checkbox" checked={agreeTerms} onChange={(e) => setAgreeTerms(e.target.checked)} className="h-4 w-4 shrink-0 cursor-pointer accent-[#3B4CCA]" />
                <span>이용약관 동의 <span className="text-[#EF4444]">(필수)</span></span>
              </label>
              <Link href="/terms" className="text-xs text-[#6B7394] underline hover:text-[#3B4CCA]">보기</Link>
            </div>

            {/* 개인정보 (필수) */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-[#6B7394] cursor-pointer select-none">
                <input type="checkbox" checked={agreePrivacy} onChange={(e) => setAgreePrivacy(e.target.checked)} className="h-4 w-4 shrink-0 cursor-pointer accent-[#3B4CCA]" />
                <span>개인정보 수집·이용 동의 <span className="text-[#EF4444]">(필수)</span></span>
              </label>
              <Link href="/privacy" className="text-xs text-[#6B7394] underline hover:text-[#3B4CCA]">보기</Link>
            </div>

            {/* 베타 시연 (필수) */}
            <label className="flex items-start gap-2 text-xs leading-relaxed text-[#6B7394] cursor-pointer select-none">
              <input type="checkbox" checked={betaConsent} onChange={(e) => setBetaConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#3B4CCA]" />
              <span>본 앱이 <strong className="text-[#1A1F36]">베타 시연용</strong>이며 <strong className="text-[#1A1F36]">적립금은 실 화폐가 아님</strong>에 동의 <span className="text-[#EF4444]">(필수)</span></span>
            </label>

            {/* 마케팅 (선택) */}
            <label className="flex items-center gap-2 text-xs text-[#6B7394] cursor-pointer select-none">
              <input type="checkbox" checked={agreeMarketing} onChange={(e) => setAgreeMarketing(e.target.checked)} className="h-4 w-4 shrink-0 cursor-pointer accent-[#3B4CCA]" />
              <span>마케팅 정보 수신 동의 <span className="text-[#9CA3C1]">(선택)</span></span>
            </label>
          </div>
        )}

        {error && <p className="text-center text-sm text-[#EF4444]">{error}</p>}
        {notice && (
          <p className="rounded-xl border border-[#3B4CCA]/20 bg-[#3B4CCA]/5 px-4 py-3 text-center text-xs leading-relaxed text-[#3B4CCA]">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFB800] py-3.5 text-sm font-bold text-[#1A1F36] shadow-lg shadow-[#FFB800]/30 transition-transform hover:scale-[1.02] hover:bg-[#E5A600] disabled:opacity-50"
        >
          {submitting ? (
            "처리 중..."
          ) : isSignUp ? (
            <>
              <Icon name="person_add" size={18} />
              회원가입
            </>
          ) : (
            <>
              <Icon name="login" size={18} />
              로그인
            </>
          )}
        </button>
      </form>

      <button
        onClick={() => { setIsSignUp(!isSignUp); setError(""); }}
        className="mt-6 flex items-center gap-1 text-sm dark-text-muted text-[#6B7394] hover:text-[#3B4CCA]"
      >
        <Icon name={isSignUp ? "login" : "person_add"} size={16} />
        {isSignUp ? "이미 계정이 있으신가요? 로그인" : "계정이 없으신가요? 회원가입"}
      </button>

      {/* 데모 로그인 (데모 모드일 때만) */}
      {isDemo && (
        <div className="mt-8 w-full max-w-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px flex-1 bg-[#E8EAF0]" />
            <span className="text-xs text-[#6B7394]">또는</span>
            <div className="h-px flex-1 bg-[#E8EAF0]" />
          </div>
          <button
            onClick={async () => {
              setSubmitting(true);
              setError("");
              try {
                await demoSignIn();
              } catch {
                setError("데모 로그인에 실패했습니다.");
              } finally {
                setSubmitting(false);
              }
            }}
            disabled={submitting}
            className="w-full rounded-xl border border-[#E8EAF0] bg-[#F0F2F8] py-3.5 text-sm font-medium text-[#6B7394] transition-all hover:border-[#3B4CCA]/30 hover:bg-[#F0F2F8] hover:text-[#1A1F36] disabled:opacity-50"
          >
            🎮 데모 아이디로 체험하기
          </button>
          <p className="mt-2 text-center text-xs text-[#9CA3C1]">가입 없이 바로 둘러볼 수 있어요</p>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-lg text-[#6B7394]">로딩 중...</div>
        </div>
      }
    >
      <LoginPageInner />
    </Suspense>
  );
}
