# 潮汐课表 · 启动图

由图标放大而来:卷起的浪(锥形收笔)+ 名称 + 标语 + 底部海面。

## 色值

| 版本 | 底 | 浪 / 字 | 对比 |
|---|---|---|---|
| 深色(推荐) | `#2E8C93` | `#F4F1E9` | 3.52 : 1 |
| 浅色 | `#F4F1E9` | `#2E8C93` | 3.52 : 1 |

## 文件

- `splash-teal-{1920,2340,2400}x1080.png` — 深色版,三种屏幕比例
- `splash-paper-{1920,2340,2400}x1080.png` — 浅色版
- `splash-minimal-1920x1080.png` — 只有标志,无文字(给 Android 12 系统启动画面 / 正方形裁切用)
- `src/*.svg` — 矢量源;`src/gen.js` 按屏幕高度重排,`src/taper.js` 生成锥形浪花路径

## 版式规则

- 海面高度固定占屏高 **21%**,不随比例变;浪与文字的锁定组居海面之上区域的中心
- 浪的视觉中心落在屏高 **39.5%**(16:9),这是手上最舒服的位置,别往上顶
- 名称与浪的间距 430,标语距名称 70
- 顶部 180 内、底部 120 内不要放内容(状态栏 / 手势条)

## 用法

**Android(WebView 壳)**
1. `res/drawable-nodpi/splash.png` 放 1080×1920 那张
2. `themes.xml` 里给启动 Activity 加 `android:windowBackground="@drawable/splash_bg"`,或直接用一个全屏 `ImageView` 的启动页
3. Android 12+ 会强制走 `SplashScreen` API(图标居中 + 背景色),那条路径用 `splash-minimal` + `windowSplashScreenBackground` 设 `#2E8C93` 更统一

**PWA / 网页**
```html
<link rel="apple-touch-startup-image" media="(device-width:390px)" href="splash-teal-2340x1080.png">
```
或直接做一层全屏 `div`,背景 `#2E8C93`,中间放进标志,首屏渲染完再淡出。

## 不要

拉成非原始比例(会压扁浪)、在图上叠 loading 文字、把标语换成别的句子(这句是 App 的 tagline)。
