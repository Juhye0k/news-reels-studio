import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CarouselDeck, FONT_FAMILY, HEADLINE_FONT } from "../types";
import { BriefingArt } from "./BriefingArt";

const ink = "#091831";
const paper = "#faf8f1";
const red = "#ff593c";
const pad = (n: number) => String(n).padStart(2, "0");
const margins: React.CSSProperties = {position:"absolute", left:66, right:66};
const rule: React.CSSProperties = {display:"flex", justifyContent:"space-between", alignItems:"center"};

function Logo({name}: {name: string}) {
  return <div style={{display:"flex", alignItems:"center", gap:16}}>
    <span style={{fontFamily:HEADLINE_FONT, fontWeight:700, fontSize:51, letterSpacing:-4}}>8AM<span style={{color:red}}>.</span></span>
    <span style={{fontSize:29, letterSpacing:-1.4, fontWeight:800}}>{name.replace(/^8AM\s*/i,"")}</span>
  </div>;
}

function Arrow() {
  return <svg width="70" height="36" viewBox="0 0 70 36" fill="none" stroke="currentColor" strokeWidth="4">
    <path d="M0 18H65 M48 1L65 18L48 35"/>
  </svg>;
}

export const PoliticsCarousel: React.FC<CarouselDeck> = (deck) => {
  const page = useCurrentFrame();
  const {stories, date} = deck;
  const [year, month, day] = date.split("-").map(Number);
  const weekday = "일월화수목금토"[new Date(Date.UTC(year, month-1, day)).getUTCDay()];
  const issue = `${year}년 ${month}월 ${day}일 (${weekday})`;
  const brand = deck.brandName || "8AM 데일리뉴스";
  const story = stories[page-1];
  const base: React.CSSProperties = {fontFamily:FONT_FAMILY, backgroundColor:ink, color:paper, wordBreak:"keep-all", letterSpacing:-1, fontWeight:700};
  const credit = (value?: string) => value?.replace(/^사진[:：]\s*/, "자료사진  ");
  if (!page) {
    const photo = deck.coverImagePath || stories[0]?.imagePath;
    const count = stories.length;
    return <AbsoluteFill style={base}>
      <div style={{position:"absolute", inset:"0 0 512px"}}>
        <BriefingArt photo={photo} cover/>
      </div>
      <div style={{...margins, top:55}}>
        <div style={{...rule, borderBottom:"2px solid #ffffff99", paddingBottom:19}}>
          <Logo name={brand}/><span style={{fontSize:25, letterSpacing:3}}>DAILY BRIEFING</span>
        </div>
        <div style={{fontSize:31, marginTop:26}}>{issue}</div>
        <div style={{fontSize:280, fontWeight:900, letterSpacing:-22, lineHeight:1, marginLeft:-10}}>
          {pad(month)}<span style={{color:red}}>.</span>{pad(day)}
        </div>
      </div>
      <div style={{...margins, bottom:56}}>
        <div style={{...rule, marginBottom:22}}>
          <span style={{fontSize:35, fontWeight:800}}>오늘의 뉴스</span>
          <span style={{fontSize:21, color:"#d8dfec", letterSpacing:0}}>{photo && credit(deck.coverCredit || stories[0]?.imageCredit)}</span>
        </div>
        {stories.map((item,i) => <div key={i} style={{...rule, justifyContent:"flex-start", gap:32, height:440/count, borderTop:"1px solid #ffffff66"}}>
          <span style={{color:red, width:64, fontSize:48, letterSpacing:-2, fontWeight:900}}>{pad(i+1)}</span>
          <span style={{fontSize:Math.min(47, 914/item.title.length), letterSpacing:-1.8, fontWeight:800}}>{item.title}</span>
        </div>)}
      </div>
    </AbsoluteFill>;
  }

  if (story) {
    const points = story.points.slice(0,3);
    const size = story.title.length > 16 || points.some(p => p.detail.replaceAll("**", "").length > 60) ? 34 : 38;
    return <AbsoluteFill style={{...base, backgroundColor:paper, color:ink}}>
      <div style={{position:"relative", height:550, color:paper}}>
        <BriefingArt photo={story.imagePath} art={story.art}/>
        <div style={{...margins, top:53}}><Logo name={brand}/></div>
        <div style={{...margins, bottom:51}}>
          <div style={{fontSize:185, letterSpacing:-11, fontWeight:900, lineHeight:1, marginLeft:-6}}>{pad(page)}</div>
          <div style={{fontSize:34, borderLeft:"7px solid", paddingLeft:18, marginTop:18}}>{story.tag}</div>
        </div>
      </div>
      <div style={{...margins, top:607, bottom:146, display:"flex", flexDirection:"column", justifyContent:"center", gap:points.length === 3 ? 30 : 42}}>
        <div style={{fontSize:story.title.length <= 14 ? 77 : 68, letterSpacing:-3.7, fontWeight:900, lineHeight:1.15, textWrap:"balance", marginBottom:8}}>{story.title}</div>
        {points.map(({detail},i) => <div key={i} style={{fontSize:size, lineHeight:1.46, fontWeight:500, letterSpacing:-1.25, textWrap:"balance"}}>
          {detail.split(/(\*\*[^*]+\*\*)/g).map((part,j) => j%2
            ? <strong key={j} style={{fontWeight:800}}>{part.slice(2,-2)}</strong> : part)}
        </div>)}
      </div>
      <div style={{...margins, ...rule, bottom:52, borderTop:"2px solid #12223b55", paddingTop:23, fontSize:22, letterSpacing:-.4, color:"#445064"}}>
        <span>출처　{[...new Set(story.sources)].join(" · ")}</span>
        {story.imagePath && <span>{credit(story.imageCredit)}</span>}
        <span style={{display:"flex", alignItems:"center", gap:20, color:ink}}>{pad(page)} / {pad(stories.length)} <Arrow/></span>
      </div>
    </AbsoluteFill>;
  }

  return <AbsoluteFill style={base}>
    <svg width="1080" height="1350" style={{position:"absolute"}}>
      {Array.from({length:60},(_,i) => <path key={i} d="M540 690V-320" transform={`rotate(${i*6} 540 690)`} stroke={i%5 ? "#526481" : paper} strokeWidth={i%5 ? 2 : 5}/>)}
      <circle cx="540" cy="690" r="456" fill={ink}/>
      <path d="M330 811L540 690V343" fill="none" stroke={red} strokeWidth="28"/>
      <circle cx="540" cy="690" r="32" fill={red}/>
      <rect width="1080" height="174" fill={ink}/>
      <rect y="930" width="1080" height="420" fill={ink}/>
    </svg>
    <div style={{...margins, ...rule, top:55}}><Logo name={brand}/><span style={{fontSize:27}}>{issue}</span></div>
    <div style={{...margins, bottom:87, textAlign:"center"}}>
      <div style={{fontSize:92, fontWeight:900, letterSpacing:-5}}>내일 아침 <span style={{color:red}}>8시</span>에 만나요</div>
      <div style={{fontSize:36, fontWeight:500, lineHeight:1.5, marginTop:28}}>다시 볼 뉴스는 저장해 두세요.<br/>{brand}를 팔로우하면 매일 아침 읽을 수 있어요.</div>
    </div>
  </AbsoluteFill>;
};
