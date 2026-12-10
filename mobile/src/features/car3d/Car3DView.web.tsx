// Web build of the 3D car: the same page in a sandboxed iframe (srcdoc) instead of a WebView.
import { useIsFocused } from "expo-router";
import { createElement, useEffect, useRef, useState } from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import { CAR3D_HTML } from "./sceneHtml";
import { Car3DProps, useCar3D } from "./useCar3D";
import { Overlay } from "./Overlay";

export function Car3DView({ style, thumbnail, ...p }: Car3DProps & { style?: StyleProp<ViewStyle>; thumbnail?: boolean }) {
  const focused = useIsFocused();
  return <View style={[{ overflow: "hidden", backgroundColor: p.bg }, style]}>{focused ? <Viewer key={p.model.key} {...p} thumbnail={thumbnail} /> : null}</View>;
}

function Viewer({ thumbnail, ...p }: Car3DProps & { thumbnail?: boolean }) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const [attempt, setAttempt] = useState(0);
  const v = useCar3D(p, (m) => ref.current?.contentWindow?.postMessage(JSON.stringify(m), "*"));
  const { onMessage, error, retry, shown } = v;
  useEffect(() => {
    const on = (e: MessageEvent) => e.source === ref.current?.contentWindow && typeof e.data === "string" && onMessage(e.data);
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [onMessage]);
  useEffect(() => {
    if (!thumbnail || !error || shown || attempt !== 0) return;
    const timer = setTimeout(() => { retry(); setAttempt(1); }, 700);
    return () => clearTimeout(timer);
  }, [attempt, error, retry, shown, thumbnail]);
  return (
    <>
      {createElement("iframe", { key: attempt, ref, srcDoc: CAR3D_HTML, sandbox: "allow-scripts", title: "3D car", style: { border: 0, width: "100%", height: "100%", pointerEvents: p.interactive ? "auto" : "none" } })}
      <Overlay shown={shown} error={error} onRetry={() => { retry(); setAttempt(n => n + 1); }} interactive={!!p.interactive} thumbnail={thumbnail} />
    </>
  );
}
