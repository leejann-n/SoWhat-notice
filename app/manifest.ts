import type { MetadataRoute } from "next";

// 홈 화면에 추가할 때 쓰는 이름·아이콘 (바탕색은 아이콘 이미지의 바탕과 같다)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SoWhat? 그래서 뭐 해?",
    short_name: "그래서 뭐 해?",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f6f1",
    theme_color: "#f6f6f1",
    // 안드로이드에서 앱을 설치하면 공유 시트에 뜬다(D57). GET이라 서비스 워커 없이 /new?text=&title=&url= 로 열린다. 이미지(files)는 받지 않는다
    share_target: { action: "/new", method: "GET", params: { title: "title", text: "text", url: "url" } },
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
