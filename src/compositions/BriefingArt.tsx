import React from "react";
import { Img, staticFile } from "remotion";

const cream = "#fff6dc";
const red = "#ff5239";
const ink = "#142446";

function Globe() {
  return <g transform="translate(730 292) rotate(-21)" stroke={cream} strokeWidth="3" fill="none">
    <circle r="222" fill="#2150ab"/>
    {[68,135,187].map(r => <ellipse key={r} rx={r} ry="222"/>)}
    {[-160,-90,0,90,160].map(y => {
      const x = Math.sqrt(222 ** 2 - y ** 2);
      return <path key={y} d={`M${-x} ${y} H${x}`}/>;
    })}
    <ellipse rx="380" ry="94" transform="rotate(-9)"/>
    <circle cx="-302" cy="106" r="30" fill={red} stroke="none"/>
    <circle cx="262" cy="-109" r="22" fill={cream}/>
  </g>;
}

function Justice() {
  return <g transform="translate(715 270)">
    <circle r="220" fill={red}/>
    <path d="M0 -163 V186 M-100 194 H100" stroke={ink} strokeWidth="23"/>
    <g transform="rotate(-9)">
      <path d="M-216 -97 H216" stroke={cream} strokeWidth="14"/>
      {[-202,202].map(x => <g key={x} transform={`translate(${x} -97) rotate(9)`}>
        <path d="M-103 202 L0 0 L103 202Z" stroke={cream} strokeWidth="5" fill="none"/>
        <path d="M-107 200 A108 95 0 0 0 107 200Z" fill={cream}/>
      </g>)}
    </g>
    <circle cy="-97" r="23" fill={cream}/>
  </g>;
}

function Appointment() {
  return <g transform="translate(708 275) rotate(13)">
    {[-24,-12,0].map((a,i) => <rect key={a} transform={`rotate(${a} 0 205)`} x="-160" y="-207" width="320" height="414" fill={["#19396f","#6694cb",cream][i]}/>)}
    <path d="M-107 -147 H4" stroke={ink} strokeWidth="25"/>
    <path d="M-107 -80H107 M-107 -48H107 M-107 -16H107 M-107 16H50" stroke={ink} strokeWidth="8"/>
    <g transform="translate(105 122) rotate(-30)" fill={red}>
      <circle r="96"/><circle r="81" stroke={cream} strokeWidth="3" fill="none"/>
      <path d="M-46 0 L-13 33 L48 -34" stroke={cream} strokeWidth="17" fill="none"/>
    </g>
  </g>;
}

export function BriefingArt({photo, art, cover = false}: {
  photo?: string;
  art?: string;
  cover?: boolean;
}) {
  const background = art === "justice" ? "#2754ab" : art === "appointment" ? "#c73924" : ink;
  return <div style={{position:"absolute", inset:0, overflow:"hidden", background}}>
    {photo ? <>
      <Img src={staticFile(photo)} style={{width:"100%", height:cover ? "136%" : "100%", objectFit:"cover", objectPosition:cover ? "center" : "center top", filter:"saturate(.55) contrast(1.15)"}}/>
      <div style={{position:"absolute", inset:0, background:cover
        ? "linear-gradient(#081833dd, #0b224455 40%, #09183188 66%, #091831 100%)"
        : "linear-gradient(105deg,#071834ed, #16396330 62%), linear-gradient(transparent 60%,#071834aa)"}}/>
    </> : cover ? null : <svg width="100%" height="100%" viewBox="0 0 1080 550" preserveAspectRatio="xMidYMid slice">
      {art === "justice" ? <Justice/> : art === "appointment" ? <Appointment/> : <Globe/>}
    </svg>}
    <svg width="100%" height="100%" style={{position:"absolute", inset:0, opacity:.115, mixBlendMode:"screen"}}>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".58" numOctaves="2" stitchTiles="stitch"/></filter>
      <rect width="100%" height="100%" filter="url(#grain)"/>
    </svg>
  </div>;
}
