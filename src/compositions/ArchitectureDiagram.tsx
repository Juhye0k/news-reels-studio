import React from "react";
import { AbsoluteFill } from "remotion";
import { FONT_FAMILY } from "../types";

export const ArchitectureDiagram: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#F8FAFC", fontFamily: FONT_FAMILY }}>
      <svg xmlns="http://www.w3.org/2000/svg" width="1600" height="980" viewBox="0 0 1600 980" style={{ fontFamily: FONT_FAMILY }}>
        <defs>
          <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="#CBD5E1" opacity="0.65" />
          </pattern>
          <filter id="shadow" x="-8%" y="-8%" width="116%" height="122%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#0F172A" floodOpacity="0.07" />
          </filter>
          <marker id="arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
          </marker>
          <marker id="arrow-purple" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#7C3AED" />
          </marker>
          <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
          </marker>
          <marker id="arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669" />
          </marker>
          <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
          </marker>
        </defs>

        <rect width="1600" height="980" fill="#F8FAFC" />
        <rect width="1600" height="980" fill="url(#dots)" />

        {/* Header */}
        <rect x="0" y="0" width="1600" height="86" fill="#0F172A" />
        <rect x="40" y="23" width="46" height="40" rx="10" fill="#FACC15" />
        <text x="63" y="49" textAnchor="middle" fill="#0A0A0A" fontSize="15" fontWeight="800">8AM</text>
        <text x="102" y="42" fill="#FFFFFF" fontSize="22" fontWeight="800">8AM 데일리뉴스 — System &amp; CI/CD Cloud Architecture</text>
        <text x="102" y="65" fill="#94A3B8" fontSize="13.5" fontWeight="500">Zero-Cost Daily Automation: 2 Short-Form Videos (9:16) + 1 Magazine Carousel (4:5 · 5 Slides)</text>

        <g transform="translate(945, 29)">
          <rect x="0" y="0" width="136" height="28" rx="14" fill="#1E3A8A" stroke="#3B82F6" strokeWidth="1" />
          <circle cx="15" cy="14" r="4.5" fill="#60A5FA" />
          <text x="27" y="18.5" fill="#DBEAFE" fontSize="12" fontWeight="700">CI/CD · Cloud</text>

          <rect x="148" y="0" width="144" height="28" rx="14" fill="#4C1D95" stroke="#8B5CF6" strokeWidth="1" />
          <circle cx="163" cy="14" r="4.5" fill="#C4B5FD" />
          <text x="175" y="18.5" fill="#EDE9FE" fontSize="12" fontWeight="700">AI · Harness Gate</text>

          <rect x="304" y="0" width="150" height="28" rx="14" fill="#78350F" stroke="#F59E0B" strokeWidth="1" />
          <circle cx="319" cy="14" r="4.5" fill="#FCD34D" />
          <text x="331" y="18.5" fill="#FEF3C7" fontSize="12" fontWeight="700">Media · Remotion</text>

          <rect x="466" y="0" width="146" height="28" rx="14" fill="#064E3B" stroke="#10B981" strokeWidth="1" />
          <circle cx="481" cy="14" r="4.5" fill="#6EE7B7" />
          <text x="493" y="18.5" fill="#D1FAE5" fontSize="12" fontWeight="700">Multi-SNS Publish</text>
        </g>

        {/* ZONE 1: CI/CD & GITHUB CLOUD */}
        <rect x="34" y="114" width="320" height="828" rx="18" fill="#EFF6FF" fillOpacity="0.72" stroke="#93C5FD" strokeWidth="2" strokeDasharray="8 5" />
        <rect x="52" y="100" width="234" height="28" rx="8" fill="#2563EB" />
        <text x="169" y="119" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="800">1. GitHub Cloud &amp; CI/CD Trigger</text>

        <g filter="url(#shadow)">
          <rect x="58" y="150" width="272" height="100" rx="12" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="1.5" />
          <rect x="58" y="150" width="8" height="100" rx="4" fill="#2563EB" />
          <text x="82" y="179" fill="#1E3A8A" fontSize="15" fontWeight="800">Developer / Local Studio</text>
          <text x="82" y="201" fill="#475569" fontSize="12.5" fontWeight="500">• git push origin main (코드 · 스킬 배포)</text>
          <text x="82" y="220" fill="#475569" fontSize="12.5" fontWeight="500">• npm run studio / topics / doctor</text>
          <text x="82" y="238" fill="#2563EB" fontSize="11.5" fontWeight="700">TypeScript 정적 검증 · 로컬 미리보기</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="58" y="294" width="272" height="154" rx="12" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="1.5" />
          <rect x="58" y="294" width="8" height="154" rx="4" fill="#0F172A" />
          <text x="82" y="322" fill="#0F172A" fontSize="15" fontWeight="800">GitHub Repository (main)</text>
          <text x="82" y="343" fill="#64748B" fontSize="11.5" fontWeight="700">Juhye0k/news-reels-studio</text>
          <rect x="82" y="355" width="230" height="24" rx="6" fill="#F1F5F9" />
          <text x="92" y="371" fill="#334155" fontSize="11.5" fontWeight="700">.agents/skills/ (Single Source of Truth)</text>
          <rect x="82" y="385" width="230" height="24" rx="6" fill="#F1F5F9" />
          <text x="92" y="401" fill="#334155" fontSize="11.5" fontWeight="700">public/fonts/ (GmarketSans · Pretendard)</text>
          <rect x="82" y="415" width="230" height="24" rx="6" fill="#FEF9C3" stroke="#FDE047" strokeWidth="1" />
          <text x="92" y="431" fill="#854D0E" fontSize="11.5" fontWeight="700">data/published-history.json (7일 중복방지)</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="58" y="498" width="272" height="196" rx="12" fill="#FFFFFF" stroke="#3B82F6" strokeWidth="2" />
          <rect x="58" y="498" width="272" height="36" rx="12" fill="#1D4ED8" />
          <rect x="58" y="520" width="272" height="14" fill="#1D4ED8" />
          <text x="194" y="521" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800">GitHub Actions Runner (Ubuntu)</text>
          <text x="76" y="558" fill="#0F172A" fontSize="13" fontWeight="800">Daily Cron: 06:17 KST (21:17 UTC)</text>
          <text x="76" y="578" fill="#475569" fontSize="12" fontWeight="500">• 무료 크론 지연 대비 100분 선제작</text>
          <text x="76" y="598" fill="#475569" fontSize="12" fontWeight="500">• Node 20 + npm ci + Headless Chrome</text>
          <text x="76" y="618" fill="#475569" fontSize="12" fontWeight="500">• CPU 코어 자동 감지 (2-Core 최적)</text>
          <rect x="76" y="636" width="236" height="42" rx="8" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1" />
          <text x="88" y="654" fill="#1D4ED8" fontSize="11.5" fontWeight="800">GitHub Encrypted Secrets (8종)</text>
          <text x="88" y="670" fill="#475569" fontSize="11" fontWeight="500">GEMINI · TYPECAST · ZERNIO API Keys</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="58" y="742" width="272" height="174" rx="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
          <rect x="58" y="742" width="8" height="174" rx="4" fill="#475569" />
          <text x="82" y="772" fill="#0F172A" fontSize="14.5" fontWeight="800">Cloud Persistence &amp; Backup</text>
          <text x="82" y="798" fill="#334155" fontSize="12.5" fontWeight="700">1) Git Auto-Commit (contents: write)</text>
          <text x="92" y="817" fill="#64748B" fontSize="11.5" fontWeight="500">발행 완료 시 published-history.json 갱신</text>
          <text x="82" y="846" fill="#334155" fontSize="12.5" fontWeight="700">2) GitHub Actions Artifacts (7일 보관)</text>
          <text x="92" y="865" fill="#64748B" fontSize="11.5" fontWeight="500">MP4 · 5장 JPEG · caption.txt · REVIEW.md</text>
          <text x="82" y="894" fill="#059669" fontSize="12" fontWeight="800">로컬 노트북 전원 OFF 상태 100% 무중단</text>
        </g>

        <line x1="194" y1="250" x2="194" y2="288" stroke="#2563EB" strokeWidth="2.5" markerEnd="url(#arrow-blue)" />
        <line x1="194" y1="448" x2="194" y2="492" stroke="#2563EB" strokeWidth="2.5" markerEnd="url(#arrow-blue)" />
        <line x1="194" y1="694" x2="194" y2="736" stroke="#475569" strokeWidth="2.2" strokeDasharray="5 3" markerEnd="url(#arrow-slate)" />

        {/* ZONE 2: INGESTION & AI HARNESS */}
        <rect x="386" y="114" width="820" height="366" rx="18" fill="#F5F3FF" fillOpacity="0.72" stroke="#C4B5FD" strokeWidth="2" strokeDasharray="8 5" />
        <rect x="404" y="100" width="320" height="28" rx="8" fill="#7C3AED" />
        <text x="564" y="119" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="800">2. News Ingestion · AI Brain · Quality Harness</text>

        <g filter="url(#shadow)">
          <rect x="410" y="148" width="236" height="172" rx="12" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.5" />
          <text x="428" y="176" fill="#5B21B6" fontSize="14.5" fontWeight="800">1) 8대 피드 수집 &amp; 랭킹</text>
          <text x="428" y="195" fill="#7C3AED" fontSize="11.5" fontWeight="700">scripts/fetch-news.mjs</text>
          <text x="428" y="219" fill="#334155" fontSize="12" fontWeight="500">• Google Trends KR (실시간 검색)</text>
          <text x="428" y="238" fill="#334155" fontSize="12" fontWeight="500">• 연합 · 한겨레 · 경향 · 한경</text>
          <text x="428" y="257" fill="#334155" fontSize="12" fontWeight="500">• 조선 · 동아 · Google News</text>
          <rect x="426" y="274" width="204" height="32" rx="7" fill="#F5F3FF" />
          <text x="436" y="294" fill="#5B21B6" fontSize="11.5" fontWeight="700">교차보도 점수(multiOutletCount)</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="680" y="148" width="236" height="172" rx="12" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.5" />
          <text x="698" y="176" fill="#5B21B6" fontSize="14.5" fontWeight="800">2) 원문 &amp; 원본 사진 추출</text>
          <text x="698" y="195" fill="#7C3AED" fontSize="11.5" fontWeight="700">scripts/enrich-article.mjs</text>
          <text x="698" y="219" fill="#334155" fontSize="12" fontWeight="500">• 균형 HTML 컨테이너 파서</text>
          <text x="698" y="238" fill="#334155" fontSize="12" fontWeight="500">• 기사 본문 전체(1,500자+) 확보</text>
          <text x="698" y="257" fill="#334155" fontSize="12" fontWeight="500">• 언론사 실제 보도사진 자동 수집</text>
          <rect x="696" y="274" width="204" height="32" rx="7" fill="#F5F3FF" />
          <text x="706" y="294" fill="#5B21B6" fontSize="11.5" fontWeight="700">7일 이력 · 키워드 중복 물리 차단</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="950" y="148" width="234" height="172" rx="12" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.5" />
          <text x="968" y="176" fill="#5B21B6" fontSize="14.5" fontWeight="800">3) Gemini 2-Pass 기획</text>
          <text x="968" y="195" fill="#7C3AED" fontSize="11.5" fontWeight="700">curate-and-script.mjs</text>
          <text x="968" y="219" fill="#334155" fontSize="12" fontWeight="500">• Pass 1: 전국구 핵심 3이슈 선별</text>
          <text x="968" y="238" fill="#334155" fontSize="12" fontWeight="500">• Pass 2: 6씬 대본 + 5장 카드 JSON</text>
          <text x="968" y="257" fill="#334155" fontSize="12" fontWeight="500">• 550~900자 4단 상세 본문 작성</text>
          <rect x="966" y="274" width="202" height="32" rx="7" fill="#EDE9FE" />
          <text x="976" y="294" fill="#4C1D95" fontSize="11" fontWeight="800">503 3단 폴백 (3.5→3.1→3.5F)</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="410" y="354" width="774" height="104" rx="12" fill="#FFFFFF" stroke="#7C3AED" strokeWidth="2" />
          <rect x="410" y="354" width="10" height="104" rx="5" fill="#7C3AED" />
          <text x="436" y="384" fill="#4C1D95" fontSize="15.5" fontWeight="800">4) 결정론적 품질 보증 하네스 게이트 (scripts/validate-harness.mjs — 8/8 PASS)</text>
          <g transform="translate(436, 400)">
            <rect x="0" y="0" width="142" height="34" rx="8" fill="#F5F3FF" stroke="#DDD6FE" />
            <text x="71" y="21.5" textAnchor="middle" fill="#4C1D95" fontSize="12" fontWeight="700">언론사 2곳+ 교차검증</text>

            <rect x="152" y="0" width="132" height="34" rx="8" fill="#F5F3FF" stroke="#DDD6FE" />
            <text x="218" y="21.5" textAnchor="middle" fill="#4C1D95" fontSize="12" fontWeight="700">38~58초 심층 분량</text>

            <rect x="294" y="0" width="138" height="34" rx="8" fill="#F5F3FF" stroke="#DDD6FE" />
            <text x="363" y="21.5" textAnchor="middle" fill="#4C1D95" fontSize="12" fontWeight="700">금지어 · AI투 차단</text>

            <rect x="442" y="0" width="144" height="34" rx="8" fill="#F5F3FF" stroke="#DDD6FE" />
            <text x="514" y="21.5" textAnchor="middle" fill="#4C1D95" fontSize="12" fontWeight="700">420자+ 4단 상세본문</text>

            <rect x="596" y="0" width="136" height="34" rx="8" fill="#FEF3C7" stroke="#FCD34D" />
            <text x="664" y="21.5" textAnchor="middle" fill="#92400E" fontSize="12" fontWeight="800">1-Shot Auto-Repair</text>
          </g>
        </g>

        <line x1="646" y1="234" x2="674" y2="234" stroke="#7C3AED" strokeWidth="2.5" markerEnd="url(#arrow-purple)" />
        <line x1="916" y1="234" x2="944" y2="234" stroke="#7C3AED" strokeWidth="2.5" markerEnd="url(#arrow-purple)" />
        <path d="M 1067 320 L 1067 338 L 797 338 L 797 348" fill="none" stroke="#7C3AED" strokeWidth="2.5" markerEnd="url(#arrow-purple)" />

        {/* ZONE 3: MEDIA & REMOTION ENGINE */}
        <rect x="386" y="514" width="820" height="428" rx="18" fill="#FFFBEB" fillOpacity="0.78" stroke="#FCD34D" strokeWidth="2" strokeDasharray="8 5" />
        <rect x="404" y="500" width="356" height="28" rx="8" fill="#D97706" />
        <text x="582" y="519" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="800">3. Media Synthesis &amp; Remotion 4 Render Engine</text>

        <rect x="410" y="544" width="774" height="192" rx="14" fill="#FFFFFF" stroke="#FDE68A" strokeWidth="1.8" filter="url(#shadow)" />
        <rect x="424" y="556" width="228" height="26" rx="6" fill="#FEF3C7" />
        <text x="538" y="573.5" textAnchor="middle" fill="#92400E" fontSize="12.5" fontWeight="800">Track A · 1분 숏폼 영상 × 2편 (9:16)</text>

        <rect x="426" y="596" width="218" height="122" rx="10" fill="#FFFBEB" stroke="#FCD34D" strokeWidth="1.2" />
        <text x="442" y="622" fill="#92400E" fontSize="13.5" fontWeight="800">Typecast TTS (ssfm-v31)</text>
        <text x="442" y="641" fill="#B45309" fontSize="11" fontWeight="700">generate-tts.mjs</text>
        <text x="442" y="664" fill="#475569" fontSize="11.5" fontWeight="500">• 20대 여성 아나운서 1.08x</text>
        <text x="442" y="682" fill="#475569" fontSize="11.5" fontWeight="500">• 씬별 MP3 + 정밀 길이 측정</text>
        <text x="442" y="700" fill="#059669" fontSize="11" fontWeight="700">폴백: Gemini TTS / Edge TTS</text>

        <rect x="676" y="596" width="224" height="122" rx="10" fill="#FFFBEB" stroke="#FCD34D" strokeWidth="1.2" />
        <text x="692" y="622" fill="#92400E" fontSize="13.5" fontWeight="800">0.03초 자막 싱크 정렬</text>
        <text x="692" y="641" fill="#B45309" fontSize="11" fontWeight="700">align-subtitles.mjs (0원)</text>
        <text x="692" y="664" fill="#475569" fontSize="11.5" fontWeight="500">• gemini-transcribe-1 단어 STT</text>
        <text x="692" y="682" fill="#475569" fontSize="11.5" fontWeight="500">• 24~34자 절 단위(~3.2초 체류)</text>
        <text x="692" y="700" fill="#475569" fontSize="11.5" fontWeight="500">• 40px 대칭 2줄 컴팩트 렌더링</text>

        <rect x="932" y="596" width="236" height="122" rx="10" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.8" />
        <text x="948" y="622" fill="#FACC15" fontSize="13.5" fontWeight="800">Remotion 4 MP4 Render</text>
        <text x="948" y="641" fill="#94A3B8" fontSize="11" fontWeight="700">PoliticsReel · 1080×1920 30fps</text>
        <text x="948" y="664" fill="#E2E8F0" fontSize="11.5" fontWeight="500">• Frame-0 중앙 1:1/3:4 썸네일</text>
        <text x="948" y="682" fill="#E2E8F0" fontSize="11.5" fontWeight="500">• 16:9 인물보존 · 형광펜 · VS 카드</text>
        <text x="948" y="700" fill="#60A5FA" fontSize="11" fontWeight="700">H.264 MP4 + caption.txt + REVIEW</text>

        <line x1="644" y1="657" x2="670" y2="657" stroke="#D97706" strokeWidth="2.5" markerEnd="url(#arrow-amber)" />
        <line x1="900" y1="657" x2="926" y2="657" stroke="#D97706" strokeWidth="2.5" markerEnd="url(#arrow-amber)" />

        <rect x="410" y="758" width="774" height="162" rx="14" fill="#FFFFFF" stroke="#FDE68A" strokeWidth="1.8" filter="url(#shadow)" />
        <rect x="424" y="770" width="332" height="26" rx="6" fill="#DCFCE7" />
        <text x="590" y="787.5" textAnchor="middle" fill="#166534" fontSize="12.5" fontWeight="800">Track B · 4:5 5장 카드뉴스 캐러셀 × 1편 (TTS 0원)</text>

        <rect x="426" y="808" width="340" height="96" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" />
        <text x="442" y="833" fill="#0F172A" fontSize="13.5" fontWeight="800">3번째 독립 이슈 선별 &amp; 카드 기획</text>
        <text x="442" y="852" fill="#64748B" fontSize="11" fontWeight="700">scripts/generate-carousel.mjs</text>
        <text x="442" y="874" fill="#334155" fontSize="11.5" fontWeight="500">• 영상 2편과 중복 없는 3번째 정치 이슈 자동 선정</text>
        <text x="442" y="892" fill="#334155" fontSize="11.5" fontWeight="500">• 표지 → 01 경위 → 02 쟁점 → 03 파장 → 팔로우</text>

        <rect x="802" y="808" width="366" height="96" rx="10" fill="#0F172A" stroke="#10B981" strokeWidth="1.8" />
        <text x="818" y="833" fill="#6EE7B7" fontSize="13.5" fontWeight="800">Remotion 4 renderStill (1회 번들 · 28초)</text>
        <text x="818" y="852" fill="#94A3B8" fontSize="11" fontWeight="700">PoliticsCarousel · 1080×1350 (4:5 JPEG × 5)</text>
        <text x="818" y="874" fill="#E2E8F0" fontSize="11.5" fontWeight="500">• 16:9 안 잘리는 사진 + 은은한 블러 배경 + ①②③</text>
        <text x="818" y="892" fill="#FACC15" fontSize="11.5" fontWeight="700">slide-1.jpg ~ slide-5.jpg + 4단 상세 caption.txt</text>

        <line x1="766" y1="856" x2="796" y2="856" stroke="#D97706" strokeWidth="2.5" markerEnd="url(#arrow-amber)" />

        {/* ZONE 4: ZERNIO & MULTI-SNS PUBLISH */}
        <rect x="1238" y="114" width="328" height="828" rx="18" fill="#ECFDF5" fillOpacity="0.78" stroke="#6EE7B7" strokeWidth="2" strokeDasharray="8 5" />
        <rect x="1256" y="100" width="256" height="28" rx="8" fill="#059669" />
        <text x="1384" y="119" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="800">4. Zero-Cost Multi-SNS Publish</text>

        <g filter="url(#shadow)">
          <rect x="1262" y="160" width="280" height="196" rx="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="2" />
          <rect x="1262" y="160" width="280" height="38" rx="14" fill="#047857" />
          <rect x="1262" y="182" width="280" height="16" fill="#047857" />
          <text x="1402" y="184" textAnchor="middle" fill="#FFFFFF" fontSize="14.5" fontWeight="800">Zernio Cloud Publishing API</text>
          <text x="1280" y="222" fill="#0F172A" fontSize="13" fontWeight="800">scripts/upload-zernio.mjs</text>
          <text x="1280" y="245" fill="#475569" fontSize="12" fontWeight="500">1) /v1/media/presign → R2 PUT 업로드</text>
          <text x="1280" y="266" fill="#475569" fontSize="12" fontWeight="500">2) /v1/posts 예약 발행 (Asia/Seoul)</text>
          <text x="1280" y="287" fill="#475569" fontSize="12" fontWeight="500">3) upload-receipt.json 중복 방지 기록</text>
          <rect x="1280" y="306" width="244" height="34" rx="8" fill="#DCFCE7" />
          <text x="1402" y="327" textAnchor="middle" fill="#166534" fontSize="12" fontWeight="800">2계정 영구 $0 · 월 업로드 무제한</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="1262" y="420" width="280" height="136" rx="14" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="2" />
          <rect x="1262" y="420" width="10" height="136" rx="5" fill="#DC2626" />
          <text x="1288" y="452" fill="#991B1B" fontSize="16" fontWeight="800">YouTube Shorts</text>
          <text x="1288" y="474" fill="#475569" fontSize="12.5" fontWeight="700">채널: @null대학교</text>
          <text x="1288" y="500" fill="#334155" fontSize="12.5" fontWeight="500">• 매일 08:00 / 08:02 KST 정각 공개</text>
          <text x="1288" y="520" fill="#334155" fontSize="12.5" fontWeight="500">• 정치 이슈 영상 2편 + 상세 설명</text>
          <text x="1288" y="542" fill="#DC2626" fontSize="11.5" fontWeight="700">개발자 콘솔 없이 공식 OAuth 발행</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="1262" y="592" width="280" height="136" rx="14" fill="#FFFFFF" stroke="#F9A8D4" strokeWidth="2" />
          <rect x="1262" y="592" width="10" height="136" rx="5" fill="#DB2777" />
          <text x="1288" y="624" fill="#9D174D" fontSize="16" fontWeight="800">Instagram Reels</text>
          <text x="1288" y="646" fill="#475569" fontSize="12.5" fontWeight="700">계정: @dailynews_suzi (8AM 데일리뉴스)</text>
          <text x="1288" y="672" fill="#334155" fontSize="12.5" fontWeight="500">• 매일 08:00 / 08:02 KST 동시 발행</text>
          <text x="1288" y="692" fill="#334155" fontSize="12.5" fontWeight="500">• 9:16 릴스 2편 + 4단 상세 브리핑</text>
          <text x="1288" y="714" fill="#DB2777" fontSize="11.5" fontWeight="700">Frame-0 1:1/3:4 안 잘리는 썸네일</text>
        </g>

        <g filter="url(#shadow)">
          <rect x="1262" y="764" width="280" height="146" rx="14" fill="#FFFFFF" stroke="#FDE047" strokeWidth="2" />
          <rect x="1262" y="764" width="10" height="146" rx="5" fill="#CA8A04" />
          <text x="1288" y="796" fill="#854D0E" fontSize="16" fontWeight="800">Instagram Carousel (5장)</text>
          <text x="1288" y="818" fill="#475569" fontSize="12.5" fontWeight="700">계정: @dailynews_suzi (8AM 데일리뉴스)</text>
          <text x="1288" y="844" fill="#334155" fontSize="12.5" fontWeight="500">• 매일 08:05 KST 5장 카드뉴스 발행</text>
          <text x="1288" y="864" fill="#334155" fontSize="12.5" fontWeight="500">• 3번째 독립 정치 이슈 (저장·공유 특화)</text>
          <text x="1288" y="886" fill="#B45309" fontSize="11.5" fontWeight="700">TTS 0원 · 16:9 인물보존 + 블러 배경</text>
        </g>

        {/* Cross-Zone Arrows */}
        <path d="M 330 560 L 364 560 L 364 234 L 404 234" fill="none" stroke="#2563EB" strokeWidth="2.8" markerEnd="url(#arrow-blue)" />
        <rect x="336" y="384" width="56" height="22" rx="6" fill="#DBEAFE" stroke="#93C5FD" />
        <text x="364" y="399" textAnchor="middle" fill="#1E40AF" fontSize="11" fontWeight="800">실행</text>

        <path d="M 820 458 L 820 538" fill="none" stroke="#7C3AED" strokeWidth="2.8" markerEnd="url(#arrow-purple)" />
        <path d="M 820 490 L 398 490 L 398 856 L 404 856" fill="none" stroke="#7C3AED" strokeWidth="2.4" strokeDasharray="6 4" markerEnd="url(#arrow-purple)" />

        <path d="M 1168 657 L 1222 657 L 1222 258 L 1256 258" fill="none" stroke="#D97706" strokeWidth="2.8" markerEnd="url(#arrow-amber)" />
        <path d="M 1168 856 L 1222 856 L 1222 258" fill="none" stroke="#D97706" strokeWidth="2.6" />
        <rect x="1192" y="446" width="60" height="24" rx="6" fill="#FEF3C7" stroke="#F59E0B" />
        <text x="1222" y="462" textAnchor="middle" fill="#92400E" fontSize="11" fontWeight="800">R2 PUT</text>

        <path d="M 1402 356 L 1402 414" fill="none" stroke="#059669" strokeWidth="2.8" markerEnd="url(#arrow-green)" />
        <path d="M 1542 290 L 1556 290 L 1556 660 L 1548 660" fill="none" stroke="#059669" strokeWidth="2.5" markerEnd="url(#arrow-green)" />
        <path d="M 1556 660 L 1556 838 L 1548 838" fill="none" stroke="#059669" strokeWidth="2.5" markerEnd="url(#arrow-green)" />

        <path d="M 58 820 L 20 820 L 20 370 L 52 370" fill="none" stroke="#475569" strokeWidth="2.2" strokeDasharray="5 3" markerEnd="url(#arrow-slate)" />
      </svg>
    </AbsoluteFill>
  );
};
