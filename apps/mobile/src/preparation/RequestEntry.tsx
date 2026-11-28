import * as React from "react";
import * as SecureStore from "expo-secure-store";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackHandler } from "react-native";
import { useApp } from "@mobile/AppContext";
import { Login } from "@mobile/screens/Login";
import { NativePreparation } from "./NativePreparation";
import { validHeld } from "./requestLink";

const key = "aivo.preparation.link.v1";
export function usePreparationLink(attempt = 0) {
  const [readState, setReadState] = React.useState<"pending" | "ready" | "failed">("pending");
  const settled = React.useRef(false);
  const [token, setToken] = React.useState<string | null>(null);
  const epoch = React.useRef(0),
    writes = React.useRef(Promise.resolve());
  const remember = React.useCallback((v: string | null) => {
    epoch.current++;
    settled.current = true;
    setReadState("ready");
    setToken(v);
    writes.current = writes.current
      .catch(() => {})
      .then(() =>
        v
          ? SecureStore.setItemAsync(
              key,
              JSON.stringify({ token: v, at: Date.now() }),
              {
                keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
              },
            )
          : SecureStore.deleteItemAsync(key),
      )
      .catch(() => {});
  }, []);
  React.useEffect(() => {
    if (settled.current) return;
    let live = true;
    setReadState("pending");
    const seq = epoch.current;
    void SecureStore.getItemAsync(key)
      .then((raw) => {
        if (!live || epoch.current !== seq || !raw) return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {}
        if (validHeld(parsed)) setToken(parsed.token);
        else remember(null);
      }).then(() => {
        if (live) { settled.current = true; setReadState("ready"); }
      }).catch(() => { if (live && seq === epoch.current) setReadState("failed"); });
    return () => {
      live = false;
    };
  }, [remember, attempt]);
  return { token, remember, readState };
}
export function RequestEntry({
  token,
  close,
}: {
  token: string;
  close: () => void;
}) {
  const { currentUser, logout, setScreen } = useApp();
  const [step, setStep] = React.useState<"message" | "signin" | "register">(
    "message",
  );
  const oldIdentity = React.useRef(currentUser?.userId);
  const switching = React.useRef(false);
  const exit = React.useCallback(() => {
    close();
    if (currentUser) setScreen("home");
  }, [close, currentUser, setScreen]);
  React.useEffect(() => {
    if (oldIdentity.current && !currentUser && !switching.current) close();
    if (currentUser && oldIdentity.current !== currentUser.userId)
      switching.current = false;
    oldIdentity.current = currentUser?.userId;
  }, [currentUser, close]);
  React.useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (currentUser) return false;
      if (step === "message") exit();
      else setStep("message");
      return true;
    });
    return () => h.remove();
  }, [currentUser, step, exit]);
  if (!currentUser && (step === "signin" || step === "register"))
    return (
      <Login initialPurpose={step === "register" ? "register" : "signin"} />
    );
  return (
    <NativePreparation
      token={token}
      close={exit}
      authenticate={(create) => {
        setStep(create ? "register" : "signin");
        if (currentUser) {
          switching.current = true;
          logout();
        }
      }}
    />
  );
}
export function RequestEntrySafe(props: { token: string; close: () => void }) {
  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1 }}>
      <RequestEntry key={props.token} {...props} />
    </SafeAreaView>
  );
}
