import { continueRender, delayRender, staticFile } from "remotion";

const FONT_SPECS = [
  { family: "GmarketSans", file: "fonts/GmarketSansBold.woff", weight: "700" },
  { family: "Pretendard", file: "fonts/Pretendard-Medium.woff2", weight: "500" },
  { family: "Pretendard", file: "fonts/Pretendard-Bold.woff2", weight: "700" },
  { family: "Pretendard", file: "fonts/Pretendard-ExtraBold.woff2", weight: "800" },
  { family: "Pretendard", file: "fonts/Pretendard-Black.woff2", weight: "900" },
];

let loaded = false;

export function ensureLocalKoreanFonts() {
  if (loaded || typeof document === "undefined" || typeof FontFace === "undefined") {
    return;
  }
  loaded = true;
  const handle = delayRender("Loading bundled GmarketSans and Pretendard fonts");

  Promise.all(
    FONT_SPECS.map(async (spec) => {
      try {
        const face = new FontFace(spec.family, `url(${staticFile(spec.file)})`, {
          weight: spec.weight,
          style: "normal",
        });
        const loadedFace = await face.load();
        document.fonts.add(loadedFace);
      } catch (err) {
        console.warn(`[FONT] Failed to load ${spec.file}:`, err);
      }
    })
  ).finally(() => {
    continueRender(handle);
  });
}

ensureLocalKoreanFonts();
