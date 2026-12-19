// 클라우드(Supabase) 연결 정보 — 업무비서와 같은 서버.
// anonKey 는 원래 공개되는 키(publishable, 행 보안 규칙으로 보호). 비밀 키(secret)는 절대 넣지 않는다.
// 둘 다 비우면 시험 모드(가짜 데이터). 주소 끝에 ?demo 를 붙여도 시험 모드.
window.LEDGER_CONFIG = {
  supabaseUrl: "https://lteppbbwvabjrpzhbpvr.supabase.co",
  anonKey: "sb_publishable_vXAROD50QekpE9eafV7emw_lLPRnnWy"
};
