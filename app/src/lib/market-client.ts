/**
 * 화면이 쓰는 한 가지 호출. Firebase 가 연결돼 있으면 서버(/api/market), 아니면 데모 저장소로 간다.
 */
import { isConfigured } from "./firebase";
import { apiPost } from "./api-client";
import { dispatch, MarketError, type Op } from "./market-core";
import { demoActor, demoStore } from "./market-demo";

/** 데모에서는 누구나 업체·관리자 화면을 체험할 수 있게, 그 화면의 요청만 관리자 자격으로 돌린다 */
const STAFF_OPS: Op[] = ["supplierHome", "saveProduct", "resolveOrder", "adminHome", "setSetting", "setPartner", "setSupplier", "setSupplyPrice", "markRefundPaid", "setAdCash", "setHold", "markInquiryDone", "confirmPayment", "setConfig", "paySupplier", "createAd", "endAd"];

export async function market<T>(
  user: { email?: string | null; displayName?: string | null },
  op: Op,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!isConfigured) {
    return (await dispatch(demoStore, demoActor(user, STAFF_OPS.includes(op)), op, args)) as T;
  }
  const res = await apiPost<{ result: T }>("/api/market", { op, args });
  return res.result;
}

/** 화면에 그대로 보여 줄 수 있는 한국어 오류 문장 */
export function marketErrorMessage(err: unknown): string {
  if (err instanceof MarketError) return err.message;
  if (err instanceof Error && err.message && !/^Request failed/.test(err.message)) return err.message;
  return "처리하지 못했습니다. 잠시 뒤 다시 눌러 주세요.";
}

export function marketErrorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
}

export const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}P`;
