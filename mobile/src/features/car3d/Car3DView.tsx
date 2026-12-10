// The 3D car (three.js in ONE WebView). Mounted only while its screen is focused, so leaving the screen disposes the WebGL
// context; the model files stay cached in the app (car3d.ts) and are re-sent on the next mount.
import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import { WebView } from "react-native-webview";
import { Overlay } from "./Overlay";
import { CAR3D_HTML } from "./sceneHtml";
import { Car3DProps, useCar3D } from "./useCar3D";

const SOURCE = { html: CAR3D_HTML, baseUrl: "https://motexa.app/" };

export function Car3DView({ style, thumbnail, ...p }: Car3DProps & { style?: StyleProp<ViewStyle>; thumbnail?: boolean }) {
  const focused = useIsFocused();
  return <View style={[{ overflow: "hidden", backgroundColor: p.bg }, style]}>{focused ? <Viewer key={p.model.key} {...p} thumbnail={thumbnail} /> : null}</View>;
}

function Viewer({ thumbnail, ...p }: Car3DProps & { thumbnail?: boolean }) {
  const ref = useRef<WebView>(null);
  const [attempt, setAttempt] = useState(0);
  const v = useCar3D(p, (m) => ref.current?.injectJavaScript(`window.car3d(${JSON.stringify(m)});true;`));
  const { error, retry, shown } = v;
  useEffect(() => {
    if (!thumbnail || !error || shown || attempt !== 0) return;
    const timer = setTimeout(() => { retry(); setAttempt(1); }, 700);
    return () => clearTimeout(timer);
  }, [attempt, error, retry, shown, thumbnail]);
  const loadFailed = () => v.onMessage(JSON.stringify({ type: "error", message: "load" }));
  return (
    <>
      <WebView
        key={attempt}
        ref={ref}
        source={SOURCE}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(req) => req.url.startsWith(SOURCE.baseUrl) || req.url === "about:blank"}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        onMessage={(e) => v.onMessage(e.nativeEvent.data)}
        onError={loadFailed}
        onRenderProcessGone={loadFailed}
        style={{ flex: 1, backgroundColor: "transparent" }}
      />
      <Overlay shown={shown} error={error} onRetry={() => { retry(); setAttempt(n => n + 1); }} interactive={!!p.interactive} thumbnail={thumbnail} />
    </>
  );
}
